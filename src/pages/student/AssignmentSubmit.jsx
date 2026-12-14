import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { BUCKET, MAX_FILE_MB, downloadSubmissionFile, submissionPath } from '../../lib/files'
import { ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

// 학생: 과제 보기·제출 (F5)
export default function AssignmentSubmit() {
  const { assignmentId } = useParams()
  const { user } = useAuth()
  const [a, setA] = useState(undefined)
  const [sub, setSub] = useState(null)
  const [content, setContent] = useState('')
  const [file, setFile] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [x, s] = await Promise.all([
      supabase.from('assignments').select('*, course:courses(id, title)').eq('id', assignmentId).maybeSingle(),
      supabase.from('submissions').select('*').eq('assignment_id', assignmentId).eq('student_id', user.id).maybeSingle(),
    ])
    setError(x.error || s.error)
    setA(x.data)
    setSub(s.data)
    setContent(s.data?.content ?? '')
  }, [assignmentId, user.id])

  useEffect(() => {
    load()
  }, [load])

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setMsg('')
    if (!content.trim() && !file && !sub?.file_path) return setError({ message: t("내용을 입력하거나 파일을 첨부하세요.") })
    if (file && file.size > MAX_FILE_MB * 1024 * 1024) return setError({ message: t("파일은 {mb}MB 이하만 올릴 수 있습니다.", { mb: MAX_FILE_MB }) })
    if (sub?.score !== null && sub?.score !== undefined &&
        !confirm(t("이미 채점된 과제입니다. 다시 제출하면 점수와 피드백이 초기화됩니다. 계속할까요?"))) return

    setBusy(true)
    let file_path = sub?.file_path ?? null
    let file_name = sub?.file_name ?? null
    if (file) {
      const path = submissionPath(user.id, assignmentId, file)
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined })
      if (up.error) {
        setBusy(false)
        return setError(up.error)
      }
      if (file_path) await supabase.storage.from(BUCKET).remove([file_path]) // 이전 파일 정리
      file_path = path
      file_name = file.name
    }
    const { error } = await supabase.from('submissions').upsert(
      { assignment_id: Number(assignmentId), student_id: user.id, content: content.trim(), file_path, file_name },
      { onConflict: 'assignment_id,student_id' }
    )
    setBusy(false)
    if (error) return setError(error)
    setFile(null)
    e.target.reset?.()
    setMsg(t("제출되었습니다."))
    load()
  }

  const removeFile = async () => {
    if (!confirm(t("첨부파일을 삭제할까요?"))) return
    await supabase.storage.from(BUCKET).remove([sub.file_path])
    const { error } = await supabase.from('submissions').update({ file_path: null, file_name: null }).eq('id', sub.id)
    if (error) return setError(error)
    load()
  }

  if (a === undefined) return <Loading />
  if (!a) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{t("과제를 찾을 수 없거나 볼 권한이 없습니다.")}</p>
        <Link to="/my" className="btn-secondary mt-4">{t("내 강의실")}</Link>
      </div>
    )
  }

  const overdue = a.due_at && new Date() > new Date(a.due_at)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to={`/learn/${a.course_id}?tab=assignments`} className="text-sm text-slate-500 hover:underline">← {a.course?.title}</Link>

      <div className="card">
        <h1 className="text-xl font-bold">{a.title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("마감 {due} · 만점 {max}점", { due: a.due_at ? formatDateTime(a.due_at) : t("없음"), max: a.max_score })}
          {overdue && <span className="ml-2 font-semibold text-amber-700">{t("(마감됨 — 제출 시 ‘마감 후 제출’로 표시)")}</span>}
        </p>
        {a.description && <p className="mt-4 whitespace-pre-wrap text-slate-700">{a.description}</p>}
      </div>

      {sub && (
        <div className="card space-y-2">
          <h2 className="font-semibold">{t("내 제출")}</h2>
          <p className="text-xs text-slate-500">{t("제출 {date}", { date: formatDateTime(sub.submitted_at) })}</p>
          {sub.score !== null ? (
            <div className="rounded-lg bg-green-50 p-3">
              <p className="font-semibold text-green-800">{t("점수: {score} / {max}", { score: sub.score, max: a.max_score })}</p>
              {sub.feedback && <p className="mt-1 whitespace-pre-wrap text-sm text-green-900">{t("피드백:")} {sub.feedback}</p>}
            </div>
          ) : (
            <p className="text-sm text-slate-500">{t("아직 채점 전입니다.")}</p>
          )}
          {sub.file_path && (
            <div className="flex items-center gap-3 text-sm">
              <button className="font-medium text-blue-700 hover:underline"
                onClick={() => downloadSubmissionFile(sub.file_path, sub.file_name).catch(setError)}>
                📎 {sub.file_name}
              </button>
              <button className="text-xs text-red-600 hover:underline" onClick={removeFile}>{t("삭제")}</button>
            </div>
          )}
        </div>
      )}

      <form onSubmit={submit} className="card space-y-4">
        <h2 className="font-semibold">{sub ? t("다시 제출 (수정)") : t("과제 제출")}</h2>
        <div>
          <label className="label" htmlFor="content">{t("내용")}</label>
          <textarea id="content" className="input min-h-40" value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="file">
            {sub?.file_path
              ? t("파일 첨부 (선택, {mb}MB 이하 · 새 파일을 올리면 기존 파일을 대체)", { mb: MAX_FILE_MB })
              : t("파일 첨부 (선택, {mb}MB 이하)", { mb: MAX_FILE_MB })}
          </label>
          <input id="file" type="file" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:text-sm"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <ErrorBox error={error} />
        {msg && <p className="text-sm text-green-700">{msg}</p>}
        <button className="btn-primary" disabled={busy}>{busy ? t("제출 중…") : sub ? t("다시 제출") : t("제출하기")}</button>
      </form>
    </div>
  )
}
