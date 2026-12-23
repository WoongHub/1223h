-- 기존 DB 또는 schema.sql 실행 후 한 번 적용한다.
begin;
create table if not exists public.report_votes (
  report_id uuid not null references public.reports(id) on delete cascade,
  voter_id text not null,
  delta smallint not null check (delta in (-1,1)),
  primary key(report_id,voter_id)
);
alter table public.report_votes enable row level security;
revoke all on public.report_votes from public, anon, authenticated;
grant select,insert on public.report_votes to service_role;

create or replace function public.vote_report(p_id uuid,p_member text,p_delta integer,p_window_ms integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  r public.reports%rowtype;
begin
  select * into r from public.reports where id=p_id for update;
  if not found or r.user_id=p_member or r.expires_at<=clock_timestamp()
    or r.created_at + p_window_ms * interval '1 millisecond' <= clock_timestamp() then
    return false;
  end if;
  insert into public.report_votes(report_id,voter_id,delta) values(p_id,p_member,p_delta)
    on conflict do nothing;
  if not found then return false; end if;
  if r.user_id is not null then
    insert into public.coin_entries(user_id,place_id,status,amount)
      values(r.user_id,r.place_id,r.status,p_delta);
  end if;
  return true;
end;
$$;

create or replace function public.report_vote_totals(p_ids uuid[],p_member text)
returns table(id uuid,agree bigint,disagree bigint,"myVote" text)
language sql stable set search_path = '' as $$
  select report_id,count(*) filter(where delta=1),count(*) filter(where delta=-1),
    max(case when voter_id=p_member then case when delta=1 then 'agree' else 'disagree' end end)
  from public.report_votes where report_id=any(p_ids) group by report_id;
$$;
revoke execute on function public.vote_report, public.report_vote_totals from public,anon,authenticated;
grant execute on function public.vote_report, public.report_vote_totals to service_role;

-- 평가로 받은 코인은 제보 보상 대기 시간에 영향을 주지 않는다.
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
    where user_id = p_user_id and place_id = p_place_id and amount = p_coins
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
commit;
