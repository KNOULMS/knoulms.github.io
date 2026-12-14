import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ROLE_LABEL } from '../lib/supabase'
import knouLogo from '../assets/knou-symbol.png'
import campusPhoto from '../assets/knou-campus.jpg'
import { t } from '../i18n'
import LanguageMenu from './LanguageMenu'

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
    `block rounded-lg px-3 py-2 text-sm font-medium ${
      isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
    }`

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-slate-50 text-slate-800">
      {/* 모든 화면 공통 배경: 학교 전경 사진 (글씨가 잘 보이도록 밝게 덮음, 인쇄 시 제외) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 print:hidden">
        <img src={campusPhoto} alt="" className="h-full w-full object-cover select-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-white/70 via-white/45 to-white/70" />
      </div>

      <header className="sticky top-0 z-20 border-b print:hidden border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-blue-800" onClick={() => setOpen(false)}>
            <img src={knouLogo} alt={t("한국방송통신대학교 심볼")} className="h-10 w-auto" />
            <span className="hidden sm:inline">{t("방송통신대학 LMS")}</span>
          </Link>

          {/* 데스크톱 메뉴 */}
          <nav className="hidden items-center gap-1 md:flex">
            {menus.map((m) => (
              <NavLink key={m.to} to={m.to} className={linkClass}>
                {t(m.label)}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <LanguageMenu />
            <NavLink to={manualTo} className={linkClass}>{t("사용 매뉴얼")}</NavLink>
            {user ? (
              <>
                <NavLink to="/me" className={linkClass}>
                  {profile?.name || user.email}
                  {role && <span className="ml-1 text-xs text-slate-400">({ROLE_LABEL[role]})</span>}
                </NavLink>
                <button className="btn-secondary" onClick={handleSignOut}>{t("로그아웃")}</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-secondary">{t("로그인")}</Link>
                <Link to="/signup" className="btn-primary">{t("회원가입")}</Link>
              </>
            )}
          </div>

          {/* 모바일: Language + 햄버거 */}
          <div className="flex items-center gap-1 md:hidden">
          <LanguageMenu />
          <button
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            onClick={() => setOpen((v) => !v)}
            aria-label={t("메뉴 열기")}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
          </div>
        </div>

        {open && (
          <nav className="space-y-1 border-t border-slate-200 px-4 py-3 md:hidden" onClick={() => setOpen(false)}>
            {menus.map((m) => (
              <NavLink key={m.to} to={m.to} className={linkClass}>
                {t(m.label)}
              </NavLink>
            ))}
            <NavLink to={manualTo} className={linkClass}>{t("사용 매뉴얼")}</NavLink>
            {user ? (
              <>
                <NavLink to="/me" className={linkClass}>{t("내 정보 ({name})", { name: profile?.name || user.email })}</NavLink>
                <button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50" onClick={handleSignOut}>
                  {t("로그아웃")}
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={linkClass}>{t("로그인")}</NavLink>
                <NavLink to="/signup" className={linkClass}>{t("회원가입")}</NavLink>
              </>
            )}
          </nav>
        )}
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {notice && (
          <div
            role="status"
            className={`mx-auto mb-6 flex max-w-xl items-start gap-3 rounded-xl border p-4 text-sm shadow-sm ${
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

      <footer className="relative z-10 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400 print:hidden">
        <Link to={manualTo}className="mr-3 font-medium text-slate-500 hover:underline">{t("사용 매뉴얼")}</Link>
        {t("© 방송통신대학 LMS")}
      </footer>
    </div>
  )
}
