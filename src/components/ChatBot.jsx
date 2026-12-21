import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { t } from '../i18n'

// 매뉴얼 챗봇 (모든 화면 오른쪽 아래)
// - Flowise 챗플로우의 Prediction API 를 부름: POST {host}/api/v1/prediction/{chatflowId}
// - 주소·ID 는 .env.local / GitHub Actions 의 VITE_FLOWISE_HOST, VITE_FLOWISE_CHATFLOW_ID
//   (둘 다 브라우저에 공개되는 값. 챗플로우에 API 키를 걸면 여기서는 쓸 수 없음)
// - 값이 없으면 챗봇을 숨김
const HOST = (import.meta.env.VITE_FLOWISE_HOST ?? '').trim().replace(/\/+$/, '')
const FLOW = (import.meta.env.VITE_FLOWISE_CHATFLOW_ID ?? '').trim()
const STORE = 'lms-chatbot'
const MAX_LEN = 500

const SUGGESTIONS = ['수강신청은 어떻게 하나요?', '출석은 어떻게 인정되나요?', '과제는 어디서 제출하나요?', '교수자 권한은 어떻게 받나요?']

function load() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE))
    if (s && Array.isArray(s.messages)) return s
  } catch { /* 저장값이 깨졌으면 새로 시작 */ }
  return { chatId: null, messages: [] }
}

export default function ChatBot() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState(load)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const { pathname } = useLocation()

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(state))
  }, [state])

  useEffect(() => {
    if (!open) return
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [state.messages, busy, open])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!HOST || !FLOW) return null

  const ask = async (text) => {
    const question = text.trim().slice(0, MAX_LEN)
    if (!question || busy) return
    setInput('')
    setBusy(true)
    setState((s) => ({ ...s, messages: [...s.messages, { role: 'user', text: question }] }))
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 60000)
      const res = await fetch(`${HOST}/api/v1/prediction/${FLOW}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, ...(state.chatId ? { chatId: state.chatId } : {}) }),
        signal: ctrl.signal,
      })
      clearTimeout(timer)
      if (!res.ok) throw new Error(res.status === 429 ? 'limit' : `HTTP ${res.status}`)
      const data = await res.json()
      const answer = (typeof data === 'string' ? data : data.text ?? data.json?.text ?? '').trim()
      setState((s) => ({
        chatId: data.chatId ?? s.chatId,
        messages: [...s.messages, { role: 'bot', text: answer || t('답변을 받지 못했습니다. 다시 질문해 주세요.') }],
      }))
    } catch (err) {
      const msg = err.message === 'limit'
        ? t('질문이 너무 많습니다. 잠시 후 다시 시도해 주세요.')
        : err.name === 'AbortError'
          ? t('답변이 너무 오래 걸립니다. 잠시 후 다시 시도해 주세요.')
          : t('챗봇에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
      setState((s) => ({ ...s, messages: [...s.messages, { role: 'bot', text: msg, error: true }] }))
    } finally {
      setBusy(false)
    }
  }

  const reset = () => setState({ chatId: null, messages: [] })

  // 강의 시청 화면에서는 버튼을 조금 작게 (영상 가림 최소화)
  const compact = pathname.startsWith('/lectures/')

  return (
    <div className="print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label={t('매뉴얼 도우미')}
          className="fixed inset-x-3 bottom-20 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[380px]"
        >
          <header className="flex items-center gap-3 bg-[#0054A7] px-4 py-3 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-lg">💬</span>
            <div className="flex-1">
              <p className="text-sm font-bold">{t('매뉴얼 도우미')}</p>
              <p className="text-[11px] text-white/75">{t('LMS 사용법을 물어보세요')}</p>
            </div>
            {state.messages.length > 0 && (
              <button onClick={reset} className="rounded-lg px-2 py-1 text-xs text-white/80 hover:bg-white/15 hover:text-white">
                {t('새 대화')}
              </button>
            )}
            <button onClick={() => setOpen(false)} aria-label={t('닫기')} className="rounded-lg px-2 py-1 text-white/80 hover:bg-white/15 hover:text-white">✕</button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4 text-sm" aria-live="polite">
            <Bubble role="bot" text={t('안녕하세요! LMS 사용 매뉴얼 도우미입니다. 수강신청, 강의 시청, 과제·퀴즈, 성적 등 사용법을 물어보세요.')} />
            {state.messages.length === 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((q) => (
                  <button key={q} onClick={() => ask(t(q))} className="rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50">
                    {t(q)}
                  </button>
                ))}
              </div>
            )}
            {state.messages.map((m, i) => <Bubble key={i} {...m} />)}
            {busy && (
              <div className="flex gap-1 px-2 py-2" aria-label={t('답변 작성 중')}>
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); ask(input) }}
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={MAX_LEN}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) }
              }}
              placeholder={t('질문을 입력하세요')}
              aria-label={t('질문을 입력하세요')}
              className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="h-10 rounded-xl bg-[#0054A7] px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              {t('보내기')}
            </button>
          </form>
          <p className="bg-white px-4 pb-2 text-[11px] text-slate-400">{t('AI 답변은 틀릴 수 있습니다. 정확한 내용은 사용 매뉴얼을 확인하세요.')}</p>
        </section>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? t('매뉴얼 도우미 닫기') : t('매뉴얼 도우미 열기')}
        aria-expanded={open}
        className={`fixed bottom-5 right-5 z-50 flex items-center justify-center rounded-full bg-[#0054A7] text-white shadow-lg transition hover:bg-[#00468c] sm:right-6 ${
          compact ? 'h-12 w-12 text-xl' : 'h-14 w-14 text-2xl'
        }`}
      >
        {open ? '✕' : '💬'}
      </button>
    </div>
  )
}

// 말풍선. 봇 답변은 간단한 마크다운(줄바꿈, - 목록, **굵게**, 링크)만 처리
function Bubble({ role, text, error }) {
  const mine = role === 'user'
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
          mine
            ? 'rounded-br-md bg-[#0054A7] text-white'
            : error
              ? 'rounded-bl-md border border-red-200 bg-red-50 text-red-800'
              : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
        }`}
      >
        {mine ? <p className="whitespace-pre-wrap">{text}</p> : <Markdown text={text} />}
      </div>
    </div>
  )
}

