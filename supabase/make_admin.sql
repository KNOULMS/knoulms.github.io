-- 최초 관리자 지정 (1회만)
-- 1) 웹 화면에서 관리자로 쓸 이메일로 먼저 회원가입
-- 2) 아래 이메일을 바꾼 뒤 Supabase → SQL Editor 에서 Run
-- 이후 다른 사용자의 역할 변경은 관리자 화면(사용자 관리)에서 합니다.

update public.profiles
set role = 'admin'
where email = 'admin@example.com';

-- 확인
select id, email, name, role from public.profiles order by created_at;
