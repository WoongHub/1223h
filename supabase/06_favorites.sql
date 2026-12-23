-- 즐겨찾기 저장. SQL Editor에 전체를 붙여넣고 Run (여러 번 실행해도 괜찮다)
create table if not exists public.favorites (
  user_id text not null,
  place_id text not null,
  place jsonb, -- 우리 목록에 없는 카카오 장소만 이름과 위치를 함께 둔다
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
alter table public.favorites enable row level security;
revoke all on public.favorites from public, anon, authenticated;
grant select, insert, update, delete on public.favorites to service_role;
