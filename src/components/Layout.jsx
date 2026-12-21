import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ROLE_LABEL } from '../lib/supabase'
import knouLogo from '../assets/knou-logo.png'
import { t } from '../i18n'
import LanguageMenu from './LanguageMenu'
import NotificationBell from './NotificationBell'
import ChatBot from './ChatBot'

const MENUS = {
  student: [
    { to: '/courses', label: '강좌 목록' },
    { to: '/my', label: '내 강의실' },
    { to: '/grades', label: '내 성적' },
  ],
  instructor: [
    { to: '/courses', label: '강좌 목록' },
    { to: '/teach', label: '내 강좌 관리' },
  ],
  admin: [
    { to: '/courses', label: '강좌 목록' },
    { to: '/admin/users', label: '사용자 관리' },
    { to: '/admin/courses', label: '강좌 관리' },
    { to: '/admin/stats', label: '통계' },
  ],
}

export default function Layout() {
  const { user, profile, role, signOut, notice, clearNotice } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const menus = user ? MENUS[role] ?? [] : []
  // 로그인한 사용자는 매뉴얼의 내 역할 탭으로 바로 연결
  const manualTo = user && role ? `/manual?role=${role}` : '/manual'

  const handleSignOut = async () => {
    await signOut()
    setOpen(false)
    navigate('/login')
  }

  const linkClass = ({ isActive }) =>
    `flex items-center whitespace-nowrap rounded-xl px-2.5 py-2 text-[15px] font-semibold transition lg:px-3.5 ${
      isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`
  const mobileLinkClass = ({ isActive }) =>
    `flex min-h-12 items-center rounded-xl px-4 text-base font-semibold ${
      isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-700 active:bg-slate-100'
    }`
  const initial = (profile?.name || user?.email || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2" onClick={() => setOpen(false)}>
            <img src={knouLogo} alt={t("한국방송통신대학교")} className="h-7 w-auto sm:h-8" />
            <span className="hidden rounded-md bg-blue-800 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white lg:inline">LMS</span>
          </Link>

          {/* 데스크톱 메뉴 */}
          <nav className="hidden flex-1 items-center gap-1 md:flex md:pl-4">
            {menus.map((m) => (
              <NavLink key={m.to} to={m.to} className={linkClass}>
                {t(m.label)}
              </NavLink>
            ))}
            <NavLink to="/board" className={linkClass}>{t("공지사항")}</NavLink>
          </nav>

          <div className="hidden items-center gap-1.5 md:flex">
            <NotificationBell />
            <LanguageMenu />
            {/* 로그인 후 중간 폭 화면에서는 메뉴가 넘치지 않게 숨김 (홈 바로가기·모바일 메뉴에 있음) */}
            <span className={user ? 'hidden xl:block' : ''}><NavLink to={manualTo} className={linkClass}>{t("사용 매뉴얼")}</NavLink></span>
            {user ? (
              <>
                <NavLink to="/me" className="ml-1 flex items-center gap-2 rounded-xl py-1 pr-2.5 pl-1 hover:bg-slate-100" title={t("내 정보")}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-800 text-sm font-bold text-white">{initial}</span>
                  <span className="flex flex-col leading-tight">
                    <span className="max-w-32 truncate text-sm font-semibold text-slate-800">{profile?.name || user.email}</span>
                    {role && <span className="text-[11px] font-medium text-blue-700">{ROLE_LABEL[role]}</span>}
                  </span>
                </NavLink>
                <button className="btn-ghost min-h-9 px-3" onClick={handleSignOut}>{t("로그아웃")}</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-ghost min-h-10">{t("로그인")}</Link>
                <Link to="/signup" className="btn-primary min-h-10">{t("회원가입")}</Link>
              </>
            )}
          </div>

          {/* 모바일: Language + 메뉴 버튼 */}
          <div className="flex items-center gap-0.5 md:hidden">
            <NotificationBell />
            <LanguageMenu />
            <button
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 active:bg-slate-100"
              onClick={() => setOpen((v) => !v)}
              aria-label={t("메뉴 열기")}
              aria-expanded={open}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>

        {/* 모바일 메뉴 */}
        {open && (
          <nav className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-100 bg-white px-4 pt-3 pb-5 shadow-lg md:hidden" onClick={() => setOpen(false)}>
            {user && (
              <Link to="/me" className="mb-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-800 font-bold text-white">{initial}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900">{profile?.name || user.email}</span>
                  {role && <span className="text-xs font-medium text-blue-700">{ROLE_LABEL[role]} · {t("내 정보")}</span>}
                </span>
              </Link>
            )}
            <div className="space-y-1">
              <NavLink to="/" end className={mobileLinkClass}>{t("홈")}</NavLink>
              {menus.map((m) => (
                <NavLink key={m.to} to={m.to} className={mobileLinkClass}>
                  {t(m.label)}
                </NavLink>
              ))}
              <NavLink to="/board" className={mobileLinkClass}>{t("공지사항 · 알림")}</NavLink>
              <NavLink to={manualTo} className={mobileLinkClass}>{t("사용 매뉴얼")}</NavLink>
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4">
              {user ? (
                <button className="btn-secondary w-full text-red-600" onClick={handleSignOut}>{t("로그아웃")}</button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" className="btn-secondary">{t("로그인")}</Link>
                  <Link to="/signup" className="btn-primary">{t("회원가입")}</Link>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {notice && (
          <div
            role="status"
            className={`mx-auto mb-6 flex max-w-xl items-start gap-3 rounded-2xl border p-4 text-sm shadow-sm ${
              notice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-green-200 bg-green-50 text-green-800'
            }`}
          >
            <span className="flex-1">{notice.type === 'error' ? '⚠️ ' : '✅ '}{notice.text}</span>
            <button className="font-bold opacity-60 hover:opacity-100" onClick={clearNotice} aria-label={t("알림 닫기")}>✕</button>
          </div>
        )}
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-7 text-center sm:flex-row sm:justify-between sm:px-6 sm:text-left">
          <img src={knouLogo} alt={t("한국방송통신대학교")} className="h-6 w-auto opacity-80" />
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <Link to={manualTo} className="font-semibold text-slate-500 hover:text-blue-700">{t("사용 매뉴얼")}</Link>
            <span>{t("© 방송통신대학 LMS")}</span>
          </div>
        </div>
      </footer>
      <ChatBot />
    </div>
  )
}
