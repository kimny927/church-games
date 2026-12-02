// 관리자 '수집 기록'(/admin/history): 날짜 범위 읽기와 그래프 막대 만들기. DB·React 없이 돈다 (npm run test:history)
// 날짜는 모두 KST(서머타임 없음, +9시간 고정)의 'YYYY-MM-DD' 문자열로 다룬다

const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DAYS = 30; // 오늘 포함 30일 (한 달 전 ~ 오늘)
export const MAX_DAYS = 366; // 너무 긴 범위는 막는다 (막대·쿼리가 커지지 않게)
export const WEEKLY_AFTER_DAYS = 92; // 이보다 길면 주 단위로 묶는다 (휴대폰에서 막대가 너무 가늘어서)

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// 어느 시각의 KST 날짜
export function kstDate(t: Date): string {
  return new Date(t.getTime() + KST_MS).toISOString().slice(0, 10);
}

// 날짜 문자열 → 그날 KST 0시의 실제 시각 (DB 조회 경계)
export function kstStart(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - KST_MS);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

// 실제로 있는 날짜인지 (2026-02-30 같은 값은 버림)
function validDay(v: unknown): v is string {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(v); // 13월은 Invalid Date, 2월 30일은 3월 2일이 됨
}

export type DateRange = { from: string; to: string }; // 둘 다 포함

// 주소의 ?from=&to= → 범위. 주소는 누구나 고칠 수 있으므로 이상하면 기본값(최근 30일)으로
// 거꾸로 넣으면 바꿔 주고, 너무 길면 to 기준으로 자른다
export function parseRange(raw: { from?: unknown; to?: unknown }, now: Date): DateRange {
  const today = kstDate(now);
  let to = validDay(raw.to) ? raw.to : today;
  let from = validDay(raw.from) ? raw.from : addDays(to, -(DEFAULT_DAYS - 1));
  if (from > to) [from, to] = [to, from];
  if (daysBetween(from, to) + 1 > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
  return { from, to };
}

export type DailyCount = { day: string; manual: number; auto: number };
export type Bucket = { from: string; to: string; manual: number; auto: number }; // 막대 하나 (하루 또는 한 주)

// 날짜별 개수(빈 날은 DB에 없음) → 범위 안의 모든 날(또는 주)을 0까지 채운 막대 목록
// 주 단위는 범위 시작일부터 7일씩 끊는다 (마지막 막대는 7일보다 짧을 수 있음)
export function toBuckets(range: DateRange, counts: DailyCount[]): { unit: "day" | "week"; buckets: Bucket[] } {
  const byDay = new Map(counts.map((c) => [c.day, c]));
  const total = daysBetween(range.from, range.to) + 1;
  const step = total > WEEKLY_AFTER_DAYS ? 7 : 1;
  const buckets: Bucket[] = [];
  for (let i = 0; i < total; i += step) {
    const from = addDays(range.from, i);
    const to = addDays(range.from, Math.min(i + step, total) - 1);
    let manual = 0;
    let auto = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      manual += byDay.get(d)?.manual ?? 0;
      auto += byDay.get(d)?.auto ?? 0;
    }
    buckets.push({ from, to, manual, auto });
  }
  return { unit: step === 7 ? "week" : "day", buckets };
}

// y축 눈금: 0부터 1·2·5 단위로 4칸 안팎, 맨 위가 최댓값 이상. 개수라서 정수만
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

// '12/2' 처럼 짧게 (그래프 축·툴팁)
export function shortDay(day: string) {
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
}
