import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import ProgressBar from '../../components/ProgressBar'
import Avatar from '../../components/Avatar'
import { groupByDepartment } from '../../lib/departments'
import { t } from '../../i18n'
import StudentDashboard from '../../components/StudentDashboard'

const COURSE = 'id, title, status, created_at, instructor_id, lectures(id)'

// 수강 강좌 조회. 사진·학과 SQL 이 아직 없으면 되는 조합으로 다시 조회
async function loadEnrollments(userId) {
  const run = (course) =>
    supabase
      .from('enrollments')
      .select(`created_at, course:courses(${course})`)
      .eq('student_id', userId)
      .order('created_at', { ascending: false })
  let r = await run(`${COURSE}, department, instructor:profiles(name, avatar_url)`)
  if (r.error && /avatar_url/.test(r.error.message ?? '')) r = await run(`${COURSE}, department, instructor:profiles(name)`)
  if (r.error && /department/.test(r.error.message ?? '')) r = await run(`${COURSE}, instructor:profiles(name)`)
  return r
}

// 강좌 카드 (진도율 포함)
function CourseCard({ c }) {
  return (
    <Link to={`/learn/${c.id}`} className="card flex flex-col transition hover:border-blue-300 hover:shadow-md">
      <h3 className="font-semibold text-slate-900">{c.title}</h3>
      <p className="mt-1 flex-1 text-xs text-slate-500">{t("강의 {n}개", { n: c.total })}</p>
      <ProgressBar done={c.done} total={c.total} className="mt-4" />
    </Link>
  )
}

// 교수 한 명 + 그 교수의 수강 강좌들
function ProfessorBlock({ p }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Avatar name={p.name} src={p.avatar} className="h-12 w-12 text-lg" />
        <div>
          <h3 className="font-bold text-slate-900">{t("{name} 교수", { name: p.name })}</h3>
          <p className="text-xs text-slate-500">{t("수강 중 {n}개", { n: p.courses.length })}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {p.courses.map((c) => <CourseCard key={c.id} c={c} />)}
      </div>
    </section>
  )
}

// 학생: 내 강의실 (수강 중인 강좌를 학과 → 교수별로 + 진도율)
export default function MyClassroom() {
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('all')

  useEffect(() => {
    Promise.all([
      loadEnrollments(user.id),
      supabase.from('lecture_progress').select('lecture_id').eq('student_id', user.id),
    ]).then(([e, p]) => {
      setError(e.error || p.error)
      const done = new Set((p.data ?? []).map((r) => r.lecture_id))
      setItems(
        (e.data ?? [])
          .filter((r) => r.course) // 관리자가 비공개 처리한 강좌는 제외
          .map((r) => {
            const ids = r.course.lectures.map((l) => l.id)
            return {
              ...r.course,
              instructor_name: r.course.instructor?.name ?? '',
              instructor_avatar: r.course.instructor?.avatar_url ?? null,
              total: ids.length,
              done: ids.filter((id) => done.has(id)).length,
            }
          })
      )
    })
  }, [user.id])

  // 학생이 신청한 강좌가 있는 학과·교수만
  const groups = useMemo(() => (items ? groupByDepartment(items).filter((g) => g.professors.length) : []), [items])
  const shown = tab === 'all' ? groups : groups.filter((g) => g.dept.code === tab)
  const count = (g) => g.professors.reduce((s, p) => s + p.courses.length, 0)

  const tabClass = (on) =>
    `shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${on ? 'bg-blue-900 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:text-blue-800'}`

  return (
    <div>
      <h1 className="page-title">{t("내 강의실")}</h1>
      <div className="mb-8"><StudentDashboard /></div>
      <ErrorBox error={error} />
      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty>
          {t("수강 중인 강좌가 없습니다.")}{' '}
          <Link to="/courses" className="font-medium text-blue-700 hover:underline">{t("강좌 목록에서 수강신청하세요.")}</Link>
        </Empty>
      ) : (
        <>
          {groups.length > 1 && (
            <div role="tablist" aria-label={t("학과")} className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              <button type="button" role="tab" aria-selected={tab === 'all'} className={tabClass(tab === 'all')} onClick={() => setTab('all')}>
                {t("전체")} <span className="opacity-70">{items.length}</span>
              </button>
              {groups.map((g) => (
                <button key={g.dept.code} type="button" role="tab" aria-selected={tab === g.dept.code}
                  className={tabClass(tab === g.dept.code)} onClick={() => setTab(g.dept.code)}>
                  {t(g.dept.name)} <span className="opacity-70">{count(g)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-10">
            {shown.map((g) => (
              <section key={g.dept.code} aria-label={t(g.dept.name)}>
                <h2 className="mb-4 flex items-baseline gap-2 border-l-4 border-blue-700 pl-3 text-lg font-bold text-blue-900">
                  {t(g.dept.name)}
                  {g.dept.college && <span className="text-xs font-medium text-slate-400">{t(g.dept.college)}</span>}
                </h2>
                <div className="space-y-4">
                  {g.professors.map((p) => <ProfessorBlock key={p.id} p={p} />)}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
