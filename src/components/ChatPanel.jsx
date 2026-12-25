import { useEffect, useRef, useState } from 'react'
import Markdown from './Markdown'
import { t } from '../i18n'

// 채팅 창 공통 부분 (매뉴얼 도우미, 강좌 학습 AI)
// - send(question, state) → { text, refs?, followUps?, chatId? } 를 돌려주거나 안내 문구를 담은 Error 를 던짐
// - children({ open, toggle }) = 여닫는 버튼
const MAX_LEN = 500
const OPENED = 'lms-chat-opened' // 채팅 창은 한 번에 하나만 열림

const fresh = () => ({ chatId: null, session: crypto.randomUUID(), messages: [] })
function load(store) {
  try {
    const s = JSON.parse(sessionStorage.getItem(store))
    if (s && Array.isArray(s.messages)) return { ...fresh(), ...s }
  } catch { /* 저장값이 깨졌으면 새로 시작 */ }
  return fresh()
}

export default function ChatPanel({ store, icon, title, subtitle, greeting, suggestions, footnote, send, renderRefs, children }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState(() => load(store))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const listRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    sessionStorage.setItem(store, JSON.stringify(state))
  }, [store, state])

  useEffect(() => {
    if (!open) return
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [state.messages, busy, open])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    window.dispatchEvent(new CustomEvent(OPENED, { detail: store }))
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const onOther = (e) => e.detail !== store && setOpen(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPENED, onOther)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPENED, onOther)
    }
  }, [open, store])

  const ask = async (text) => {
    const question = text.trim().slice(0, MAX_LEN)
    if (!question || busy) return
    setInput('')
    setBusy(true)
    const { session } = state
    setState((s) => ({ ...s, messages: [...s.messages, { role: 'user', text: question }] }))
    let reply
    let chatId = null
    try {
      const r = await send(question, state)
      chatId = r.chatId
      reply = { role: 'bot', text: r.text || t('답변을 받지 못했습니다. 다시 질문해 주세요.'), refs: r.refs, followUps: r.followUps }
    } catch (err) {
      reply = { role: 'bot', text: err.message, error: true }
    }
    // 기다리는 동안 새 대화를 시작했으면 버림
    setState((s) => (s.session === session ? { ...s, chatId: chatId ?? s.chatId, messages: [...s.messages, reply] } : s))
    setBusy(false)
  }

  const reset = () => setState(fresh())

  return (
    <div className="print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label={title}
          className="fixed inset-x-3 bottom-20 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[380px]"
        >
          <header className="flex items-center gap-3 bg-[#0054A7] px-4 py-3 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-lg">{icon}</span>
            <div className="flex-1">
              <p className="text-sm font-bold">{title}</p>
              <p className="text-[11px] text-white/75">{subtitle}</p>
            </div>
            {state.messages.length > 0 && (
              <button onClick={reset} className="rounded-lg px-2 py-1 text-xs text-white/80 hover:bg-white/15 hover:text-white">
                {t('새 대화')}
              </button>
            )}
            <button onClick={() => setOpen(false)} aria-label={t('닫기')} className="rounded-lg px-2 py-1 text-white/80 hover:bg-white/15 hover:text-white">✕</button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4 text-sm" aria-live="polite">
            <Bubble role="bot" text={greeting} />
            {state.messages.length === 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {suggestions.map((q) => <Suggestion key={q} text={q} onAsk={ask} />)}
              </div>
            )}
            {state.messages.map((m, i) => (
              <div key={i} className="space-y-1.5">
                <Bubble {...m} />
                {m.refs?.length > 0 && renderRefs?.(m.refs, () => setOpen(false))}
                {!busy && i === state.messages.length - 1 && m.followUps?.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label={t('이어서 물어보기')}>
                    {m.followUps.map((q) => <Suggestion key={q} text={q} onAsk={ask} />)}
                  </div>
                )}
              </div>
            ))}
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
          <p className="bg-white px-4 pb-2 text-[11px] text-slate-400">{footnote}</p>
        </section>
      )}

      {children({ open, toggle: () => setOpen((o) => !o) })}
    </div>
  )
}

function Suggestion({ text, onAsk }) {
  return (
    <button onClick={() => onAsk(text)} className="rounded-2xl border border-blue-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-blue-800 hover:bg-blue-50">
      {text}
    </button>
  )
}

// 말풍선. 봇 답변은 마크다운으로 표시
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