function Markdown({ text }) {
  const blocks = []
  let list = null
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd()
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/)
    if (item) {
      if (!list) { list = { ordered: /^\s*\d/.test(line), items: [] }; blocks.push(list) }
      list.items.push(item[1])
      return
    }
    list = null
    if (!line.trim()) return
    blocks.push({ text: line.replace(/^#{1,6}\s+/, ''), heading: /^#{1,6}\s/.test(line), key: i })
  })
  return (
    <div className="space-y-1.5">
      {blocks.map((b, i) =>
        b.items ? (
          b.ordered ? (
            <ol key={i} className="list-decimal space-y-0.5 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ol>
          ) : (
            <ul key={i} className="list-disc space-y-0.5 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ul>
          )
        ) : (
          <p key={i} className={b.heading ? 'font-bold' : ''}><Inline text={b.text} /></p>
        ),
      )}
    </div>
  )
}

// **굵게**, [글](주소), 맨 주소 — 링크는 http(s) 와 사이트 안 주소(#/...)만 허용
function Inline({ text }) {
  const parts = []
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|#\/)[^)\s]+)\)|(https?:\/\/[^\s)]+)/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    if (m[1]) parts.push(<strong key={m.index}>{m[1]}</strong>)
    else {
      const href = m[3] ?? m[4]
      const external = href.startsWith('http')
      parts.push(
        <a key={m.index} href={href} className="font-medium text-blue-700 underline" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
          {m[2] ?? href}
        </a>,
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
