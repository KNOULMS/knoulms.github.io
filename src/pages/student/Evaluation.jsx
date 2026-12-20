import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

// 강의 평가 문항 (5점 척도). 순서·개수를 바꾸면 기존 결과와 맞지 않으므로 그대로 둘 것 (DB 도 5개로 검사)
export const EVAL_QUESTIONS = [
  '강의 내용이 학습 목표에 맞게 구성되었다.',
  '강의 설명이 이해하기 쉬웠다.',
  '강의 자료·과제가 학습에 도움이 되었다.',
  '질문과 피드백에 성실히 응답해 주었다.',
  '전반적으로 이 강좌에 만족한다.',
]
const SCALE = [1, 2, 3, 4, 5]

// 학생: 강의 평가 제출 (익명으로 집계됨)
export function EvaluationForm({ courseId }) {
  const { user } = useAuth()
  const [mine, setMine] = useState(undefined)
  const [ratings, setRatings] = useState([0, 0, 0, 0, 0])
  const [comment, setComment] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('course_evaluations').select('*').eq('course_id', courseId).eq('student_id', user.id).maybeSingle()
      .then(({ data, error }) => {
        setError(error)
        setMine(data)
      })
  }, [courseId, user.id])

  const submit = async (e) => {
    e.preventDefault()
    if (ratings.some((r) => !r)) return setError({ message: t("모든 문항에 답해 주세요.") })
    if (!confirm(t("제출하면 수정할 수 없습니다. 제출할까요?"))) return
    setBusy(true)
    const { data, error } = await supabase.from('course_evaluations')
      .insert({ course_id: courseId, student_id: user.id, ratings, comment: comment.trim() }).select().single()
    setBusy(false)
    if (error) return setError(error)
    setMine(data)
  }

  if (mine === undefined) return <Loading />
  if (mine) {
    return (
      <div className="card text-center">
        <p className="text-lg font-bold text-green-700">{t("강의 평가를 제출했습니다. 감사합니다!")}</p>
        <p className="mt-1 text-sm text-slate-500">{formatDateTime(mine.created_at)}</p>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="card mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-bold">{t("강의 평가")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("응답은 익명으로 모아서 교수자에게 평균과 의견만 보여 줍니다.")}</p>
      </div>
      {EVAL_QUESTIONS.map((q, i) => (
        <fieldset key={i}>
          <legend className="text-sm font-semibold text-slate-800">{i + 1}. {t(q)}</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {SCALE.map((v) => (
              <label key={v} className={`flex min-h-10 min-w-10 cursor-pointer flex-col items-center justify-center rounded-xl border px-3 text-sm font-semibold transition ${
                ratings[i] === v ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 text-slate-600 hover:border-blue-300'}`}>
                <input type="radio" className="sr-only" name={`r${i}`} checked={ratings[i] === v}
                  onChange={() => setRatings(ratings.map((x, j) => (j === i ? v : x)))} />
                {v}
              </label>
            ))}
            <span className="text-xs text-slate-400">{t("1 전혀 아니다 · 3 보통 · 5 매우 그렇다")}</span>
          </div>
        </fieldset>
      ))}
      <div>
        <label className="label" htmlFor="evc">{t("하고 싶은 말 (선택)")}</label>
        <textarea id="evc" className="input min-h-24" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <ErrorBox error={error} />
      <button className="btn-primary" disabled={busy}>{busy ? t("저장 중…") : t("제출하기")}</button>
    </form>
  )
}

// 교수자: 강의 평가 열기·닫기와 결과
export function EvaluationResult({ course, onCourse }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase.rpc('course_eval_summary', { cid: course.id }).then(({ data, error }) => {
      setError(error)
      setSummary(data)
    })
  }, [course.id])

  const toggle = async () => {
    const { data, error } = await supabase.from('courses').update({ eval_open: !course.eval_open }).eq('id', course.id).select().single()
    if (error) return setError(error)
    onCourse(data)
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-semibold">{course.eval_open ? t("강의 평가 진행 중") : t("강의 평가 닫힘")}</p>
          <p className="text-sm text-slate-500">{t("열면 수강생 강의실에 [강의 평가] 탭이 생깁니다. 응답은 익명입니다.")}</p>
        </div>
        <button className={course.eval_open ? 'btn-secondary' : 'btn-primary'} onClick={toggle}>
          {course.eval_open ? t("평가 닫기") : t("평가 열기")}
        </button>
      </div>
      <ErrorBox error={error} />
      {!summary ? (
        !error && <Loading />
      ) : summary.count === 0 ? (
        <Empty>{t("아직 응답이 없습니다.")}</Empty>
      ) : (
        <>
          <p className="text-sm text-slate-500">{t("응답 {n}명 / 수강생 {m}명", { n: summary.count, m: summary.enrolled })}</p>
          <div className="card space-y-4">
            {EVAL_QUESTIONS.map((q, i) => {
              const v = summary.avg?.[i] ?? 0
              return (
                <div key={i}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-700">{i + 1}. {t(q)}</span>
                    <b className="shrink-0 text-blue-800">{Number(v).toFixed(2)} / 5</b>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${(v / 5) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
          {summary.comments?.length > 0 && (
            <div className="card">
              <h3 className="mb-2 font-semibold">{t("수강생 의견")}</h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {summary.comments.map((c, i) => <li key={i} className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3">{c}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

