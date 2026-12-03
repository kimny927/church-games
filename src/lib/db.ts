import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { DailyCount } from "./collect-history";
import type { CollectSchedule } from "./collect-schedule";
import { newGameId } from "./game-id";
import type { CollectMeta, Game, GameInput, ModerationGame, ReviewStatus } from "./types";

// Neon HTTP 드라이버: 요청마다 HTTP로 쿼리해서 Cloudflare Workers처럼 연결을 오래 못 잡는 환경에 맞아요.
// DATABASE_URL 은 서버에서만 읽어요. 브라우저 코드에서 이 파일을 import 하지 마세요.
let client: NeonQueryFunction<false, false> | undefined;

function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL 이 없어요. .env.local 을 확인하세요.");
    client = neon(url);
  }
  return client;
}

// DB 칼럼(snake_case) → Game 타입(camelCase). 심의 칼럼은 사용자 화면에 필요 없어서 뺀다.
function toGame(row: Record<string, unknown>): Game {
  return {
    id: row.id as string,
    name: row.name as string,
    kind: row.kind as Game["kind"],
    summary: (row.summary as string) ?? "",
    link: (row.link as string) ?? "",
    sourceType: row.source_type as Game["sourceType"],
    tags: row.tags as string[],
    verse: (row.verse as string) ?? undefined,
    gameTypes: row.game_types as Game["gameTypes"],
    budget: row.budget as Game["budget"],
    ages: row.ages as string[],
    duration: row.duration as Game["duration"],
    groupSize: row.group_size as Game["groupSize"],
    supplies: (row.supplies as string) ?? undefined,
    thumbnailUrl: (row.thumbnail_url as string) ?? undefined,
  };
}

// 사용자 페이지용: 승인된 게임만
export async function getPublishedGames(): Promise<Game[]> {
  const rows = await sql()`select * from games where status = 'approved' order by created_at desc`;
  return rows.map(toGame);
}

export async function getPublishedGame(id: string): Promise<Game | undefined> {
  const rows = await sql()`select * from games where id = ${id} and status = 'approved'`;
  return rows[0] ? toGame(rows[0]) : undefined;
}

// ── 관리자 심의용 (requireAdmin 뒤에서만 부른다) ──

function toModerationGame(row: Record<string, unknown>): ModerationGame {
  return {
    ...toGame(row),
    status: row.status as ReviewStatus,
    autoScraped: row.auto_scraped as boolean,
    // 닉네임으로 보여 준다. 계정이 없으면(예: seed) 칼럼의 원래 값
    creator: ((row.creator_name ?? row.created_by) as string) ?? undefined,
    creatorEmail: (row.creator_email as string) ?? undefined,
    reviewer: ((row.reviewer_name ?? row.approved_by) as string) ?? undefined,
    reviewerEmail: (row.reviewer_email as string) ?? undefined,
    reviewedAt: (row.approved_at as Date) ?? undefined,
    rejectionReason: (row.rejection_reason as string) ?? undefined,
    adminNotes: (row.admin_notes as string) ?? undefined,
    createdAt: row.created_at as Date,
    // jsonb는 드라이버가 객체로 준다
    collectMeta: (row.collect_meta as CollectMeta | null) ?? undefined,
  };
}

// 대기는 먼저 들어온 것부터, 처리된 것은 최근 처리한 것부터. 한 쪽씩 (offset 페이징: 관리자 화면이라 쪽 번호가 필요하고 수가 적다)
// 정렬 끝의 id는 시각이 같은 게임끼리 순서를 고정한다 (없으면 쪽을 넘길 때 겹치거나 빠질 수 있음)
export async function getGamesByStatus(status: ReviewStatus, page: { limit: number; offset: number }): Promise<ModerationGame[]> {
  const rows = await sql()`
    select g.*, r.name as reviewer_name, r.email as reviewer_email, c.name as creator_name, c.email as creator_email
    from games g
      left join "user" r on r.id = g.approved_by
      left join "user" c on c.id = g.created_by
    where g.status = ${status}
    order by
      case when ${status} = 'pending' then g.created_at end asc,
      g.approved_at desc nulls last, g.created_at desc, g.id
    limit ${page.limit} offset ${page.offset}`;
  return rows.map(toModerationGame);
}

