-- =====================================================================
-- 강좌별 학습 AI 용 상세 문서 (2026-12)
--  강의 정리와 함께 만들어지는 구간별 문서. 교수자가 확인·공개한 뒤 챗봇 지식으로 사용
-- Supabase SQL Editor 에서 한 번 실행하세요. (여러 번 실행해도 안전)
-- lecture_summary.sql 을 먼저 실행해 두어야 합니다.
-- =====================================================================
alter table public.lecture_summaries add column if not exists notes text not null default '';  -- '## 소주제 (분:초~분:초)' 아래 설명
grant update (notes) on public.lecture_summaries to authenticated;
notify pgrst, 'reload schema';
