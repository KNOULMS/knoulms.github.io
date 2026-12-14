import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox, Loading, StatusBadge } from '../../components/ui'
import { t } from '../../i18n'

// 강좌 상세 + 수강신청·취소
export default function CourseDetail() {
  const { courseId } = useParams()
  const { user, role } = useAuth()
  const [course, setCourse] = useState(undefined)
  const [enrolled, setEnrolled] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [c, e] = await Promise.all([
      supabase
        .from('courses')
        .select('*, instructor:profiles(name, email), lectures(id, week, title, sort_order), enrollment_count')
        .eq('id', courseId)
        .maybeSingle(),
      supabase.from('enrollments').select('id').eq('course_id', courseId).eq('student_id', user.id).maybeSingle(),
    ])
    setError(c.error || e.error)
    setCourse(c.data)
    setEnrolled(!!e.data)
  }, [courseId, user.id])

  useEffect(() => {
    load()
  }, [load])

  const enroll = async () => {
    setBusy(true)
    const { error } = await supabase.from('enrollments').insert({ course_id: course.id, student_id: user.id })
    setBusy(false)
    if (error) return setError(error)
    load()
  }

  const cancel = async () => {
    if (!confirm(t("수강을 취소할까요?\n다시 신청할 수 있지만, 과제·퀴즈 기록은 그대로 남습니다."))) return
    setBusy(true)
    const { error } = await supabase.from('enrollments').delete().eq('course_id', course.id).eq('student_id', user.id)
    setBusy(false)
    if (error) return setError(error)
    load()
  }

  if (course === undefined) return <Loading />
  if (!course) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{t("강좌를 찾을 수 없습니다.")}</p>
        <Link to="/courses" className="btn-secondary mt-4">{t("강좌 목록")}</Link>
      </div>
    )
  }

  const isOwner = course.instructor_id === user.id
  const lectures = [...(course.lectures ?? [])].sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id)
  const weeks = lectures.reduce((acc, l) => {
    ;(acc[l.week] ??= []).push(l)
    return acc
  }, {})

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/courses" className="text-sm text-slate-500 hover:underline">{t("← 강좌 목록")}</Link>

      <div className="card mt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900">{course.title}</h1>
          {course.status !== 'approved' && <StatusBadge status={course.status} />}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {t("{name} 교수 · 강의 {lectures}개 · 수강생 {students}명", { name: course.instructor?.name ?? '', lectures: lectures.length, students: course.enrollment_count ?? 0 })}
        </p>
        <p className="mt-4 whitespace-pre-wrap text-slate-700">{course.description || t("강좌 소개가 없습니다.")}</p>

        <ErrorBox error={error} />

        <div className="mt-6 flex flex-wrap gap-2">
          {role === 'student' &&
            (enrolled ? (
              <>
                <Link to={`/learn/${course.id}`} className="btn-primary">{t("강의실 입장")}</Link>
                <button className="btn-secondary" onClick={cancel} disabled={busy}>{t("수강 취소")}</button>
              </>
            ) : (
              <button className="btn-primary" onClick={enroll} disabled={busy || course.status !== 'approved'}>
                {busy ? t("처리 중…") : t("수강신청")}
              </button>
            ))}
          {(isOwner || role === 'admin') && <Link to={`/teach/${course.id}`} className="btn-secondary">{t("강좌 관리")}</Link>}
          {role !== 'student' && !isOwner && role !== 'admin' && (
            <p className="text-sm text-slate-400">{t("수강신청은 학생 계정에서 할 수 있습니다.")}</p>
          )}
        </div>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-bold">{t("강의 계획")}</h2>
      {lectures.length === 0 ? (
        <p className="card text-sm text-slate-500">{t("아직 등록된 강의가 없습니다.")}</p>
      ) : (
        <div className="card divide-y divide-slate-100 p-0">
          {Object.entries(weeks).map(([week, items]) => (
            <div key={week} className="flex gap-4 px-5 py-3">
              <span className="w-12 shrink-0 text-sm font-bold text-blue-800">{t("{week}주차", { week })}</span>
              <ul className="min-w-0 flex-1 space-y-1 text-sm">
                {items.map((l) => (
                  <li key={l.id} className="truncate">{l.title}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
