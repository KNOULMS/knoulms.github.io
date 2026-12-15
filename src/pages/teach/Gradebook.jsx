import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import { t } from '../../i18n'

// 교수자: 수강생별 진도율·과제·퀴즈 점수 한눈에 보기
export default function Gradebook({ courseId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    ;(async () => {
      const [en, le, as, qz] = await Promise.all([
        supabase.from('enrollments').select('student_id, created_at, student:profiles(name, email)').eq('course_id', courseId).order('created_at'),
        supabase.from('lectures').select('id').eq('course_id', courseId),
        supabase.from('assignments').select('id, title, max_score').eq('course_id', courseId).order('created_at'),
        supabase.from('quizzes').select('id, title, quiz_questions(points)').eq('course_id', courseId).order('created_at'),
      ])
      const lectureIds = (le.data ?? []).map((l) => l.id)
      const assignments = as.data ?? []
      const quizzes = (qz.data ?? []).map((q) => ({ ...q, max: q.quiz_questions.reduce((s, x) => s + x.points, 0) }))
      const [pr, su, at] = await Promise.all([
        lectureIds.length ? supabase.from('lecture_progress').select('lecture_id, student_id').in('lecture_id', lectureIds) : { data: [] },
        assignments.length ? supabase.from('submissions').select('assignment_id, student_id, score').in('assignment_id', assignments.map((a) => a.id)) : { data: [] },
        quizzes.length ? supabase.from('quiz_attempts').select('quiz_id, student_id, score').in('quiz_id', quizzes.map((q) => q.id)) : { data: [] },
      ])
      setError(en.error || le.error || as.error || qz.error || pr.error || su.error || at.error)
      setData({
        students: en.data ?? [],
        lectureCount: lectureIds.length,
        assignments,
        quizzes,
        progress: pr.data ?? [],
        subs: su.data ?? [],
        attempts: at.data ?? [],
      })
    })()
  }, [courseId])

  if (!data) return <Loading />
  const { students, lectureCount, assignments, quizzes, progress, subs, attempts } = data
  if (students.length === 0) return <Empty>{t("아직 수강생이 없습니다.")}</Empty>

  const maxTotal = assignments.reduce((s, a) => s + a.max_score, 0) + quizzes.reduce((s, q) => s + q.max, 0)

  return (
    <div className="space-y-2">
      <ErrorBox error={error} />
      <p className="text-sm text-slate-500">{t("수강생 {students}명 · 과제 {assignments}개 · 퀴즈 {quizzes}개 · 강의 {lectures}개", { students: students.length, assignments: assignments.length, quizzes: quizzes.length, lectures: lectureCount })}</p>
      <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="sticky left-0 bg-slate-50 px-4 py-2">{t("학생")}</th>
              <th className="px-3 py-2">{t("진도율")}</th>
              {assignments.map((a) => <th key={`a${a.id}`} className="px-3 py-2 whitespace-nowrap">📝 {a.title}<br /><span className="font-normal">/{a.max_score}</span></th>)}
              {quizzes.map((q) => <th key={`q${q.id}`} className="px-3 py-2 whitespace-nowrap">✅ {q.title}<br /><span className="font-normal">/{q.max}</span></th>)}
              <th className="px-3 py-2">{t("합계")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => {
              const done = progress.filter((p) => p.student_id === s.student_id).length
              const pct = lectureCount ? Math.round((done / lectureCount) * 100) : 0
              let sum = 0
              const aCells = assignments.map((a) => {
                const x = subs.find((r) => r.assignment_id === a.id && r.student_id === s.student_id)
                if (x?.score != null) sum += x.score
                return <td key={`a${a.id}`} className="px-3 py-2">{!x ? <span className="text-slate-300">-</span> : x.score ?? <span className="text-amber-600">{t("채점 전")}</span>}</td>
              })
              const qCells = quizzes.map((q) => {
                const x = attempts.find((r) => r.quiz_id === q.id && r.student_id === s.student_id)
                if (x) sum += x.score
                return <td key={`q${q.id}`} className="px-3 py-2">{x ? x.score : <span className="text-slate-300">-</span>}</td>
              })
              return (
                <tr key={s.student_id}>
                  <td className="sticky left-0 bg-white px-4 py-2 font-medium whitespace-nowrap">{s.student?.name || s.student?.email}</td>
                  <td className="px-3 py-2">{pct}%</td>
                  {aCells}
                  {qCells}
                  <td className="px-3 py-2 font-semibold whitespace-nowrap">{sum} / {maxTotal}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">{t("\"-\" 는 미제출·미응시입니다.")}</p>
    </div>
  )
}
