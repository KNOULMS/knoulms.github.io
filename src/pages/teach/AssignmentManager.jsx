import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Empty, ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { downloadSubmissionFile } from '../../lib/files'
import { t } from '../../i18n'

const EMPTY = { title: '', description: '', due_at: '', max_score: 100 }

// <input type="datetime-local"> 값 ↔ ISO 변환
const toLocalInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

// 교수자: 과제 출제·수정·삭제 + 제출물 채점 (F5)
export default function AssignmentManager({ courseId }) {
  const [list, setList] = useState(null)
  const [form, setForm] = useState(null) // null=닫힘, {id?...}=작성/수정
  const [grading, setGrading] = useState(null) // 채점 중인 과제
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('assignments')
      .select('*, submissions(id, score)')
      .eq('course_id', courseId)
      .order('created_at')
    setError(error)
    setList(data ?? [])
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  const save = async (e) => {
    e.preventDefault()
    const values = {
      title: form.title.trim(),
      description: form.description.trim(),
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      max_score: Number(form.max_score) || 100,
    }
    const { error } = form.id
      ? await supabase.from('assignments').update(values).eq('id', form.id)
      : await supabase.from('assignments').insert({ ...values, course_id: courseId })
    if (error) return setError(error)
    setForm(null)
    load()
  }

  const remove = async (a) => {
    if (!confirm(t("\"{title}\" 과제를 삭제할까요? 학생 제출물도 모두 삭제됩니다.", { title: a.title }))) return
    const { error } = await supabase.from('assignments').delete().eq('id', a.id)
    if (error) return setError(error)
    load()
  }

  if (grading) return <Grading assignment={grading} onBack={() => { setGrading(null); load() }} />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  return (
    <div className="space-y-4">
      <ErrorBox error={error} />
      {form ? (
        <form onSubmit={save} className="card max-w-2xl space-y-4">
          <h2 className="font-semibold">{form.id ? t("과제 수정") : t("새 과제")}</h2>
          <div>
            <label className="label" htmlFor="atitle">{t("제목")}</label>
            <input id="atitle" className="input" required value={form.title} onChange={set('title')} />
          </div>
          <div>
            <label className="label" htmlFor="adesc">{t("내용·제출 안내")}</label>
            <textarea id="adesc" className="input min-h-32" value={form.description} onChange={set('description')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="adue">{t("마감일시 (선택)")}</label>
              <input id="adue" type="datetime-local" className="input" value={form.due_at} onChange={set('due_at')} />
            </div>
            <div>
              <label className="label" htmlFor="amax">{t("만점")}</label>
              <input id="amax" type="number" min={1} className="input" required value={form.max_score} onChange={set('max_score')} />
            </div>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary">{t("저장")}</button>
            <button type="button" className="btn-secondary" onClick={() => setForm(null)}>{t("취소")}</button>
          </div>
        </form>
      ) : (
        <button className="btn-primary" onClick={() => setForm({ ...EMPTY })}>{t("+ 새 과제")}</button>
      )}

      {!list ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>{t("등록된 과제가 없습니다.")}</Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((a) => {
            const total = a.submissions.length
            const graded = a.submissions.filter((s) => s.score !== null).length
            return (
              <li key={a.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-slate-500">
                    {t("마감 {due} · 만점 {max}점 · 제출 {total}건 · 채점 {graded}건", { due: a.due_at ? formatDateTime(a.due_at) : t("없음"), max: a.max_score, total, graded })}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => setGrading(a)}>
                    {t("제출물·채점")}{total - graded > 0 && ` (${total - graded})`}
                  </button>
                  <button className="btn-secondary px-3 py-1.5 text-xs"
                    onClick={() => setForm({ ...a, due_at: toLocalInput(a.due_at) })}>{t("수정")}</button>
                  <button className="rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-50" onClick={() => remove(a)}>{t("삭제")}</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// 제출물 목록 + 점수·피드백 입력
function Grading({ assignment, onBack }) {
  const [subs, setSubs] = useState(null)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState({})

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('submissions')
      .select('*, student:profiles(name, email)')
      .eq('assignment_id', assignment.id)
      .order('submitted_at')
    setError(error)
    setSubs((data ?? []).map((s) => ({ ...s, _score: s.score ?? '', _feedback: s.feedback ?? '' })))
  }, [assignment.id])

  useEffect(() => {
    load()
  }, [load])

  const edit = (id, k, v) => setSubs(subs.map((s) => (s.id === id ? { ...s, [k]: v } : s)))

  const save = async (s) => {
    const score = s._score === '' ? null : Number(s._score)
    if (score !== null && (score < 0 || score > assignment.max_score)) {
      return setError({ message: t("점수는 0 ~ {max_score} 사이로 입력하세요.", { max_score: assignment.max_score }) })
    }
    setError(null)
    const { error } = await supabase
      .from('submissions')
      .update({ score, feedback: s._feedback.trim() || null })
      .eq('id', s.id)
    if (error) return setError(error)
    setSaved({ ...saved, [s.id]: true })
    setTimeout(() => setSaved((x) => ({ ...x, [s.id]: false })), 2000)
  }

  return (
    <div className="space-y-4">
      <button className="text-sm text-slate-500 hover:underline" onClick={onBack}>{t("← 과제 목록")}</button>
      <div>
        <h2 className="text-lg font-bold">{assignment.title} · {t("제출물")}</h2>
        <p className="text-xs text-slate-500">
          {t("마감 {due} · 만점 {max}점", { due: assignment.due_at ? formatDateTime(assignment.due_at) : t("없음"), max: assignment.max_score })}
        </p>
      </div>
      <ErrorBox error={error} />
      {!subs ? (
        <Loading />
      ) : subs.length === 0 ? (
        <Empty>{t("아직 제출한 학생이 없습니다.")}</Empty>
      ) : (
        subs.map((s) => {
          const late = assignment.due_at && new Date(s.submitted_at) > new Date(assignment.due_at)
          return (
            <div key={s.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{s.student?.name || s.student?.email}</p>
                <span className="text-xs text-slate-400">{formatDateTime(s.submitted_at)}</span>
                {late && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">{t("마감 후 제출")}</span>}
                {s.score !== null && <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700">{t("채점 완료")}</span>}
              </div>
              {s.content && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{s.content}</p>}
              {s.file_path && (
                <button className="text-sm font-medium text-blue-700 hover:underline"
                  onClick={() => downloadSubmissionFile(s.file_path, s.file_name).catch(setError)}>
                  📎 {s.file_name || t("첨부파일")} {t("내려받기")}
                </button>
              )}
              <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
                <div>
                  <label className="label">{t("점수 / {max}", { max: assignment.max_score })}</label>
                  <input type="number" min={0} max={assignment.max_score} className="input" value={s._score}
                    onChange={(e) => edit(s.id, '_score', e.target.value)} />
                </div>
                <div>
                  <label className="label">{t("피드백")}</label>
                  <input className="input" value={s._feedback} onChange={(e) => edit(s.id, '_feedback', e.target.value)} />
                </div>
                <button className="btn-primary" onClick={() => save(s)}>{saved[s.id] ? t("✓ 저장됨") : t("저장")}</button>
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}
