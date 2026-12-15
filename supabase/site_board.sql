-- 사이트 게시판: 공지사항(notice) · 알림(alert)
-- 관리자만 작성·수정·삭제, 로그인하지 않은 방문자를 포함해 누구나 열람.
-- Supabase SQL Editor 에서 한 번 실행하세요. (다시 실행해도 안전)

create table if not exists public.board_posts (
  id          bigint generated always as identity primary key,
  board       text not null check (board in ('notice', 'alert')),
  title       text not null,
  content     text not null default '',
  pinned      boolean not null default false,
  author_id   uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_board_posts_list
  on public.board_posts(board, pinned desc, created_at desc);

alter table public.board_posts enable row level security;

drop policy if exists board_posts_select on public.board_posts;
create policy board_posts_select on public.board_posts for select
  to anon, authenticated using (true);

drop policy if exists board_posts_insert on public.board_posts;
create policy board_posts_insert on public.board_posts for insert to authenticated
  with check (public.is_admin() and author_id = auth.uid());

drop policy if exists board_posts_update on public.board_posts;
create policy board_posts_update on public.board_posts for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists board_posts_delete on public.board_posts;
create policy board_posts_delete on public.board_posts for delete to authenticated
  using (public.is_admin());

grant select on public.board_posts to anon, authenticated;
grant insert, update, delete on public.board_posts to authenticated;

-- 작성자 이름은 profiles 를 anon 이 읽을 수 없으므로 함께 저장하지 않고,
-- 화면에서는 "관리자" 로 표시합니다.
