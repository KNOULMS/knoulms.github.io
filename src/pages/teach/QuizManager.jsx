import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Empty, ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'
import { fromLocalInput, toLocalInput } from '../../lib/learning'

export const REVEAL = {
  never: '공개 안 함',
  after_submit: '응시 횟수를 다 쓰면 공개',
  after_due: '마감 후 공개',
}

// 교수자: 퀴즈 목록 (F6)
export default function QuizManager({ courseId }) {
  const [list, setList] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [open, setOpen] = useState(null) // 편집 중인 퀴즈
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('quizzes')
      .select('*, quiz_questions(count), quiz_attempts(count)')
      .eq('course_id', courseId)
      .order('created_at')
    setError(error)
    setList(data ?? [])
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  const create = async (e) => {
    e.preventDefault()
    const { data, error } = await supabase
      .from('quizzes')
      .insert({ course_id: courseId, title: newTitle.trim() })
      .select()
      .single()
    if (error) return setError(error)
    setNewTitle('')
    setOpen(data)
  }

  const remove = async (q) => {
    if (!confirm(t("\"{title}\" 퀴즈를 삭제할까요? 문항과 학생 응시 결과가 모두 삭제됩니다.", { title: q.title }))) return
    const { error } = await supabase.from('quizzes').delete().eq('id', q.id)
    if (error) return setError(error)
    load()
  }

  if (open) return <QuizEditor quiz={open} onBack={() => { setOpen(null); load() }} />

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />
      <form onSubmit={create} className="flex max-w-xl gap-2">
        <input className="input" required placeholder={t("새 퀴즈 제목 (예: 1주차 확인 퀴즈)")} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
        <button className="btn-primary shrink-0">{t("+ 만들기")}</button>
      </form>
      {!list ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>{t("등록된 퀴즈가 없습니다.")}</Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((q) => (
            <li key={q.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{q.title}</p>
                <p className="text-xs text-slate-500">
                  {t("문항 {questions}개 · 응시 {attempts}건", { questions: q.quiz_questions?.[0]?.count ?? 0, attempts: q.quiz_attempts?.[0]?.count ?? 0 })}
                  {q.time_limit_min ? ` · ${t("제한 {n}분", { n: q.time_limit_min })}` : ''}
                  {q.max_attempts > 1 ? ` · ${t("{n}회 응시", { n: q.max_attempts })}` : ''}
                  {q.due_at ? ` · ${t("마감 {due}", { due: formatDateTime(q.due_at) })}` : ''}
                  {(q.quiz_questions?.[0]?.count ?? 0) === 0 && t(" · 문항이 없으면 학생에게 보이지 않습니다")}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setOpen(q)}>{t("문항·결과")}</button>
                <button className="rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-50" onClick={() => remove(q)}>{t("삭제")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const EMPTY_Q = { question: '', options: ['', '', '', ''], answer: 0, points: 1, explanation: '' }

// 퀴즈 문항 편집 + 응시 결과
function QuizEditor({ quiz, onBack }) {
  const [info, setInfo] = useState({
    title: quiz.title,
    description: quiz.description ?? '',
    time_limit_min: quiz.time_limit_min ?? '',
    shuffle: !!quiz.shuffle,
    max_attempts: quiz.max_attempts ?? 1,
    reveal: quiz.reveal ?? 'never',
    due_at: toLocalInput(quiz.due_at),
  })
  const [questions, setQuestions] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [form, setForm] = useState(EMPTY_Q)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [q, at] = await Promise.all([
      supabase.from('quiz_questions').select('*').eq('quiz_id', quiz.id).order('sort_order').order('id'),
      supabase.from('quiz_attempts').select('*, student:profiles(name, email)').eq('quiz_id', quiz.id).order('submitted_at'),
    ])
    const ids = (q.data ?? []).map((x) => x.id)
    const ans = ids.length ? await supabase.from('quiz_answers').select('*').in('question_id', ids) : { data: [] }
    const map = Object.fromEntries((ans.data ?? []).map((r) => [r.question_id, r]))
    setError(q.error || at.error || ans.error)
    setQuestions((q.data ?? []).map((x) => ({ ...x, answer: map[x.id]?.answer_index, explanation: map[x.id]?.explanation ?? '' })))
    setAttempts(at.data ?? [])
  }, [quiz.id])

  useEffect(() => {
    load()
  }, [load])

  const saveInfo = async (e) => {
    e.preventDefault()
    if (info.reveal === 'after_due' && !info.due_at) return setError({ message: t("'마감 후 공개'는 응시 마감 일시가 있어야 합니다.") })
    setError(null)
    const { error } = await supabase.from('quizzes').update({
      title: info.title.trim(),
      description: info.description.trim(),
      time_limit_min: info.time_limit_min === '' ? null : Number(info.time_limit_min),
      shuffle: info.shuffle,
      max_attempts: Number(info.max_attempts) || 1,
      reveal: info.reveal,
      due_at: fromLocalInput(info.due_at),
    }).eq('id', quiz.id)
    if (error) return setError(error)
    setMsg(t("퀴즈 정보가 저장되었습니다."))
    setTimeout(() => setMsg(''), 2000)
  }

  const saveQuestion = async (e) => {
    e.preventDefault()
    const options = form.options.map((o) => o.trim())
    if (options.length < 2 || options.some((o) => !o)) return setError({ message: t("보기는 2개 이상, 빈칸 없이 입력하세요.") })
    if (form.answer >= options.length) return setError({ message: t("정답을 선택하세요.") })
    setError(null)
    const values = { question: form.question.trim(), options, points: Number(form.points) || 1 }

    let qid = editingId
    if (editingId) {
      const { error } = await supabase.from('quiz_questions').update(values).eq('id', editingId)
      if (error) return setError(error)
    } else {
      const { data, error } = await supabase
        .from('quiz_questions')
        .insert({ ...values, quiz_id: quiz.id, sort_order: questions.length })
        .select()
        .single()
      if (error) return setError(error)
      qid = data.id
    }
    const { error } = await supabase.from('quiz_answers').upsert({ question_id: qid, answer_index: Number(form.answer), explanation: form.explanation.trim() })
    if (error) return setError(error)
    setForm(EMPTY_Q)
    setEditingId(null)
    load()
  }

  const startEdit = (q) => {
    setEditingId(q.id)
    setForm({ question: q.question, options: [...q.options], answer: q.answer ?? 0, points: q.points, explanation: q.explanation ?? '' })
    setError(null)
  }

  const removeQuestion = async (q) => {
    if (!confirm(t("이 문항을 삭제할까요?"))) return
    const { error } = await supabase.from('quiz_questions').delete().eq('id', q.id)
    if (error) return setError(error)
    if (editingId === q.id) { setEditingId(null); setForm(EMPTY_Q) }
    load()
  }

  const setOption = (i, v) => setForm({ ...form, options: form.options.map((o, j) => (j === i ? v : o)) })
  const addOption = () => form.options.length < 6 && setForm({ ...form, options: [...form.options, ''] })
  const delOption = (i) => {
    if (form.options.length <= 2) return
    const options = form.options.filter((_, j) => j !== i)
    setForm({ ...form, options, answer: form.answer === i ? 0 : form.answer > i ? form.answer - 1 : form.answer })
  }

  const totalPoints = (questions ?? []).reduce((s, q) => s + q.points, 0)

  return (
    <div className="space-y-6">
      <button className="text-sm text-slate-500 hover:underline" onClick={onBack}>{t("← 퀴즈 목록")}</button>
      <ErrorBox error={error} />

      {attempts.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {t("이미 {n}명이 응시했습니다. 문항·정답을 바꿔도 기존 점수는 다시 계산되지 않습니다.", { n: new Set(attempts.map((a) => a.student_id)).size })}
        </p>
      )}

      <form onSubmit={saveInfo} className="card space-y-3">
        <div>
          <label className="label">{t("퀴즈 제목")}</label>
          <input className="input" required value={info.title} onChange={(e) => setInfo({ ...info, title: e.target.value })} />
        </div>
        <div>
          <label className="label">{t("안내 (선택)")}</label>
          <textarea className="input min-h-16" value={info.description} onChange={(e) => setInfo({ ...info, description: e.target.value })} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="label">{t("제한 시간 (분, 비우면 없음)")}</span>
            <input type="number" min={1} max={300} className="input" value={info.time_limit_min} onChange={(e) => setInfo({ ...info, time_limit_min: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="label">{t("응시 가능 횟수 (최고 점수 반영)")}</span>
            <input type="number" min={1} max={10} required className="input" value={info.max_attempts} onChange={(e) => setInfo({ ...info, max_attempts: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="label">{t("응시 마감 (선택)")}</span>
            <input type="datetime-local" className="input" value={info.due_at} onChange={(e) => setInfo({ ...info, due_at: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="label">{t("정답·해설 공개")}</span>
            <select className="input" value={info.reveal} onChange={(e) => setInfo({ ...info, reveal: e.target.value })}>
              {Object.entries(REVEAL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-blue-700" checked={info.shuffle} onChange={(e) => setInfo({ ...info, shuffle: e.target.checked })} />
          {t("학생마다 문항·보기 순서 섞기")}
        </label>
        {msg && <p className="text-sm text-green-700">{msg}</p>}
        <button className="btn-secondary">{t("정보 저장")}</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveQuestion} className="card h-fit space-y-3">
          <h3 className="font-semibold">{editingId ? t("문항 수정") : t("문항 추가")} {t("(객관식)")}</h3>
          <textarea className="input min-h-20" required placeholder={t("문제")} value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })} />
          <p className="text-xs text-slate-500">{t("정답인 보기의 동그라미를 선택하세요.")}</p>
          {form.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" name="answer" checked={Number(form.answer) === i} onChange={() => setForm({ ...form, answer: i })}
                className="h-4 w-4 accent-blue-700" aria-label={t("{n}번 정답", { n: i + 1 })} />
              <input className="input" placeholder={t("보기 {n}", { n: i + 1 })} value={o} onChange={(e) => setOption(i, e.target.value)} />
              {form.options.length > 2 && (
                <button type="button" className="px-2 text-slate-400 hover:text-red-600" onClick={() => delOption(i)} aria-label={t("보기 삭제")}>✕</button>
              )}
            </div>
          ))}
          <div className="flex items-center justify-between">
            {form.options.length < 6 ? (
              <button type="button" className="text-sm text-blue-700 hover:underline" onClick={addOption}>{t("+ 보기 추가")}</button>
            ) : <span />}
            <label className="flex items-center gap-2 text-sm">
              {t("배점")}
              <input type="number" min={1} className="input w-20" value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} />
            </label>
          </div>
          <textarea className="input min-h-14 text-sm" placeholder={t("해설 (선택, 정답 공개 때 함께 보임)")} value={form.explanation}
            onChange={(e) => setForm({ ...form, explanation: e.target.value })} />
          <div className="flex gap-2">
            <button className="btn-primary">{editingId ? t("수정 저장") : t("문항 추가")}</button>
            {editingId && <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(EMPTY_Q) }}>{t("취소")}</button>}
          </div>
        </form>

        <div className="space-y-3">
          <h3 className="font-semibold">{t("문항 {n}개 · 총 {total}점", { n: questions?.length ?? 0, total: totalPoints })}</h3>
          {!questions ? (
            <Loading />
          ) : questions.length === 0 ? (
            <Empty>{t("문항을 추가하세요.")}</Empty>
          ) : (
            questions.map((q, n) => (
              <div key={q.id} className={`card p-4 ${editingId === q.id ? 'border-blue-400' : ''}`}>
                <div className="flex gap-2">
                  <p className="flex-1 whitespace-pre-wrap font-medium">{n + 1}. {q.question} <span className="text-xs text-slate-400">{t("({points}점)", { points: q.points })}</span></p>
                  <button className="text-xs text-slate-500 hover:underline" onClick={() => startEdit(q)}>{t("수정")}</button>
                  <button className="text-xs text-red-600 hover:underline" onClick={() => removeQuestion(q)}>{t("삭제")}</button>
                </div>
                <ol className="mt-2 space-y-1 text-sm">
                  {q.options.map((o, i) => (
                    <li key={i} className={i === q.answer ? 'font-semibold text-green-700' : 'text-slate-600'}>
                      {i + 1}) {o} {i === q.answer && '✓'}
                    </li>
                  ))}
                </ol>
                {q.explanation && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">💡 {q.explanation}</p>}
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <h3 className="mb-2 font-semibold">{t("응시 결과 ({n}건)", { n: attempts.length })}</h3>
        {attempts.length === 0 ? (
          <Empty>{t("아직 응시한 학생이 없습니다.")}</Empty>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="px-4 py-2">{t("학생")}</th><th className="px-4 py-2">{t("회차")}</th><th className="px-4 py-2">{t("점수")}</th><th className="px-4 py-2">{t("응시 일시")}</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2">{a.student?.name || a.student?.email}</td>
                    <td className="px-4 py-2">{a.attempt_no ?? 1}</td>
                    <td className="px-4 py-2 font-semibold">{a.score} / {a.max_score}</td>
                    <td className="px-4 py-2 text-slate-500">{formatDateTime(a.submitted_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
