# 매뉴얼 챗봇 연결 (axcms + Flowise)

LMS 화면 오른쪽 아래 💬 버튼이 Flowise 챗플로우의 Prediction API를 부릅니다.
`POST {Flowise 주소}/api/v1/prediction/{chatflow ID}`, 본문 `{ "question": "...", "chatId": "..." }`.
답변은 응답의 `text`를 씁니다. 같은 대화는 처음 받은 `chatId`를 다시 보내서 이어 갑니다.

## 1. 지식 문서 (axcms)
- `docs/chatbot/lms-manual.md` 를 axcms에 올리고, Flowise 챗플로우의 문서 검색(Retriever)이 이 문서를 쓰게 합니다.
- 사이트 기능이 바뀌면 이 문서도 고쳐서 다시 올립니다.

## 2. 챗플로우 설정 (Flowise)
- **API 키를 걸지 않습니다.** 사이트는 GitHub Pages(정적 사이트)라 키를 숨길 곳이 없습니다. 키를 넣으면 누구나 페이지 소스에서 볼 수 있습니다.
- 대신 챗플로우 설정(Configuration)에서 다음을 켭니다.
  - **Rate Limit**: 예) 60초에 10회. 초과하면 LMS 화면에 "질문이 너무 많습니다"가 나옵니다(429).
  - **Allowed Domains**: `https://knoulms.github.io` (개발할 때는 `http://localhost:5173` 도)
- Flowise 서버의 **CORS** 설정에 위 두 주소가 허용되어야 합니다 (환경변수 `CORS_ORIGINS`).
- 대화 기억(Memory)을 쓰면 `chatId`로 이어지는 대화를 기억합니다.

### 시스템 프롬프트 예시
```
너는 "방송통신대학 LMS"의 사용법을 안내하는 도우미다.
- 반드시 제공된 매뉴얼 문서에 있는 내용으로만 답한다. 문서에 없으면 "매뉴얼에 없는 내용입니다. 관리자나 교수자에게 문의해 주세요."라고 답한다.
- 버튼·메뉴 이름은 [강좌 목록]처럼 대괄호로 쓰고, 순서가 있으면 번호 목록으로 짧게 답한다.
- 질문한 사람의 언어(한국어, English, 中文, 日本語)로 답한다.
- 성적·출석 결과를 바꿔 주거나 개인 정보를 알려 줄 수 없다. 그런 요청은 교수자·관리자에게 안내한다.
- 강좌 내용(학습 질문) 자체는 답하지 않고 강좌의 [질문 게시판]을 안내한다.
```

## 3. LMS에 주소 넣기
두 값은 브라우저에 공개되는 값입니다 (비밀번호·키 아님).

| 이름 | 예시 |
|---|---|
| `VITE_FLOWISE_HOST` | `https://flowise.example.com` (끝에 / 없이) |
| `VITE_FLOWISE_CHATFLOW_ID` | `a1b2c3d4-...` (챗플로우 주소 끝의 ID) |

- **내 컴퓨터**: `.env.local` 에 두 줄을 추가하고 `npm run dev` 를 다시 시작합니다.
- **실제 사이트**: GitHub 저장소 → Settings → Secrets and variables → Actions → **Variables** 탭 → New repository variable 로 두 값을 등록한 뒤 다시 배포합니다.
- 값이 없으면 챗봇 버튼이 나오지 않습니다.
