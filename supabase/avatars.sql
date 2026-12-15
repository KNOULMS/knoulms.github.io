-- 교수 프로필 사진
-- · 교수자·관리자가 [내 정보]에서 자기 사진을 올리고 바꾸고 지울 수 있음
-- · 사진은 누구나 볼 수 있음 (강좌 목록 교수 카드에 표시)
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- departments.sql 을 먼저 실행해 두어야 합니다.

-- 1) 프로필에 사진 주소 항목 추가
alter table public.profiles add column if not exists avatar_url text;

-- 2) 사진 저장소: 공개, 파일당 2MB, 이미지 파일만
--    파일 경로 규칙: {교수id}/avatar.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 교수자·관리자만, 자기 폴더({본인id}/...)에만 올리기·바꾸기·지우기
drop policy if exists "avatars: own upload" on storage.objects;
create policy "avatars: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and (public.is_instructor() or public.is_admin()));

drop policy if exists "avatars: own update" on storage.objects;
create policy "avatars: own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
         and (public.is_instructor() or public.is_admin()));

drop policy if exists "avatars: own delete" on storage.objects;
create policy "avatars: own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: read" on storage.objects;
create policy "avatars: read" on storage.objects for select
  to anon, authenticated using (bucket_id = 'avatars');

-- 3) 메인화면 공개 목록에 교수 사진 주소도 함께 돌려줌
create or replace function public.public_catalog()
returns json
language sql stable security definer set search_path = public
as $$
  select coalesce(json_agg(c order by c.created_at desc), '[]'::json)
  from (
    select co.id, co.title, co.description, co.created_at, co.department,
           co.instructor_id,
           p.name as instructor_name,
           p.avatar_url as instructor_avatar,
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
