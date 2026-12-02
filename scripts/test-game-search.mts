// 사용자 목록 검색(src/lib/game-search.ts)·주소 조건(src/lib/search-url.ts) 테스트. 키·DB 없이 돈다.
// npm run test:search
import assert from "node:assert/strict";
import { matchesQuery, normalize } from "../src/lib/game-search";
import { emptySelected, parseSearch, QUERY_MAX, toSearchString } from "../src/lib/search-url";
import type { Game } from "../src/lib/types";

let failed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n    ${(e as Error).message.split("\n")[0]}`);
  }
}

const base: Game = {
  id: "g-test01",
  name: "풍선 터뜨리기",
  kind: "외부 링크",
  summary: "발목에 풍선을 묶고 상대 팀 풍선을 먼저 터뜨리는 게임",
  link: "https://example.com/1",
  sourceType: "블로그",
  tags: ["팀 대항", "실내"],
  gameTypes: ["신체형"],
  budget: "1~5만원",
  ages: ["초등부", "중고등부"],
  duration: "10~30분",
  groupSize: "중그룹(10~30명)",
  supplies: "풍선, 실, 가위",
};
const quiz: Game = {
  ...base,
  id: "g-test02",
  name: "성경 인물 OX 퀴즈",
  summary: "여호수아와 갈렙 이야기를 듣고 문제를 맞히는 퀴즈",
  verse: "여호수아 1:9",
  sourceType: "유튜브",
  tags: ["말씀 묵상"],
  gameTypes: ["두뇌형"],
  budget: "무료",
  ages: ["청년부"],
  supplies: undefined,
};
const find = (q: string) => [base, quiz].filter((g) => matchesQuery(g, q)).map((g) => g.id);

console.log("정규화");
check("띄어쓰기·기호 제거, 소문자", () => assert.equal(normalize(" Team 대항! "), "team대항"));
check("전각 → 반각", () => assert.equal(normalize("ＡＢＣ１"), "abc1"));
check("자모만이면 빈 문자열", () => assert.equal(normalize("ㅌㅁ"), ""));

console.log("찾기");
check("띄어쓰기가 달라도: 팀대항 → 팀 대항", () => assert.deepEqual(find("팀대항"), ["g-test01"]));
check("두 단어, 순서 바꿔도", () => assert.deepEqual(find("실내 풍선"), ["g-test01"]));
check("한 단어만 맞으면 안 나옴", () => assert.deepEqual(find("풍선 퀴즈"), []));
check("준비물로", () => assert.deepEqual(find("가위"), ["g-test01"]));
check("대상 나이로", () => assert.deepEqual(find("초등부"), ["g-test01"]));
check("게임 유형으로", () => assert.deepEqual(find("두뇌형"), ["g-test02"]));
check("출처로", () => assert.deepEqual(find("유튜브"), ["g-test02"]));
check("말씀으로", () => assert.deepEqual(find("여호수아"), ["g-test02"]));
check("기호 섞인 값: 1~5만원 / 1-5만원", () => {
  assert.deepEqual(find("1~5만원"), ["g-test01"]);
  assert.deepEqual(find("1-5만원"), ["g-test01"]);
});
check("전각·대소문자: ｏｘ → OX", () => assert.deepEqual(find("ｏｘ"), ["g-test02"]));
check("빈 입력·공백·자모만은 전부", () => {
  assert.deepEqual(find(""), ["g-test01", "g-test02"]);
  assert.deepEqual(find("   "), ["g-test01", "g-test02"]);
  assert.deepEqual(find("ㅍ"), ["g-test01", "g-test02"]);
});
check("칸 경계를 넘는 일치는 안 됨: 이름 끝 '뜨리기' + 소개글 앞 '발목'", () => assert.deepEqual(find("뜨리기발목"), []));
check("일부 글자만 입력해도", () => assert.deepEqual(find("터뜨"), ["g-test01"]));

console.log("주소 조건");
check("조건 없으면 빈 문자열", () => assert.equal(toSearchString({ query: "  ", selected: emptySelected() }), ""));
check("검색어·여러 값 필터 → 주소 → 다시 읽으면 같음", () => {
  const state = { query: "풍선 실내", selected: { ...emptySelected(), tags: ["팀 대항", "실내"], budget: ["1~5만원"], groupSize: ["소그룹(~10명)"] } };
  const s = toSearchString(state);
  const back = parseSearch(Object.fromEntries([...new URLSearchParams(s).keys()].map((k) => [k, new URLSearchParams(s).getAll(k)])));
  assert.deepEqual(back, state);
});
check("Next searchParams 모양(문자열 하나 / 배열)", () => {
  const r = parseSearch({ q: "퀴즈", tag: "실내", age: ["초등부", "청년부"] });
  assert.equal(r.query, "퀴즈");
  assert.deepEqual(r.selected.tags, ["실내"]);
  assert.deepEqual(r.selected.ages, ["초등부", "청년부"]);
});
check("선택지에 없는 값·모르는 이름은 버림", () => {
  const r = parseSearch({ tag: ["실내", "<script>", "실내"], age: "어른", foo: "bar" });
  assert.deepEqual(r.selected, { ...emptySelected(), tags: ["실내"] });
});
check("값 순서는 화면 버튼 순서로", () => assert.deepEqual(parseSearch({ tag: ["야외", "아이스브레이킹"] }).selected.tags, ["아이스브레이킹", "야외"]));
check("검색어 길이 자름·q가 여러 개면 첫 번째", () => {
  assert.equal(parseSearch({ q: "가".repeat(500) }).query.length, QUERY_MAX);
  assert.equal(parseSearch({ q: ["풍선", "퀴즈"] }).query, "풍선");
});

console.log(failed ? `\n${failed}개 실패` : "\n모두 통과");
process.exit(failed ? 1 : 0);
