-- =====================================================================
-- LMS 고도화 (2026-12)
--  ① 시청 시간 기반 출석·진도 (이어보기, 건너뛰기 방지)
--  ② 학생 대시보드 (화면만, SQL 없음)
--  ③ 사이트 안 알림 (🔔)
--  ⑤ 주차별 학습 기간·출석부
--  ⑥ 강의 자료 첨부
--  ⑦ 퀴즈 고도화 (제한 시간, 섞기, 응시 횟수, 마감, 정답·해설 공개)
--  ⑧ 성적 산출 기준 (출석·과제·퀴즈 비율)
--  ⑨ 교수용 학습 현황 (화면만)
--  ⑪ 관리자 통계
--  ⑬ 강의 평가 설문
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- schema.sql · departments.sql · site_board.sql 을 먼저 실행해 두어야 합니다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 강좌 설정 (출석 인정 비율, 건너뛰기 방지, 성적 비율, 강의 평가)
-- ---------------------------------------------------------------------
alter table public.courses add column if not exists attend_ratio int not null default 90;
alter table public.courses add column if not exists block_seek boolean not null default false;
alter table public.courses add column if not exists w_attendance int not null default 20;
alter table public.courses add column if not exists w_assignment int not null default 30;
alter table public.courses add column if not exists w_quiz int not null default 50;
alter table public.courses add column if not exists eval_open boolean not null default false;

alter table public.courses drop constraint if exists courses_attend_ratio_check;
alter table public.courses add constraint courses_attend_ratio_check check (attend_ratio between 50 and 100);
alter table public.courses drop constraint if exists courses_weights_check;
alter table public.courses add constraint courses_weights_check check (
  w_attendance between 0 and 100 and w_assignment between 0 and 100 and w_quiz between 0 and 100
  and w_attendance + w_assignment + w_quiz = 100
);

-- ---------------------------------------------------------------------
-- 2. 주차별 학습 기간 (이 기간 안에 다 보면 출석, 지나서 보면 지각)
-- ---------------------------------------------------------------------
alter table public.lectures add column if not exists available_from timestamptz;
alter table public.lectures add column if not exists due_at timestamptz;

-- 교수자가 직접 출석 인정한 기록 표시
alter table public.lecture_progress add column if not exists manual boolean not null default false;

-- ---------------------------------------------------------------------
-- 3. 시청 기록 (실제 재생 시간·이어보기 위치)
-- ---------------------------------------------------------------------
create table if not exists public.lecture_watch (
  lecture_id        bigint not null references public.lectures(id) on delete cascade,
  student_id        uuid not null references public.profiles(id) on delete cascade,
  watched_sec       numeric not null default 0,  -- 실제로 재생한 시간 (건너뛴 구간 제외)
  position_sec      numeric not null default 0,  -- 이어보기 위치
  max_position_sec  numeric not null default 0,  -- 가장 멀리 본 위치 (건너뛰기 방지용)
  duration_sec      numeric not null default 0,  -- 영상 길이
  updated_at        timestamptz not null default now(),
  primary key (lecture_id, student_id)
);

-- 학생이 시청 시간을 부풀리지 못하게: 흐른 시간의 2배(2배속)까지만 늘어남, 줄어들지 않음
create or replace function public.lecture_watch_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  elapsed numeric;
begin
  if auth.uid() is null or public.is_admin() then
    new.updated_at := now();
    return new;
  end if;
  new.student_id := auth.uid();
  if tg_op = 'INSERT' then
    -- upsert 로 이미 있는 기록이면 아래 UPDATE 단계에서 검사
    if not exists (select 1 from lecture_watch where lecture_id = new.lecture_id and student_id = new.student_id) then
      new.watched_sec := least(greatest(new.watched_sec, 0), 120);
      new.max_position_sec := least(greatest(new.max_position_sec, 0), 180);
    end if;
  else
    new.lecture_id := old.lecture_id;
    elapsed := extract(epoch from (now() - old.updated_at));
    new.watched_sec := greatest(old.watched_sec, least(new.watched_sec, old.watched_sec + elapsed * 2.1 + 20));
    new.max_position_sec := greatest(old.max_position_sec, least(new.max_position_sec, old.max_position_sec + elapsed * 2.1 + 30));
    if old.duration_sec > 0 then
      new.duration_sec := old.duration_sec;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_lecture_watch_guard on public.lecture_watch;
