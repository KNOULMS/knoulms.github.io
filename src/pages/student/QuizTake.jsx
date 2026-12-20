import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

// 같은 응시 회차에서는 새로 고쳐도 같은 순서가 나오도록 시드 고정 섞기
function seeded(seedText) {
  let h = 1779033703
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
function shuffled(arr, rnd) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// 학생: 퀴즈 응시 — 채점은 서버 함수 submit_quiz (정답은 공개 설정에 따라 quiz_review 로만)
export default function QuizTake() {
  const { quizId } = useParams()
  const { user } = useAuth()
  const [quiz, setQuiz] = useState(undefined)
  const [questions, setQuestions] = useState([])
  const [attempts, setAttempts] = useState([])
  const [review, setReview] = useState(null) // { [question_id]: { answer_index, explanation } }
  const [session, setSession] = useState(null) // { started_at, offset }
  const [answers, setAnswers] = useState({})
  const [left, setLeft] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const submittingRef = useRef(false)

  const loadAttempts = useCallback(async () => {
    const [a, r] = await Promise.all([
      supabase.from('quiz_attempts').select('*').eq('quiz_id', quizId).eq('student_id', user.id).order('attempt_no'),
      supabase.rpc('quiz_review', { p_quiz_id: Number(quizId) }),
    ])
    setAttempts(a.data ?? [])
    setReview(r.data ? Object.fromEntries(r.data.map((x) => [x.question_id, x])) : null)
    return a.data ?? []
  }, [quizId, user.id])

  const begin = useCallback(async () => {
    setError(null)
    const { data, error } = await supabase.rpc('start_quiz', { p_quiz_id: Number(quizId) })
    if (error) return setError(error)
    if (data.expired) {
      setError({ message: t("지난 응시는 제한 시간이 지나 0점으로 마감되었습니다.") })
      setSession(null)
      return loadAttempts()
    }
    const s = { started_at: data.started_at, offset: new Date(data.now) - new Date() }
    const saved = localStorage.getItem(`quiz-${quizId}-${data.started_at}`)
    setAnswers(saved ? JSON.parse(saved) : {})
    submittingRef.current = false
    setSession(s)
  }, [quizId, loadAttempts])

  useEffect(() => {
    ;(async () => {
      const [z, q, s] = await Promise.all([
        supabase.from('quizzes').select('*, course:courses(id, title)').eq('id', quizId).maybeSingle(),
        supabase.from('quiz_questions').select('id, question, options, points').eq('quiz_id', quizId).order('sort_order').order('id'),
        supabase.from('quiz_sessions').select('started_at').eq('quiz_id', quizId).eq('student_id', user.id).maybeSingle(),
      ])
      setError(z.error || q.error)
      setQuestions(q.data ?? [])
      await loadAttempts()
      setQuiz(z.data)
      if (s.data) begin() // 응시 중이던 것 이어서
    })()
  }, [quizId, user.id, loadAttempts, begin])

  // 문항·보기 순서 (섞기 설정 시 응시 회차마다 고정된 무작위)
  const ordered = useMemo(() => {
    if (!quiz?.shuffle || !session) return questions.map((q) => ({ ...q, order: q.options.map((_, i) => i) }))
    const rnd = seeded(`${user.id}-${quizId}-${session.started_at}`)
    return shuffled(questions, rnd).map((q) => ({ ...q, order: shuffled(q.options.map((_, i) => i), rnd) }))
  }, [questions, quiz?.shuffle, session, user.id, quizId])

  const submit = useCallback(async (auto = false) => {
    if (submittingRef.current) return
    if (!auto) {
      const missing = questions.filter((q) => answers[q.id] === undefined).length
      if (missing && !confirm(t("{missing}개 문항에 답하지 않았습니다. 그대로 제출할까요?", { missing }))) return
      if (!missing && !confirm(t("제출할까요?"))) return
    }
    submittingRef.current = true
    setBusy(true)
    const { error } = await supabase.rpc('submit_quiz', { p_quiz_id: Number(quizId), p_answers: answers })
    setBusy(false)
    if (error) {
      submittingRef.current = false
      return setError(error)
    }
    localStorage.removeItem(`quiz-${quizId}-${session?.started_at}`)
    setSession(null)
    setAnswers({})
    await loadAttempts()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [answers, questions, quizId, session, loadAttempts])

  // 남은 시간 표시, 0초가 되면 자동 제출
  const submitRef = useRef(submit)
  useEffect(() => {
    submitRef.current = submit
  }, [submit])
  useEffect(() => {
    if (!session || !quiz?.time_limit_min) return setLeft(null)
    const deadline = new Date(session.started_at).getTime() + quiz.time_limit_min * 60000
    const tick = () => {
      const ms = deadline - (Date.now() + session.offset)
      setLeft(ms)
      if (ms <= 0) submitRef.current(true)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [session, quiz?.time_limit_min])

  const choose = (qid, i) => {
    const next = { ...answers, [qid]: i }
    setAnswers(next)
    if (session) localStorage.setItem(`quiz-${quizId}-${session.started_at}`, JSON.stringify(next))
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
  const maxAttempts = quiz.max_attempts ?? 1
  const best = attempts.reduce((m, a) => (!m || a.score > m.score ? a : m), null)
  const latest = attempts[attempts.length - 1]
  const overdue = quiz.due_at && new Date() > new Date(quiz.due_at)
  const canStart = !session && attempts.length < maxAttempts && !overdue && questions.length > 0

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to={`/learn/${quiz.course_id}?tab=quizzes`} className="text-sm text-slate-500 hover:underline">← {quiz.course?.title}</Link>
      <div className="card">
        <h1 className="text-xl font-bold">{quiz.title}</h1>
        <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-slate-500">
          <span>{t("{n}문항 · 총 {total}점", { n: questions.length, total })}</span>
          <span>· {t("응시 {used}/{max}회 (최고 점수 반영)", { used: attempts.length, max: maxAttempts })}</span>
          {quiz.time_limit_min && <span>· {t("제한 {n}분", { n: quiz.time_limit_min })}</span>}
          {quiz.due_at && <span>· {t("마감 {due}", { due: formatDateTime(quiz.due_at) })}</span>}
        </p>
        {quiz.description && <p className="mt-3 whitespace-pre-wrap text-slate-700">{quiz.description}</p>}
      </div>

      <ErrorBox error={error} />

      {session ? (
        <form onSubmit={(e) => { e.preventDefault(); submit(false) }} className="space-y-4">
          {left !== null && (
            <div className={`sticky top-16 z-10 flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold shadow ${left < 60000 ? 'bg-red-600 text-white' : 'bg-blue-900 text-white'}`}>
              <span>{t("남은 시간")}</span>
              <span className="text-lg tabular-nums">{mmss(left)}</span>
            </div>
          )}
          {ordered.map((q, n) => (
            <fieldset key={q.id} className="card">
              <legend className="sr-only">{t("{n}번 문항", { n: n + 1 })}</legend>
              <p className="whitespace-pre-wrap font-medium">
                {n + 1}. {q.question} <span className="text-xs text-slate-400">{t("({points}점)", { points: q.points })}</span>
              </p>
              <div className="mt-3 space-y-2">
                {q.order.map((i) => (
                  <label key={i}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${
                      answers[q.id] === i ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                    <input type="radio" name={`q${q.id}`} className="h-4 w-4 accent-blue-700"
                      checked={answers[q.id] === i} onChange={() => choose(q.id, i)} />
                    {q.options[i]}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button className="btn-primary w-full sm:w-auto" disabled={busy || questions.length === 0}>
            {busy ? t("채점 중…") : t("제출하기")}
          </button>
        </form>
      ) : (
        <>
          {latest && (
            <div className="card text-center">
              <p className="text-sm text-slate-500">{t("최근 응시 {n}회차 · {date}", { n: latest.attempt_no ?? attempts.length, date: formatDateTime(latest.submitted_at) })}</p>
              <p className="mt-2 text-4xl font-bold text-blue-800">
                {latest.score}<span className="text-xl text-slate-400"> / {t("{n}점", { n: latest.max_score })}</span>
              </p>
              {attempts.length > 1 && <p className="mt-1 text-sm text-slate-500">{t("최고 점수 {n}점이 성적에 반영됩니다.", { n: best.score })}</p>}
            </div>
          )}
          <div className="card flex flex-col items-center gap-3 text-center">
            {canStart ? (
              <>
                {quiz.time_limit_min && <p className="text-sm text-amber-700">{t("시작하면 {n}분 타이머가 돌아가고, 시간이 끝나면 자동으로 제출됩니다.", { n: quiz.time_limit_min })}</p>}
                <button className="btn-primary px-8" onClick={begin}>{attempts.length ? t("다시 응시하기") : t("응시 시작")}</button>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                {questions.length === 0 ? t("아직 문항이 없습니다.") : overdue ? t("응시 기간이 끝났습니다.") : t("응시 가능 횟수를 모두 사용했습니다.")}
              </p>
            )}
            <Link to={`/learn/${quiz.course_id}?tab=quizzes`} className="btn-ghost">{t("퀴즈 목록으로")}</Link>
          </div>

          {/* 정답·해설 (공개 설정에 따라) */}
          {latest && (review ? (
            <section className="space-y-3">
              <h2 className="font-bold">{t("정답과 해설")}</h2>
              {questions.map((q, n) => {
                const mine = latest.answers?.[q.id]
                const r = review[q.id]
                const ok = r && Number(mine) === r.answer_index
                return (
                  <div key={q.id} className={`card border-l-4 ${ok ? 'border-l-green-500' : 'border-l-red-400'}`}>
                    <p className="whitespace-pre-wrap font-medium">{n + 1}. {q.question}</p>
                    <ol className="mt-2 space-y-1 text-sm">
                      {q.options.map((o, i) => (
                        <li key={i} className={i === r?.answer_index ? 'font-semibold text-green-700' : Number(mine) === i ? 'text-red-600 line-through' : 'text-slate-600'}>
                          {i + 1}) {o} {i === r?.answer_index && '✓'} {Number(mine) === i && i !== r?.answer_index && `(${t("내 답")})`}
                        </li>
                      ))}
                    </ol>
                    {r?.explanation && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm text-slate-700">💡 {r.explanation}</p>}
                  </div>
                )
              })}
            </section>
          ) : (
            quiz.reveal !== 'never' && (
              <p className="text-center text-sm text-slate-400">
                {quiz.reveal === 'after_due' ? t("정답과 해설은 응시 마감 후 공개됩니다.") : t("정답과 해설은 응시 횟수를 모두 쓰면 공개됩니다.")}
              </p>
            )
          ))}
        </>
      )}
    </div>
  )
}
