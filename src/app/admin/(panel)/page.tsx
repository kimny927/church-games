import AdminNav from "@/components/admin/AdminNav";
import NavLink from "@/components/ui/NavLink";
import SubmitButton from "@/components/ui/SubmitButton";
import { requireAdmin, ROLE_LABEL } from "@/lib/admin";
import { nextRunAt } from "@/lib/collect-schedule";
import { formatRunAtLong } from "@/lib/format";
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
    // 시안: "다음 실행 12월 9일(수) 06:00 · 7일마다"
    const every = collect.schedule ? (collect.schedule.everyDays === 1 ? "매일" : `${collect.schedule.everyDays}일마다`) : "";
    collectNote = !collect.enabled
      ? "꺼져 있어 실행하지 않아요"
      : next
        ? `다음 실행 ${formatRunAtLong(next)} · ${every}`
        : "켜져 있어요";
  }

  return (
    <div className="space-y-4">
      {/* 휴대폰: 제목 + 요약 두 칸 + 메뉴 목록 / 넓은 화면: 인사 + 요약 카드 (메뉴는 왼쪽 사이드바). 시안 A + C 컬러 */}
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight md:hidden">관리자 홈</h1>
        <h1 className="hidden text-2xl font-extrabold tracking-tight md:block">안녕하세요, {user.name}님</h1>
        <p className="mt-1 text-sm text-gray-600 md:hidden">
          {user.name} · {ROLE_LABEL[user.role ?? ""] ?? user.role}
          <span className="block text-xs text-gray-500">{user.email}</span>
        </p>
        <p className="mt-1 hidden text-gray-600 md:block">오늘 처리할 일을 모아 봤어요.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <NavLink href="/admin/moderation" className="block rounded-2xl border border-gray-200 p-4 hover:border-brand-200 md:p-6">
          <span className="block text-sm text-gray-600">심의 대기</span>
          <span className={`mt-1 block text-3xl font-extrabold md:text-4xl ${pending > 0 ? "text-brand-600" : "text-gray-900"}`}>
            {pending}<span className="text-lg md:text-xl">개</span>
          </span>
          <span className="mt-2 hidden font-bold md:block">심의하기 →</span>
        </NavLink>
        <NavLink href="/admin/collect" className="block rounded-2xl bg-gray-100 p-4 hover:bg-gray-200 md:p-6">
          <span className="block text-sm text-gray-600">자동 수집</span>
          <span className="mt-1 flex items-center gap-2 text-xl font-extrabold md:mt-2 md:text-3xl">
            {collectOn !== undefined && (
              <span className={`size-3 rounded-full ${collectOn ? "bg-brand-500" : "bg-gray-400"}`} aria-hidden />
            )}
            {collectOn === undefined ? "-" : collectOn ? "켜짐" : "꺼짐"}
          </span>
          <span className="mt-2 hidden text-sm text-gray-700 md:block">{collectNote}</span>
        </NavLink>
      </div>

      {/* 휴대폰: 메뉴 목록과 계정 링크 (넓은 화면은 사이드바에 있음) */}
      <div className="space-y-4 md:hidden">
        <AdminNav
          variant="cards"
          role={user.role}
          pending={pending}
          collect={collectOn === undefined ? undefined : { text: collectOn ? "켜짐" : "꺼짐", on: collectOn }}
        />
        <div className="flex gap-4 text-sm text-gray-600">
          <NavLink href="/admin/profile">내 정보</NavLink>
          <NavLink href="/admin/password">비밀번호 변경</NavLink>
          <form action={logout}>
            <SubmitButton pendingText="로그아웃 중…">로그아웃</SubmitButton>
          </form>
        </div>
      </div>
    </div>
  );
}
