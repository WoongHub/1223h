-- 04_requests.sql 이후 적용. 같은 작성자의 동시 요청은 기존 잠금 안에서 검사한다.
begin;
create index if not exists reports_user_place_time_idx
  on public.reports (user_id, place_id, created_at desc) where user_id is not null;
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
  v_retry_at timestamptz;
begin
  if (p_user_id is null) = (p_guest_id is null) then
    raise exception 'user_id 와 guest_id 중 하나만 필요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce('u:' || p_user_id, 'g:' || p_guest_id), 0));

  select max(created_at) + make_interval(mins => p_cooldown_minutes)
    into v_retry_at from public.reports
    where place_id = p_place_id
      and (user_id = p_user_id or guest_id = p_guest_id)
      and created_at > now() - make_interval(mins => p_cooldown_minutes);
  if v_retry_at > now() then
    return jsonb_build_object('limited', true, 'retryAt', ceil(extract(epoch from v_retry_at)*1000));
  end if;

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
