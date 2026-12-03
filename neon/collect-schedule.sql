-- 자동 수집 시각·주기 설정 (PR ④-2, docs/decisions.md 2026-12-03).
-- neon/collect-settings.sql, neon/collect-search-cycle.sql을 먼저 실행한 DB에서, 소유자 계정으로 Neon 콘솔 SQL Editor에 실행한다.
-- 여러 번 실행해도 된다 (if not exists / create or replace).
-- 순서: 이 SQL → npm run collect:db-check → (PR 병합) → npm run collect:deploy. 거꾸로 하면 새 Worker가 collect_schedule을 못 찾아 매시 'failed'가 쌓인다.
-- 칼럼 추가와 기본값뿐이라 예전 Worker(매일 06:00, collect_enabled만 봄)는 그대로 돈다.
-- Worker는 매시 깨어나 이 설정을 읽고, 돌지 말지는 TS 함수(src/lib/collect-schedule.ts의 collectDue)가 정한다

-- ── 1. 칼럼 ──
-- 몇 시(KST)에 돌지, 며칠마다 돌지. 기본은 06시·7일마다 (나연 결정)
alter table collect_settings add column if not exists run_hour smallint not null default 6;
alter table collect_settings add column if not exists every_days smallint not null default 7;
-- 화면(actions.ts)에서도 확인하지만, DB가 마지막으로 막는다
alter table collect_settings drop constraint if exists collect_settings_run_hour_check;
alter table collect_settings add constraint collect_settings_run_hour_check check (run_hour between 0 and 23);
alter table collect_settings drop constraint if exists collect_settings_every_days_check;
alter table collect_settings add constraint collect_settings_every_days_check check (every_days between 1 and 14);

-- ── 2. 수집 Worker가 부르는 함수 (collect.sql과 같은 방식: security definer, search_path 고정) ──

-- 설정과 마지막 성공 시각을 한 번에 읽는다 (판단은 하지 않음). 설정 줄이 없으면 꺼짐·기본값
create or replace function collect_schedule()
returns table (enabled boolean, run_hour smallint, every_days smallint, last_ok_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(s.enabled, false), coalesce(s.run_hour, 6::smallint), coalesce(s.every_days, 7::smallint),
         (select max(r.ran_at) from collect_runs r where r.status = 'ok')
  from (select 1) one left join collect_settings s on s.id
$$;

-- ── 3. 권한: collector는 함수만 ──
revoke execute on function collect_schedule() from public;
grant execute on function collect_schedule() to collector;

-- 확인: npm run collect:db-check
-- 지금 설정: select enabled, run_hour, every_days from collect_settings;
