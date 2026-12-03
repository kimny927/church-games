// 수집 전용 DB 계정(collector)으로 Neon에 붙는다. 이 계정은 neon/collect*.sql의 함수 6개만 실행할 수 있다
// (표를 직접 읽거나 쓰지 못함). 쿼리 1개가 외부 호출 1번이다 (HTTP 드라이버)
import { neon } from "@neondatabase/serverless";
import { isValidSchedule, type ScheduleState } from "../../../src/lib/collect-schedule";
import { newGameId } from "../../../src/lib/game-id";
import type { CollectMeta } from "../../../src/lib/types";
import type { GameDraft } from "./draft";

export type SeenRecord = { link: string; result: string; keyword: string };

export type RunStatus = "ok" | "off" | "failed";

export class StoreError extends Error {}

export type Store = ReturnType<typeof createStore>;

export function createStore(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return {
    // 켜기/끄기·시각·주기와 마지막 성공 시각 (neon/collect-schedule.sql). 판단은 collectDue가 한다.
    // 오류는 그대로 던져서 부른 쪽이 '꺼짐'으로 처리한다. 이 Worker는 collect_enabled()를 더 이상 부르지 않는다 (예전 Worker용으로 남김)
    async schedule(): Promise<ScheduleState> {
      try {
        const [r] = await sql`select enabled, run_hour, every_days, last_ok_at from collect_schedule()`;
        const s: ScheduleState = {
          enabled: r?.enabled === true,
          runHour: Number(r?.run_hour),
          everyDays: Number(r?.every_days),
          lastOkAt: r?.last_ok_at ? new Date(r.last_ok_at as string) : null,
        };
        if (!isValidSchedule(s) || (s.lastOkAt && Number.isNaN(s.lastOkAt.getTime()))) throw new StoreError("시각·주기 값이 이상함");
        return s;
      } catch (e) {
        if (e instanceof StoreError) throw e;
        throw new StoreError(`설정 확인 실패 (${dbErrorCode(e)})`);
      }
    },

    // 이번 검색 차례를 가져가고 카운터를 올린다 (neon/collect-search-cycle.sql). 켜져 있는 걸 확인한 뒤에만 부른다
    async takeTurn(): Promise<number> {
      try {
        const rows = await sql`select collect_take_turn() as turn`;
        const turn = Number(rows[0]?.turn); // bigint는 문자열로 온다
        if (!Number.isSafeInteger(turn) || turn < 0) throw new StoreError("검색 차례 값이 이상함");
        return turn;
      } catch (e) {
        if (e instanceof StoreError) throw e;
        throw new StoreError(`검색 차례 확인 실패 (${dbErrorCode(e)})`);
      }
    },

    // 실행 결과 기록 (개수·호출 수·오류 종류만)
    async logRun(status: RunStatus, summary: Record<string, unknown> | null): Promise<void> {
      try {
        await sql`select collect_log_run(${status}, ${summary ? JSON.stringify(summary) : null}::jsonb)`;
      } catch (e) {
        throw new StoreError(`실행 기록 실패 (${dbErrorCode(e)})`);
      }
    },

    // 아직 안 본 링크만
    async unseen(links: string[]): Promise<Set<string>> {
      if (!links.length) return new Set();
      try {
        const rows = await sql`select l from collect_unseen(${links}::text[]) as l`;
        return new Set(rows.map((r) => r.l as string));
      } catch (e) {
        throw new StoreError(`DB 조회 실패 (${dbErrorCode(e)})`);
      }
    },

    // 초안 저장 + 본 글 기록 (한 번에). 넣은 게임 수를 돌려준다
    async record(drafts: GameDraft[], seen: SeenRecord[], model: string): Promise<number> {
      const rows = drafts.map((d) => ({
        id: newGameId(),
        name: d.name,
        summary: d.summary,
        link: d.link,
        source_type: d.sourceType,
        tags: d.tags,
        game_types: d.gameTypes,
        budget: d.budget,
        ages: d.ages,
        duration: d.duration,
        group_size: d.groupSize,
        supplies: d.supplies ?? null,
        thumbnail_url: d.thumbnailUrl ?? null,
        collect_meta: {
          snippet: d.candidate.snippet,
          keyword: d.candidate.keyword,
          confidence: d.confidence,
          author: d.candidate.author,
          publishedAt: d.candidate.publishedAt,
          model,
          aiSummary: d.summary, // 관리자가 summary를 고쳐도 추천 문구로 남도록
        } satisfies CollectMeta,
      }));
      try {
        const result = await sql`select collect_record(${JSON.stringify(rows)}::jsonb, ${JSON.stringify(seen)}::jsonb) as n`;
        return result[0].n as number;
      } catch (e) {
        throw new StoreError(`DB 저장 실패 (${dbErrorCode(e)})`);
      }
    },
  };
}

// 오류 메시지에는 쿼리 값이 섞일 수 있어서 Postgres 오류 코드만 남긴다
function dbErrorCode(e: unknown) {
  const code = (e as { code?: unknown }).code;
  return typeof code === "string" ? code : e instanceof Error ? e.name : "알 수 없는 오류";
}
