"use client";

import Link from "next/link";
import Thumbnail from "@/components/ui/Thumbnail";
import { useEffect, useMemo, useState } from "react";
import { matchesQuery, searchFields } from "@/lib/game-search";
import { emptySelected, LIST_SEARCH_KEY, QUERY_MAX, toSearchString, type FilterKey, type SearchState } from "@/lib/search-url";
import { FILTERS, type Game } from "@/lib/types";

const LABELS: Record<FilterKey, string> = {
  gameTypes: "게임 유형",
  budget: "예산",
  ages: "대상 나이",
  duration: "소요 시간",
  groupSize: "인원",
  tags: "태그",
};

function matches(game: Game, key: FilterKey, selected: string[]) {
  if (selected.length === 0) return true;
  const value = game[key];
  const values = Array.isArray(value) ? value : [value];
  return selected.some((s) => (values as string[]).includes(s));
}

// initial: 서버가 주소(?q=&tag=)에서 읽은 조건. 첫 화면부터 걸러진 목록을 그린다
export default function GameBrowser({ games, initial }: { games: Game[]; initial: SearchState }) {
  const [query, setQuery] = useState(initial.query);
  const [selected, setSelected] = useState(initial.selected);
  // 휴대폰에서 필터를 펼쳤는지. 컴퓨터(sm 이상)는 CSS로 늘 펼친다 (서버는 화면 폭을 몰라서 JS로 나누지 않음)
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filterCount = Object.values(selected).reduce((n, v) => n + v.length, 0);
  const hasConditions = filterCount > 0 || query.trim() !== "";
  const reset = () => {
    setQuery("");
    setSelected(emptySelected());
  };

  // 조건이 바뀌면 주소만 바꾼다. replaceState라 서버를 다시 부르지 않고(DB 조회 없음) 뒤로 가기 기록도 쌓이지 않는다.
  // 상세의 '목록으로'가 같은 조건으로 돌아오게 마지막 조건도 남긴다 (BackToList)
  useEffect(() => {
    const search = toSearchString({ query, selected });
    if (window.location.search !== search) window.history.replaceState(null, "", `${window.location.pathname}${search}`);
    sessionStorage.setItem(LIST_SEARCH_KEY, search);
  }, [query, selected]);

  const toggle = (key: FilterKey, option: string) =>
    setSelected((prev) => ({
      ...prev,
      [key]: prev[key].includes(option) ? prev[key].filter((o) => o !== option) : [...prev[key], option],
    }));

  // 검색 칸 정규화는 목록이 바뀔 때만 (글자 칠 때마다 다시 하지 않게)
  const fields = useMemo(() => new Map(games.map((g) => [g.id, searchFields(g)])), [games]);

  const results = useMemo(
    () =>
      games.filter(
        (g) =>
          matchesQuery(g, query, fields.get(g.id)) &&
          (Object.keys(FILTERS) as FilterKey[]).every((k) => matches(g, k, selected[k])),
      ),
    [games, fields, query, selected],
  );

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={QUERY_MAX}
          placeholder="게임 이름, 말씀, 준비물, 태그로 검색 (여러 단어 가능)"
          className="min-w-0 flex-1 rounded-xl border border-transparent bg-gray-100 px-4 py-3 text-base placeholder:text-gray-500 focus:border-brand-500 focus:bg-white focus:outline-none"
        />
        {/* 휴대폰에서만 보이는 필터 펼치기 버튼. 고른 조건 수를 같이 보여 줘서 접혀 있어도 걸러지는 중인 걸 안다 */}
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          aria-expanded={filtersOpen}
          aria-controls="game-filters"
          className={`shrink-0 rounded-xl border px-4 py-3 text-base sm:hidden ${filterCount ? "border-brand-600 text-brand-700" : "border-gray-200 text-gray-700"}`}
        >
          필터{filterCount ? ` ${filterCount}` : ""} {filtersOpen ? "▲" : "▼"}
        </button>
      </div>

      <div id="game-filters" className={`mt-4 space-y-2.5 rounded-2xl border border-gray-200 p-4 ${filtersOpen ? "" : "hidden"} sm:block sm:px-5`}>
        {(Object.keys(FILTERS) as FilterKey[]).map((key) => (
          <div key={key} className="flex flex-wrap items-center gap-2">
            <span className="w-20 shrink-0 text-sm font-medium text-gray-600">{LABELS[key]}</span>
            {FILTERS[key].map((option) => {
              const on = selected[key].includes(option);
              return (
                <button
                  key={option}
                  onClick={() => toggle(key, option)}
                  aria-pressed={on}
                  className={`rounded-full px-3 py-1.5 text-sm ${on ? "bg-gray-900 font-medium text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-gray-600">게임 <b className="text-gray-900">{results.length}</b>개</p>
        {hasConditions && (
          <button type="button" onClick={reset} className="text-sm font-medium text-brand-600">
            조건 초기화
          </button>
        )}
      </div>
      {/* 시안 A(장터형): 휴대폰은 왼쪽 정사각 사진 + 오른쪽 글 목록, 넓은 화면은 정사각 사진 카드 격자.
          사진이 없는 게임도 같은 자리에 기본 모양을 둬서 줄이 맞게 한다 */}
      <ul className="mt-2 divide-y divide-gray-200 sm:mt-4 sm:grid sm:grid-cols-3 sm:gap-x-5 sm:gap-y-8 sm:divide-y-0 lg:grid-cols-4">
        {results.map((g) => (
          <li key={g.id}>
            <Link href={`/games/${g.id}`} className="group flex gap-4 py-4 sm:block sm:py-0">
              <Thumbnail
                src={g.thumbnailUrl}
                fallback={g.sourceType}
                className="aspect-square w-26 shrink-0 rounded-xl sm:w-full sm:rounded-2xl"
              />
              <div className="min-w-0 sm:mt-3">
                <h2 className="line-clamp-2 text-base font-medium leading-snug group-hover:underline">{g.name}</h2>
                <p className="mt-1 text-[13px] text-gray-500">{g.sourceType} · {g.duration} · {g.groupSize}</p>
                <p className="mt-1 text-sm font-bold">{g.budget}</p>
                <p className="mt-1 line-clamp-1 text-xs text-brand-600">{g.tags.map((t) => `#${t}`).join(" ")}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <div className="mt-8 text-center">
          <p className="text-gray-500">조건에 맞는 게임이 없어요.</p>
          <button type="button" onClick={reset} className="mt-3 rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-700">
            조건 초기화
          </button>
        </div>
      )}
    </div>
  );
}
