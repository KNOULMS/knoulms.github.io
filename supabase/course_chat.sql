-- =====================================================================
-- 강좌별 학습 AI (2026-12): 수강생 확인과 하루 질문 수 제한
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- lecture_summary.sql, lecture_notes.sql 을 먼저 실행해 두어야 합니다.
-- 질문은 서버 기능(supabase/functions/course-chat)이 받습니다.
-- =====================================================================
grant select on public.enrollments to service_role;

-- 질문 내용은 저장하지 않고 사람별 하루 질문 수만 셈
create table if not exists public.course_chat_usage (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  day      date not null default (now() at time zone 'Asia/Seoul')::date,
  count    integer not null default 0,
  primary key (user_id, day)
);
alter table public.course_chat_usage enable row level security;
revoke all on public.course_chat_usage from anon, authenticated;

-- 질문 한 번을 세고, 한도 안이면 true
create or replace function public.course_chat_hit(p_user uuid, p_limit integer)
returns boolean language sql security definer set search_path = public as $$
  insert into course_chat_usage as u (user_id, count) values (p_user, 1)
  on conflict (user_id, day) do update set count = u.count + 1
  returning count <= p_limit;
$$;
revoke execute on function public.course_chat_hit(uuid, integer) from public, anon, authenticated;
grant execute on function public.course_chat_hit(uuid, integer) to service_role;

notify pgrst, 'reload schema';
