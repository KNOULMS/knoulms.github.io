-- 교수 소속 학과
-- · 관리자만 교수의 학과를 지정·변경할 수 있음
-- · 교수자는 자기 학과로만 강좌를 만들 수 있음 (학과가 없으면 강좌를 만들 수 없음)
-- · 교수자가 강좌를 고치면 강좌 학과는 항상 교수의 학과로 맞춰짐
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- departments.sql 을 먼저 실행해 두어야 합니다.

-- 1) 회원 프로필에 학과 항목 추가 (값은 src/lib/departments.js 의 영문 코드)
alter table public.profiles add column if not exists department text;

-- 2) 본인이 자기 역할·이메일·학과를 바꾸지 못하게 막음 (관리자만 변경 가능)
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.email := old.email;
    new.department := old.department;
  end if;
  return new;
end;
$$;

-- 3) 강좌: 상태·담당 교수는 관리자만, 학과는 교수의 소속 학과로 고정
create or replace function public.protect_course_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  my_dept text;
begin
  if auth.uid() is not null and not public.is_admin() then
    select department into my_dept from public.profiles where id = auth.uid();
    if tg_op = 'INSERT' then
      if my_dept is null then
        raise exception '소속 학과가 지정되지 않아 강좌를 만들 수 없습니다. 관리자에게 학과 지정을 요청하세요.';
      end if;
      new.status := 'pending';
      new.instructor_id := auth.uid();
      new.department := my_dept;
    else
      new.status := old.status;
      new.instructor_id := old.instructor_id;
      new.department := coalesce(my_dept, old.department);
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 트리거는 schema.sql 에서 이미 연결되어 있지만, 없을 때를 대비해 다시 연결
drop trigger if exists trg_protect_profile on public.profiles;
create trigger trg_protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop trigger if exists trg_protect_course on public.courses;
create trigger trg_protect_course
  before insert or update on public.courses
  for each row execute function public.protect_course_status();

-- 4) 오지담 교수를 피지컬AI학과로 지정하고, 그 강좌도 피지컬AI학과로
update public.profiles set department = 'physicalai' where name = '오지담';
update public.courses set department = 'physicalai'
where instructor_id in (select id from public.profiles where name = '오지담');

-- 결과 확인
select p.name, p.role, p.department as professor_dept, c.title, c.department as course_dept
from public.profiles p
left join public.courses c on c.instructor_id = p.id
where p.role in ('instructor', 'admin')
order by p.name, c.created_at;
