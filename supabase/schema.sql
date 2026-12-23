-- Supabase 대시보드의 SQL Editor에 전체를 붙여넣고 Run

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id text not null,
  status text not null check (status in ('unavailable', 'sold_out', 'crowd_low', 'crowd_mid', 'crowd_high')),
  user_id text,
  guest_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index reports_expires_at_idx on public.reports (expires_at);
create index reports_guest_idx on public.reports (guest_id, created_at);

create table public.coin_entries (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  place_id text not null,
  status text not null,
  amount integer not null,
  created_at timestamptz not null default now()
);
create index coin_entries_user_idx on public.coin_entries (user_id, created_at desc);

-- 우리 서버만 읽고 쓴다. 정책을 만들지 않아서 브라우저에서는 직접 접근할 수 없다.
alter table public.reports enable row level security;
alter table public.coin_entries enable row level security;
grant select, insert, update, delete on public.reports, public.coin_entries to service_role;

-- 제보 저장, 비회원 하루 한도 확인, 코인 지급을 한 번에 처리
create function public.add_report(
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
  -- 같은 사람이 버튼을 연달아 눌러도 한 건씩 처리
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
    where user_id = p_user_id and place_id = p_place_id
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
revoke execute on function public.add_report from public, anon, authenticated;
grant execute on function public.add_report to service_role;
