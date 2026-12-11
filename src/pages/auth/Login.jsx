import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'

const ERROR_KO = {
  'Invalid login credentials': '이메일 또는 비밀번호가 올바르지 않습니다.',
  'Email not confirmed': '이메일 인증이 완료되지 않았습니다. 받은 메일의 링크를 눌러주세요.',
}

export default function Login() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={location.state?.from || '/'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) return setError(ERROR_KO[error.message] ?? error.message)
    navigate(location.state?.from || '/', { replace: true })
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="page-title text-center">로그인</h1>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <label className="label" htmlFor="email">이메일</label>
          <input id="email" type="email" className="input" required autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">비밀번호</label>
          <input id="password" type="password" className="input" required autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? '로그인 중…' : '로그인'}</button>
        <p className="text-center text-sm text-slate-500">
          계정이 없으신가요? <Link to="/signup" className="font-medium text-blue-700 hover:underline">회원가입</Link>
          <span className="mx-2 text-slate-300">|</span>
          <Link to="/manual" className="font-medium text-blue-700 hover:underline">사용 매뉴얼</Link>
        </p>
      </form>
    </div>
  )
}
