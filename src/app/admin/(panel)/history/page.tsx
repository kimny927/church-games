import Form from "next/form";
import { Suspense } from "react";
import NavLink from "@/components/ui/NavLink";
import { requireAdmin } from "@/lib/admin";
import { addDays, kstDate, parseRange } from "@/lib/collect-history";
import HistoryResults, { HistoryLoading, historyHref } from "./HistoryResults";

export const dynamic = "force-dynamic";

const QUICK = [
  { label: "7일", days: 7 },
  { label: "30일", days: 30 },
  { label: "90일", days: 90 },
  { label: "1년", days: 365 },
];

function parsePage(value?: string) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

// 수집 기록 (owner·admin): 날짜별 수동·자동 등록 개수 그래프 + 그 기간 게임 목록 (20개씩)
// 로그인 확인(requireAdmin)은 Suspense 밖에서 먼저 끝낸다: 응답을 보내기 전이라 redirect가 307로 나간다
// (관리자 쪽에 loading.tsx를 두지 않는 이유와 같음, CLAUDE.md)
export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; page?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const today = kstDate(new Date());
  const range = parseRange(params, new Date());
  const page = parsePage(params.page);

  return (
    <div className="space-y-4">
      <NavLink href="/admin" className="text-sm text-brand-600 md:hidden">← 관리자 홈</NavLink>
      <h1 className="text-xl font-bold">수집 기록</h1>
      <p className="text-sm text-gray-600">관리자가 등록한 게임(수동)과 자동 수집 게임을 등록한 날짜로 보여 줘요. 영구 삭제한 게임은 빠져요.</p>

      {/* 기간: 바로 고르기 + 직접 고르기. 주소에 남아서 새로 고침·공유해도 그대로 */}
      <section className="space-y-2 rounded border p-3">
        <div className="flex flex-wrap gap-2 text-sm">
          {QUICK.map((q) => {
            const r = { from: addDays(today, -(q.days - 1)), to: today };
            const on = r.from === range.from && r.to === range.to;
            return (
              <NavLink
                key={q.days}
                href={historyHref(r)}
                aria-current={on ? "page" : undefined}
                className={`rounded-full border px-3 py-1 ${on ? "border-brand-600 bg-brand-600 text-white" : ""}`}
              >
                최근 {q.label}
              </NavLink>
            );
          })}
        </div>
        {/* next/form: GET 폼을 페이지 새로 고침 없이 이동시킨다 (그래서 아래 로딩 표시가 보임). key로 기간이 바뀌면 칸 값도 새로 */}
        <Form key={`${range.from}~${range.to}`} action="/admin/history" className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">시작</span>
            <input type="date" name="from" defaultValue={range.from} max={today} required className="rounded border px-2 py-1" />
          </label>
          <span className="pb-1.5">~</span>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">끝</span>
            <input type="date" name="to" defaultValue={range.to} max={today} required className="rounded border px-2 py-1" />
          </label>
          <button className="rounded bg-brand-600 px-3 py-1.5 font-semibold text-white">보기</button>
        </Form>
        <p className="text-xs text-gray-500">최대 1년까지 볼 수 있어요.</p>
      </section>

      {/* 기간이나 쪽이 바뀌면 key가 바뀌어 로딩 표시부터 다시 보여 준다 */}
      <Suspense key={`${range.from}~${range.to}~${page}`} fallback={<HistoryLoading />}>
        <HistoryResults range={range} page={page} />
      </Suspense>
    </div>
  );
}
