// 수집 전용 Worker (church-games-collect). cron이 매시 정각에 깨운다. 공개 주소는 없다 (workers_dev: false)
// cron은 Durable Object(Collector)에 '시작'만 알리고, 수집은 DO 알람에서 한다: 무료 플랜 cron은 CPU 10ms까지인데 수집은 63ms라서 (decisions 2026-12-01)
// 설정 확인(관리자 화면 /admin/collect의 켜기/끄기·시각·주기, collectDue가 run/off/wait를 정함, decisions 2026-12-03)
// → 이번 차례의 검색 하나(키워드·출처를 차례로 돎) → 코드로 거르기 → 안 본 글만
// → AI 판단·초안 → 대기로 저장 → 실행 기록.
// 사람이 심의해야 공개된다
// 로컬: npm run collect:dev 후 curl "http://localhost:8787/__scheduled?cron=0+*+*+*+*"  (workers/collect/.dev.vars 필요)
import { collectDue } from "../../../src/lib/collect-schedule";
import { BudgetExceeded, SubrequestBudget } from "./budget";
import { findCandidates } from "./candidates";
import { createAskModel, draftGames, MODEL } from "./draft";
import { pickSearch, type SearchTurn } from "./rules";
import { createStore, StoreError, type SeenRecord, type Store } from "./store";

export type Env = {
  KAKAO_REST_API_KEY: string;
  YOUTUBE_API_KEY: string;
  ANTHROPIC_API_KEY: string;
  COLLECT_DATABASE_URL: string; // 수집 전용 계정(collector)의 연결 문자열
};

// workers-types를 따로 설치하지 않으려고 쓰는 부분만 적는다
type ScheduledController = { scheduledTime: number };
type CollectorNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> };
};
export type CollectorStorage = {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  setAlarm(time: number): Promise<void>;
  sync(): Promise<void>;
};
type WorkerEnv = Env & { COLLECTOR: CollectorNamespace };

export type CollectSummary = {
  search: SearchTurn; // 이번 차례의 키워드·출처
  searched: number;
  found: number; // 코드 거르기 + 안 본 글을 지난 후보
  droppedByCode: Record<string, number>;
  aiCalls: number;
  drafts: number;
  saved: number;
  aiDropped: Record<string, number>;
  tokens: { input: number; output: number };
  subrequests: number;
  stopped?: string;
  errors: string[];
};

// 수집 한 번 (켜져 있는지는 runScheduled가 먼저 확인한다). 이번 차례의 검색 하나만 한다 (decisions 2026-11-29)
export async function runCollect(
  env: Env,
  store: Pick<Store, "takeTurn" | "unseen" | "record"> = createStore(env.COLLECT_DATABASE_URL),
): Promise<CollectSummary> {
  const budget = new SubrequestBudget();

  // 차례를 먼저 가져간다. 검색이 실패해도 다음 실행은 다음 차례다
  const search = pickSearch(await store.takeTurn());
  const found = await findCandidates(env, budget, search, { filterUnseen: (links) => store.unseen(links) });
  const ai = await draftGames(found.candidates, createAskModel(env.ANTHROPIC_API_KEY, budget), budget);

  // AI가 판단한 글만 '본 글'로 남긴다 (호출 오류는 다음 날 다시). 키워드별 성적을 보려고 키워드도 남긴다
  const seen: SeenRecord[] = [
    ...ai.drafts.map((d) => ({ link: d.link, result: "초안", keyword: d.candidate.keyword })),
    ...ai.dropped.filter((d) => !d.error).map((d) => ({ link: d.candidate.link, result: d.reason, keyword: d.candidate.keyword })),
  ];
  const saved = seen.length ? await store.record(ai.drafts, seen, MODEL) : 0;

  return {
    search,
    searched: found.searched,
    found: found.candidates.length,
    droppedByCode: countBy(found.dropped.map((d) => d.reason)),
    aiCalls: ai.calls,
    drafts: ai.drafts.length,
    saved,
    aiDropped: countBy(ai.dropped.map((d) => d.reason)),
    tokens: ai.usage,
    subrequests: budget.used,
    stopped: ai.stopped,
    errors: found.errors,
  };
}

export type ScheduledResult =
  | { status: "wait" } // 정해진 시각이 아니거나 주기가 아직 안 됨. 기록하지 않는다 (매시 기록하면 최근 60개가 금방 밀림)
  | { status: "off" }
  | { status: "ok"; summary: CollectSummary }
  | { status: "failed"; error: string };

// cron 한 번: 설정 확인 → wait면 아무것도 안 함, off면 기록만, run이면 수집 → 결과 기록.
// at은 cron 예정 시각 (DB의 now()가 아님. 알람이 몇 초 늦어도 시각 판단이 흔들리지 않게)
// 설정을 못 읽으면 꺼진 것으로 본다 (fail-closed: 검색·AI를 부르지 않음). 이때는 매시 failed가 쌓인다 (SQL 순서를 어긴 걸 알아채게)
// 기록이 실패해도 원래 결과는 그대로 돌려준다 (로그에는 남음)
export async function runScheduled(
  env: Env,
  at: Date,
  store: Pick<Store, "schedule" | "logRun"> = createStore(env.COLLECT_DATABASE_URL),
  collect: (env: Env) => Promise<CollectSummary> = runCollect, // 테스트에서 가짜로 바꾼다
): Promise<ScheduledResult> {
  let result: ScheduledResult;
  let due;
  try {
    due = collectDue(await store.schedule(), at);
  } catch (e) {
    result = { status: "failed", error: errorKind(e) };
    await store.logRun("failed", { error: result.error }).catch(() => {});
    return result;
  }
  if (due === "wait") return { status: "wait" };
  if (due === "off") {
    result = { status: "off" };
    await store.logRun("off", null).catch(() => {});
    return result;
  }
  try {
    const summary = await collect(env);
    result = { status: "ok", summary };
    await store.logRun("ok", runRecord(summary)).catch(() => {});
  } catch (e) {
    result = { status: "failed", error: errorKind(e) };
    await store.logRun("failed", { error: result.error }).catch(() => {});
  }
  return result;
}

