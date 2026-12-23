-- 폰 알림용 테이블. Supabase SQL Editor에 전체를 붙여넣고 한 번만 Run

-- 누가 어느 장소의 "헛걸음 방지"를 켰는지
create table public.watches (
  user_id text not null,
  place_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index watches_place_idx on public.watches (place_id);

-- 알림을 받을 기기(브라우저). 한 사람이 여러 개 가질 수 있다.
create table public.push_devices (
  endpoint text primary key,
  user_id text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id);

-- 우리 서버만 읽고 쓴다. 정책을 만들지 않아서 브라우저에서는 직접 접근할 수 없다.
alter table public.watches enable row level security;
alter table public.push_devices enable row level security;
grant select, insert, update, delete on public.watches, public.push_devices to service_role;
