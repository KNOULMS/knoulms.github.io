import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { t } from '../i18n'

// 사용 매뉴얼 (STEP 3) — 로그인 없이 볼 수 있음. 탭: 시작하기 / 학생 / 교수자 / 관리자 / FAQ
// 역할별 바로가기: #/manual?role=student | instructor | admin | faq
const SITE_URL = 'https://knoulms.github.io'

// 언어를 바꾸면 다시 만들어지도록 함수로 둠
const getSections = () => [
  {
    key: 'start',
    label: t("시작하기"),
    body: (
      <>
        <H>{t("접속 주소")}</H>
        <p>
          {t("PC·휴대폰 브라우저(크롬, 엣지, 사파리, 삼성 인터넷)에서 아래 주소로 접속합니다. 별도 앱 설치는 필요 없습니다.")}{' '}
          <a href={SITE_URL} className="font-medium text-blue-700 hover:underline">{SITE_URL.replace('https://', '')}</a>
        </p>
        <Tip>{t("휴대폰에서는 브라우저 메뉴의 “홈 화면에 추가”를 누르면 앱처럼 바로 열 수 있습니다.")}</Tip>

        <H>{t("회원가입")}</H>
        <Steps items={[
          t("오른쪽 위 [회원가입]을 누릅니다."),
          t("이름, 이메일, 비밀번호(6자 이상)를 입력하고 [가입하기]를 누릅니다."),
          t("가입하면 바로 로그인되며, 모든 회원은 처음에 학생으로 등록됩니다."),
        ]} />
        <Tip>{t("교수자로 활동하려면 관리자에게 교수자 권한을 요청하세요. 관리자가 역할을 바꾸면 다시 접속했을 때 교수자 메뉴가 나타납니다.")}</Tip>

        <H>{t("로그인 · 로그아웃")}</H>
        <Steps items={[
          t("[로그인]에서 가입한 이메일과 비밀번호를 입력합니다."),
          t("로그아웃은 오른쪽 위 [로그아웃] (휴대폰은 ☰ 메뉴 안)에서 합니다."),
        ]} />

        <H>{t("내 정보")}</H>
        <p>{t("오른쪽 위 내 이름을 누르면 이름과 비밀번호를 바꿀 수 있습니다. 내 역할(학생/교수자/관리자)도 여기서 확인합니다.")}</p>

        <H>{t("역할별 메뉴")}</H>
        <Table rows={[
          [t("학생"), t("강좌 목록 · 내 강의실 · 내 성적")],
          [t("교수자"), t("강좌 목록 · 내 강좌 관리")],
          [t("관리자"), t("강좌 목록 · 사용자 관리 · 강좌 관리")],
        ]} />
        <Tip>{t("휴대폰에서는 오른쪽 위 ☰ 버튼을 누르면 메뉴가 펼쳐집니다.")}</Tip>
      </>
    ),
  },
  {
    key: 'student',
    label: t("학생"),
    body: (
      <>
        <H>{t("1. 수강신청")}</H>
        <Steps items={[
          t("[강좌 목록]에서 듣고 싶은 강좌를 누릅니다. 검색창으로 강좌명·교수자를 찾을 수 있습니다."),
          t("강좌 소개와 주차별 강의 계획을 확인하고 [수강신청]을 누릅니다."),
          t("신청한 강좌는 [내 강의실]에 나타납니다. 취소는 강좌 화면의 [수강 취소]로 합니다."),
        ]} />

        <H>{t("2. 강의 듣기 (진도율)")}</H>
        <Steps items={[
          t("[내 강의실] → 강좌를 누르면 강의실이 열립니다."),
          t("[강의] 탭에서 주차별 강의를 누르거나, [이어서 학습] 버튼으로 아직 안 본 강의부터 시작합니다."),
          t("영상을 실제로 90% 이상 재생하면 자동으로 “시청 완료” 됩니다. (앞으로 건너뛴 구간은 시청 시간에 들어가지 않습니다)"),
          t("직접 [시청 완료로 표시]를 눌러 완료할 수도 있습니다."),
        ]} />
        <Tip>{t("진도율 = 완료한 강의 수 ÷ 전체 강의 수. 내 강의실과 내 성적에서 확인합니다.")}</Tip>

        <H>{t("3. 과제 제출")}</H>
        <Steps items={[
          t("강의실 [과제] 탭에서 과제를 누릅니다."),
          t("내용을 입력하거나 파일(10MB 이하)을 첨부하고 [제출하기]를 누릅니다."),
          t("마감 전까지 [다시 제출]로 고칠 수 있습니다. 다시 제출하면 이전 점수·피드백은 초기화됩니다."),
          t("마감 후에도 제출은 되지만 “마감 후 제출”로 표시됩니다."),
          t("교수자가 채점하면 같은 화면에서 점수와 피드백을 볼 수 있습니다."),
        ]} />

        <H>{t("4. 퀴즈 응시")}</H>
        <Steps items={[
          t("강의실 [퀴즈] 탭에서 [응시하기]를 누릅니다."),
          t("객관식 문항에 답하고 [제출하기]를 누르면 즉시 자동 채점됩니다."),
          t("퀴즈는 1회만 응시할 수 있습니다. 제출 전에 답을 꼭 확인하세요."),
        ]} />

        <H>{t("5. 공지 · 질문 게시판")}</H>
        <Steps items={[
          t("[공지] 탭: 교수자가 올린 공지를 제목을 눌러 읽습니다."),
          t("[질문 게시판] 탭: [질문하기]로 글을 쓰고, 다른 글에 댓글을 달 수 있습니다."),
          t("내가 쓴 글·댓글은 수정·삭제할 수 있습니다."),
        ]} />

        <H>{t("6. 내 성적")}</H>
        <p>{t("상단 [내 성적]에서 강좌별 진도율, 과제 점수·피드백, 퀴즈 점수, 현재 총점을 한 번에 확인합니다.")}</p>
      </>
    ),
  },
  {
    key: 'instructor',
    label: t("교수자"),
    body: (
      <>
        <Tip>{t("교수자 메뉴가 보이지 않으면 관리자에게 교수자 권한을 요청하세요.")}</Tip>

        <H>{t("1. 강좌 만들기")}</H>
        <Steps items={[
          t("[내 강좌 관리] → [+ 새 강좌 만들기]"),
          t("강좌명과 소개를 입력하고 [강좌 만들기]를 누릅니다."),
          t("새 강좌는 “승인 대기” 상태입니다. 관리자가 승인하면 학생 강좌 목록에 공개됩니다."),
          t("승인 전에도 강의·과제·퀴즈를 미리 준비할 수 있습니다."),
        ]} />

        <H>{t("2. 주차별 강의 등록")}</H>
        <Steps items={[
          t("강좌를 눌러 운영 화면 → [강의] 탭"),
          t("주차, 강의 제목, YouTube 주소를 입력하고 [강의 추가]를 누릅니다. 주소가 맞으면 썸네일 미리보기가 나옵니다."),
          t("YouTube 영상은 “공개” 또는 “일부 공개”여야 재생됩니다. (비공개 영상은 재생 불가)"),
          t("등록한 강의는 [수정]·[삭제]할 수 있습니다."),
        ]} />

        <H>{t("3. 과제 출제 · 채점")}</H>
        <Steps items={[
          t("[과제] 탭 → [+ 새 과제]: 제목, 내용, 마감일시(선택), 만점을 입력합니다."),
          t("[제출물·채점]을 누르면 학생별 제출 내용과 첨부파일을 볼 수 있습니다."),
          t("점수와 피드백을 입력하고 [저장]을 누르면 학생에게 바로 보입니다."),
        ]} />

        <H>{t("4. 퀴즈 출제")}</H>
        <Steps items={[
          t("[퀴즈] 탭에서 퀴즈 제목을 입력하고 [+ 만들기]를 누릅니다."),
          t("문제와 보기(2~6개)를 입력하고, 정답 보기 왼쪽 동그라미를 선택한 뒤 배점을 정해 [문항 추가]를 누릅니다."),
          t("문항이 1개 이상 있어야 학생에게 퀴즈가 보입니다."),
          t("같은 화면 아래에서 학생별 응시 결과(점수)를 확인합니다."),
        ]} />
        <Tip>{t("정답은 학생에게 전달되지 않고 서버에서 채점됩니다. 응시가 시작된 뒤 문항을 바꿔도 이미 응시한 점수는 다시 계산되지 않습니다.")}</Tip>

        <H>{t("5. 공지 · 질문 게시판")}</H>
        <Steps items={[
          t("[공지] 탭 → [+ 공지 작성]으로 수강생 전체에게 알립니다."),
          t("[질문 게시판] 탭에서 학생 질문에 댓글로 답합니다. 교수자 댓글에는 “교수자” 표시가 붙습니다."),
          t("부적절한 글·댓글은 교수자가 삭제할 수 있습니다."),
        ]} />

        <H>{t("6. 수강생 · 성적")}</H>
        <p>{t("[수강생·성적] 탭에서 수강생별 진도율, 과제·퀴즈 점수, 합계를 표로 확인합니다.")}</p>
      </>
    ),
  },
  {
    key: 'admin',
    label: t("관리자"),
    body: (
      <>
        <H>{t("1. 사용자 관리")}</H>
        <Steps items={[
          t("[사용자 관리]에서 전체 회원을 보고, 이름·이메일로 검색하거나 역할별로 거를 수 있습니다."),
          t("역할 칸에서 학생 / 교수자 / 관리자를 고르면 바로 변경됩니다."),
          t("본인 역할은 실수 방지를 위해 바꿀 수 없습니다."),
          t("회원 계정 삭제는 Supabase 대시보드 → Authentication → Users 에서 합니다."),
        ]} />

        <H>{t("2. 강좌 승인 · 관리")}</H>
        <Steps items={[
          t("[강좌 관리]는 처음에 “승인 대기” 강좌를 보여줍니다."),
          t("[승인]하면 학생에게 공개, [반려]하면 비공개가 됩니다. 공개 중인 강좌도 [비공개(반려)]로 내릴 수 있습니다."),
          t("[삭제]는 강의·과제·퀴즈·수강 기록까지 모두 지우며 되돌릴 수 없습니다."),
          t("강좌명을 누르면 교수자 운영 화면을 그대로 볼 수 있습니다."),
        ]} />

        <H>{t("최초 관리자 지정")}</H>
        <p>{t("처음 한 명의 관리자는 Supabase SQL Editor 에서 {file} 을 실행해 지정합니다. 그 뒤로는 관리자 화면에서 역할을 바꿉니다.", { file: 'supabase/make_admin.sql' })}</p>
      </>
    ),
  },
  {
    key: 'faq',
    label: t("자주 묻는 질문"),
    body: (
      <>
        <Q q={t("강좌 목록에 강좌가 안 보여요.")}>{t("관리자 승인 전인 강좌는 학생에게 보이지 않습니다. 교수자는 [내 강좌 관리]에서 상태(승인 대기/공개/반려)를 확인하세요.")}</Q>
        <Q q={t("영상을 다 봤는데 완료가 안 돼요.")}>{t("건너뛰기 없이 90% 이상 재생해야 자동 완료됩니다. [시청 완료로 표시] 버튼으로 직접 완료할 수 있습니다.")}</Q>
        <Q q={t("영상이 재생되지 않아요.")}>{t("YouTube 영상이 비공개이거나 삭제되었을 수 있습니다. 교수자에게 문의하세요.")}</Q>
        <Q q={t("파일이 올라가지 않아요.")}>{t("파일은 10MB 이하만 제출할 수 있습니다. 큰 파일은 압축하거나 클라우드 링크를 내용에 적어 제출하세요.")}</Q>
        <Q q={t("퀴즈를 다시 보고 싶어요.")}>{t("퀴즈는 1회만 응시할 수 있습니다. 재응시가 필요하면 교수자에게 문의하세요.")}</Q>
        <Q q={t("교수자 메뉴가 안 보여요.")}>{t("관리자가 역할을 바꾼 뒤 새로고침(F5)하거나 다시 로그인하세요.")}</Q>
        <Q q={t("비밀번호를 바꾸고 싶어요.")}>{t("로그인 후 오른쪽 위 내 이름 → 내 정보 → 비밀번호 변경.")}</Q>
      </>
    ),
  },
]

