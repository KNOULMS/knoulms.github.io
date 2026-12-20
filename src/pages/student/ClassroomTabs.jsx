import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

// 강의실 > 과제 탭
export function AssignmentList({ courseId }) {
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('assignments')
      .select('*, submissions(score, submitted_at, student_id)')
      .eq('course_id', courseId)
      .eq('submissions.student_id', user.id)
      .order('created_at')
      .then(({ data, error }) => {
        setError(error)
        setList(data ?? [])
      })
  }, [courseId, user.id])

  if (!list) return <Loading />
  return (
    <div className="space-y-2">
      <ErrorBox error={error} />
      {list.length === 0 ? (
        <Empty>{t("등록된 과제가 없습니다.")}</Empty>
      ) : (
        list.map((a) => {
          const s = a.submissions?.[0]
          const overdue = a.due_at && new Date() > new Date(a.due_at)
          const badge = !s
            ? overdue
              ? [t("마감"), 'bg-red-50 text-red-700']
              : [t("미제출"), 'bg-slate-100 text-slate-600']
            : s.score !== null
              ? [t("{score}/{max_score}점", { score: s.score, max_score: a.max_score }), 'bg-green-50 text-green-700']
              : [t("제출 완료"), 'bg-blue-50 text-blue-700']
          return (
            <Link key={a.id} to={`/assignments/${a.id}`} className="card flex items-center gap-3 p-4 transition hover:border-blue-300">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{a.title}</p>
                <p className="text-xs text-slate-500">{t("마감 {due}", { due: a.due_at ? formatDateTime(a.due_at) : t("없음") })}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badge[1]}`}>{badge[0]}</span>
            </Link>
          )
        })
      )}
    </div>
  )
}

// 강의실 > 퀴즈 탭
export function QuizList({ courseId }) {
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('quizzes')
      .select('*, quiz_questions(count), quiz_attempts(score, max_score, student_id)')
      .eq('course_id', courseId)
      .eq('quiz_attempts.student_id', user.id)
      .order('created_at')
      .then(({ data, error }) => {
        setError(error)
        setList(data ?? [])
      })
  }, [courseId, user.id])

  if (!list) return <Loading />
  const visible = list.filter((q) => (q.quiz_questions?.[0]?.count ?? 0) > 0)
  return (
    <div className="space-y-2">
      <ErrorBox error={error} />
      {visible.length === 0 ? (
        <Empty>{t("등록된 퀴즈가 없습니다.")}</Empty>
      ) : (
        visible.map((q) => {
          const at = (q.quiz_attempts ?? []).reduce((m, a) => (!m || a.score > m.score ? a : m), null)
          const used = q.quiz_attempts?.length ?? 0
          const more = used < (q.max_attempts ?? 1) && !(q.due_at && new Date() > new Date(q.due_at))
          return (
            <Link key={q.id} to={`/quizzes/${q.id}`} className="card flex items-center gap-3 p-4 transition hover:border-blue-300">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{q.title}</p>
                <p className="text-xs text-slate-500">
                  {t("{n}문항", { n: q.quiz_questions?.[0]?.count ?? 0 })}
                  {q.time_limit_min ? ` · ${t("제한 {n}분", { n: q.time_limit_min })}` : ''}
                  {(q.max_attempts ?? 1) > 1 ? ` · ${t("응시 {used}/{max}회", { used, max: q.max_attempts })}` : ''}
                  {q.due_at ? ` · ${t("마감 {due}", { due: formatDateTime(q.due_at) })}` : ''}
                </p>
              </div>
              {at ? (
                <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                  {t("{score}/{max_score}점", { score: at.score, max_score: at.max_score })}{more ? ` · ${t("재응시 가능")}` : ''}
                </span>
              ) : q.due_at && new Date() > new Date(q.due_at) ? (
                <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">{t("마감")}</span>
              ) : (
                <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{t("응시하기")}</span>
              )}
            </Link>
          )
        })
      )}
    </div>
  )
}
