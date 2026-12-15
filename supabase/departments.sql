-- 학과별 강좌 분류
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
--
-- 1) 강좌에 학과(department) 항목 추가
--    값은 화면 코드와 같은 영문 코드 (src/lib/departments.js 참고)
--    korean, english, law, business, welfare, computer, nursing, childhood, physicalai
--    비어 있으면 화면에서 "기타 학과" 로 묶입니다.
alter table public.courses add column if not exists department text;
create index if not exists idx_courses_department on public.courses(department);

-- 2) 메인화면 공개 목록(public_catalog)에 학과와 교수자 구분값을 함께 돌려줌
create or replace function public.public_catalog()
returns json
language sql stable security definer set search_path = public
as $$
  select coalesce(json_agg(c order by c.created_at desc), '[]'::json)
  from (
    select co.id, co.title, co.description, co.created_at, co.department,
           co.instructor_id,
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
