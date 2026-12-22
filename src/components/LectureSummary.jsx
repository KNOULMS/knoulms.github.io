import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ErrorBox, formatDateTime } from './ui'
import Markdown from './Markdown'
import { badSections, downloadMd, lectureMd, parseNotes } from '../lib/lectureNotes'
import { t } from '../i18n'

const CHECK_MS = 15000

const STATUS = {
  processing: { label: 'AI 정리 작성 중', cls: 'bg-sky-50 text-sky-800' },
  draft: { label: 'AI 정리 확인 필요', cls: 'bg-amber-50 text-amber-700' },
  published: { label: 'AI 정리 공개 중', cls: 'bg-green-50 text-green-700' },
  failed: { label: 'AI 정리 실패', cls: 'bg-red-50 text-red-700' },
}

// 서버 기능이 돌려주는 오류 코드 → 안내 문구
const REASON = {
  quota: 'AI 사용 한도를 넘었습니다. 잠시 후 다시 만들어 주세요.',
  timeout: '시간 안에 정리를 끝내지 못했습니다. 다시 만들어 주세요.',
  busy: 'Google AI 서버가 붐벼 정리를 끝내지 못했습니다. 영상에는 문제가 없습니다. 잠시 후 다시 만들어 주세요.',
  long: '정리가 너무 길어 중간에 끊겼습니다. 다시 만들어 주세요.',
  key: 'AI 키가 올바르지 않습니다. 관리자에게 문의하세요.',
  no_key: 'AI 키가 등록되지 않았습니다. 관리자에게 문의하세요.',
  forbidden: '담당 교수자만 할 수 있습니다.',
  ai: 'AI가 영상을 읽지 못했습니다. YouTube에서 “공개” 영상인지 확인한 뒤 다시 만들어 주세요.',
}
const DOC_REASON = {
  ax_login: 'AxCMS에 로그인하지 못했습니다. 관리자에게 문의하세요.',
  ax_denied: 'AxCMS 작업공간을 쓸 권한이 없습니다. 관리자에게 문의하세요.',
  ax: 'AxCMS에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.',
}
const DOC_STATE = {
  none: '학습 AI에 아직 올라가지 않았습니다.',
  processing: '학습 AI에 올리는 중입니다. 잠시 걸립니다.',
  completed: '학습 AI에 반영되었습니다.',
  failed: 'AxCMS가 문서를 처리하지 못했습니다. [다시 올리기]를 눌러 주세요.',
}

// AxCMS 의 챗봇용 문서. sync = 공개 상태에 맞춤, unsync = 지움, doc = 상태 확인. 연결 전이면 'off'
export async function lectureDoc(action, lectureId) {
  const { data, error } = await supabase.functions.invoke('lecture-summary', { body: { action, lecture_id: lectureId } })
  if (!error) return { state: data.state }
  const body = await error.context?.json?.().catch(() => null)
  if (DOC_REASON[body?.error]) return { state: 'error', message: t(DOC_REASON[body.error]) }
  return body?.error === 'bad_request' ? { state: 'off' } : { state: 'error', message: t(DOC_REASON.ax) } // bad_request = 서버 기능이 예전 버전
}
const FALLBACK = 'AI 정리를 요청하지 못했습니다. 잠시 후 다시 시도해 주세요.'

async function callAi(action, lectureId) {
  const { error } = await supabase.functions.invoke('lecture-summary', { body: { action, lecture_id: lectureId } })
  if (!error) return null
  const body = await error.context?.json?.().catch(() => null)
  if (REASON[body?.error]) return { message: t(REASON[body.error]) }
  // 원인을 찾을 수 있게 오류 코드를 함께 표시
  const code = body?.error ?? body?.code ?? error.context?.status ?? 'network'
  return { message: `${t(FALLBACK)} (${code})` }
}

// 교수자: 강좌 강의들의 AI 정리 상태. 작성 중인 것이 있으면 끝날 때까지 확인
export function useSummaries(lectures) {
  const [rows, setRows] = useState({})
  const [ready, setReady] = useState(false) // SQL 실행 전이면 기능을 숨김
  const [errors, setErrors] = useState({}) // 강의별 요청 오류
  const ids = (lectures ?? []).map((l) => l.id).join(',')

  const load = useCallback(async () => {
    if (!ids) return
    const { data, error } = await supabase.from('lecture_summaries')
      .select('lecture_id, status, content, notes, error, started_at, updated_at').in('lecture_id', ids.split(','))
    if (error) return
    setReady(true)
    setRows(Object.fromEntries(data.map((r) => [r.lecture_id, r])))
  }, [ids])
  useEffect(() => {
    load()
  }, [load])

  const waiting = Object.values(rows).filter((r) => r.status === 'processing').map((r) => r.lecture_id).join(',')
  useEffect(() => {
    if (!waiting) return
    const id = setInterval(async () => {
      if (document.visibilityState === 'hidden') return
      await Promise.all(waiting.split(',').map((x) => callAi('check', Number(x))))
      load()
    }, CHECK_MS)
    return () => clearInterval(id)
  }, [waiting, load])

  const start = async (lectureId) => {
    setErrors((e) => ({ ...e, [lectureId]: null }))
    const error = await callAi('start', lectureId)
    setErrors((e) => ({ ...e, [lectureId]: error }))
    await load()
  }
  const save = async (lectureId, values) => {
    const { error } = await supabase.from('lecture_summaries').update(values).eq('lecture_id', lectureId).select('lecture_id').single()
    setErrors((e) => ({ ...e, [lectureId]: error }))
    await load()
    return !error
  }
  return { rows, ready, errors, start, save }
}

