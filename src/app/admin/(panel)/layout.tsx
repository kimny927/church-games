import AdminNav, { type CollectBadge } from "@/components/admin/AdminNav";
import NavLink from "@/components/ui/NavLink";
import SubmitButton from "@/components/ui/SubmitButton";
import { requireAdmin, ROLE_LABEL } from "@/lib/admin";
import { logout } from "./actions";
import { getAdminSummary } from "./summary";

// 로그인 뒤 관리자 화면의 틀.
// 휴대폰: 지금처럼 좁은 한 칸 (메뉴는 홈의 카드, 각 화면은 '← 관리자 홈').
// 넓은 화면(md, 768px 이상): 왼쪽에 메뉴가 늘 보이고 오른쪽에 기능 화면.
// 로그인·비밀번호 변경(임시 비밀번호로 강제)은 이 그룹 밖이라 메뉴가 없다.
// 여기의 requireAdmin은 메뉴를 그리려고 부른다. 권한 확인은 각 페이지·서버 액션이 그대로 한다 (레이아웃은 화면을 옮겨도 다시 그리지 않을 수 있어서)
export default async function PanelLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { user } = await requireAdmin();
  const { pending, collect } = await getAdminSummary();
  const collectBadge: CollectBadge | undefined = collect?.ready ? { text: collect.enabled ? "켜짐" : "꺼짐", on: collect.enabled } : undefined;

  return (
    <div className="mx-auto max-w-md md:grid md:max-w-none md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
      <aside className="hidden md:sticky md:top-6 md:block md:self-start">
        <AdminNav variant="sidebar" role={user.role} pending={pending} collect={collectBadge} />
        <div className="mt-6 space-y-2 border-t border-gray-200 pt-4 text-sm">
          <p className="px-3 font-semibold text-gray-900">
            {user.name}
            <span className="block text-xs font-normal text-gray-500">{ROLE_LABEL[user.role ?? ""] ?? user.role}</span>
          </p>
          <NavLink href="/admin/profile" className="block px-3 text-gray-600 hover:text-brand-700">내 정보</NavLink>
          <NavLink href="/admin/password" className="block px-3 text-gray-600 hover:text-brand-700">비밀번호 변경</NavLink>
          <form action={logout} className="px-3">
            <SubmitButton pendingText="로그아웃 중…" className="text-gray-600 hover:text-brand-700">로그아웃</SubmitButton>
          </form>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