create trigger trg_lecture_watch_guard
  before insert or update on public.lecture_watch
  for each row execute function public.lecture_watch_guard();

-- 강좌의 출석 인정 비율 이상 보면 자동으로 시청 완료(출석) 기록
create or replace function public.lecture_watch_complete()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ratio int;
begin
  select c.attend_ratio into ratio
  from lectures l join courses c on c.id = l.course_id
  where l.id = new.lecture_id;
  if new.duration_sec > 0 and new.watched_sec >= new.duration_sec * coalesce(ratio, 90) / 100.0 then
    insert into lecture_progress (lecture_id, student_id)
    values (new.lecture_id, new.student_id)
    on conflict do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_lecture_watch_complete on public.lecture_watch;
create trigger trg_lecture_watch_complete
  after insert or update on public.lecture_watch
  for each row execute function public.lecture_watch_complete();

alter table public.lecture_watch enable row level security;

drop policy if exists watch_select on public.lecture_watch;
create policy watch_select on public.lecture_watch for select to authenticated
  using (
    student_id = auth.uid() or public.is_admin()
    or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id))
  );
drop policy if exists watch_insert on public.lecture_watch;
create policy watch_insert on public.lecture_watch for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (select 1 from lectures l where l.id = lecture_id and public.is_enrolled(l.course_id))
  );
drop policy if exists watch_update on public.lecture_watch;
create policy watch_update on public.lecture_watch for update to authenticated
  using (student_id = auth.uid());

-- 시청 완료(출석)는 이제 시청 기록으로만 생김. 학생이 직접 넣거나 지울 수 없음
-- 담당 교수자·관리자는 출석 인정·취소 가능
drop policy if exists progress_insert on public.lecture_progress;
create policy progress_insert on public.lecture_progress for insert to authenticated
  with check (
    public.is_admin()
    or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id))
  );
drop policy if exists progress_delete on public.lecture_progress;
create policy progress_delete on public.lecture_progress for delete to authenticated
  using (
    public.is_admin()
    or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id))
  );

-- ---------------------------------------------------------------------
-- 4. 강의 자료 (교안 PDF·PPT 등, 파일당 50MB, 강좌 구성원만 내려받기)
--    파일 경로 규칙: {강좌id}/{강의id}/{파일명}
-- ---------------------------------------------------------------------
create table if not exists public.lecture_materials (
  id          bigint generated always as identity primary key,
  lecture_id  bigint not null references public.lectures(id) on delete cascade,
  course_id   bigint not null references public.courses(id) on delete cascade,
  file_path   text not null,
  file_name   text not null,
  size_bytes  bigint not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists idx_materials_lecture on public.lecture_materials(lecture_id);

alter table public.lecture_materials enable row level security;
drop policy if exists materials_select on public.lecture_materials;
create policy materials_select on public.lecture_materials for select to authenticated
  using (public.is_course_member(course_id));
drop policy if exists materials_write on public.lecture_materials;
create policy materials_write on public.lecture_materials for all to authenticated
  using (public.is_course_instructor(course_id) or public.is_admin())
  with check (
    (public.is_course_instructor(course_id) or public.is_admin())
    and exists (select 1 from lectures l where l.id = lecture_id and l.course_id = lecture_materials.course_id)
  );

-- 저장소 경로의 첫 폴더(강좌 id) 읽기. 숫자가 아니면 null
create or replace function public.course_from_path(p text)
returns bigint language sql immutable as $$
  select case when (storage.foldername(p))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(p))[1])::bigint end;
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "materials: read" on storage.objects;
create policy "materials: read" on storage.objects for select to authenticated
  using (bucket_id = 'materials' and public.is_course_member(public.course_from_path(name)));
drop policy if exists "materials: upload" on storage.objects;
create policy "materials: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials'
              and (public.is_course_instructor(public.course_from_path(name)) or public.is_admin()));
drop policy if exists "materials: update" on storage.objects;
create policy "materials: update" on storage.objects for update to authenticated
  using (bucket_id = 'materials'
         and (public.is_course_instructor(public.course_from_path(name)) or public.is_admin()));