export function SummaryChip({ row }) {
  if (!row) return null
  const s = STATUS[row.status]
  return <span className={`chip mt-1 ${s.cls}`}>{t(s.label)}</span>
}

// 교수자: 초안 확인·수정·공개
export function SummaryEditor({ lecture, courseTitle, summaries }) {
  const lectureId = lecture.id
  const row = summaries.rows[lectureId]
  const [content, setContent] = useState(row?.content ?? '')
  const [notes, setNotes] = useState(row?.notes ?? '')
  const [tab, setTab] = useState('content') // content = 학생용 정리, notes = 챗봇용 문서
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [doc, setDoc] = useState(null) // AxCMS 문서 상태
  const live = row?.status === 'published' && !!row.notes
  useEffect(() => {
    if (tab !== 'notes' || !live) return
    let stale = false
    const check = async () => {
      const d = await lectureDoc('doc', lectureId)
      if (!stale) setDoc(d)
    }
    if (!doc) check()
    const id = doc?.state === 'processing' ? setTimeout(check, 5000) : 0
    return () => {
      stale = true
      clearTimeout(id)
    }
  }, [tab, live, lectureId, doc])
  const error = summaries.errors[lectureId]
  const dirty = !!row && (content !== row.content || notes !== row.notes)
  const [text, setText] = tab === 'content' ? [content, setContent] : [notes, setNotes]
  const sections = parseNotes(notes)
  const bad = badSections(sections)

  const run = async (fn) => {
    setBusy(true)
    await fn()
    setBusy(false)
  }
  const sync = async () => setDoc(await lectureDoc('sync', lectureId))
  const save = (status) => run(async () => {
    const was = row.status
    if (!(await summaries.save(lectureId, { content, notes, status }))) return
    setEditing(false)
    if (status === 'published' || was === 'published') await sync()
  })
  const make = () => {
    if (row?.content && !confirm(t('AI가 처음부터 다시 씁니다. 지금 내용은 지워지고 학생에게도 보이지 않게 됩니다. 계속할까요?'))) return
    run(() => summaries.start(lectureId))
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3 text-sm">
      <p className="text-xs font-semibold text-slate-600">✨ {t('AI 강의 정리')}</p>
      <ErrorBox error={error} />

      {!row && (
        <>
          <p className="text-slate-600">{t('아직 정리가 없습니다. AI가 영상을 읽고 초안을 만듭니다. 확인하고 공개하기 전에는 학생에게 보이지 않습니다.')}</p>
          <button type="button" className="btn-primary" disabled={busy} onClick={make}>{busy ? t('요청 중…') : t('AI 정리 만들기')}</button>
        </>
      )}

      {row?.status === 'processing' && (
        <p className="text-slate-600" role="status">{t('AI가 영상을 읽고 있습니다. 몇 분 걸리며, 이 화면을 나가도 계속됩니다. 끝나면 🔔 알림으로 알려 드립니다.')}</p>
      )}

      {row?.status === 'failed' && (
        <>
          <p className="text-red-700">{t(REASON[row.error] ?? REASON.ai)}</p>
          <button type="button" className="btn-primary" disabled={busy} onClick={make}>{busy ? t('요청 중…') : t('다시 만들기')}</button>
        </>
      )}

      {(row?.status === 'draft' || row?.status === 'published') && (
        <>
          <p className={`text-xs ${row.status === 'published' ? 'text-green-700' : 'text-amber-700'}`}>
            {row.status === 'published'
              ? t('시청을 완료한 학생에게 보이고 있습니다.')
              : t('AI가 쓴 초안입니다. 영상과 맞는지 확인해 주세요. 공개하기 전에는 학생에게 보이지 않습니다.')}
          </p>
          <div className="flex gap-1" role="tablist">
            {[['content', t('학생용 정리')], ['notes', t('챗봇용 문서')]].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === k ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 hover:bg-blue-50'}`}>{label}</button>
            ))}
          </div>
          {tab === 'notes' && (
            <p className="text-xs text-slate-500">
              {t('강좌별 학습 AI가 답할 때 쓰는 문서입니다. 구간 제목의 시간이 영상과 맞는지 확인해 주세요.')}
              {notes && <b className="ml-1 text-slate-700">{t('구간 {n}개', { n: sections.length })}</b>}
              {bad.length > 0 && <span className="ml-1 text-amber-700">{t('시간을 확인할 구간: {list}번', { list: bad.join(', ') })}</span>}
            </p>
          )}
          {doc && doc.state !== 'off' && (live ? tab === 'notes' : doc.state === 'error') && (
            <p className={`flex flex-wrap items-center gap-2 text-xs ${['error', 'failed'].includes(doc.state) ? 'text-red-700' : doc.state === 'completed' ? 'text-green-700' : 'text-slate-500'}`} role="status">
              🤖 {doc.message ?? t(DOC_STATE[doc.state])}
              {doc.state !== 'processing' && <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={busy || dirty} onClick={() => run(sync)}>{live ? t('다시 올리기') : t('다시 시도')}</button>}
            </p>
          )}
          {tab === 'notes' && !notes && !editing ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-slate-500">{t('챗봇용 문서가 없습니다. [다시 만들기]를 누르면 학생용 정리와 함께 새로 만듭니다.')}</p>
          ) : editing ? (
            <textarea className="input min-h-80 font-mono text-xs leading-relaxed" aria-label={tab === 'content' ? t('강의 정리 내용') : t('챗봇용 문서')} value={text} onChange={(e) => setText(e.target.value)} />
          ) : (
            <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 leading-relaxed text-slate-700"><Markdown text={text} /></div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {row.status === 'draft' && <button type="button" className="btn-primary" disabled={busy || !content.trim()} onClick={() => save('published')}>{t('학생에게 공개')}</button>}
            {dirty && <button type="button" className={row.status === 'draft' ? 'btn-secondary' : 'btn-primary'} disabled={busy || !content.trim()} onClick={() => save(row.status)}>{t('수정 저장')}</button>}
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditing(!editing)}>{editing ? t('미리보기') : t('내용 수정')}</button>
            {row.status === 'published' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => save('draft')}>{t('공개 취소')}</button>}
            {tab === 'notes' && notes && !dirty && <button type="button" className="btn-secondary" onClick={() => downloadMd(`${lecture.week}주차 ${lecture.title}`, lectureMd(courseTitle, lecture, notes))}>{t('md 파일 내려받기')}</button>}
            <button type="button" className="btn-ghost" disabled={busy} onClick={make}>{t('다시 만들기')}</button>
            {dirty && <span className="text-xs text-amber-700">{t('저장하지 않은 수정이 있습니다.')}</span>}
          </div>
        </>
      )}
    </div>
  )
}

