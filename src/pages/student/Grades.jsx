import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import ProgressBar from '../../components/ProgressBar'
import { t } from '../../i18n'

// 학생: 내 성적·진도 (F8)
export default function Grades() {
  const { user } = useAuth()
  const [courses, setCourses] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    ;(async () => {
      const [en, pr, su, at] = await Promise.all([
        supabase
          .from('enrollments')
          .select('course:courses(id, title, lectures(id), assignments(id, title, max_score, created_at), quizzes(id, title, created_at, quiz_questions(points)))')
          .eq('student_id', user.id)
          .order('created_at'),
        supabase.from('lecture_progress').select('lecture_id').eq('student_id', user.id),
        supabase.from('submissions').select('assignment_id, score, feedback').eq('student_id', user.id),
        supabase.from('quiz_attempts').select('quiz_id, score, max_score').eq('student_id', user.id),
      ])
      setError(en.error || pr.error || su.error || at.error)
      const done = new Set((pr.data ?? []).map((r) => r.lecture_id))
      const subs = Object.fromEntries((su.data ?? []).map((r) => [r.assignment_id, r]))
      const atts = Object.fromEntries((at.data ?? []).map((r) => [r.quiz_id, r]))
      setCourses(
        (en.data ?? [])
          .map((r) => r.course)
          .filter(Boolean)
          .map((c) => {
            const byDate = (a, b) => new Date(a.created_at) - new Date(b.created_at)
            const assignments = [...c.assignments].sort(byDate).map((a) => ({ ...a, sub: subs[a.id] }))
            const quizzes = [...c.quizzes]
              .sort(byDate)
              .map((q) => ({ ...q, max: q.quiz_questions.reduce((s, x) => s + x.points, 0), att: atts[q.id] }))
              .filter((q) => q.max > 0)
            const score =
              assignments.reduce((s, a) => s + (a.sub?.score ?? 0), 0) + quizzes.reduce((s, q) => s + (q.att?.score ?? 0), 0)
            const max = assignments.reduce((s, a) => s + a.max_score, 0) + quizzes.reduce((s, q) => s + q.max, 0)
            return {
              ...c,
              assignments,
              quizzes,
              score,
              max,
              total: c.lectures.length,
              done: c.lectures.filter((l) => done.has(l.id)).length,
            }
          })
      )
    })()
  }, [user.id])

  return (
    <div>
      <h1 className="page-title">{t("내 성적")}</h1>
      <ErrorBox error={error} />
      {!courses ? (
        <Loading />
      ) : courses.length === 0 ? (
        <Empty>{t("수강 중인 강좌가 없습니다.")}</Empty>
      ) : (
        <div className="space-y-6">
          {courses.map((c) => (
            <section key={c.id} className="card">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <Link to={`/learn/${c.id}`} className="text-lg font-bold hover:underline">{c.title}</Link>
                  <p className="mt-1 text-sm text-slate-500">
                    {t("현재 점수")} <b className="text-xl text-blue-800">{c.score}</b> / {t("{n}점", { n: c.max })}
                  </p>
                </div>
                <ProgressBar done={c.done} total={c.total} className="w-full sm:w-64" />
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-600">{t("과제")}</h3>
                  {c.assignments.length === 0 ? (
                    <p className="text-sm text-slate-400">{t("과제 없음")}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                      {c.assignments.map((a) => (
                        <li key={a.id} className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Link to={`/assignments/${a.id}`} className="min-w-0 flex-1 truncate hover:underline">{a.title}</Link>
                            <span className="shrink-0 font-medium">
                              {!a.sub ? <span className="text-slate-400">{t("미제출")}</span>
                                : a.sub.score === null ? <span className="text-amber-600">{t("채점 전")}</span>
                                : `${a.sub.score} / ${a.max_score}`}
                            </span>
                          </div>
                          {a.sub?.feedback && <p className="mt-1 text-xs text-slate-500">💬 {a.sub.feedback}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-600">{t("퀴즈")}</h3>
                  {c.quizzes.length === 0 ? (
                    <p className="text-sm text-slate-400">{t("퀴즈 없음")}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                      {c.quizzes.map((q) => (
                        <li key={q.id} className="flex items-center gap-2 px-3 py-2">
                          <Link to={`/quizzes/${q.id}`} className="min-w-0 flex-1 truncate hover:underline">{q.title}</Link>
                          <span className="shrink-0 font-medium">
                            {q.att ? `${q.att.score} / ${q.att.max_score}` : <span className="text-slate-400">{t("미응시")}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
