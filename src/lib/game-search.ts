// 사용자 목록의 검색. 브라우저에서 돈다 (승인 게임을 SSR로 받아 클라이언트에서 거름).
// 여러 단어는 모두 들어 있어야(AND, 순서 무관), 띄어쓰기·기호·대소문자는 무시, 칸마다 따로 비교 (decisions 2026-12-02)
// npm run test:search
import type { Game } from "./types";

// 비교용으로 붙여 쓴다: 한글 음절·영문·숫자만 남김. 자모(ㅌ)는 지워져서 입력 중간에는 거르지 않는다.
// 수집 Worker의 compact(workers/collect/src/text.ts)와 같은 규칙. 사이트가 workers 폴더를 import하지 않게 따로 둔다
export function normalize(s: string) {
  return s.normalize("NFKC").toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}

// 검색 대상 칸. 칸을 이어 붙이지 않는 건 '이름 끝 + 소개글 앞'처럼 칸 경계를 넘는 우연한 일치를 막으려고
export function searchFields(game: Game): string[] {
  return [
    game.name,
    game.summary,
    game.verse ?? "",
    ...game.tags,
    game.supplies ?? "",
    ...game.gameTypes,
    ...game.ages,
    game.groupSize,
    game.duration,
    game.budget,
    game.sourceType,
  ]
    .map(normalize)
    .filter(Boolean);
}

// 입력을 띄어쓰기로 나눈 낱말이 모두 어느 한 칸에라도 들어 있으면 true. 낱말이 없으면(빈 입력·자모만) 전부 보여 준다
export function matchesQuery(game: Game, query: string, fields = searchFields(game)) {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  return words.every((w) => fields.some((f) => f.includes(w)));
}
