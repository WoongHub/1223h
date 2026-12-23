-- Supabase 대시보드의 SQL Editor에 붙여넣고 실행
-- 열 이름은 snake_case, 코드는 camelCase 이므로 lib/reports.ts 에서 변환한다.

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id text not null,
  status text not null check (status in ('unavailable', 'sold_out', 'crowd_low', 'crowd_mid', 'crowd_high')),
  nickname text not null check (char_length(nickname) between 1 and 12),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index reports_expires_at_idx on public.reports (expires_at);

-- 로그인이 없으므로 누구나 읽고 추가할 수 있고, 수정과 삭제는 막는다.
alter table public.reports enable row level security;
create policy "read reports" on public.reports for select to anon using (true);
create policy "add reports" on public.reports for insert to anon with check (true);
grant select, insert on public.reports to anon;

-- 다른 사람 화면에 바로 반영되게 하기
alter publication supabase_realtime add table public.reports;
