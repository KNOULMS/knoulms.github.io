import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { CourseNotesDownload, lectureDoc, SummaryChip, SummaryEditor, useSummaries } from '../../components/LectureSummary'
import { getYoutubeId, youtubeThumb } from '../../lib/youtube'
import { Empty, ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { MaterialEditor } from '../../components/Materials'
import { fromLocalInput, toLocalInput } from '../../lib/learning'
import { t } from '../../i18n'

const EMPTY = { week: 1, title: '', youtube_url: '', description: '', available_from: '', due_at: '' }

// 교수자: 주차별 강의 등록·수정·삭제
export default function LectureManager({ courseId, courseTitle }) {
  const [lectures, setLectures] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [openMat, setOpenMat] = useState(null) // 자료 편집 중인 강의 id

  const [openSum, setOpenSum] = useState(null) // AI 정리를 펼친 강의 id
  const summaries = useSummaries(lectures)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('lectures')
      .select('*')
      .eq('course_id', courseId)
      .order('week')
      .order('sort_order')
      .order('id')
    if (error) setError(error)
    setLectures(data ?? [])
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  const nextWeek = () => (lectures?.length ? Math.max(...lectures.map((l) => l.week)) : 1)

  const startNew = () => {
    setEditingId(null)
    setForm({ ...EMPTY, week: nextWeek() })
    setError(null)
  }

  const startEdit = (l) => {
    setEditingId(l.id)
    setForm({ week: l.week, title: l.title, youtube_url: l.youtube_url, description: l.description, available_from: toLocalInput(l.available_from), due_at: toLocalInput(l.due_at) })
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!getYoutubeId(form.youtube_url)) {
      return setError({ message: t("YouTube 영상 주소를 확인해주세요. 예) https://www.youtube.com/watch?v=xxxxxxxxxxx") })
    }
    if (form.available_from && form.due_at && new Date(form.due_at) <= new Date(form.available_from)) {
      return setError({ message: t("출석 마감은 학습 시작보다 뒤여야 합니다.") })
    }
    setBusy(true)
    setError(null)
    const values = {
      available_from: fromLocalInput(form.available_from),
      due_at: fromLocalInput(form.due_at),
      week: Number(form.week),
      title: form.title.trim(),
      youtube_url: form.youtube_url.trim(),
      description: form.description.trim(),
    }
    const before = lectures?.find((l) => l.id === editingId)
    const { data: saved, error } = editingId
      ? await supabase.from('lectures').update(values).eq('id', editingId).select('id').single()
      : await supabase.from('lectures').insert({ ...values, course_id: courseId }).select('id').single()
    setBusy(false)
    if (error) return setError(error)
    // 새 강의이거나 영상이 바뀌었으면 AI 정리를 자동으로 요청
    if (!before || getYoutubeId(before.youtube_url) !== getYoutubeId(values.youtube_url)) summaries.start(saved.id)
    setEditingId(null)
    setForm({ ...EMPTY, week: values.week, available_from: form.available_from, due_at: form.due_at })
    load()
  }

  const remove = async (l) => {
    if (!confirm(t("\"{title}\" 강의를 삭제할까요? 학생들의 시청 기록도 함께 삭제됩니다.", { title: l.title }))) return
    // 학습 AI 가 지운 강의로 답하지 않도록 AxCMS 문서부터 지움
    if (summaries.rows[l.id]) {
      const doc = await lectureDoc('unsync', l.id)
      if (doc.state === 'error') return setError(doc)
    }
    const { error } = await supabase.from('lectures').delete().eq('id', l.id)
    if (error) return setError(error)
    if (editingId === l.id) startNew()
    load()
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const preview = youtubeThumb(form.youtube_url)

  // 주차별로 묶기
  const byWeek = (lectures ?? []).reduce((acc, l) => {
    ;(acc[l.week] ??= []).push(l)
    return acc
  }, {})

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <form onSubmit={submit} className="card h-fit space-y-4 lg:sticky lg:top-20">
        <h2 className="font-semibold">{editingId ? t("강의 수정") : t("강의 등록")}</h2>
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <div>
            <label className="label" htmlFor="week">{t("주차")}</label>
            <input id="week" type="number" min={1} max={52} className="input" required value={form.week} onChange={set('week')} />
          </div>
          <div>
            <label className="label" htmlFor="ltitle">{t("강의 제목")}</label>
            <input id="ltitle" className="input" required value={form.title} onChange={set('title')} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="yt">{t("YouTube 주소")}</label>
          <input id="yt" className="input" required placeholder="https://www.youtube.com/watch?v=…" value={form.youtube_url} onChange={set('youtube_url')} />
          {preview && <img src={preview} alt={t("영상 미리보기")} className="mt-2 aspect-video w-full rounded-lg object-cover" />}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="lfrom">{t("학습 시작 (선택)")}</label>
            <input id="lfrom" type="datetime-local" className="input" value={form.available_from} onChange={set('available_from')} />
          </div>
          <div>
            <label className="label" htmlFor="ldue">{t("출석 마감 (선택)")}</label>
            <input id="ldue" type="datetime-local" className="input" value={form.due_at} onChange={set('due_at')} />
          </div>
          <p className="text-xs text-slate-400 sm:col-span-2">{t("시작 전에는 학생이 볼 수 없고, 마감 뒤에 다 보면 지각, 끝까지 안 보면 결석입니다. 비워 두면 제한 없음.")}</p>
        </div>
        <div>
          <label className="label" htmlFor="ldesc">{t("설명 (선택)")}</label>
          <textarea id="ldesc" className="input min-h-20" value={form.description} onChange={set('description')} />
        </div>
        <ErrorBox error={error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy}>{busy ? t("저장 중…") : editingId ? t("수정 저장") : t("강의 추가")}</button>
          {editingId && <button type="button" className="btn-secondary" onClick={startNew}>{t("취소")}</button>}
        </div>
      </form>

      <div className="space-y-5">
        {lectures?.length > 0 && <BulkSchedule lectures={lectures} onDone={load} />}
        <CourseNotesDownload courseTitle={courseTitle} lectures={lectures} summaries={summaries} />
        {!lectures ? (
          <Loading />
        ) : lectures.length === 0 ? (
          <Empty>{t("등록된 강의가 없습니다. 왼쪽에서 1주차 강의를 추가하세요.")}</Empty>
        ) : (
          Object.entries(byWeek).map(([week, items]) => (
            <section key={week}>
              <h3 className="mb-2 text-sm font-bold text-blue-800">{t("{week}주차", { week })}</h3>
              <ul className="space-y-2">
                {items.map((l) => (
                  <li key={l.id} className={`card p-3 ${editingId === l.id ? 'border-blue-400' : ''}`}>
                    <div className="flex items-center gap-3">
                    <img src={youtubeThumb(l.youtube_url)} alt="" className="hidden aspect-video w-28 shrink-0 rounded-md object-cover sm:block" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{l.title}</p>
                      {summaries.ready && <SummaryChip row={summaries.rows[l.id]} />}
                      {l.description && <p className="truncate text-xs text-slate-500">{l.description}</p>}
                      {(l.available_from || l.due_at) && (
                        <p className="truncate text-xs text-blue-700">🗓 {l.available_from ? formatDateTime(l.available_from) : t("지금부터")} ~ {l.due_at ? formatDateTime(l.due_at) : t("제한 없음")}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpenMat(openMat === l.id ? null : l.id)}>{t("자료")}</button>
                      {summaries.ready && <button className="btn-ghost px-3 py-1.5 text-xs" aria-expanded={openSum === l.id} onClick={() => setOpenSum(openSum === l.id ? null : l.id)}>{t("AI 정리")}</button>}
                      <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => startEdit(l)}>{t("수정")}</button>
                      <button className="rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-50" onClick={() => remove(l)}>{t("삭제")}</button>
                    </div>
                    </div>
                    {openMat === l.id && <MaterialEditor lecture={l} />}
                    {openSum === l.id && <SummaryEditor key={`${l.id}-${summaries.rows[l.id]?.started_at}-${summaries.rows[l.id]?.status === 'processing'}`} lecture={l} courseTitle={courseTitle} summaries={summaries} />}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}

// 1주차 시작일과 주별 학습 기간을 정하면 모든 강의의 학습 기간을 한 번에 설정
function BulkSchedule({ lectures, onDone }) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState('')
  const [days, setDays] = useState(14)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const apply = async (e) => {
    e.preventDefault()
    if (!start) return
    if (!confirm(t("모든 강의의 학습 기간을 다시 설정할까요? (n주차 시작 = 1주차 시작 + (n-1)×7일)"))) return
    setBusy(true)
    setError(null)
    const base = new Date(start + 'T00:00')
    for (const l of lectures) {
      const from = new Date(base)
      from.setDate(from.getDate() + (l.week - 1) * 7)
      const due = new Date(from)
      due.setDate(due.getDate() + Number(days))
      due.setMinutes(due.getMinutes() - 1) // 마지막 날 23:59
      const { error } = await supabase.from('lectures').update({ available_from: from.toISOString(), due_at: due.toISOString() }).eq('id', l.id)
      if (error) {
        setError(error)
        break
      }
    }
    setBusy(false)
    setOpen(false)
    onDone()
  }

  if (!open) {
    return (
      <button type="button" className="btn-ghost text-sm" onClick={() => setOpen(true)}>🗓 {t("주차별 학습 기간 한 번에 설정")}</button>
    )
  }
  return (
    <form onSubmit={apply} className="card space-y-3 !p-4">
      <p className="text-sm font-semibold">{t("주차별 학습 기간 한 번에 설정")}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="label">{t("1주차 시작일")}</span>
          <input type="date" required className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label">{t("주차마다 학습 기간 (일)")}</span>
          <input type="number" min={1} max={120} required className="input w-28" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <button className="btn-primary" disabled={busy}>{busy ? t("저장 중…") : t("적용")}</button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>{t("취소")}</button>
      </div>
      <p className="text-xs text-slate-400">{t("예) 1주차 시작 3월 2일, 14일 → 1주차 3/2~3/15, 2주차 3/9~3/22 …")}</p>
      <ErrorBox error={error} />
    </form>
  )
}
