import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, useLanguage } from '../i18n'

// 상단 [Language] 버튼 → 아래로 언어 목록
export default function LanguageMenu() {
  const { lang, setLang } = useLanguage()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  // 바깥을 누르거나 Esc 를 누르면 닫기
  useEffect(() => {
    if (!open) return
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:px-3"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
        </svg>
        Language
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul role="listbox" aria-label="Language"
          className="absolute right-0 z-30 mt-1.5 w-44 overflow-hidden rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={lang === l.code}
                className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 text-left text-sm hover:bg-slate-50 ${
                  lang === l.code ? 'bg-blue-50 font-semibold text-blue-800' : 'text-slate-700'
                }`}
                onClick={() => {
                  setOpen(false)
                  if (l.code !== lang) setLang(l.code)
                }}
              >
                {l.label}
                {lang === l.code && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
