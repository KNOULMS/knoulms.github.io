import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

// 학생: 퀴즈 응시 (F6) — 채점은 서버 함수 submit_quiz 가 수행 (정답은 학생에게 전달되지 않음)
export default function QuizTake() {
  const { quizId } = useParams()
  const { user } = useAuth()
  const [quiz, setQuiz] = useState(undefined)
  const [questions, setQuestions] = useState([])
  const [attempt, setAttempt] = useState(null)
  const [answers, setAnswers] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      supabase.from('quizzes').select('*, course:courses(id, title)').eq('id', quizId).maybeSingle(),
      supabase.from('quiz_questions').select('id, question, options, points').eq('quiz_id', quizId).order('sort_order').order('id'),
      supabase.from('quiz_attempts').select('*').eq('quiz_id', quizId).eq('student_id', user.id).maybeSingle(),
    ]).then(([z, q, a]) => {
      setError(z.error || q.error || a.error)
      setQuiz(z.data)
      setQuestions(q.data ?? [])
      setAttempt(a.data)
    })
  }, [quizId, user.id])

  const submit = async (e) => {
    e.preventDefault()
    const missing = questions.filter((q) => answers[q.id] === undefined).length
    if (missing && !confirm(t("{missing}개 문항에 답하지 않았습니다. 그대로 제출할까요?", { missing: missing }))) return
    if (!missing && !confirm(t("제출하면 다시 응시할 수 없습니다. 제출할까요?"))) return
    setBusy(true)
    const { data, error } = await supabase.rpc('submit_quiz', { p_quiz_id: Number(quizId), p_answers: answers })
    setBusy(false)
    if (error) return setError(error)
    setAttempt(data)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (quiz === undefined) return <Loading />
  if (!quiz) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{t("퀴즈를 찾을 수 없거나 볼 권한이 없습니다.")}</p>
        <Link to="/my" className="btn-secondary mt-4">{t("내 강의실")}</Link>
      </div>
    )
  }

  const total = questions.reduce((s, q) => s + q.points, 0)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to={`/learn/${quiz.course_id}?tab=quizzes`} className="text-sm text-slate-500 hover:underline">← {quiz.course?.title}</Link>
      <div className="card">
        <h1 className="text-xl font-bold">{quiz.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("{n}문항 · 총 {total}점 · 1회 응시", { n: questions.length, total })}</p>
        {quiz.description && <p className="mt-3 whitespace-pre-wrap text-slate-700">{quiz.description}</p>}
      </div>

      <ErrorBox error={error} />

      {attempt ? (
        <div className="card text-center">
          <p className="text-sm text-slate-500">{t("응시 완료 · {date}", { date: formatDateTime(attempt.submitted_at) })}</p>
          <p className="mt-2 text-4xl font-bold text-blue-800">
            {attempt.score}
            <span className="text-xl text-slate-400"> / {t("{n}점", { n: attempt.max_score })}</span>
          </p>
          <Link to={`/learn/${quiz.course_id}?tab=quizzes`} className="btn-secondary mt-6">{t("퀴즈 목록으로")}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {questions.map((q, n) => (
            <fieldset key={q.id} className="card">
              <legend className="sr-only">{t("{n}번 문항", { n: n + 1 })}</legend>
              <p className="whitespace-pre-wrap font-medium">
                {n + 1}. {q.question} <span className="text-xs text-slate-400">{t("({points}점)", { points: q.points })}</span>
              </p>
              <div className="mt-3 space-y-2">
                {q.options.map((o, i) => (
                  <label key={i}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${
                      answers[q.id] === i ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                    <input type="radio" name={`q${q.id}`} className="h-4 w-4 accent-blue-700"
                      checked={answers[q.id] === i} onChange={() => setAnswers({ ...answers, [q.id]: i })} />
                    {o}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button className="btn-primary w-full sm:w-auto" disabled={busy || questions.length === 0}>
            {busy ? t("채점 중…") : t("제출하기")}
          </button>
        </form>
      )}
    </div>
  )
}
