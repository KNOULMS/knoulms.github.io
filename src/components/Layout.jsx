import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ROLE_LABEL } from '../lib/supabase'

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
  const { user, profile, role, signOut } = useAuth()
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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-20 border-b print:hidden border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-blue-800" onClick={() => setOpen(false)}>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-700 text-sm text-white">LMS</span>
            <span className="hidden sm:inline">방송통신대학 LMS</span>
          </Link>

          {/* 데스크톱 메뉴 */}
          <nav className="hidden items-center gap-1 md:flex">
            {menus.map((m) => (
              <NavLink key={m.to} to={m.to} className={linkClass}>
                {m.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <NavLink to={manualTo} className={linkClass}>사용 매뉴얼</NavLink>
            {user ? (
              <>
                <NavLink to="/me" className={linkClass}>
                  {profile?.name || user.email}
                  {role && <span className="ml-1 text-xs text-slate-400">({ROLE_LABEL[role]})</span>}
                </NavLink>
                <button className="btn-secondary" onClick={handleSignOut}>로그아웃</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-secondary">로그인</Link>
                <Link to="/signup" className="btn-primary">회원가입</Link>
              </>
            )}
          </div>

          {/* 모바일 햄버거 */}
          <button
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="메뉴 열기"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>

        {open && (
          <nav className="space-y-1 border-t border-slate-200 px-4 py-3 md:hidden" onClick={() => setOpen(false)}>
            {menus.map((m) => (
              <NavLink key={m.to} to={m.to} className={linkClass}>
                {m.label}
              </NavLink>
            ))}
            <NavLink to={manualTo} className={linkClass}>사용 매뉴얼</NavLink>
            {user ? (
              <>
                <NavLink to="/me" className={linkClass}>내 정보 ({profile?.name || user.email})</NavLink>
                <button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50" onClick={handleSignOut}>
                  로그아웃
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={linkClass}>로그인</NavLink>
                <NavLink to="/signup" className={linkClass}>회원가입</NavLink>
              </>
            )}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400 print:hidden">
        <Link to={manualTo}className="mr-3 font-medium text-slate-500 hover:underline">사용 매뉴얼</Link>
        © 방송통신대학 LMS
      </footer>
    </div>
  )
}
