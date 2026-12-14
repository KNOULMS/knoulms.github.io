import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import { t } from '../../i18n'

// 공개(승인)된 강좌 목록
export default function CourseList() {
  const { user } = useAuth()
  const [courses, setCourses] = useState(null)
  const [enrolled, setEnrolled] = useState(new Set())
  const [q, setQ] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([
      supabase
        .from('courses')
        .select('id, title, description, created_at, instructor:profiles(name), lectures(count), enrollment_count')
        .eq('status', 'approved')
        .order('created_at', { ascending: false }),
      supabase.from('enrollments').select('course_id').eq('student_id', user.id),
    ]).then(([c, e]) => {
      setError(c.error || e.error)
      setCourses(c.data ?? [])
      setEnrolled(new Set((e.data ?? []).map((r) => r.course_id)))
    })
  }, [user.id])

  const list = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (courses ?? []).filter(
      (c) => !k || c.title.toLowerCase().includes(k) || (c.instructor?.name ?? '').toLowerCase().includes(k)
    )
  }, [courses, q])

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">{t("강좌 목록")}</h1>
        <input className="input max-w-xs" placeholder={t("강좌명·교수자 검색")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ErrorBox error={error} />
      {!courses ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>{q ? t("검색 결과가 없습니다.") : t("아직 공개된 강좌가 없습니다.")}</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <Link key={c.id} to={`/courses/${c.id}`} className="card flex flex-col transition hover:border-blue-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{c.title}</h2>
                {enrolled.has(c.id) && (
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">{t("수강 중")}</span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">{t("{name} 교수", { name: c.instructor?.name ?? "" })}</p>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">{c.description || t("설명 없음")}</p>
              <div className="mt-4 flex gap-4 text-xs text-slate-400">
                <span>{t("강의 {n}개", { n: c.lectures?.[0]?.count ?? 0 })}</span>
                <span>{t("수강생 {n}명", { n: c.enrollment_count ?? 0 })}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
