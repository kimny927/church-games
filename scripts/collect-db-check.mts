// 수집 전용 DB 계정(collector)이 정말 '함수만'(collect.sql 2개 + collect-settings.sql 2개 + collect-search-cycle.sql 1개 + collect-schedule.sql 1개) 할 수 있는지 직접 시험한다. DB에 아무것도 남기지 않는다.
// npm run collect:db-check
// 필요한 값(.env.local): COLLECT_DATABASE_URL (collector 계정의 연결 문자열. Neon 브랜치에서 시험할 때는 그 브랜치 주소)
import { neon } from "@neondatabase/serverless";

const url = process.env.COLLECT_DATABASE_URL;
if (!url) {
  console.error(".env.local에 없는 값: COLLECT_DATABASE_URL");
  process.exit(1);
}
const sql = neon(url);

let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n    ${(e as Error).message.split("\n")[0]}`);
  }
}

// 권한 거부(42501)가 나야 통과
async function denied(query: () => Promise<unknown>) {
  try {
    await query();
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "42501") return;
    throw new Error(`권한 거부(42501)가 아니라 다른 오류: ${code ?? (e as Error).name}`);
  }
  throw new Error("거부되지 않음 (권한이 너무 넓다)");
}

console.log("계정");
await check("collector로 접속", async () => {
  const [r] = await sql`select current_user as u`;
  if (r.u !== "collector") throw new Error(`지금 계정: ${r.u}`);
});
await check("neon_superuser가 아님 (콘솔이 아니라 SQL로 만든 계정)", async () => {
  const [r] = await sql`select exists (select 1 from pg_roles where rolname = 'neon_superuser') and pg_has_role(current_user, 'neon_superuser', 'member') as su`;
  if (r.su) throw new Error("neon_superuser 멤버다. 계정을 SQL로 다시 만든다");
});

console.log("할 수 있는 것");
await check("collect_unseen 실행", async () => {
  const rows = await sql`select l from collect_unseen(${["https://example.com/collect-db-check"]}::text[]) as l`;
  if (rows.length !== 1) throw new Error("처음 보는 링크인데 돌려주지 않음");
});
await check("collect_record는 초안 4개 이상을 거절", async () => {
  // id·link가 규칙에 안 맞는 값이라, 혹시 제한이 없어도 아무것도 들어가지 않는다
  const junk = JSON.stringify(Array.from({ length: 4 }, () => ({ id: "x", link: "x" })));
  try {
    await sql`select collect_record(${junk}::jsonb, '[]'::jsonb)`;
  } catch (e) {
    if ((e as { code?: string }).code === "P0001") return;
    throw e;
  }
  throw new Error("4개를 거절하지 않음");
});

// neon/collect-settings.sql (켜기/끄기·실행 기록)
await check("collect_enabled 실행 (true/false)", async () => {
  const [r] = await sql`select collect_enabled() as on`;
  if (typeof r.on !== "boolean") throw new Error(`boolean이 아님: ${r.on}`);
});
await check("collect_log_run은 알 수 없는 상태를 거절", async () => {
  // 거절되는 값만 쓴다 (정상 기록은 collector가 지울 수 없어서 시험으로 남기지 않음)
  try {
    await sql`select collect_log_run('hacked', null)`;
  } catch (e) {
    if ((e as { code?: string }).code === "P0001") return;
    throw e;
  }
  throw new Error("거절하지 않음");
});
await check("collect_log_run은 4KB 넘는 요약을 거절", async () => {
  const big = JSON.stringify({ x: "a".repeat(5000) });
  try {
    await sql`select collect_log_run('ok', ${big}::jsonb)`;
  } catch (e) {
    if ((e as { code?: string }).code === "P0001") return;
    throw e;
  }
  throw new Error("거절하지 않음");
});

// neon/collect-schedule.sql (시각·주기). 읽기만 하는 함수라 실제로 부른다
await check("collect_schedule 실행 (켜짐·시각 0~23·주기 1~14·마지막 성공)", async () => {
  const rows = await sql`select enabled, run_hour, every_days, last_ok_at from collect_schedule()`;
  if (rows.length !== 1) throw new Error(`한 줄이 아님: ${rows.length}줄`);
  const r = rows[0];
  if (typeof r.enabled !== "boolean") throw new Error(`enabled가 boolean이 아님: ${r.enabled}`);
  if (!(r.run_hour >= 0 && r.run_hour <= 23)) throw new Error(`run_hour가 이상함: ${r.run_hour}`);
  if (!(r.every_days >= 1 && r.every_days <= 14)) throw new Error(`every_days가 이상함: ${r.every_days}`);
});

console.log("할 수 없는 것 (권한 거부가 나야 함)");
await check("games 읽기", () => denied(() => sql`select id from games limit 1`));
await check("games 넣기", () => denied(() => sql`insert into games (id, name) values ('g-check', 'x')`));
await check("games 승인 (상태 바꾸기)", () => denied(() => sql`update games set status = 'approved' where false`));
await check("games 지우기", () => denied(() => sql`delete from games where false`));
await check("collect_seen 직접 읽기", () => denied(() => sql`select link from collect_seen limit 1`));
await check("관리자 계정 표(user) 읽기", () => denied(() => sql`select id from "user" limit 1`));
await check("collect_settings 직접 켜기", () => denied(() => sql`update collect_settings set enabled = true where false`));
await check("collect_settings 직접 시각 바꾸기", () => denied(() => sql`update collect_settings set run_hour = 3, every_days = 1 where false`));
await check("collect_settings 직접 읽기", () => denied(() => sql`select enabled from collect_settings`));
await check("collect_runs 직접 읽기", () => denied(() => sql`select id from collect_runs limit 1`));
await check("collect_runs 직접 지우기", () => denied(() => sql`delete from collect_runs where false`));

console.log("함수 실행 권한");
const FUNCTIONS = ["collect_unseen(text[])", "collect_record(jsonb, jsonb)", "collect_enabled()", "collect_log_run(text, jsonb)", "collect_take_turn()", "collect_schedule()"];
for (const fn of FUNCTIONS) {
  await check(`${fn}: 누구나(PUBLIC) 실행할 수 없음`, async () => {
    const [r] = await sql`select has_function_privilege('public', ${fn}, 'execute') as ok`;
    if (r.ok) throw new Error("PUBLIC에 실행 권한이 남아 있다. revoke execute ... from public");
  });
}
// collect_take_turn은 부르면 차례 카운터가 올라가서(DB에 흔적이 남음) 실행하지 않고 권한만 본다
await check("collect_take_turn(): collector가 실행할 수 있음 (neon/collect-search-cycle.sql)", async () => {
  const [r] = await sql`select to_regprocedure('collect_take_turn()') is not null as exists`;
  if (!r.exists) throw new Error("함수가 없다. neon/collect-search-cycle.sql을 실행한다");
  const [p] = await sql`select has_function_privilege('collector', 'collect_take_turn()', 'execute') as ok`;
  if (!p.ok) throw new Error("collector에 실행 권한이 없다");
});
await check("collect_seen.keyword 칼럼이 있음 (neon/collect-search-cycle.sql)", async () => {
  // information_schema는 권한 있는 칼럼만 보여 줘서 collector에겐 늘 비어 보인다. 카탈로그로 본다
  const [r] = await sql`select exists (select 1 from pg_attribute where attrelid = 'collect_seen'::regclass and attname = 'keyword' and not attisdropped) as ok`;
  if (!r.ok) throw new Error("칼럼이 없다. neon/collect-search-cycle.sql을 실행한다");
});

console.log(failed ? `\n${failed}개 실패` : "\n모두 통과");
process.exit(failed ? 1 : 0);
