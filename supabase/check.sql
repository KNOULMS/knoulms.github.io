-- 스키마 적용 점검 (읽기 전용, 아무것도 바꾸지 않음)
-- Supabase → SQL Editor 에 붙여넣고 Run → 결과표에서 ok 열이 모두 true 인지 확인

with expected_tables(name) as (values
  ('profiles'),('courses'),('lectures'),('enrollments'),('lecture_progress'),
  ('assignments'),('submissions'),('quizzes'),('quiz_questions'),('quiz_answers'),
  ('quiz_attempts'),('notices'),('posts'),('comments')
),
expected_functions(name) as (values
  ('is_admin'),('is_instructor'),('is_course_instructor'),('is_enrolled'),
  ('is_course_member'),('is_course_approved'),('enrollment_count'),('submit_quiz'),
  ('handle_new_user'),('protect_profile_fields'),('protect_course_status'),('protect_submission_fields')
)
select '테이블' as 구분, t.name as 항목,
       exists (select 1 from pg_tables p where p.schemaname = 'public' and p.tablename = t.name) as ok
from expected_tables t
union all
select 'RLS 켜짐', t.name,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relname = t.name), false)
from expected_tables t
union all
select '정책 1개 이상', t.name,
       exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.name)
from expected_tables t
union all
select '함수', f.name,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = f.name)
from expected_functions f
union all
select '가입 트리거', 'on_auth_user_created',
       exists (select 1 from pg_trigger where tgname = 'on_auth_user_created')
union all
select '파일 버킷', 'submissions (비공개, 10MB)',
       exists (select 1 from storage.buckets where id = 'submissions' and public = false and file_size_limit = 10485760)
union all
select '관리자 계정', '1명 이상',
       exists (select 1 from public.profiles where role = 'admin')
order by 1, 2;