// 수정 화면용: 상태와 상관없이 1개
export async function getGameForAdmin(id: string): Promise<ModerationGame | undefined> {
  const rows = await sql()`
    select g.*, r.name as reviewer_name, r.email as reviewer_email, c.name as creator_name, c.email as creator_email
    from games g
      left join "user" r on r.id = g.approved_by
      left join "user" c on c.id = g.created_by
    where g.id = ${id}`;
  return rows[0] ? toModerationGame(rows[0]) : undefined;
}

export async function countGamesByStatus(): Promise<Record<ReviewStatus, number>> {
  const rows = await sql()`select status, count(*)::int as n from games group by status`;
  const counts = { pending: 0, approved: 0, rejected: 0 };
  for (const r of rows) counts[r.status as ReviewStatus] = r.n as number;
  return counts;
}

// ── 자동 수집 켜기/끄기 (neon/collect-settings.sql, requireAdmin 뒤에서만) ──

export type CollectRun = { ranAt: Date; status: "ok" | "off" | "failed"; summary: Record<string, unknown> | null };
export type CollectStatus =
  | { ready: false } // collect-settings.sql 실행 전 (사이트는 병합 즉시 배포되고 SQL은 그 뒤에 실행해서)
  | {
      ready: true;
      enabled: boolean;
      updatedBy?: string; // 닉네임 (계정이 지워졌으면 없음)
      updatedAt?: Date;
      lastCollectedAt?: Date; // 마지막으로 실제 수집한(ok) 시각
      schedule?: CollectSchedule; // 시각·주기 (collect-schedule.sql 실행 전이면 없음)
      pendingAuto: number; // 심의 대기 중인 자동 수집 게임
      runs: CollectRun[]; // 최근 7개
    };

const UNDEFINED_TABLE = "42P01";
const UNDEFINED_COLUMN = "42703";

export async function getCollectStatus(): Promise<CollectStatus> {
  try {
    const [settings, schedule, runs, counts] = await Promise.all([
      sql()`select s.enabled, s.updated_at, u.name as updated_by from collect_settings s left join "user" u on u.id = s.updated_by where s.id`,
      getCollectSchedule(),
      sql()`select ran_at, status, summary from collect_runs order by ran_at desc, id desc limit 7`,
      sql()`select
              (select max(ran_at) from collect_runs where status = 'ok') as last_ok,
              (select count(*)::int from games where status = 'pending' and auto_scraped) as pending_auto`,
    ]);
    const s = settings[0];
    return {
      ready: true,
      enabled: s?.enabled === true, // 줄이 없으면 꺼짐 (collect_enabled()와 같게)
      updatedBy: (s?.updated_by as string) ?? undefined,
      updatedAt: (s?.updated_at as Date) ?? undefined,
      lastCollectedAt: (counts[0].last_ok as Date) ?? undefined,
      schedule,
      pendingAuto: counts[0].pending_auto as number,
      runs: runs.map((r) => ({ ranAt: r.ran_at as Date, status: r.status as CollectRun["status"], summary: (r.summary as Record<string, unknown>) ?? null })),
    };
  } catch (e) {
    if ((e as { code?: string }).code === UNDEFINED_TABLE) return { ready: false };
    throw e;
  }
}

// ── 수집 기록 (/admin/history, requireAdmin 뒤에서만) ──
// 수동(관리자 등록, auto_scraped false)·자동 수집 게임을 등록 시각(created_at)으로 센다. 영구 삭제한 게임은 빠진다

// KST 날짜별 수동·자동 개수. 게임이 없는 날은 행이 없다 (빈 날 채우기는 collect-history.ts의 toBuckets)
export async function getDailyCollectCounts(start: Date, end: Date): Promise<DailyCount[]> {
  const rows = await sql()`
    select to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') as day,
           count(*) filter (where not auto_scraped)::int as manual,
           count(*) filter (where auto_scraped)::int as auto
    from games
    where created_at >= ${start} and created_at < ${end}
    group by 1`;
  return rows.map((r) => ({ day: r.day as string, manual: r.manual as number, auto: r.auto as number }));
}

export type CollectedGame = {
  id: string;
  name: string;
  link: string;
  sourceType?: string;
  status: ReviewStatus;
  autoScraped: boolean;
  createdAt: Date;
  by?: string; // 수동: 등록한 관리자 닉네임 / 자동: 원본 작성자
  keyword?: string; // 자동: 찾은 검색어
};

