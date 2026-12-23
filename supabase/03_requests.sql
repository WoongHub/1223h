-- 상황 요청에 코인을 거는 기능. SQL Editor에 전체를 붙여넣고 Run (여러 번 실행해도 괜찮다)

create table if not exists public.place_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  place_id text not null,
  cost integer not null check (cost >= 0),
  state text not null default 'open' check (state in ('open', 'answered', 'expired', 'cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
-- 한 사람은 한 장소에 답을 기다리는 요청을 하나만 가질 수 있다.
create unique index if not exists place_requests_open_idx on public.place_requests (user_id, place_id) where state = 'open';
create index if not exists place_requests_place_idx on public.place_requests (place_id) where state = 'open';
-- 첫 로그인 선물은 한 사람에 한 번
create unique index if not exists coin_entries_welcome_idx on public.coin_entries (user_id) where status = 'welcome';

alter table public.place_requests enable row level security;
grant select, insert, update, delete on public.place_requests to service_role;

-- 시간 안에 답이 없던 요청의 코인을 돌려준다.
create or replace function public.settle_requests() returns void
language sql
set search_path = ''
as $$
  with done as (
    update public.place_requests set state = 'expired'
    where state = 'open' and expires_at <= now()
    returning user_id, place_id, cost
  )
  insert into public.coin_entries (user_id, place_id, status, amount)
  select user_id, place_id, 'refund', cost from done;
$$;

-- 첫 로그인 선물을 주고 밀린 환불을 처리한다.
create or replace function public.open_account(p_user_id text, p_welcome integer) returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.settle_requests();
  insert into public.coin_entries (user_id, place_id, status, amount)
  values (p_user_id, '', 'welcome', p_welcome)
  on conflict (user_id) where status = 'welcome' do nothing;
end;
$$;

-- 코인을 내고 상황을 요청한다. 코인이 모자라면 false
create or replace function public.create_request(p_user_id text, p_place_id text, p_cost integer, p_minutes integer) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('u:' || p_user_id, 0));
  perform public.settle_requests();
  if exists (
    select 1 from public.place_requests
    where user_id = p_user_id and place_id = p_place_id and state = 'open'
  ) then
    return true;
  end if;
  if (select coalesce(sum(amount), 0) from public.coin_entries where user_id = p_user_id) < p_cost then
    return false;
  end if;
  insert into public.place_requests (user_id, place_id, cost, expires_at)
  values (p_user_id, p_place_id, p_cost, now() + make_interval(mins => p_minutes));
  insert into public.coin_entries (user_id, place_id, status, amount)
  values (p_user_id, p_place_id, 'request', -p_cost);
  return true;
end;
$$;

-- 요청을 취소하고 코인을 돌려받는다. 이미 답이 온 요청은 그대로 둔다.
create or replace function public.cancel_request(p_user_id text, p_place_id text) returns void
language sql
set search_path = ''
as $$
  with done as (
    update public.place_requests set state = 'cancelled'
    where user_id = p_user_id and place_id = p_place_id and state = 'open'
    returning user_id, place_id, cost
  )
  insert into public.coin_entries (user_id, place_id, status, amount)
  select user_id, place_id, 'refund', cost from done;
$$;

-- 제보가 올라온 장소의 요청을 끝내고, 답한 회원에게 보상을 준다. 본인이 한 요청은 남겨 둔다.
create or replace function public.answer_requests(p_place_id text, p_user_id text, p_reward integer) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_requesters text[];
  v_bonus integer := 0;
begin
  with done as (
    update public.place_requests set state = 'answered'
    where place_id = p_place_id and state = 'open' and expires_at > now()
      and user_id is distinct from p_user_id
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into v_requesters from done;
  if p_user_id is not null and cardinality(v_requesters) > 0 then
    insert into public.coin_entries (user_id, place_id, status, amount)
    values (p_user_id, p_place_id, 'answer', p_reward);
    v_bonus := p_reward;
  end if;
  return jsonb_build_object('requesters', to_jsonb(v_requesters), 'bonus', v_bonus);
end;
$$;

-- 답을 기다리는 요청 수(장소별)와 내가 요청한 장소
create or replace function public.request_board(p_user_id text) returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  perform public.settle_requests();
  return jsonb_build_object(
    'counts', (select coalesce(jsonb_object_agg(place_id, n), '{}'::jsonb) from (
      select place_id, count(*) as n from public.place_requests where state = 'open' group by place_id) c),
    'mine', (select coalesce(jsonb_agg(place_id), '[]'::jsonb) from public.place_requests
      where state = 'open' and user_id = p_user_id));
end;
$$;

-- schema.sql의 add_report와 같고, 30분 제한을 셀 때 제보로 받은 코인만 본다.
create or replace function public.add_report(
  p_place_id text,
  p_status text,
  p_expires_at timestamptz,
  p_user_id text,
  p_guest_id text,
  p_day_start timestamptz,
  p_guest_limit integer,
  p_coins integer,
  p_cooldown_minutes integer
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_earned integer := 0;
  v_balance bigint;
begin
  if (p_user_id is null) = (p_guest_id is null) then
    raise exception 'user_id 와 guest_id 중 하나만 필요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce('u:' || p_user_id, 'g:' || p_guest_id), 0));

  if p_guest_id is not null and (
    select count(*) from public.reports
    where guest_id = p_guest_id and created_at >= p_day_start
  ) >= p_guest_limit then
    return jsonb_build_object('limited', true);
  end if;

  insert into public.reports (place_id, status, user_id, guest_id, expires_at)
  values (p_place_id, p_status, p_user_id, p_guest_id, p_expires_at);

  if p_user_id is null then
    return jsonb_build_object('limited', false, 'coins', null);
  end if;

  if not exists (
    select 1 from public.coin_entries
    where user_id = p_user_id and place_id = p_place_id and amount > 0
      and status not in ('welcome', 'request', 'answer', 'refund')
      and created_at > now() - make_interval(mins => p_cooldown_minutes)
  ) then
    insert into public.coin_entries (user_id, place_id, status, amount)
    values (p_user_id, p_place_id, p_status, p_coins);
    v_earned := p_coins;
  end if;

  select coalesce(sum(amount), 0) into v_balance from public.coin_entries where user_id = p_user_id;
  return jsonb_build_object('limited', false, 'coins', jsonb_build_object('earned', v_earned, 'balance', v_balance));
end;
$$;

-- 우리 서버만 부를 수 있다.
revoke execute on function public.settle_requests, public.open_account, public.create_request,
  public.cancel_request, public.answer_requests, public.request_board, public.add_report from public, anon, authenticated;
grant execute on function public.settle_requests, public.open_account, public.create_request,
  public.cancel_request, public.answer_requests, public.request_board, public.add_report to service_role;
