import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getYoutubeId, youtubeThumb } from '../../lib/youtube'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import { t } from '../../i18n'

const EMPTY = { week: 1, title: '', youtube_url: '', description: '' }

// 교수자: 주차별 강의 등록·수정·삭제
export default function LectureManager({ courseId }) {
  const [lectures, setLectures] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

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
    setForm({ week: l.week, title: l.title, youtube_url: l.youtube_url, description: l.description })
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!getYoutubeId(form.youtube_url)) {
      return setError({ message: t("YouTube 영상 주소를 확인해주세요. 예) https://www.youtube.com/watch?v=xxxxxxxxxxx") })
    }
    setBusy(true)
    setError(null)
    const values = {
      week: Number(form.week),
      title: form.title.trim(),
      youtube_url: form.youtube_url.trim(),
      description: form.description.trim(),
    }
    const { error } = editingId
      ? await supabase.from('lectures').update(values).eq('id', editingId)
      : await supabase.from('lectures').insert({ ...values, course_id: courseId })
    setBusy(false)
    if (error) return setError(error)
    setEditingId(null)
    setForm({ ...EMPTY, week: values.week })
    load()
  }

  const remove = async (l) => {
    if (!confirm(t("\"{title}\" 강의를 삭제할까요? 학생들의 시청 기록도 함께 삭제됩니다.", { title: l.title }))) return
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
                  <li key={l.id} className={`card flex items-center gap-3 p-3 ${editingId === l.id ? 'border-blue-400' : ''}`}>
                    <img src={youtubeThumb(l.youtube_url)} alt="" className="hidden aspect-video w-28 shrink-0 rounded-md object-cover sm:block" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{l.title}</p>
                      {l.description && <p className="truncate text-xs text-slate-500">{l.description}</p>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => startEdit(l)}>{t("수정")}</button>
                      <button className="rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-50" onClick={() => remove(l)}>{t("삭제")}</button>
                    </div>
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