// 범위 안의 게임, 최근 등록부터 한 쪽씩. 정렬 끝의 id는 같은 시각끼리 순서를 고정한다
export async function getCollectedGames(start: Date, end: Date, page: { limit: number; offset: number }) {
  const [rows, [{ n }]] = await Promise.all([
    sql()`
      select g.id, g.name, g.link, g.source_type, g.status, g.auto_scraped, g.created_at,
             c.name as creator_name, g.collect_meta->>'author' as author, g.collect_meta->>'keyword' as keyword
      from games g left join "user" c on c.id = g.created_by
      where g.created_at >= ${start} and g.created_at < ${end}
      order by g.created_at desc, g.id
      limit ${page.limit} offset ${page.offset}`,
    sql()`select count(*)::int as n from games where created_at >= ${start} and created_at < ${end}`,
  ]);
  const games: CollectedGame[] = rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    link: (r.link as string) ?? "",
    sourceType: (r.source_type as string) ?? undefined,
    status: r.status as ReviewStatus,
    autoScraped: r.auto_scraped === true,
    createdAt: r.created_at as Date,
    by: ((r.auto_scraped ? r.author : r.creator_name) as string) ?? undefined,
    keyword: (r.keyword as string) ?? undefined,
  }));
  return { games, total: n as number };
}

// 시각·주기는 따로 읽는다: collect-schedule.sql 실행 전(칼럼 없음)에도 켜기/끄기 화면은 그대로 보이게
async function getCollectSchedule(): Promise<CollectSchedule | undefined> {
  try {
    const [r] = await sql()`select run_hour, every_days from collect_settings where id`;
    return r ? { runHour: r.run_hour as number, everyDays: r.every_days as number } : undefined;
  } catch (e) {
    if ((e as { code?: string }).code === UNDEFINED_COLUMN) return undefined;
    throw e;
  }
}

// 시각·주기 저장. 값 검사는 actions.ts와 DB 제약조건이 한다. 바뀐 줄이 없으면 false (SQL 실행 전)
export async function setCollectSchedule(schedule: CollectSchedule, userId: string): Promise<boolean> {
  const rows = await sql()`
    update collect_settings set run_hour = ${schedule.runHour}, every_days = ${schedule.everyDays}, updated_by = ${userId}, updated_at = now()
    where id returning id`;
  return rows.length > 0;
}

// 켤지 끌지를 값으로 받는다 (두 번 눌러도 결과가 같게). 바뀐 줄이 없으면 false (SQL 실행 전)
export async function setCollectEnabled(enabled: boolean, userId: string): Promise<boolean> {
  const rows = await sql()`
    update collect_settings set enabled = ${enabled}, updated_by = ${userId}, updated_at = now()
    where id returning id`;
  return rows.length > 0;
}

// 심의 결과 기록. 화면을 본 시점의 상태(from)일 때만 바꿔서, 다른 관리자가 먼저 처리했으면 false
// approved_by 는 거절할 때도 '심의한 사람'. 승인하면 거절 사유는 비운다 (지금 상태의 사유만 남김)
export async function reviewGame(args: {
  id: string;
  from: ReviewStatus;
  to: Exclude<ReviewStatus, "pending">;
  reviewerId: string;
  reason?: string;
}): Promise<boolean> {
  const { id, from, to, reviewerId, reason } = args;
  const rows = await sql()`
    update games
    set status = ${to}, approved_by = ${reviewerId}, approved_at = now(),
        rejection_reason = ${to === "rejected" ? (reason ?? null) : null}
    where id = ${id} and status = ${from}
    returning id`;
  return rows.length > 0;
}

// 승인된 게임을 대기로 되돌린다('다시 심의하기'). 승인 기록(approved_by·approved_at)은 비우고, 사유는 칼럼 대신 메모 끝에 한 줄 덧붙인다
// (decisions 2026-11-28). 상태 확인·메모 덧붙이기·길이 확인을 한 문장에서 해서 그 사이 다른 관리자의 처리나 메모가 끼지 않는다
export async function revertToPending(args: { id: string; noteLine: string; maxNotes: number }): Promise<"ok" | "changed" | "too_long"> {
  const { id, noteLine, maxNotes } = args;
  const rows = await sql()`
    update games
    set status = 'pending', approved_by = null, approved_at = null, rejection_reason = null,
        admin_notes = case when coalesce(admin_notes, '') = '' then ${noteLine}::text else admin_notes || E'\n' || ${noteLine}::text end
    where id = ${id} and status = 'approved'
      and char_length(coalesce(admin_notes, '')) + 1 + char_length(${noteLine}::text) <= ${maxNotes}::int
    returning id`;
  if (rows.length > 0) return "ok";
  // 바뀌지 않은 이유를 구분한다: 이미 승인 상태가 아니면 다른 관리자가 먼저 처리한 것, 아니면 메모가 꽉 찬 것
  const [row] = await sql()`select status from games where id = ${id}`;
  return row?.status === "approved" ? "too_long" : "changed";
}

