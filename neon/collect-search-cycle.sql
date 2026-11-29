-- 자동 수집: 실행 한 번에 검색 하나씩, 키워드·출처를 차례로 돌린다 (2026-11-29, docs/decisions.md).
-- neon/collect.sql, neon/collect-settings.sql을 먼저 실행한 DB에서, 소유자 계정으로 Neon 콘솔 SQL Editor에 실행한다.
-- 여러 번 실행해도 된다 (if not exists / create or replace).
-- 순서: 이 SQL → npm run collect:db-check → npm run collect:deploy. 거꾸로 하면 새 Worker가 collect_take_turn을 못 찾아 'failed'가 된다.
-- 예전 Worker도 그대로 돈다 (collect_record에 키워드를 안 보내면 null로 들어간다)

-- ── 1. 칼럼 ──
-- 몇 번째 차례인지. 차례 → (키워드, 출처)는 Worker 코드(rules.ts의 pickSearch)가 정한다: 0 = 키워드A·블로그, 1 = 키워드A·유튜브, 2 = 키워드B·블로그 …
-- 날짜가 아니라 카운터라서, 꺼진 날은 차례가 넘어가지 않는다
alter table collect_settings add column if not exists search_turn bigint not null default 0;

-- 어떤 키워드로 찾은 글인지. 키워드별 성적(초안이 된 비율)을 보려고 남긴다. 예전 기록은 null
alter table collect_seen add column if not exists keyword text;

-- ── 2. 수집 Worker가 부르는 함수 (collect.sql과 같은 방식: security definer, search_path 고정) ──

-- 이번 차례를 가져가고 카운터를 1 올린다 (읽기와 올리기가 쿼리 하나라 두 번 겹쳐 깨어나도 같은 차례를 두 번 쓰지 않는다).
-- 켜져 있는 걸 확인한 뒤 수집을 시작할 때만 부른다. 검색이 실패해도 차례는 넘어간다
create or replace function collect_take_turn() returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  turn bigint;
begin
  update collect_settings set search_turn = search_turn + 1 where id returning search_turn - 1 into turn;
  if turn is null then
    raise exception 'collect_take_turn: 설정 줄이 없음';
  end if;
  return turn;
end $$;

-- collect.sql의 collect_record와 같고, 본 글 기록에 keyword만 더 넣는다
create or replace function collect_record(drafts jsonb, seen jsonb) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  inserted int;
begin
  -- 수집은 하루 최대 3개. 키가 새서 누가 대기열을 채우려 해도 한 번에 많이 넣지 못하게
  if jsonb_array_length(drafts) > 3 then
    raise exception 'collect_record: 초안은 한 번에 3개까지';
  end if;

  insert into games (id, name, summary, link, source_type, tags, game_types, budget, ages, duration, group_size,
                     supplies, thumbnail_url, collect_meta, status, auto_scraped)
  select d.id, left(d.name, 100), left(d.summary, 300), d.link, d.source_type,
         coalesce(d.tags, '{}'), coalesce(d.game_types, '{}'), d.budget, coalesce(d.ages, '{}'), d.duration, d.group_size,
         left(d.supplies, 200), d.thumbnail_url, d.collect_meta,
         'pending', true                -- 함수가 고정한다. 자동 수집 게임은 자동 승인하지 않는다 (2026-11-25)
  from jsonb_to_recordset(drafts) as d(
    id text, name text, summary text, link text, source_type text, tags text[], game_types text[], budget text,
    ages text[], duration text, group_size text, supplies text, thumbnail_url text, collect_meta jsonb)
  where d.id like 'g-%' and d.link like 'https://%'
    and not exists (select 1 from games g where g.link = d.link);
  get diagnostics inserted = row_count;

  insert into collect_seen (link, result, keyword)
  select s.link, left(s.result, 100), left(s.keyword, 100) from jsonb_to_recordset(seen) as s(link text, result text, keyword text)
  where s.link like 'https://%'
  on conflict (link) do nothing;

  return inserted;
end $$;

-- ── 3. 권한: collector는 함수만 ──
-- create or replace는 기존 권한을 유지하지만, 처음 실행하는 DB를 위해 다시 적는다
revoke execute on function collect_take_turn() from public;
revoke execute on function collect_record(jsonb, jsonb) from public;
grant execute on function collect_take_turn() to collector;
grant execute on function collect_record(jsonb, jsonb) to collector;

-- 확인: npm run collect:db-check
-- 키워드별 성적: select keyword, result, count(*) from collect_seen where keyword is not null group by 1, 2 order by 1, 3 desc;
