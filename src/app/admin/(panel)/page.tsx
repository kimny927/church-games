import AdminNav from "@/components/admin/AdminNav";
import NavLink from "@/components/ui/NavLink";
import SubmitButton from "@/components/ui/SubmitButton";
import { requireAdmin, ROLE_LABEL } from "@/lib/admin";
import { nextRunAt } from "@/lib/collect-schedule";
import { formatRunAt } from "@/lib/format";
import { logout } from "./actions";
import { getAdminSummary } from "./summary";

export const dynamic = "force-dynamic";

// 관리자 홈. 휴대폰은 메뉴 카드, 넓은 화면은 메뉴가 사이드바에 있으니 요약 카드를 보여 준다
export default async function AdminHome() {
  const { user } = await requireAdmin();
  const { pending, collect } = await getAdminSummary();
  const collectOn = collect?.ready ? collect.enabled : undefined;

  // 자동 수집 요약 한 줄: 다음 실행 예정 (시각·주기 SQL 실행 전이면 예정은 빼고)
  let collectNote = "상태를 읽지 못했어요";
  if (collect?.ready) {
    const next = collect.schedule
      ? nextRunAt({ ...collect.schedule, enabled: collect.enabled, lastOkAt: collect.lastCollectedAt ?? null }, new Date())
      : undefined;
    collectNote = !collect.enabled ? "꺼져 있어 실행하지 않아요" : next ? `다음 실행 ${formatRunAt(next)}` : "켜져 있어요";
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">관리자 홈</h1>

      {/* 휴대폰: 지금처럼 메뉴 카드 */}
      <div className="space-y-4 md:hidden">
        <p className="text-sm text-gray-600">
          {user.name} · {ROLE_LABEL[user.role ?? ""] ?? user.role}
          <span className="block text-xs text-gray-400">{user.email}</span>
        </p>
        <AdminNav
          variant="cards"
          role={user.role}
          pending={pending}
          collect={collectOn === undefined ? undefined : { text: collectOn ? "켜짐" : "꺼짐", on: collectOn }}
        />
        <div className="flex gap-4 text-sm">
          <NavLink href="/admin/profile" className="text-brand-600">내 정보</NavLink>
          <NavLink href="/admin/password" className="text-brand-600">비밀번호 변경</NavLink>
          <form action={logout}>
            <SubmitButton pendingText="로그아웃 중…" className="text-brand-600">로그아웃</SubmitButton>
          </form>
        </div>
      </div>

      {/* 넓은 화면: 요약 카드 (메뉴는 왼쪽 사이드바) */}
      <div className="hidden gap-4 md:grid md:grid-cols-2">
        <NavLink href="/admin/moderation" className="block space-y-1 rounded border p-4 hover:bg-gray-50">
          <span className="block text-sm text-gray-600">심의 대기</span>
          <span className={`block text-2xl font-bold ${pending > 0 ? "text-red-600" : ""}`}>{pending}개</span>
          <span className="block text-sm text-brand-600">심의하기 →</span>
        </NavLink>
        <NavLink href="/admin/collect" className="block space-y-1 rounded border p-4 hover:bg-gray-50">
          <span className="block text-sm text-gray-600">자동 수집</span>
          <span className="flex items-center gap-2 text-2xl font-bold">
            {collectOn !== undefined && (
              <span className={`size-3 rounded-full ${collectOn ? "bg-green-500" : "bg-gray-300"}`} aria-hidden />
            )}
            {collectOn === undefined ? "-" : collectOn ? "켜짐" : "꺼짐"}
          </span>
          <span className="block text-sm text-gray-600">{collectNote}</span>
        </NavLink>
      </div>
    </div>
  );
}