// 교수자: 공개한 강의들의 챗봇용 문서를 강좌 하나의 md 로
export function CourseNotesDownload({ courseTitle, lectures, summaries }) {
  const ready = (lectures ?? []).filter((l) => summaries.rows[l.id]?.status === 'published' && summaries.rows[l.id].notes)
  if (!ready.length) return null
  return (
    <button type="button" className="btn-ghost text-sm" onClick={() => downloadMd(courseTitle, ready.map((l) => lectureMd(courseTitle, l, summaries.rows[l.id].notes)).join('\n'))}>
      🤖 {t('챗봇용 문서 모두 내려받기 ({n}강)', { n: ready.length })}
    </button>
  )
}

// 학생: 시청을 완료하면 열리는 강의 정리. 공개된 정리가 없으면 아무것도 표시하지 않음
export function SummaryView({ lectureId, done }) {
  const [row, setRow] = useState(null)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    let stale = false
    setRow(null)
    setLocked(false)
    ;(async () => {
      if (done) {
        const { data } = await supabase.from('lecture_summaries').select('content, published_at').eq('lecture_id', lectureId).eq('status', 'published').maybeSingle()
        if (!stale) setRow(data)
      } else {
        const { data } = await supabase.rpc('has_lecture_summary', { p_lecture_id: lectureId })
        if (!stale) setLocked(data === true)
      }
    })()
    return () => {
      stale = true
    }
  }, [lectureId, done])

  if (!row && !locked) return null
  return (
    <section className="card mt-4">
      <h2 className="font-bold text-slate-900">📒 {t('강의 정리')}</h2>
      {row ? (
        <>
          <div className="mt-3 text-sm leading-relaxed text-slate-700"><Markdown text={row.content} /></div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">
            {t('AI가 쓰고 교수자가 확인한 정리입니다.')} {formatDateTime(row.published_at)}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-500">🔒 {t('강의 시청을 완료하면 볼 수 있습니다.')}</p>
      )}
    </section>
  )
}