function H({ children }) {
  return <h3 className="mt-8 mb-3 text-lg font-bold text-slate-900 first:mt-0">{children}</h3>
}
function Steps({ items }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-slate-700 marker:font-semibold marker:text-blue-700">
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ol>
  )
}
function Tip({ children }) {
  return <p className="my-3 rounded-lg border-l-4 border-blue-500 bg-blue-50 p-3 text-sm text-blue-900">💡 {children}</p>
}
function Table({ rows }) {
  return (
    <table className="w-full overflow-hidden rounded-lg border border-slate-200 text-sm">
      <tbody className="divide-y divide-slate-100">
        {rows.map(([a, b]) => (
          <tr key={a}><th className="w-24 bg-slate-50 px-3 py-2 text-left">{a}</th><td className="px-3 py-2">{b}</td></tr>
        ))}
      </tbody>
    </table>
  )
}
function Q({ q, children }) {
  return (
    <details className="group border-b border-slate-100 py-3">
      <summary className="cursor-pointer list-none font-medium text-slate-900">
        <span className="mr-2 text-blue-700">Q.</span>{q}
      </summary>
      <p className="mt-2 pl-6 text-sm text-slate-600">{children}</p>
    </details>
  )
}

export default function Manual() {
  const [params, setParams] = useSearchParams()
  const SECTIONS = getSections()
  const current = SECTIONS.find((s) => s.key === params.get('role')) ?? SECTIONS[0]

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [current.key])

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">{t("사용 매뉴얼")}</h1>
        <button className="btn-secondary print:hidden" onClick={() => window.print()}>
          {t("🖨️ 인쇄 · PDF 저장")}
        </button>
      </div>

      {/* 인쇄할 때는 모든 탭을 이어서 출력 */}
      <div className="hidden print:block">
        <p className="mb-4 text-sm text-slate-500">{t("방송통신대학 LMS")} · {SITE_URL}</p>
        {SECTIONS.map((s) => (
          <section key={s.key} className="mb-8 break-inside-avoid-page">
            <h2 className="mb-4 border-b border-slate-300 pb-2 text-xl font-bold text-blue-800">{s.label}</h2>
            {s.body}
          </section>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-[12rem_1fr] print:hidden">
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setParams({ role: s.key }, { replace: true })}
              className={`shrink-0 rounded-lg px-4 py-2 text-left text-sm font-medium ${
                current.key === s.key ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <article className="card leading-relaxed">
          <h2 className="mb-6 border-b border-slate-100 pb-3 text-xl font-bold text-blue-800">{current.label}</h2>
          {current.body}
        </article>
      </div>
      <p className="mt-6 text-center text-sm text-slate-500 print:hidden">
        {t("더 궁금한 점은 강좌의 질문 게시판을 이용하세요.")} <Link to="/" className="text-blue-700 hover:underline">{t("홈으로")}</Link>
      </p>
    </div>
  )
}