drop policy if exists "materials: delete" on storage.objects;
create policy "materials: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'materials'
         and (public.is_course_instructor(public.course_from_path(name)) or public.is_admin()));

-- ---------------------------------------------------------------------
-- 5. 퀴즈 고도화
-- ---------------------------------------------------------------------
alter table public.quizzes add column if not exists time_limit_min int;
alter table public.quizzes add column if not exists shuffle boolean not null default false;
alter table public.quizzes add column if not exists max_attempts int not null default 1;
alter table public.quizzes add column if not exists reveal text not null default 'never';
alter table public.quizzes add column if not exists due_at timestamptz;
alter table public.quizzes drop constraint if exists quizzes_options_check;
alter table public.quizzes add constraint quizzes_options_check check (
  (time_limit_min is null or time_limit_min between 1 and 300)
  and max_attempts between 1 and 10
  and reveal in ('never', 'after_submit', 'after_due')
);

-- 문항 해설 (정답과 함께 학생에게는 숨김)
alter table public.quiz_answers add column if not exists explanation text not null default '';

-- 여러 번 응시 허용: 학생당 1건 제한을 (퀴즈, 학생, 회차) 로 바꿈
alter table public.quiz_attempts drop constraint if exists quiz_attempts_quiz_id_student_id_key;
alter table public.quiz_attempts add column if not exists attempt_no int not null default 1;
alter table public.quiz_attempts add column if not exists started_at timestamptz;
create unique index if not exists uq_quiz_attempts_no on public.quiz_attempts(quiz_id, student_id, attempt_no);

