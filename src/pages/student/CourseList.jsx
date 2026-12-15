import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { deptName } from '../../lib/departments'
import DepartmentBrowser from '../../components/DepartmentBrowser'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import { t } from '../../i18n'

const FIELDS = 'id, title, description, created_at, instructor_id, instructor:profiles(name), lectures(id, week, sort_order, youtube_url), enrollment_count'

// 공개(승인)된 강좌 목록. 학과 항목이 아직 없으면(SQL 미실행) 학과 없이 조회
async function loadCourses() {
  const run = (fields) => supabase.from('courses').select(fields).eq('status', 'approved').order('created_at', { ascending: false })
  // 사진·학과 SQL 실행 여부에 따라 되는 조합으로 조회
  let r = await run(`${FIELDS.replace('profiles(name)', 'profiles(name, avatar_url)')}, department`)
  if (r.error && /avatar_url/.test(r.error.message ?? '')) r = await run(`${FIELDS}, department`)
  if (r.error && /department/.test(r.error.message ?? '')) r = await run(FIELDS)
  if (r.error) return { data: null, error: r.error }
  const data = r.data.map((c) => ({
    ...c,
    instructor_name: c.instructor?.name ?? '',
    instructor_avatar: c.instructor?.avatar_url ?? null,
    lectures: [...(c.lectures ?? [])].sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id),
  }))
  return { data, error: null }
}

// 강좌 목록: 학과 탭 → 학과별 교수자 차례대로. 검색하면 카드 목록으로
export default function CourseList() {
  const { user } = useAuth()
  const [courses, setCourses] = useState(null)
  const [enrolled, setEnrolled] = useState(new Set())
  const [q, setQ] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([loadCourses(), supabase.from('enrollments').select('course_id').eq('student_id', user.id)]).then(([c, e]) => {
      setError(c.error || e.error)
      setCourses(c.data ?? [])
      setEnrolled(new Set((e.data ?? []).map((r) => r.course_id)))
    })
  }, [user.id])

  const keyword = q.trim().toLowerCase()
  const list = useMemo(
    () =>
      (courses ?? []).filter(
        (c) =>
          c.title.toLowerCase().includes(keyword) ||
          c.instructor_name.toLowerCase().includes(keyword) ||
          deptName(c.department).toLowerCase().includes(keyword)
      ),
    [courses, keyword]
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title mb-0">{t("강좌 목록")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("학과를 고르면 교수님별 강좌를 차례대로 볼 수 있습니다.")}</p>
        </div>
        <input className="input sm:max-w-xs" placeholder={t("강좌명·교수자·학과 검색")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ErrorBox error={error} />
      {!courses ? (
        <Loading />
      ) : courses.length === 0 ? (
        <Empty>{t("아직 공개된 강좌가 없습니다.")}</Empty>
      ) : !keyword ? (
        <DepartmentBrowser courses={courses} enrolled={enrolled} />
      ) : list.length === 0 ? (
        <Empty>{t("검색 결과가 없습니다.")}</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <Link key={c.id} to={`/courses/${c.id}`} className="card flex flex-col transition hover:border-blue-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{c.title}</h2>
                {enrolled.has(c.id) && <span className="chip shrink-0 bg-blue-50 text-blue-700">{t("수강 중")}</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">{deptName(c.department)} · {t("{name} 교수", { name: c.instructor_name })}</p>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">{c.description || t("설명 없음")}</p>
              <div className="mt-4 flex gap-4 text-xs text-slate-400">
                <span>{t("강의 {n}개", { n: c.lectures.length })}</span>
                <span>{t("수강생 {n}명", { n: c.enrollment_count ?? 0 })}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
