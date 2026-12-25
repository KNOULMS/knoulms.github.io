# 강좌 학습 AI 설치

수강생 질문 → 서버 기능 `course-chat`(수강생 확인, 강좌 문서만 검색하도록 제한) → Flowise → 답변.
`docs/lecture-summary-setup.md` 의 AxCMS 자동 업로드까지 끝나 있어야 합니다. **키는 채팅·코드·GitHub 에 넣지 마세요.**

## 1. Flowise
1. **Chatflows → Add New** → 오른쪽 위 톱니바퀴 → **Load Chatflow** → `flowise/강좌 학습 AI Chatflow.json`
2. Azure ChatOpenAI, Azure OpenAI Embeddings (Weaviate 에 있으면 그것도) 의 **Connect Credential** 을 매뉴얼 챗봇과 같은 것으로 고르고 저장
   - 임베딩은 매뉴얼 챗봇과 반드시 같아야 검색됩니다.
3. 톱니바퀴 → **Configuration → Security → Override Configuration** 을 켜고, Weaviate 의 **weaviateFilter** 만 켠 뒤 저장
   - 기본 필터가 없는 문서 번호(0 으로만 된 UUID)를 가리키므로, 이 설정을 빠뜨리면 자료를 하나도 찾지 못합니다 (다른 강좌 자료가 새지 않게 하기 위함).
   - 필터는 `{"where": …}` 형식만 적용됩니다. 다른 형식은 오류 없이 무시되어 전체 문서가 검색되고, `And` 처럼 `operands` 로 묶는 조건은 서버 오류가 납니다.
4. 왼쪽 **API Keys** 에서 키를 새로 만들고, 챗플로우의 **`</>`** 에서 그 키를 선택
   - 키를 걸지 않으면 누구나 챗플로우를 직접 불러 강의 내용을 볼 수 있습니다. **Make Public** 도 켜지 않습니다.

## 2. Supabase
1. **SQL Editor** 에서 `supabase/course_chat.sql` 실행
2. **Edge Functions → Secrets**: `FLOWISE_COURSE_FLOW`(챗플로우 주소 끝의 번호), `FLOWISE_COURSE_KEY`(위에서 만든 키)
   - 선택: `COURSE_CHAT_LIMIT` (1인 하루 질문 수, 기본 50)
3. **Edge Functions → Deploy a new function → Via Editor**, 이름 `course-chat`, 코드는 `supabase/functions/course-chat/index.ts` 전체

## 확인
공개한 강의가 있는 강좌의 강의실에 **🎓 학습 AI** 버튼이 보입니다. 공개한 자료가 없거나 설치 전이면 숨겨집니다.
오류 코드: `filter` = Override Configuration 을 확인, `ai` = Flowise 오류(키·Credential), 자세한 이유는 course-chat 의 **Logs**.
