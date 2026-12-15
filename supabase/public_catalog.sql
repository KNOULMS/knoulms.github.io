-- 메인화면용 공개 강좌·강의 목록 (로그인하지 않은 방문자도 조회 가능)
-- Supabase → SQL Editor 에 붙여넣고 [Run] 한 번 실행하면 됩니다. 여러 번 실행해도 안전합니다.
--
-- 돌려주는 정보: 공개(승인)된 강좌의 제목·소개·교수자 이름, 강의의 주차·제목·YouTube 주소
-- 돌려주지 않는 정보: 이메일, 수강생, 과제·퀴즈·성적 등 그 외 모든 정보
create or replace function public.public_catalog()
returns json
language sql stable security definer set search_path = public
as $$
  select coalesce(json_agg(c order by c.created_at desc), '[]'::json)
  from (
    select co.id, co.title, co.description, co.created_at,
           p.name as instructor_name,
           coalesce((
             select json_agg(json_build_object(
                      'id', l.id, 'week', l.week, 'title', l.title, 'youtube_url', l.youtube_url)
                    order by l.week, l.sort_order, l.id)
             from public.lectures l where l.course_id = co.id
           ), '[]'::json) as lectures
    from public.courses co
    join public.profiles p on p.id = co.instructor_id
    where co.status = 'approved'
  ) c
$$;

revoke all on function public.public_catalog() from public;
grant execute on function public.public_catalog() to anon, authenticated;