// 관리자 화면에 보여 줄 만큼만 (요약 4KB 제한 안에서). 오류는 우리가 만든 메시지만 들어 있다
function runRecord(s: CollectSummary) {
  return {
    search: { turn: s.search.turn, source: s.search.source, keyword: s.search.keyword.slice(0, 50) },
    searched: s.searched,
    found: s.found,
    aiCalls: s.aiCalls,
    drafts: s.drafts,
    saved: s.saved,
    subrequests: s.subrequests,
    tokens: s.tokens,
    stopped: s.stopped ? s.stopped.slice(0, 100) : undefined,
    errors: s.errors.slice(0, 3).map((m) => m.slice(0, 100)),
  };
}

// 우리가 만든 오류는 메시지, 그 밖은 종류 이름만 (요청 주소·응답 본문·비밀값이 섞이지 않게)
function errorKind(e: unknown) {
  const known = e instanceof StoreError || e instanceof BudgetExceeded;
  return known ? (e as Error).message : e instanceof Error ? e.name : "알 수 없는 오류";
}

function countBy(list: string[]) {
  const out: Record<string, number> = {};
  for (const k of list) out[k] = (out[k] ?? 0) + 1;
  return out;
}

// 로그에는 개수·호출 수만 (글 제목·링크·비밀값은 남기지 않는다). 실패는 실행 기록(collect_runs)과 오류 로그로 보인다
async function collectAndLog(env: Env, at: number) {
  const r = await runScheduled(env, new Date(at));
  if (r.status === "ok") console.log(JSON.stringify({ collect: "ok", ...r.summary }));
  else if (r.status === "off" || r.status === "wait") console.log(JSON.stringify({ collect: r.status })); // wait도 남겨 매시 깨는지 Workers Logs에서 본다
  else console.error(JSON.stringify({ collect: "failed", error: r.error }));
}

const ALARM_DELAY_MS = 1000;

// 수집을 알람에서 돌리는 Durable Object. 하나만 쓴다 (이름 "collector").
// 알람과 cron은 같은 일로 두 번 올 수 있다 → 한 번 온 cron은 한 번만, 시작한 수집은 다시 하지 않는다 (최대 한 번).
// 중간에 죽으면 성공 기록이 없으니 다음 날 같은 시각에 다시 돈다: 두 번 돌아 AI 비용과 검색 차례를 쓰는 것보다 낫다.
// cloudflare:workers를 import하지 않는 일반 클래스라 npm run test:collect에서 그대로 시험한다
export class Collector {
  constructor(
    private readonly state: { storage: CollectorStorage },
    private readonly env: Env,
    private readonly run: (env: Env, at: number) => Promise<void> = collectAndLog, // 테스트에서 가짜로 바꾼다
  ) {}

  // cron이 부른다. 본문은 cron 예정 시각(ms). 같은 시각이 다시 오면 무시한다
  async fetch(request: Request): Promise<Response> {
    const at = Number(await request.text());
    if (!Number.isSafeInteger(at) || at <= 0) return new Response("bad time", { status: 400 });
    const { storage } = this.state;
    const last = await storage.get<number>("lastScheduled");
    if (last !== undefined && at <= last) return new Response("duplicate");
    await storage.put("lastScheduled", at);
    await storage.put("pending", at);
    await storage.setAlarm(Date.now() + ALARM_DELAY_MS);
    return new Response("started");
  }

  async alarm(): Promise<void> {
    const { storage } = this.state;
    const at = await storage.get<number>("pending"); // cron 예정 시각
    if (at === undefined) return; // 재시도·중복 알람
    // 수집 전에 지우고 디스크에 남는 것까지 기다린다. 수집 중에 죽어도 재시도가 다시 돌지 않게
    await storage.delete("pending");
    await storage.sync();
    await this.run(this.env, at);
  }
}

// cron이 하는 일 전부: DO에 예정 시각을 넘긴다. 실패하면 던진다 (대시보드에 cron 실패로 보이게)
export async function startCollect(scheduledTime: number, env: Pick<WorkerEnv, "COLLECTOR">): Promise<void> {
  const collector = env.COLLECTOR.get(env.COLLECTOR.idFromName("collector"));
  const res = await collector.fetch("https://collector/start", { method: "POST", body: String(scheduledTime) });
  if (!res.ok) throw new Error(`수집 시작 실패 (${res.status})`);
}

const worker = {
  async scheduled(controller: ScheduledController, env: WorkerEnv) {
    await startCollect(controller.scheduledTime, env);
  },
};

export default worker;
