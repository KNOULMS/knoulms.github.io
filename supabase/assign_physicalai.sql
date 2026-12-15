-- 오지담 교수가 만든 강좌를 모두 피지컬AI학과(physicalai)로 지정
-- Supabase SQL Editor 에서 실행하세요. (여러 번 실행해도 안전)
update public.courses
set department = 'physicalai'
where instructor_id in (select id from public.profiles where name = '오지담');

-- 결과 확인
select c.title, c.status, c.department
from public.courses c
join public.profiles p on p.id = c.instructor_id
where p.name = '오지담'
order by c.created_at;
