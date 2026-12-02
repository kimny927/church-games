// 사용자 목록의 검색어·필터 ↔ 주소(?q=풍선&tag=실내&tag=야외). 뒤로 가기·새로 고침·링크 공유 때 조건이 남게 (decisions 2026-12-02)
// 주소는 누구나 고칠 수 있으므로 필터는 FILTERS의 선택지만 받고, 검색어는 길이를 자른다.
// 서버(page.tsx)와 브라우저(GameBrowser) 둘 다 쓴다. npm run test:search
import { FILTERS } from "./types";

export type FilterKey = keyof typeof FILTERS;
export type SearchState = { query: string; selected: Record<FilterKey, string[]> };

// 주소에 쓰는 이름 (짧고 영어로)
const PARAM: Record<FilterKey, string> = {
  gameTypes: "type",
  budget: "budget",
  ages: "age",
  duration: "time",
  groupSize: "size",
  tags: "tag",
};

const FILTER_KEYS = Object.keys(FILTERS) as FilterKey[];
export const QUERY_MAX = 100;

export function emptySelected(): Record<FilterKey, string[]> {
  return { gameTypes: [], budget: [], ages: [], duration: [], groupSize: [], tags: [] };
}

// Next.js page의 searchParams 모양 ({ q: "풍선", tag: ["실내", "야외"] })
type RawParams = Record<string, string | string[] | undefined>;

export function parseSearch(raw: RawParams): SearchState {
  const all = (name: string) => {
    const v = raw[name];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  };
  const selected = emptySelected();
  for (const key of FILTER_KEYS) {
    const allowed: readonly string[] = FILTERS[key];
    // 선택지에 있는 값만, 순서는 화면 버튼 순서로, 중복 없이
    const given = new Set(all(PARAM[key]));
    selected[key] = allowed.filter((o) => given.has(o));
  }
  return { query: (all("q")[0] ?? "").slice(0, QUERY_MAX), selected };
}

// 조건이 없으면 빈 문자열 (주소가 그냥 "/")
export function toSearchString({ query, selected }: SearchState): string {
  const p = new URLSearchParams();
  const q = query.trim();
  if (q) p.set("q", q.slice(0, QUERY_MAX));
  for (const key of FILTER_KEYS) for (const v of selected[key]) p.append(PARAM[key], v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

// 상세의 '목록으로'가 돌아갈 조건 (sessionStorage, 탭을 닫으면 사라짐)
export const LIST_SEARCH_KEY = "listSearch";
