import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BOARDS, isNew, loadBoard } from '../lib/board'
import { formatDate } from './ui'
import { t } from '../i18n'

const ICONS = {
  notice: 'M4 10v4h3l5 4V6L7 10H4zM16 9a4 4 0 0 1 0 6',
  alert: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2zM10 20h4',
}

// 메인화면용 게시판 요약 (최신 글 몇 개 + 더보기)
export default function BoardPanel({ board, limit = 5, onMissing }) {
  const [state, setState] = useState(null)
  const meta = BOARDS[board]

  useEffect(() => {
    let alive = true
    loadBoard(board, limit).then((r) => {
      if (!alive) return
      setState(r)
      if (r.missing) onMissing?.()
    })
    return () => { alive = false }
  }, [board, limit, onMissing])

  return (
    <section className="card flex min-w-0 flex-col !p-0">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.tone}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[board]} /></svg>
        </span>
        <h2 className="flex-1 text-lg font-bold text-slate-900">{meta.label}</h2>
        <Link to={`/board/${board}`} className="text-sm font-semibold text-blue-700 hover:underline">{t("더보기")} →</Link>
      </div>

      {state === null ? (
        <ul className="space-y-3 px-5 py-4" aria-hidden="true">
          {[0, 1, 2].map((i) => <li key={i} className="h-5 animate-pulse rounded bg-slate-100" />)}
        </ul>
      ) : state.posts.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">{t("등록된 글이 없습니다.")}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {state.posts.map((p) => (
            <li key={p.id}>
              <Link to={`/board/${board}?id=${p.id}`} className="flex min-h-12 items-center gap-2 px-5 py-2.5 hover:bg-slate-50">
                {p.pinned && <span className="chip shrink-0 bg-blue-800 text-white">{t("중요")}</span>}
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-slate-800">{p.title}</span>
                {isNew(p.created_at) && <span className="shrink-0 text-[11px] font-bold text-sky-500">N</span>}
                <span className="shrink-0 text-xs text-slate-400">{formatDate(p.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