// 거절된 게임 영구 삭제 (owner·admin, actions.ts에서 확인). 거절 상태일 때만 지워서, 그 사이 다시 승인된 게임은 남는다.
// collect_seen은 링크로만 이어져 있어 그대로 남는다 → 자동 수집이 같은 글을 다시 가져오지 않음
export async function deleteRejectedGame(id: string): Promise<boolean> {
  const rows = await sql()`delete from games where id = ${id} and status = 'rejected' returning id`;
  return rows.length > 0;
}

// 승인 전 '원본 확인'이 필요한지 판단할 때. 폼 값이 아니라 DB를 믿는다
export async function isAutoScraped(id: string): Promise<boolean> {
  const rows = await sql()`select auto_scraped from games where id = ${id}`;
  return rows[0]?.auto_scraped === true;
}

export async function updateAdminNotes(id: string, notes: string | null): Promise<boolean> {
  const rows = await sql()`update games set admin_notes = ${notes} where id = ${id} returning id`;
  return rows.length > 0;
}

// ── 관리자 등록·수정 ──

// 새 게임은 대기(pending, DB 기본값)로 시작해 심의 화면에서 승인해야 공개된다
export async function createGame(input: GameInput, createdBy: string): Promise<{ id: string; status: ReviewStatus }> {
  const g = input;
  // id는 기본 키라 겹치면 DB가 거부한다(23505). 그때는 새 id로 다시 시도해서 같은 주소가 두 개 생기지 않는다
  // (32^6 ≈ 10억 가지라 겹치는 일 자체가 드물다)
  for (let attempt = 0; ; attempt++) {
    const id = newGameId();
    try {
      await sql()`
        insert into games (id, name, summary, link, source_type, tags, verse, game_types, budget, ages, duration, group_size, supplies, thumbnail_url, created_by)
        values (${id}, ${g.name}, ${g.summary}, ${g.link}, ${g.sourceType}, ${g.tags}, ${g.verse ?? null}, ${g.gameTypes},
                ${g.budget}, ${g.ages}, ${g.duration}, ${g.groupSize}, ${g.supplies ?? null}, ${g.thumbnailUrl ?? null}, ${createdBy})`;
      return { id, status: "pending" };
    } catch (e) {
      const uniqueViolation = (e as { code?: string }).code === "23505";
      if (!uniqueViolation || attempt >= 2) throw e;
    }
  }
}

// 내용만 고친다. 상태·심의 기록은 그대로 (승인된 게임은 바로 반영). 고친 시각은 updated_at 트리거가 남긴다
export async function updateGame(id: string, input: GameInput): Promise<ReviewStatus | undefined> {
  const g = input;
  const rows = await sql()`
    update games
    set name = ${g.name}, summary = ${g.summary}, link = ${g.link}, source_type = ${g.sourceType}, tags = ${g.tags},
        verse = ${g.verse ?? null}, game_types = ${g.gameTypes}, budget = ${g.budget}, ages = ${g.ages},
        duration = ${g.duration}, group_size = ${g.groupSize}, supplies = ${g.supplies ?? null},
        thumbnail_url = ${g.thumbnailUrl ?? null}
    where id = ${id}
    returning status`;
  return rows[0]?.status as ReviewStatus | undefined;
}

// ── 관리자 닉네임 (Better Auth의 user.name) ──

// 대소문자·앞뒤 공백을 무시하고 겹치는지 본다. 내 닉네임을 그대로 저장할 때는 exceptUserId로 나를 뺀다
export async function isNicknameTaken(name: string, exceptUserId?: string): Promise<boolean> {
  const rows = await sql()`
    select 1 from "user"
    where lower(trim(name)) = lower(${name}) and id <> ${exceptUserId ?? ""}
    limit 1`;
  return rows.length > 0;
}
