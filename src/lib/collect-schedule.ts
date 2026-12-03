// 자동 수집 시각·주기 판단 (순수 함수). 사이트(/admin/collect의 '다음 실행 예정')와 수집 Worker가 같이 쓴다 (game-id.ts와 같은 방식).
// Worker는 매시 정각에 깨어나고, 여기서 run/off/wait를 정한다. 규칙을 한 곳에 두어 화면과 실제 동작이 어긋나지 않게 한다
// KST는 서머타임이 없어 UTC+9 고정이다

export const EVERY_DAYS_MIN = 1;
export const EVERY_DAYS_MAX = 14;
export const DEFAULT_SCHEDULE: CollectSchedule = { runHour: 6, everyDays: 7 };

// 실행 1번의 상한. workers/collect/src/draft.ts의 MAX_AI_CALLS·TARGET_DRAFTS와 같아야 한다 (test:collect가 확인)
export const AI_CALLS_PER_RUN = 10;
export const GAMES_PER_RUN = 3;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const KST_OFFSET = 9 * HOUR;

export type CollectSchedule = { runHour: number; everyDays: number };
export type ScheduleState = CollectSchedule & {
  enabled: boolean;
  lastOkAt: Date | null; // 마지막 성공(ok) 실행. 실패·꺼짐은 세지 않는다
};
export type CollectDue = "run" | "off" | "wait";

export function isValidSchedule(s: CollectSchedule) {
  return (
    Number.isInteger(s.runHour) && s.runHour >= 0 && s.runHour <= 23 &&
    Number.isInteger(s.everyDays) && s.everyDays >= EVERY_DAYS_MIN && s.everyDays <= EVERY_DAYS_MAX
  );
}

export function kstHour(t: Date) {
  return new Date(t.getTime() + KST_OFFSET).getUTCHours();
}

// KST 날짜 번호 (1970-01-01 KST = 0)
function kstDay(t: Date) {
  return Math.floor((t.getTime() + KST_OFFSET) / DAY);
}

// a에서 b까지 지난 KST 날짜 수. 시간이 아니라 날짜로 센다: 실제 간격이 23시간 59분이어도 하루로 (시간으로 세면 하루를 건너뛴다)
export function kstDayDiff(a: Date, b: Date) {
  return kstDay(b) - kstDay(a);
}

// at: cron 예정 시각 (DB의 now()가 아님. 알람이 몇 초 늦어도 시각이 흔들리지 않게)
// 1) 정해진 시각이 아니면 wait (기록하지 않음) 2) 꺼져 있으면 off (정해진 시각에만 기록)
// 3) 마지막 성공 이후 날짜 수가 주기보다 적으면 wait 4) 그 밖에는 run
export function collectDue(s: ScheduleState, at: Date): CollectDue {
  if (kstHour(at) !== s.runHour) return "wait";
  if (!s.enabled) return "off";
  if (s.lastOkAt && kstDayDiff(s.lastOkAt, at) < s.everyDays) return "wait";
  return "run";
}

// 화면의 '다음 실행 예정'. 꺼져 있으면 없음. 실패하면 성공 기록이 없으므로 실제로는 다음 날 다시 돈다
export function nextRunAt(s: ScheduleState, now: Date): Date | undefined {
  if (!s.enabled) return undefined;
  const runAt = (day: number) => day * DAY + s.runHour * HOUR - KST_OFFSET;
  let day = kstDay(now);
  if (runAt(day) < now.getTime()) day++; // 오늘 시각이 지났으면 내일부터
  if (s.lastOkAt) day = Math.max(day, kstDay(s.lastOkAt) + s.everyDays);
  return new Date(runAt(day));
}

// 화면 문구: "매일 06:00", "7일마다 06:00"
export function scheduleLabel(s: CollectSchedule) {
  const hour = `${String(s.runHour).padStart(2, "0")}:00`;
  return s.everyDays === 1 ? `매일 ${hour}` : `${s.everyDays}일마다 ${hour}`;
}

// 비용 경고 문구용. 한 달(30일) 최대치
export function estimateMonthly(everyDays: number) {
  const runs = Math.ceil(30 / everyDays);
  return { runs, aiCalls: runs * AI_CALLS_PER_RUN, games: runs * GAMES_PER_RUN };
}
