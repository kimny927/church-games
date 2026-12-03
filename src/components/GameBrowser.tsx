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
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-3 text-base"
        />
        {/* 휴대폰에서만 보이는 필터 펼치기 버튼. 고른 조건 수를 같이 보여 줘서 접혀 있어도 걸러지는 중인 걸 안다 */}
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          aria-expanded={filtersOpen}
          aria-controls="game-filters"
          className={`shrink-0 rounded-lg border px-4 py-3 text-base sm:hidden ${filterCount ? "border-brand-600 text-brand-700" : "border-gray-300 text-gray-700"}`}
        >
          필터{filterCount ? ` ${filterCount}` : ""} {filtersOpen ? "▲" : "▼"}
        </button>
      </div>

      <div id="game-filters" className={`mt-4 space-y-2 ${filtersOpen ? "" : "hidden"} sm:block`}>
        {(Object.keys(FILTERS) as FilterKey[]).map((key) => (
          <div key={key} className="flex flex-wrap items-center gap-2">
            <span className="w-20 shrink-0 text-sm font-semibold text-gray-600">{LABELS[key]}</span>
            {FILTERS[key].map((option) => {
              const on = selected[key].includes(option);
              return (
                <button
                  key={option}
                  onClick={() => toggle(key, option)}
                  className={`rounded-full border px-3 py-1 text-sm ${on ? "border-brand-600 bg-brand-600 text-white" : "border-gray-300 bg-white text-gray-700"}`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-sm text-gray-500">게임 {results.length}개</p>
        {hasConditions && (
          <button type="button" onClick={reset} className="text-sm text-brand-600">
            조건 초기화
          </button>
        )}
      </div>
      <ul className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((g) => (
          <li key={g.id}>
            <Link href={`/games/${g.id}`} className="block h-full overflow-hidden rounded-xl border border-gray-200 hover:shadow-md">
              {/* 썸네일이 있는 게임만 위에 보여 준다. 깨지면 같은 크기의 기본 모양이라 카드 모양은 그대로 */}
              {g.thumbnailUrl && <Thumbnail src={g.thumbnailUrl} fallback={g.sourceType} className="aspect-video w-full" />}
              <div className="p-4">
                <p className="text-xs text-gray-500">{g.sourceType} · {g.duration} · {g.groupSize}</p>
                <h2 className="mt-1 text-lg font-bold">{g.name}</h2>
                <p className="mt-2 line-clamp-3 text-sm text-gray-700">{g.summary}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {g.tags.map((t) => (
                    <span key={t} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">#{t}</span>
                  ))}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <div className="mt-8 text-center">
          <p className="text-gray-500">조건에 맞는 게임이 없어요.</p>
          <button type="button" onClick={reset} className="mt-3 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">
            조건 초기화
          </button>
        </div>
      )}
    </div>
  );
}
