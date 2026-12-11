# 방송통신대학 LMS

무들(Moodle)과 비슷한 원격 학습 관리 시스템(LMS) 심플 버전입니다.

- **사이트:** https://knoulms.github.io
- **사용 매뉴얼:** https://knoulms.github.io/#/manual
  - [학생용](https://knoulms.github.io/#/manual?role=student) · [교수자용](https://knoulms.github.io/#/manual?role=instructor) · [관리자용](https://knoulms.github.io/#/manual?role=admin) · [자주 묻는 질문](https://knoulms.github.io/#/manual?role=faq)

## 주요 기능

| 역할 | 할 수 있는 일 |
|---|---|
| 학생 | 수강신청, 강의(YouTube) 시청·진도율, 과제 제출, 퀴즈 응시, 성적 확인 |
| 교수자 | 강좌·주차별 강의 등록, 과제·퀴즈 출제, 채점·피드백, 공지 작성 |
| 관리자 | 사용자 역할 관리, 강좌 승인·삭제 |

공통: 이메일 회원가입·로그인, 강좌별 공지와 질문 게시판, 휴대폰 화면 지원.

## 기술 구성

React + Vite + Tailwind CSS (GitHub Pages 배포) · Supabase (로그인, PostgreSQL, 파일 저장)

## 개발자용

```powershell
npm install
copy .env.example .env.local   # Supabase URL과 publishable 키 입력
npm run dev                    # http://localhost:5173
```

- DB 설정: Supabase SQL Editor에서 `supabase/schema.sql` 실행, 점검은 `supabase/check.sql`
- 배포: `main` 브랜치에 push하면 GitHub Actions가 자동 배포 (저장소 Secrets에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 필요)
