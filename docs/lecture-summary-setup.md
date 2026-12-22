# AI 강의 정리 설치

강의 등록 → AI(Gemini)가 YouTube 공개 영상을 읽고 초안 작성 → 교수자가 확인·공개 → 시청을 완료한 학생에게 표시.
아래 3가지는 한 번만 하면 됩니다. **AI 키는 채팅·코드·GitHub 에 넣지 마세요.**

## 1. 데이터베이스
Supabase → **SQL Editor** → `supabase/lecture_summary.sql` 내용 전체를 붙여 넣고 실행 (advanced.sql 실행 후)

## 2. AI 키
1. Google AI Studio(https://aistudio.google.com) → **Get API key** 에서 키를 만듭니다.
2. Supabase → **Edge Functions** → **Secrets** → Key `GEMINI_API_KEY`, Value 에 키를 넣고 Save

- 무료 등급은 YouTube 영상을 하루 8시간까지 읽을 수 있고, 입력 내용이 Google 서비스 개선에 쓰일 수 있습니다.
- 유료 등급을 쓰면 AI Studio 에서 월 지출 한도를 함께 정해 두세요.

## 3. 서버 기능
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**
2. 기능 이름: `lecture-summary` (정확히 이 이름)
3. 편집기의 예제 코드를 모두 지우고 `supabase/functions/lecture-summary/index.ts` 내용 전체를 붙여 넣기
4. **Deploy function**

## 확인
교수자로 로그인 → 강좌 → [강의] → 강의의 [AI 정리] → [AI 정리 만들기].
실패하면 Supabase → Edge Functions → lecture-summary → **Logs** 에 이유가 나옵니다.

## 참고
- "공개" 영상만 됩니다 ("일부 공개"·"비공개" 불가).
- 모델을 바꾸려면 Secrets 에 `GEMINI_MODEL` 을 추가합니다 (기본 `gemini-3.8-flash`).
- 실제 사용량(토큰)은 Logs 의 `usage` 줄에 남습니다.
