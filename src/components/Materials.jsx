import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ErrorBox } from './ui'
import { t } from '../i18n'

const MAX = 50 * 1024 * 1024

const fmtSize = (b) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`

function useMaterials(lectureId) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('lecture_materials').select('*').eq('lecture_id', lectureId).order('created_at')
    setError(error)
    setItems(data ?? [])
  }, [lectureId])
  useEffect(() => {
    load()
  }, [load])
  return { items, error, setError, load }
}

async function download(m, setError) {
  const { data, error } = await supabase.storage.from('materials').createSignedUrl(m.file_path, 60, { download: m.file_name })
  if (error) return setError(error)
  window.location.href = data.signedUrl
}

// 학생·교수: 강의 자료 내려받기
export function MaterialList({ lectureId, className = '' }) {
  const { items, error, setError } = useMaterials(lectureId)
  if (!items?.length && !error) return null
  return (
    <section className={className}>
      <h2 className="mb-2 text-sm font-bold text-slate-700">📎 {t("강의 자료")}</h2>
      <ErrorBox error={error} />
      <ul className="space-y-1.5">
        {(items ?? []).map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => download(m, setError)}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 text-left text-sm transition hover:border-blue-300 hover:bg-blue-50/40">
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{m.file_name}</span>
              <span className="shrink-0 text-xs text-slate-400">{fmtSize(m.size_bytes)}</span>
              <span className="shrink-0 text-xs font-semibold text-blue-700">{t("내려받기")}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

// 교수자: 강의 자료 올리기·지우기
export function MaterialEditor({ lecture }) {
  const { items, error, setError, load } = useMaterials(lecture.id)
  const [busy, setBusy] = useState(false)

  const upload = async (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    setError(null)
    for (const f of files) {
      if (f.size > MAX) {
        setError({ message: t("{name}: 50MB 이하 파일만 올릴 수 있습니다.", { name: f.name }) })
        continue
      }
      // 저장 경로는 영문·숫자만 (한글 파일명은 목록에 원래 이름으로 표시)
      const ext = (f.name.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] ?? '').toLowerCase()
      const path = `${lecture.course_id}/${lecture.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`
      const up = await supabase.storage.from('materials').upload(path, f, { contentType: f.type || 'application/octet-stream' })
      if (up.error) {
        setError(up.error)
        continue
      }
      const { error } = await supabase.from('lecture_materials').insert({
        lecture_id: lecture.id, course_id: lecture.course_id, file_path: path, file_name: f.name, size_bytes: f.size,
      })
      if (error) {
        setError(error)
        await supabase.storage.from('materials').remove([path])
      }
    }
    setBusy(false)
    load()
  }

  const remove = async (m) => {
    if (!confirm(t("\"{name}\" 자료를 삭제할까요?", { name: m.file_name }))) return
    await supabase.storage.from('materials').remove([m.file_path])
    const { error } = await supabase.from('lecture_materials').delete().eq('id', m.id)
    if (error) return setError(error)
    load()
  }

  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">📎 {t("강의 자료")} ({items?.length ?? 0})</p>
        <label className={`btn-secondary min-h-8 cursor-pointer px-3 text-xs ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          {busy ? t("올리는 중…") : t("+ 파일 올리기")}
          <input type="file" multiple className="sr-only" onChange={upload} disabled={busy} />
        </label>
      </div>
      <ErrorBox error={error} />
      {items?.length > 0 && (
        <ul className="mt-2 space-y-1">
          {items.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-xs">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-slate-700 hover:underline" onClick={() => download(m, setError)}>{m.file_name}</button>
              <span className="shrink-0 text-slate-400">{fmtSize(m.size_bytes)}</span>
              <button type="button" className="shrink-0 text-red-600 hover:underline" onClick={() => remove(m)}>{t("삭제")}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
