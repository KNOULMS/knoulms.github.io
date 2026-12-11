-- =====================================================================
-- 방송통신대학 LMS — 데이터베이스 스키마 (1차)
-- 사용법: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체 붙여넣기 → Run
-- 여러 번 실행해도 안전하도록 작성했습니다 (if not exists / or replace / drop policy if exists).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------------

-- 회원 프로필 (auth.users 와 1:1). 역할: student / instructor / admin
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  name        text not null default '',
  role        text not null default 'student' check (role in ('student','instructor','admin')),
  created_at  timestamptz not null default now()
);

-- 강좌. 교수자가 만들면 pending → 관리자가 approved/rejected
create table if not exists public.courses (
  id             bigint generated always as identity primary key,
  title          text not null,
  description    text not null default '',
  instructor_id  uuid not null references public.profiles(id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 주차별 강의 (YouTube)
create table if not exists public.lectures (
  id           bigint generated always as identity primary key,
  course_id    bigint not null references public.courses(id) on delete cascade,
  week         int not null check (week >= 1),
  title        text not null,
  description  text not null default '',
  youtube_url  text not null,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

-- 수강신청
create table if not exists public.enrollments (
  id          bigint generated always as identity primary key,
  course_id   bigint not null references public.courses(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (course_id, student_id)
);

-- 강의 시청 완료 (진도율 계산용)
create table if not exists public.lecture_progress (
  lecture_id    bigint not null references public.lectures(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (lecture_id, student_id)
);

-- 과제
create table if not exists public.assignments (
  id           bigint generated always as identity primary key,
  course_id    bigint not null references public.courses(id) on delete cascade,
  title        text not null,
  description  text not null default '',
  due_at       timestamptz,
  max_score    int not null default 100 check (max_score > 0),
  created_at   timestamptz not null default now()
);

-- 과제 제출 (학생당 1건, 재제출은 덮어쓰기)
create table if not exists public.submissions (
  id             bigint generated always as identity primary key,
  assignment_id  bigint not null references public.assignments(id) on delete cascade,
  student_id     uuid not null references public.profiles(id) on delete cascade,
  content        text not null default '',
  file_path      text,
  file_name      text,
  submitted_at   timestamptz not null default now(),
  score          int,
  feedback       text,
  graded_at      timestamptz,
  unique (assignment_id, student_id)
);

-- 퀴즈
create table if not exists public.quizzes (
  id           bigint generated always as identity primary key,
  course_id    bigint not null references public.courses(id) on delete cascade,
  title        text not null,
  description  text not null default '',
  created_at   timestamptz not null default now()
);

-- 퀴즈 문항 (보기 options 는 문자열 배열)
create table if not exists public.quiz_questions (
  id          bigint generated always as identity primary key,
  quiz_id     bigint not null references public.quizzes(id) on delete cascade,
  question    text not null,
  options     jsonb not null default '[]'::jsonb,
  points      int not null default 1 check (points > 0),
  sort_order  int not null default 0
);

-- 정답은 별도 테이블 → 학생은 조회 불가 (교수자만)
create table if not exists public.quiz_answers (
  question_id   bigint primary key references public.quiz_questions(id) on delete cascade,
  answer_index  int not null check (answer_index >= 0)
);

-- 퀴즈 응시 결과 (학생당 1회). 직접 insert 불가, submit_quiz() 함수로만 생성
create table if not exists public.quiz_attempts (
  id            bigint generated always as identity primary key,
  quiz_id       bigint not null references public.quizzes(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  answers       jsonb not null default '{}'::jsonb,
  score         int not null default 0,
  max_score     int not null default 0,
  submitted_at  timestamptz not null default now(),
  unique (quiz_id, student_id)
);

-- 강좌 공지
create table if not exists public.notices (
  id          bigint generated always as identity primary key,
  course_id   bigint not null references public.courses(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  content     text not null default '',
  created_at  timestamptz not null default now()
);

-- 질문 게시판 글
create table if not exists public.posts (
  id          bigint generated always as identity primary key,
  course_id   bigint not null references public.courses(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  content     text not null default '',
  created_at  timestamptz not null default now()
);

-- 댓글
create table if not exists public.comments (
  id          bigint generated always as identity primary key,
  post_id     bigint not null references public.posts(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  content     text not null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_courses_instructor on public.courses(instructor_id);
create index if not exists idx_lectures_course on public.lectures(course_id, week, sort_order);
create index if not exists idx_enrollments_student on public.enrollments(student_id);
create index if not exists idx_assignments_course on public.assignments(course_id);
create index if not exists idx_quizzes_course on public.quizzes(course_id);
create index if not exists idx_quiz_questions_quiz on public.quiz_questions(quiz_id, sort_order);
create index if not exists idx_notices_course on public.notices(course_id, created_at desc);
create index if not exists idx_posts_course on public.posts(course_id, created_at desc);
create index if not exists idx_comments_post on public.comments(post_id, created_at);

-- ---------------------------------------------------------------------
-- 2. 권한 확인용 함수 (security definer: RLS 재귀 방지)
-- ---------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_instructor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('instructor','admin'));
$$;

create or replace function public.is_course_instructor(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from courses where id = cid and instructor_id = auth.uid());
$$;

create or replace function public.is_enrolled(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments where course_id = cid and student_id = auth.uid());
$$;

-- 강좌 구성원(수강생·담당 교수자·관리자)인가?
create or replace function public.is_course_member(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_course_instructor(cid) or public.is_enrolled(cid);
$$;

create or replace function public.is_course_approved(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from courses where id = cid and status = 'approved');
$$;

-- 강좌별 수강생 수 (학생은 남의 수강 기록을 못 보므로 집계 전용 함수)
-- API 에서 courses?select=*,enrollment_count 처럼 컬럼처럼 사용
create or replace function public.enrollment_count(c public.courses)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from enrollments where course_id = c.id;
$$;

-- ---------------------------------------------------------------------
-- 3. 트리거
-- ---------------------------------------------------------------------

-- 회원가입 시 프로필 자동 생성 (항상 student 로 시작)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 본인이 자기 역할·이메일을 바꾸지 못하게 막음 (관리자만 역할 변경 가능)
-- SQL Editor 에서 직접 실행하는 경우(auth.uid() 가 없음)는 허용 → 최초 관리자 지정용
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile on public.profiles;
create trigger trg_protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- 강좌 상태(승인)와 담당 교수자는 관리자만 변경. 새 강좌는 항상 승인 대기로 시작
create or replace function public.protect_course_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending';
      new.instructor_id := auth.uid();
    else
      new.status := old.status;
      new.instructor_id := old.instructor_id;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_course on public.courses;
create trigger trg_protect_course
  before insert or update on public.courses
  for each row execute function public.protect_course_status();

-- 학생은 점수·피드백을 건드릴 수 없고, 교수자는 제출 내용을 건드릴 수 없음
create or replace function public.protect_submission_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cid bigint;
begin
  select course_id into cid from assignments where id = new.assignment_id;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if public.is_course_instructor(cid) then
    -- 교수자: 채점 항목만 변경
    new.content := old.content;
    new.file_path := old.file_path;
    new.file_name := old.file_name;
    new.submitted_at := old.submitted_at;
    new.student_id := old.student_id;
    new.graded_at := now();
  else
    -- 학생: 제출 내용만 변경, 재제출하면 채점 초기화
    new.student_id := auth.uid();
    new.submitted_at := now();
    new.score := null;
    new.feedback := null;
    new.graded_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_submission on public.submissions;
create trigger trg_protect_submission
  before insert or update on public.submissions
  for each row execute function public.protect_submission_fields();

-- ---------------------------------------------------------------------
-- 4. 퀴즈 자동 채점 함수 (정답을 학생에게 노출하지 않고 서버에서 채점)
--    answers 형식: {"문항id": 선택한보기번호(0부터), ...}
-- ---------------------------------------------------------------------
create or replace function public.submit_quiz(p_quiz_id bigint, p_answers jsonb)
returns public.quiz_attempts
language plpgsql security definer set search_path = public as $$
declare
  cid bigint;
  v_score int := 0;
  v_max int := 0;
  r record;
  result public.quiz_attempts;
begin
  select course_id into cid from quizzes where id = p_quiz_id;
  if cid is null then
    raise exception '퀴즈를 찾을 수 없습니다.';
  end if;
  if not public.is_enrolled(cid) then
    raise exception '수강 중인 강좌의 퀴즈만 응시할 수 있습니다.';
  end if;
  if exists (select 1 from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid()) then
    raise exception '이미 응시한 퀴즈입니다.';
  end if;

  for r in
    select q.id, q.points, a.answer_index
    from quiz_questions q left join quiz_answers a on a.question_id = q.id
    where q.quiz_id = p_quiz_id
  loop
    v_max := v_max + r.points;
    if r.answer_index is not null
       and (p_answers ->> r.id::text) is not null
       and (p_answers ->> r.id::text)::int = r.answer_index then
      v_score := v_score + r.points;
    end if;
  end loop;

  insert into quiz_attempts (quiz_id, student_id, answers, score, max_score)
  values (p_quiz_id, auth.uid(), p_answers, v_score, v_max)
  returning * into result;
  return result;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. 행 단위 보안 (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.courses           enable row level security;
alter table public.lectures          enable row level security;
alter table public.enrollments       enable row level security;
alter table public.lecture_progress  enable row level security;
alter table public.assignments       enable row level security;
alter table public.submissions       enable row level security;
alter table public.quizzes           enable row level security;
alter table public.quiz_questions    enable row level security;
alter table public.quiz_answers      enable row level security;
alter table public.quiz_attempts     enable row level security;
alter table public.notices           enable row level security;
alter table public.posts             enable row level security;
alter table public.comments          enable row level security;

-- profiles: 로그인 사용자는 이름 조회 가능, 본인 수정, 관리자 전체 수정
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin());

-- courses: 승인된 강좌는 모두 조회, 본인 강좌·관리자는 전체 조회
drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated
  using (status = 'approved' or instructor_id = auth.uid() or public.is_admin());
drop policy if exists courses_insert on public.courses;
create policy courses_insert on public.courses for insert to authenticated
  with check (public.is_instructor());
drop policy if exists courses_update on public.courses;
create policy courses_update on public.courses for update to authenticated
  using (instructor_id = auth.uid() or public.is_admin());
drop policy if exists courses_delete on public.courses;
create policy courses_delete on public.courses for delete to authenticated
  using (public.is_admin());

-- lectures: 승인된 강좌의 강의 목록은 조회 가능(상세 화면용), 담당 교수자가 관리
drop policy if exists lectures_select on public.lectures;
create policy lectures_select on public.lectures for select to authenticated
  using (public.is_course_approved(course_id) or public.is_course_member(course_id));
drop policy if exists lectures_write on public.lectures;
create policy lectures_write on public.lectures for all to authenticated
  using (public.is_course_instructor(course_id) or public.is_admin())
  with check (public.is_course_instructor(course_id) or public.is_admin());

-- enrollments: 본인 신청·취소, 교수자/관리자 조회
drop policy if exists enrollments_select on public.enrollments;
create policy enrollments_select on public.enrollments for select to authenticated
  using (student_id = auth.uid() or public.is_course_instructor(course_id) or public.is_admin());
drop policy if exists enrollments_insert on public.enrollments;
create policy enrollments_insert on public.enrollments for insert to authenticated
  with check (student_id = auth.uid() and public.is_course_approved(course_id));
drop policy if exists enrollments_delete on public.enrollments;
create policy enrollments_delete on public.enrollments for delete to authenticated
  using (student_id = auth.uid() or public.is_admin());

-- lecture_progress: 본인 기록, 교수자 조회
drop policy if exists progress_select on public.lecture_progress;
create policy progress_select on public.lecture_progress for select to authenticated
  using (
    student_id = auth.uid() or public.is_admin()
    or exists (select 1 from lectures l where l.id = lecture_id and public.is_course_instructor(l.course_id))
  );
drop policy if exists progress_insert on public.lecture_progress;
create policy progress_insert on public.lecture_progress for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (select 1 from lectures l where l.id = lecture_id and public.is_enrolled(l.course_id))
  );
drop policy if exists progress_delete on public.lecture_progress;
create policy progress_delete on public.lecture_progress for delete to authenticated
  using (student_id = auth.uid());

-- assignments / quizzes / notices: 강좌 구성원 조회, 담당 교수자 관리
drop policy if exists assignments_select on public.assignments;
create policy assignments_select on public.assignments for select to authenticated
  using (public.is_course_member(course_id));
drop policy if exists assignments_write on public.assignments;
create policy assignments_write on public.assignments for all to authenticated
  using (public.is_course_instructor(course_id) or public.is_admin())
  with check (public.is_course_instructor(course_id) or public.is_admin());

drop policy if exists quizzes_select on public.quizzes;
create policy quizzes_select on public.quizzes for select to authenticated
  using (public.is_course_member(course_id));
drop policy if exists quizzes_write on public.quizzes;
create policy quizzes_write on public.quizzes for all to authenticated
  using (public.is_course_instructor(course_id) or public.is_admin())
  with check (public.is_course_instructor(course_id) or public.is_admin());

drop policy if exists notices_select on public.notices;
create policy notices_select on public.notices for select to authenticated
  using (public.is_course_member(course_id));
drop policy if exists notices_write on public.notices;
create policy notices_write on public.notices for all to authenticated
  using (public.is_course_instructor(course_id) or public.is_admin())
  with check ((public.is_course_instructor(course_id) or public.is_admin()) and author_id = auth.uid());

-- quiz_questions: 구성원 조회 / quiz_answers: 교수자만
drop policy if exists questions_select on public.quiz_questions;
create policy questions_select on public.quiz_questions for select to authenticated
  using (exists (select 1 from quizzes z where z.id = quiz_id and public.is_course_member(z.course_id)));
drop policy if exists questions_write on public.quiz_questions;
create policy questions_write on public.quiz_questions for all to authenticated
  using (exists (select 1 from quizzes z where z.id = quiz_id and (public.is_course_instructor(z.course_id) or public.is_admin())))
  with check (exists (select 1 from quizzes z where z.id = quiz_id and (public.is_course_instructor(z.course_id) or public.is_admin())));

drop policy if exists answers_all on public.quiz_answers;
create policy answers_all on public.quiz_answers for all to authenticated
  using (exists (select 1 from quiz_questions q join quizzes z on z.id = q.quiz_id
                 where q.id = question_id and (public.is_course_instructor(z.course_id) or public.is_admin())))
  with check (exists (select 1 from quiz_questions q join quizzes z on z.id = q.quiz_id
                 where q.id = question_id and (public.is_course_instructor(z.course_id) or public.is_admin())));

-- quiz_attempts: 본인·교수자 조회 (생성은 submit_quiz 함수로만)
drop policy if exists attempts_select on public.quiz_attempts;
create policy attempts_select on public.quiz_attempts for select to authenticated
  using (
    student_id = auth.uid() or public.is_admin()
    or exists (select 1 from quizzes z where z.id = quiz_id and public.is_course_instructor(z.course_id))
  );

-- submissions: 본인 제출·조회, 담당 교수자 조회·채점
drop policy if exists submissions_select on public.submissions;
create policy submissions_select on public.submissions for select to authenticated
  using (
    student_id = auth.uid() or public.is_admin()
    or exists (select 1 from assignments a where a.id = assignment_id and public.is_course_instructor(a.course_id))
  );
drop policy if exists submissions_insert on public.submissions;
create policy submissions_insert on public.submissions for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (select 1 from assignments a where a.id = assignment_id and public.is_enrolled(a.course_id))
  );
drop policy if exists submissions_update on public.submissions;
create policy submissions_update on public.submissions for update to authenticated
  using (
    student_id = auth.uid()
    or exists (select 1 from assignments a where a.id = assignment_id and public.is_course_instructor(a.course_id))
  );

-- posts / comments: 강좌 구성원 작성·조회, 작성자 수정·삭제, 교수자·관리자 삭제
drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated
  using (public.is_course_member(course_id));
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_course_member(course_id));
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid());
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid() or public.is_course_instructor(course_id) or public.is_admin());

drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id and public.is_course_member(p.course_id)));
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid()
              and exists (select 1 from posts p where p.id = post_id and public.is_course_member(p.course_id)));
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update to authenticated
  using (author_id = auth.uid());
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin()
         or exists (select 1 from posts p where p.id = post_id and public.is_course_instructor(p.course_id)));

-- ---------------------------------------------------------------------
-- 6. 과제 파일 저장소 (비공개, 파일당 10MB)
--    파일 경로 규칙: {학생id}/{과제id}/{파일명}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('submissions', 'submissions', false, 10485760)
on conflict (id) do update set file_size_limit = excluded.file_size_limit, public = false;

drop policy if exists "submission files: student upload" on storage.objects;
create policy "submission files: student upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "submission files: student update" on storage.objects;
create policy "submission files: student update" on storage.objects for update to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "submission files: student delete" on storage.objects;
create policy "submission files: student delete" on storage.objects for delete to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "submission files: read" on storage.objects;
create policy "submission files: read" on storage.objects for select to authenticated
  using (
    bucket_id = 'submissions' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.assignments a
        where a.id::text = (storage.foldername(name))[2]
          and public.is_course_instructor(a.course_id)
      )
    )
  );

-- ---------------------------------------------------------------------
-- 7. API 접근 권한 (실제 허용 범위는 위 RLS 정책이 결정)
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.submit_quiz(bigint, jsonb) to authenticated;
grant execute on function public.enrollment_count(public.courses) to authenticated;

-- =====================================================================
-- 끝. 최초 관리자 지정은 supabase/make_admin.sql 참고
-- =====================================================================