-- 응시 중 기록 (제한 시간 계산용)
create table if not exists public.quiz_sessions (
  quiz_id     bigint not null references public.quizzes(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  started_at  timestamptz not null default now(),
  primary key (quiz_id, student_id)
);
alter table public.quiz_sessions enable row level security;
drop policy if exists sessions_select on public.quiz_sessions;
create policy sessions_select on public.quiz_sessions for select to authenticated
  using (student_id = auth.uid());

-- 응시 시작. 제한 시간이 지난 응시 중 기록이 있으면 0점으로 마감 처리
create or replace function public.start_quiz(p_quiz_id bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
  z quizzes;
  n int;
  s quiz_sessions;
  v_max int;
begin
  select * into z from quizzes where id = p_quiz_id;
  if z.id is null then raise exception '퀴즈를 찾을 수 없습니다.'; end if;
  if not public.is_enrolled(z.course_id) then raise exception '수강 중인 강좌의 퀴즈만 응시할 수 있습니다.'; end if;

  select * into s from quiz_sessions where quiz_id = p_quiz_id and student_id = auth.uid();
  select count(*) into n from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid();

  if s.started_at is not null and z.time_limit_min is not null
     and now() > s.started_at + make_interval(mins => z.time_limit_min) + interval '90 seconds' then
    select coalesce(sum(points), 0) into v_max from quiz_questions where quiz_id = p_quiz_id;
    insert into quiz_attempts (quiz_id, student_id, answers, score, max_score, attempt_no, started_at)
    values (p_quiz_id, auth.uid(), '{}'::jsonb, 0, v_max, n + 1, s.started_at);
    delete from quiz_sessions where quiz_id = p_quiz_id and student_id = auth.uid();
    return json_build_object('expired', true);
  end if;

  if n >= z.max_attempts then raise exception '응시 가능 횟수를 모두 사용했습니다.'; end if;
  if z.due_at is not null and now() > z.due_at then raise exception '응시 기간이 지났습니다.'; end if;

  insert into quiz_sessions (quiz_id, student_id) values (p_quiz_id, auth.uid()) on conflict do nothing;
  select * into s from quiz_sessions where quiz_id = p_quiz_id and student_id = auth.uid();
  return json_build_object('started_at', s.started_at, 'now', now(), 'attempt_no', n + 1);
end;
$$;

-- 제출·채점 (응시 횟수·마감·제한 시간 검사)
create or replace function public.submit_quiz(p_quiz_id bigint, p_answers jsonb)
returns public.quiz_attempts
language plpgsql security definer set search_path = public as $$
declare
  z quizzes;
  n int;
  s quiz_sessions;
  v_score int := 0;
  v_max int := 0;
  r record;
  result public.quiz_attempts;
begin
  select * into z from quizzes where id = p_quiz_id;
  if z.id is null then raise exception '퀴즈를 찾을 수 없습니다.'; end if;
  if not public.is_enrolled(z.course_id) then raise exception '수강 중인 강좌의 퀴즈만 응시할 수 있습니다.'; end if;

  select count(*) into n from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid();
  if n >= z.max_attempts then raise exception '응시 가능 횟수를 모두 사용했습니다.'; end if;
  if z.due_at is not null and now() > z.due_at + interval '2 minutes' then raise exception '응시 기간이 지났습니다.'; end if;

  select * into s from quiz_sessions where quiz_id = p_quiz_id and student_id = auth.uid();
  if z.time_limit_min is not null then
    if s.started_at is null then raise exception '응시 시작 기록이 없습니다. 화면을 새로 고친 뒤 다시 응시하세요.'; end if;
    if now() > s.started_at + make_interval(mins => z.time_limit_min) + interval '90 seconds' then
      raise exception '제한 시간이 지나 제출할 수 없습니다.';
    end if;
  end if;

  for r in
    select q.id, q.points, a.answer_index
    from quiz_questions q left join quiz_answers a on a.question_id = q.id
    where q.quiz_id = p_quiz_id
  loop
    v_max := v_max + r.points;
    if r.answer_index is not null
       and (p_answers ->> r.id::text) is not null
       and (p_answers ->> r.id::text) ~ '^[0-9]+$'
       and (p_answers ->> r.id::text)::int = r.answer_index then
      v_score := v_score + r.points;
    end if;
  end loop;

  insert into quiz_attempts (quiz_id, student_id, answers, score, max_score, attempt_no, started_at)
  values (p_quiz_id, auth.uid(), p_answers, v_score, v_max, n + 1, s.started_at)
  returning * into result;
  delete from quiz_sessions where quiz_id = p_quiz_id and student_id = auth.uid();
  return result;
end;
$$;

-- 정답·해설 보기 (교수자는 항상, 학생은 공개 설정에 따라)
create or replace function public.quiz_review(p_quiz_id bigint)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  z quizzes;
  n int;
  ok boolean := false;
begin
  select * into z from quizzes where id = p_quiz_id;
  if z.id is null then return null; end if;
  if public.is_course_instructor(z.course_id) or public.is_admin() then
    ok := true;
  else
    select count(*) into n from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid();
    ok := n > 0 and (
      (z.reveal = 'after_submit' and (n >= z.max_attempts or (z.due_at is not null and now() > z.due_at)))
      or (z.reveal = 'after_due' and z.due_at is not null and now() > z.due_at)
    );
  end if;
  if not ok then return null; end if;
  return (
    select coalesce(json_agg(json_build_object('question_id', a.question_id, 'answer_index', a.answer_index, 'explanation', a.explanation)), '[]'::json)
    from quiz_answers a join quiz_questions q on q.id = a.question_id
    where q.quiz_id = p_quiz_id
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 6. 사이트 안 알림 (🔔)
--    kind: notice · assignment · quiz · lecture · grade · question · comment · site_notice · site_alert
--    title 은 글·과제 제목, 화면에서 종류 이름을 번역해 붙임
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null,
  title         text not null default '',
  course_title  text not null default '',
  link          text not null default '/',
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid());
drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- 알림 보내기 (본인 행동은 본인에게 알리지 않음). 사이트에서 직접 호출 불가
create or replace function public.notify_users(p_users uuid[], p_kind text, p_title text, p_course text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, course_title, link)
  select distinct u, p_kind, coalesce(p_title, ''), coalesce(p_course, ''), p_link
  from unnest(p_users) u
  where u is not null and u is distinct from auth.uid();
$$;
revoke execute on function public.notify_users(uuid[], text, text, text, text) from public, anon, authenticated;

create or replace function public.trg_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cid bigint;
  ctitle text;
  ztitle text;
  instr uuid;
  recipient uuid;
begin
  if tg_table_name = 'notices' then
    select title into ctitle from courses where id = new.course_id;
    perform notify_users(array(select student_id from enrollments where course_id = new.course_id),
                         'notice', new.title, ctitle, '/learn/' || new.course_id || '?tab=notices');
  elsif tg_table_name = 'assignments' then
    select title into ctitle from courses where id = new.course_id;
    perform notify_users(array(select student_id from enrollments where course_id = new.course_id),
                         'assignment', new.title, ctitle, '/assignments/' || new.id);
  elsif tg_table_name = 'lectures' then
    select title into ctitle from courses where id = new.course_id;
    perform notify_users(array(select student_id from enrollments where course_id = new.course_id),
                         'lecture', new.title, ctitle, '/lectures/' || new.id);
  elsif tg_table_name = 'quiz_questions' then
    -- 퀴즈는 첫 문항이 생길 때 학생에게 보이므로 그때 알림
    if (select count(*) from quiz_questions where quiz_id = new.quiz_id) = 1 then
      select z.course_id, z.title, c.title into cid, ztitle, ctitle
      from quizzes z join courses c on c.id = z.course_id where z.id = new.quiz_id;
      perform notify_users(array(select student_id from enrollments where course_id = cid),
                           'quiz', ztitle, ctitle, '/quizzes/' || new.quiz_id);
    end if;
  elsif tg_table_name = 'submissions' then
    if new.score is not null and new.score is distinct from old.score then
      select a.title, c.title into ztitle, ctitle
      from assignments a join courses c on c.id = a.course_id where a.id = new.assignment_id;
      perform notify_users(array[new.student_id], 'grade', ztitle, ctitle, '/assignments/' || new.assignment_id);
    end if;
  elsif tg_table_name = 'posts' then
    select c.title, c.instructor_id into ctitle, instr from courses c where c.id = new.course_id;
    perform notify_users(array[instr], 'question', new.title, ctitle, '/teach/' || new.course_id || '?tab=board');
  elsif tg_table_name = 'comments' then
    select p.author_id, p.title, c.id, c.title, c.instructor_id into recipient, ztitle, cid, ctitle, instr
    from posts p join courses c on c.id = p.course_id where p.id = new.post_id;
    perform notify_users(array[recipient], 'comment', ztitle, ctitle,
      case when recipient = instr then '/teach/' || cid || '?tab=board' else '/learn/' || cid || '?tab=board' end);
  elsif tg_table_name = 'board_posts' then
    perform notify_users(array(select id from profiles), 'site_' || new.board, new.title, '',
                         '/board/' || new.board || '?id=' || new.id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_notify_notice on public.notices;
create trigger trg_notify_notice after insert on public.notices for each row execute function public.trg_notify();
drop trigger if exists trg_notify_assignment on public.assignments;
create trigger trg_notify_assignment after insert on public.assignments for each row execute function public.trg_notify();
drop trigger if exists trg_notify_lecture on public.lectures;
create trigger trg_notify_lecture after insert on public.lectures for each row execute function public.trg_notify();
drop trigger if exists trg_notify_quiz on public.quiz_questions;
create trigger trg_notify_quiz after insert on public.quiz_questions for each row execute function public.trg_notify();
drop trigger if exists trg_notify_grade on public.submissions;
create trigger trg_notify_grade after update on public.submissions for each row execute function public.trg_notify();
drop trigger if exists trg_notify_post on public.posts;
create trigger trg_notify_post after insert on public.posts for each row execute function public.trg_notify();
drop trigger if exists trg_notify_comment on public.comments;
create trigger trg_notify_comment after insert on public.comments for each row execute function public.trg_notify();
drop trigger if exists trg_notify_board on public.board_posts;
create trigger trg_notify_board after insert on public.board_posts for each row execute function public.trg_notify();

-- ---------------------------------------------------------------------
-- 7. 강의 평가 설문 (익명: 교수자는 평균과 의견만 봄)
--    ratings: 5개 문항 점수 배열 [1~5, ...]
-- ---------------------------------------------------------------------
create table if not exists public.course_evaluations (
  id          bigint generated always as identity primary key,
  course_id   bigint not null references public.courses(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  ratings     jsonb not null,
  comment     text not null default '',
  created_at  timestamptz not null default now(),
  unique (course_id, student_id),
  check (jsonb_typeof(ratings) = 'array' and jsonb_array_length(ratings) = 5
         and not jsonb_path_exists(ratings, '$[*] ? (@ < 1 || @ > 5)'))
);

alter table public.course_evaluations enable row level security;
drop policy if exists evaluations_select on public.course_evaluations;
create policy evaluations_select on public.course_evaluations for select to authenticated
  using (student_id = auth.uid());
drop policy if exists evaluations_insert on public.course_evaluations;
create policy evaluations_insert on public.course_evaluations for insert to authenticated
  with check (
    student_id = auth.uid() and public.is_enrolled(course_id)
    and exists (select 1 from courses c where c.id = course_id and c.eval_open)
  );

create or replace function public.course_eval_summary(cid bigint)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_course_instructor(cid) or public.is_admin()) then
    raise exception '담당 교수자와 관리자만 볼 수 있습니다.';
  end if;
  return json_build_object(
    'count', (select count(*) from course_evaluations where course_id = cid),
    'enrolled', (select count(*) from enrollments where course_id = cid),
    'avg', (select json_agg(a order by i) from (
              select i, round(avg((e.ratings ->> (i - 1))::numeric), 2) as a
              from course_evaluations e cross join generate_series(1, 5) i
              where e.course_id = cid group by i) x),
    'comments', (select coalesce(json_agg(comment order by md5(id::text)), '[]'::json)
                 from course_evaluations where course_id = cid and comment <> '')
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 8. 관리자 통계
-- ---------------------------------------------------------------------
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 볼 수 있습니다.'; end if;
  return json_build_object(
    'roles', (select coalesce(json_object_agg(role, n), '{}'::json) from (select role, count(*) n from profiles group by role) x),
    'course_status', (select coalesce(json_object_agg(status, n), '{}'::json) from (select status, count(*) n from courses group by status) x),
    'totals', json_build_object(
      'enrollments', (select count(*) from enrollments),
      'lectures', (select count(*) from lectures),
      'completions', (select count(*) from lecture_progress),
      'submissions', (select count(*) from submissions),
      'attempts', (select count(*) from quiz_attempts)
    ),
    'departments', (select coalesce(json_agg(x), '[]'::json) from (
        select coalesce(c.department, 'other') as dept, count(distinct c.id) as courses, count(e.id) as enrollments
        from courses c left join enrollments e on e.course_id = c.id
        where c.status = 'approved' group by 1) x),
    'avg_progress', (select round(avg(pct)) from (
        select (select count(*) from lecture_progress p join lectures l on l.id = p.lecture_id
                where l.course_id = e.course_id and p.student_id = e.student_id) * 100.0
               / nullif((select count(*) from lectures l where l.course_id = e.course_id), 0) as pct
        from enrollments e) y where pct is not null),
    'signups', (select coalesce(json_agg(x order by x.week), '[]'::json) from (
        select date_trunc('week', created_at)::date as week, count(*) as n
        from profiles where created_at > now() - interval '12 weeks' group by 1) x),
    'top_courses', (select coalesce(json_agg(x), '[]'::json) from (
        select c.id, c.title, p.name as instructor, count(e.id) as enrollments,
               (select count(*) from lectures l where l.course_id = c.id) as lectures
        from courses c join profiles p on p.id = c.instructor_id
        left join enrollments e on e.course_id = c.id
        where c.status = 'approved'
        group by c.id, p.name order by count(e.id) desc, c.created_at limit 5) x)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 9. API 접근 권한
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.lecture_watch, public.lecture_materials, public.quiz_sessions,
  public.notifications, public.course_evaluations to authenticated;
grant execute on function public.start_quiz(bigint) to authenticated;
grant execute on function public.submit_quiz(bigint, jsonb) to authenticated;
grant execute on function public.quiz_review(bigint) to authenticated;
grant execute on function public.course_eval_summary(bigint) to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- 확인: 아래 표에 새 테이블 5개가 모두 보이면 성공
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('lecture_watch', 'lecture_materials', 'quiz_sessions', 'notifications', 'course_evaluations')
order by table_name;
