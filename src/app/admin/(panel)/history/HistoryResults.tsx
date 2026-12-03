import { redirect } from "next/navigation";
import CollectChart from "@/components/admin/CollectChart";
import Pagination from "@/components/admin/Pagination";
import NavLink from "@/components/ui/NavLink";
import Spinner from "@/components/ui/Spinner";
import { addDays, kstStart, toBuckets, type DateRange } from "@/lib/collect-history";
import { getCollectedGames, getDailyCollectCounts } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { REVIEW_STATUS_LABEL } from "@/lib/types";

const PAGE_SIZE = 20;
const STATUS_STYLE = { pending: "bg-amber-100 text-amber-800", approved: "bg-green-100 text-green-800", rejected: "bg-gray-100 text-gray-600" };

export function historyHref(range: DateRange, page = 1) {
  return `/admin/history?from=${range.from}&to=${range.to}${page > 1 ? `&page=${page}` : ""}`;
}

// 그래프 + 게임 목록. DB를 읽는 부분이라 page.tsx가 Suspense로 감싸 로딩 표시를 먼저 보여 준다
export default async function HistoryResults({ range, page }: { range: DateRange; page: number }) {
  const start = kstStart(range.from);
  const end = kstStart(addDays(range.to, 1)); // to 날 끝까지
  const [counts, { games, total }] = await Promise.all([
    getDailyCollectCounts(start, end),
    getCollectedGames(start, end, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (page > totalPages) redirect(historyHref(range, totalPages));
  const { unit, buckets } = toBuckets(range, counts);

  return (
    <>
      <section className="rounded border p-3">
        <CollectChart buckets={buckets} unit={unit} />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          {range.from} ~ {range.to} 등록 게임 {total}개
        </h2>
        {games.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">이 기간에 등록된 게임이 없어요.</p>
        ) : (
          <ul className="divide-y rounded border text-sm">
            {games.map((g) => (
              <li key={g.id} className="space-y-1 p-3">
                <div className="flex items-start justify-between gap-2">
                  <NavLink href={`/admin/moderation/${g.id}`} className="font-medium break-all text-brand-700">
                    {g.name}
                  </NavLink>
                  <span className={`shrink-0 rounded-full px-2 text-xs ${STATUS_STYLE[g.status]}`}>{REVIEW_STATUS_LABEL[g.status]}</span>
                </div>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
                  <span className={`rounded px-1.5 font-medium ${g.autoScraped ? "bg-orange-50 text-orange-800" : "bg-brand-50 text-brand-800"}`}>
                    {g.autoScraped ? "자동" : "수동"}
                  </span>
                  <span>{formatDateTime(g.createdAt)}</span>
                  <span>
                    {g.sourceType ?? "출처 없음"}
                    {g.by && ` · ${g.by}`}
                  </span>
                  {g.keyword && <span>검색어 &ldquo;{g.keyword}&rdquo;</span>}
                  {/^https?:\/\//.test(g.link) && (
                    <a href={g.link} target="_blank" rel="noopener noreferrer" className="text-brand-600">
                      원본 ↗
                    </a>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} totalPages={totalPages} href={(n) => historyHref(range, n)} />
      </section>
    </>
  );
}

// 불러오는 동안: 그래프 자리와 목록 자리를 같은 높이로 잡아 두어 화면이 덜 출렁이게
export function HistoryLoading() {
  return (
    <div className="flex h-72 flex-col items-center justify-center gap-3 rounded border text-gray-500">
      <Spinner className="size-8" />
      <p className="text-sm">그래프와 게임 목록을 불러오는 중…</p>
    </div>
  );
}
