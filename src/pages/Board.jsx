import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { BOARDS, isNew, loadBoard } from '../lib/board'
import { Empty, ErrorBox, Loading, formatDate, formatDateTime } from '../components/ui'
import { t } from '../i18n'

const EMPTY_FORM = { title: '', content: '', pinned: false }

// 사이트 게시판 (공지사항 · 알림). 누구나 열람, 관리자만 작성
export default function Board() {
  const { board } = useParams()
  const [params, setParams] = useSearchParams()
  const { user, role } = useAuth()
  const isAdmin = role === 'admin'
  const [state, setState] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const openId = Number(params.get('id')) || null

  const load = useCallback(async () => {
    setState(await loadBoard(board))
  }, [board])

  useEffect(() => {
    setState(null)
    setForm(null)
    load()
  }, [load])

  // 메인화면에서 글을 눌러 들어오면 그 글로 스크롤
  useEffect(() => {
    if (openId && state) document.getElementById(`post-${openId}`)?.scrollIntoView({ block: 'center' })
  }, [openId, state])

  if (!BOARDS[board]) return <Navigate to="/board/notice" replace />
  const meta = BOARDS[board]

  const toggle = (id) => setParams(openId === id ? {} : { id: String(id) }, { replace: true })

  const save = async (e) => {
    e.preventDefault()
    setError(null)
    const values = { title: form.title.trim(), content: form.content.trim(), pinned: form.pinned }
    const { error } = form.id
      ? await supabase.from('board_posts').update({ ...values, updated_at: new Date().toISOString() }).eq('id', form.id)
      : await supabase.from('board_posts').insert({ ...values, board, author_id: user.id })
    if (error) return setError(error)
    setForm(null)
    load()
  }

  const remove = async (p) => {
    if (!confirm(t("\"{title}\" 글을 삭제할까요?", { title: p.title }))) return
    const { error } = await supabase.from('board_posts').delete().eq('id', p.id)
    if (error) return setError(error)
    load()
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">{meta.label}</h1>
        <p className="mt-1 text-sm text-slate-500">{meta.desc}</p>
      </div>

      {/* 게시판 바꾸기 */}
      <div className="flex gap-2">
        {Object.entries(BOARDS).map(([key, b]) => (
          <Link
            key={key}
            to={`/board/${key}`}
            className={`flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold transition ${
              key === board ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
            }`}
          >
            {b.label}
          </Link>
        ))}
      </div>

      <ErrorBox error={error || state?.error} />
      {state?.missing && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {isAdmin
            ? t("관리자 안내: Supabase SQL Editor 에서 {file} 을 실행해야 게시판을 쓸 수 있습니다.", { file: 'supabase/site_board.sql' })
            : t("게시판을 준비하고 있습니다.")}
        </p>
      )}

      {isAdmin && !state?.missing &&
        (form ? (
          <form onSubmit={save} className="card space-y-3">
            <input className="input" required placeholder={t("제목")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <textarea className="input min-h-40" placeholder={t("내용")} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
              {t("중요 글로 맨 위에 고정")}
            </label>
            <div className="flex gap-2">
              <button className="btn-primary">{form.id ? t("수정 저장") : t("등록")}</button>
              <button type="button" className="btn-secondary" onClick={() => setForm(null)}>{t("취소")}</button>
            </div>
          </form>
        ) : (
          <button className="btn-primary" onClick={() => setForm(EMPTY_FORM)}>{t("+ 글쓰기")}</button>
        ))}

      {!state ? (
        <Loading />
      ) : state.posts.length === 0 ? (
        !state.missing && <Empty>{t("등록된 글이 없습니다.")}</Empty>
      ) : (
        <ul className="card divide-y divide-slate-100 !p-0">
          {state.posts.map((p) => (
            <li key={p.id} id={`post-${p.id}`} className="scroll-mt-24">
              <button className="flex min-h-14 w-full items-center gap-2 px-5 py-3 text-left hover:bg-slate-50" onClick={() => toggle(p.id)} aria-expanded={openId === p.id}>
                {p.pinned && <span className="chip shrink-0 bg-blue-800 text-white">{t("중요")}</span>}
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{p.title}</span>
                {isNew(p.created_at) && <span className="shrink-0 text-[11px] font-bold text-sky-500">N</span>}
                <span className="shrink-0 text-xs text-slate-400">{formatDate(p.created_at)}</span>
              </button>
              {openId === p.id && (
                <div className="border-t border-slate-100 bg-slate-50 px-5 py-5">
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-700">{p.content || t("(내용 없음)")}</p>
                  <p className="mt-4 text-xs text-slate-400">{formatDateTime(p.created_at)}</p>
                  {isAdmin && (
                    <div className="mt-3 flex gap-4 text-sm">
                      <button className="font-semibold text-slate-600 hover:underline" onClick={() => { setForm(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>{t("수정")}</button>
                      <button className="font-semibold text-red-600 hover:underline" onClick={() => remove(p)}>{t("삭제")}</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
