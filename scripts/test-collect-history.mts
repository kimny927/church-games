// 관리자 수집 기록(src/lib/collect-history.ts)의 날짜 범위·막대·눈금 테스트. 키·DB 없이 돈다.
// npm run test:history
import assert from "node:assert/strict";
import { kstDate, kstStart, niceTicks, parseRange, toBuckets } from "../src/lib/collect-history";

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

// 2026-12-02 10:00 KST
const now = new Date("2026-12-02T01:00:00Z");

console.log("KST 날짜");
check("UTC 14:59는 그날, 15:00은 다음 날", () => {
  assert.equal(kstDate(new Date("2026-12-01T14:59:59Z")), "2026-12-01");
  assert.equal(kstDate(new Date("2026-12-01T15:00:00Z")), "2026-12-02");
});
check("그날 KST 0시 = 전날 UTC 15시", () => assert.equal(kstStart("2026-12-02").toISOString(), "2026-12-01T15:00:00.000Z"));

console.log("범위");
check("기본: 오늘 포함 30일", () => assert.deepEqual(parseRange({}, now), { from: "2026-11-03", to: "2026-12-02" }));
check("주소 값 그대로", () => assert.deepEqual(parseRange({ from: "2026-10-01", to: "2026-10-31" }, now), { from: "2026-10-01", to: "2026-10-31" }));
check("거꾸로 넣으면 바꿈", () => assert.deepEqual(parseRange({ from: "2026-10-31", to: "2026-10-01" }, now), { from: "2026-10-01", to: "2026-10-31" }));
check("이상한 값·없는 날짜는 기본값", () => {
  assert.deepEqual(parseRange({ from: "2026-02-30", to: "abc" }, now), { from: "2026-11-03", to: "2026-12-02" });
  assert.deepEqual(parseRange({ from: ["2026-10-01"], to: "2026-13-01" }, now), { from: "2026-11-03", to: "2026-12-02" });
});
check("시작만 있으면 끝은 오늘", () => assert.deepEqual(parseRange({ from: "2026-11-20" }, now), { from: "2026-11-20", to: "2026-12-02" }));
check("1년(366일)보다 길면 끝 기준으로 자름", () =>
  assert.deepEqual(parseRange({ from: "2020-01-01", to: "2026-12-02" }, now), { from: "2025-12-02", to: "2026-12-02" }));

console.log("막대");
check("빈 날도 0으로 채우고 날짜순", () => {
  const { unit, buckets } = toBuckets({ from: "2026-11-30", to: "2026-12-02" }, [{ day: "2026-12-01", manual: 1, auto: 3 }]);
  assert.equal(unit, "day");
  assert.deepEqual(buckets.map((b) => [b.from, b.manual, b.auto]), [["2026-11-30", 0, 0], ["2026-12-01", 1, 3], ["2026-12-02", 0, 0]]);
});
check("월말·연말을 넘어도 날짜가 이어짐", () => {
  const { buckets } = toBuckets({ from: "2026-12-30", to: "2027-01-02" }, []);
  assert.deepEqual(buckets.map((b) => b.from), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});
check("92일 넘으면 7일씩 묶고, 합계는 그대로", () => {
  const counts = [{ day: "2026-01-01", manual: 2, auto: 0 }, { day: "2026-01-07", manual: 0, auto: 5 }, { day: "2026-01-08", manual: 1, auto: 1 }];
  const { unit, buckets } = toBuckets({ from: "2026-01-01", to: "2026-04-30" }, counts);
  assert.equal(unit, "week");
  assert.deepEqual([buckets[0].manual, buckets[0].auto, buckets[0].to], [2, 5, "2026-01-07"]);
  assert.deepEqual([buckets[1].manual, buckets[1].auto], [1, 1]);
  assert.equal(buckets.at(-1)!.to, "2026-04-30"); // 마지막 막대는 짧을 수 있음
});
check("92일까지는 하루씩", () => assert.equal(toBuckets({ from: "2026-01-01", to: "2026-04-02" }, []).unit, "day"));

console.log("y축 눈금");
check("0개면 0~1", () => assert.deepEqual(niceTicks(0), [0, 1]));
check("3개면 1씩", () => assert.deepEqual(niceTicks(3), [0, 1, 2, 3]));
check("7개면 2씩, 맨 위가 7 이상", () => assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8]));
check("23개면 10씩", () => assert.deepEqual(niceTicks(23), [0, 10, 20, 30]));

console.log(failed ? `\n${failed}개 실패` : "\n모두 통과");
process.exit(failed ? 1 : 0);
