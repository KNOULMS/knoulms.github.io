-- =====================================================================
-- AI 강의 정리 (2026-12)
--  강의 등록 → AI가 초안 작성 → 교수자가 확인·수정 후 공개 → 시청을 완료한 학생만 열람
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- advanced.sql 을 먼저 실행해 두어야 합니다.
-- 초안은 서버 기능(supabase/functions/lecture-summary)이 만듭니다.
-- =====================================================================

create table if not exists public.lecture_summaries (
  lecture_id      bigint primary key references public.lectures(id) on delete cascade,
  status          text not null default 'processing' check (status in ('processing', 'draft', 'published', 'failed')),
  content         text not null default '',   -- 마크다운
  error           text not null default '',   -- 실패 이유 (교수자에게만 보임)
  interaction_id  text,                       -- AI 작업 번호
  started_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  published_at    timestamptz,
  check (status <> 'published' or btrim(content) <> '')
);

alter table public.lecture_summaries enable row level security;

-- 학생: 공개된 정리 + 본인이 시청 완료한 강의만. 교수자·관리자: 담당 강좌 전부
drop policy if exists summaries_select on public.lecture_summaries;
create policy summaries_select on public.lecture_summaries for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id))
    or (
      status = 'published'
      and exists (select 1 from lectures l where l.id = lecture_id and public.is_enrolled(l.course_id))
      and exists (select 1 from lecture_progress p where p.lecture_id = lecture_summaries.lecture_id and p.student_id = auth.uid())
    )
  );

-- 교수자는 내용과 공개 여부만 바꿀 수 있음 (AI 작성 중에는 불가)
drop policy if exists summaries_update on public.lecture_summaries;
create policy summaries_update on public.lecture_summaries for update to authenticated
  using (
    status <> 'processing'
    and (public.is_admin() or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id)))
  )
  with check (status in ('draft', 'published'));

revoke all on public.lecture_summaries from anon, authenticated;
grant select on public.lecture_summaries to authenticated;
grant update (content, status) on public.lecture_summaries to authenticated;
grant all on public.lecture_summaries to service_role;
-- 서버 기능이 강의 주소와 담당 교수자를 확인할 때 필요 (이 프로젝트는 새 테이블 권한을 자동으로 주지 않음)
grant usage on schema public to service_role;
grant select on public.lectures, public.courses, public.profiles to service_role;

-- 수정 시각·공개 시각 기록
create or replace function public.lecture_summary_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if new.status = 'published' and old.status <> 'published' then
    new.published_at := now();
    new.error := '';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_lecture_summary_touch on public.lecture_summaries;
create trigger trg_lecture_summary_touch before update on public.lecture_summaries
  for each row execute function public.lecture_summary_touch();

-- 알림: 초안 완성·실패 → 교수자, 처음 공개 → 이미 시청을 완료한 학생
create or replace function public.lecture_summary_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ltitle text;
  cid bigint;
  ctitle text;
  instr uuid;
begin
  if new.status = old.status then return null; end if;
  select l.title, c.id, c.title, c.instructor_id into ltitle, cid, ctitle, instr
  from lectures l join courses c on c.id = l.course_id where l.id = new.lecture_id;
  if old.status = 'processing' and new.status in ('draft', 'failed') then
    perform notify_users(array[instr],
      case when new.status = 'draft' then 'summary_draft' else 'summary_failed' end,
      ltitle, ctitle, '/teach/' || cid || '?tab=lectures');
  elsif new.status = 'published' and old.published_at is null then
    perform notify_users(array(
        select p.student_id from lecture_progress p
        join enrollments e on e.student_id = p.student_id and e.course_id = cid
        where p.lecture_id = new.lecture_id),
      'summary', ltitle, ctitle, '/lectures/' || new.lecture_id);
  end if;
  return null;
end;
$$;
drop trigger if exists trg_lecture_summary_notify on public.lecture_summaries;
create trigger trg_lecture_summary_notify after update on public.lecture_summaries
  for each row execute function public.lecture_summary_notify();

-- 다른 영상으로 바꾸면 예전 정리는 삭제 (화면에서 새로 요청함)
create or replace function public.lecture_summary_reset()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pat constant text := '(?:v=|youtu\.be/|embed/|shorts/|live/)([A-Za-z0-9_-]{11})';
begin
  if substring(new.youtube_url from pat) is distinct from substring(old.youtube_url from pat) then
    delete from lecture_summaries where lecture_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_lecture_summary_reset on public.lectures;
create trigger trg_lecture_summary_reset after update of youtube_url on public.lectures
  for each row execute function public.lecture_summary_reset();

-- 학생 화면의 "시청을 완료하면 볼 수 있습니다" 안내용: 공개된 정리가 있는지만 알려 줌 (내용은 안 알려 줌)
create or replace function public.has_lecture_summary(p_lecture_id bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from lecture_summaries s join lectures l on l.id = s.lecture_id
    where s.lecture_id = p_lecture_id and s.status = 'published' and public.is_course_member(l.course_id)
  );
$$;
revoke execute on function public.has_lecture_summary(bigint) from public, anon;
grant execute on function public.has_lecture_summary(bigint) to authenticated;

notify pgrst, 'reload schema';
