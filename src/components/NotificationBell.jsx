import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { formatDateTime } from './ui'
import { t } from '../i18n'

// 알림 종류 이름 (DB 의 kind 값)
const KIND = {
  notice: { label: '새 공지', icon: '📢' },
  assignment: { label: '새 과제', icon: '📝' },
  quiz: { label: '새 퀴즈', icon: '✅' },
  lecture: { label: '새 강의', icon: '▶️' },
  summary_draft: { label: 'AI 강의 정리 초안 완성', icon: '✨' },
  summary_failed: { label: 'AI 강의 정리 실패', icon: '⚠️' },
  summary: { label: '강의 정리 공개', icon: '📒' },
  grade: { label: '과제 채점 완료', icon: '🎯' },
  question: { label: '새 질문', icon: '❓' },
  comment: { label: '내 글에 새 댓글', icon: '💬' },
  site_notice: { label: '사이트 공지사항', icon: '📌' },
  site_alert: { label: '사이트 알림', icon: '🔔' },
}
const POLL_MS = 60000

// 머리글의 알림 종. 1분마다, 그리고 화면을 옮길 때 새 알림 확인
export default function NotificationBell({ className = '' }) {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [missing, setMissing] = useState(false)
  const box = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const load = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30)
    if (error) {
      // 알림 SQL 실행 전이면 종을 숨김. 잠깐의 연결 오류는 무시
      if (['42P01', 'PGRST205'].includes(error.code) || /notifications/.test(error.message ?? '')) setMissing(true)
      return
    }
    setMissing(false)
    setItems(data ?? [])
  }, [user])

  useEffect(() => {
    const id = setInterval(load, POLL_MS)
    return () => clearInterval(id)
  }, [load])
  useEffect(() => {
    load()
    setOpen(false)
  }, [pathname, load])

  // 바깥을 누르면 닫기
  useEffect(() => {
    if (!open) return
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!user || missing) return null
  const unread = items.filter((n) => !n.read_at).length

  const go = async (n) => {
    setOpen(false)
    if (!n.read_at) {
      setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)))
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id)
    }
    navigate(n.link)
  }
  const readAll = async () => {
    const now = new Date().toISOString()
    setItems((xs) => xs.map((x) => ({ ...x, read_at: x.read_at ?? now })))
    await supabase.from('notifications').update({ read_at: now }).is('read_at', null)
  }
  const clear = async () => {
    if (!confirm(t("읽은 알림을 모두 지울까요?"))) return
    await supabase.from('notifications').delete().not('read_at', 'is', null)
    load()
  }

  return (
    <div className={`relative ${className}`} ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? t("알림 {n}개 안 읽음", { n: unread }) : t("알림")}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-30 max-h-[70vh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="font-bold">{t("알림")}</p>
            <div className="flex gap-3 text-xs">
              {unread > 0 && <button type="button" className="text-blue-700 hover:underline" onClick={readAll}>{t("모두 읽음")}</button>}
              {items.some((n) => n.read_at) && <button type="button" className="text-slate-400 hover:underline" onClick={clear}>{t("읽은 알림 지우기")}</button>}
            </div>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-slate-400">{t("새 알림이 없습니다.")}</p>
          ) : (
            <ul className="max-h-[calc(70vh-3rem)] divide-y divide-slate-50 overflow-y-auto">
              {items.map((n) => {
                const k = KIND[n.kind] ?? { label: n.kind, icon: '•' }
                return (
                  <li key={n.id}>
                    <button type="button" onClick={() => go(n)}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${n.read_at ? '' : 'bg-blue-50/60'}`}>
                      <span className="text-lg leading-none" aria-hidden="true">{k.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-blue-800">
                          {t(k.label)}{n.course_title && <span className="font-normal text-slate-500"> · {n.course_title}</span>}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-sm text-slate-800">{n.title}</span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">{formatDateTime(n.created_at)}</span>
                      </span>
                      {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label={t("안 읽음")} />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
