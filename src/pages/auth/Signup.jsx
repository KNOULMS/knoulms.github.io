import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'

const ERROR_KO = {
  'User already registered': '이미 가입된 이메일입니다.',
  'Password should be at least 6 characters.': '비밀번호는 6자 이상이어야 합니다.',
}

export default function Signup() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', password2: '' })
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  if (user && !done) return <Navigate to="/" replace />

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password.length < 6) return setError('비밀번호는 6자 이상이어야 합니다.')
    if (form.password !== form.password2) return setError('비밀번호 확인이 일치하지 않습니다.')

    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: { name: form.name.trim() },
        emailRedirectTo: window.location.origin + window.location.pathname,
      },
    })
    setBusy(false)
    if (error) return setError(ERROR_KO[error.message] ?? error.message)

    // 이메일 인증 OFF → 바로 로그인됨 / ON → 메일 확인 안내
    if (data.session) navigate('/', { replace: true })
    else setDone(true)
  }

  if (done) {
    return (
      <div className="mx-auto max-w-sm card text-center">
        <h1 className="text-xl font-bold">메일을 확인해주세요</h1>
        <p className="mt-3 text-sm text-slate-600">
          <b>{form.email}</b> 로 인증 메일을 보냈습니다.<br />메일의 링크를 누른 뒤 로그인하세요.
        </p>
        <Link to="/login" className="btn-primary mt-6">로그인으로</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="page-title text-center">회원가입</h1>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <label className="label" htmlFor="name">이름</label>
          <input id="name" name="name" className="input" required value={form.name} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="email">이메일</label>
          <input id="email" name="email" type="email" className="input" required autoComplete="email"
            value={form.email} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="password">비밀번호 (6자 이상)</label>
          <input id="password" name="password" type="password" className="input" required autoComplete="new-password"
            value={form.password} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="password2">비밀번호 확인</label>
          <input id="password2" name="password2" type="password" className="input" required autoComplete="new-password"
            value={form.password2} onChange={change} />
        </div>
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          모든 회원은 <b>학생</b>으로 가입됩니다. 교수자 권한이 필요하면 관리자에게 요청하세요.
        </p>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? '가입 중…' : '가입하기'}</button>
        <p className="text-center text-sm text-slate-500">
          이미 계정이 있으신가요? <Link to="/login" className="font-medium text-blue-700 hover:underline">로그인</Link>
          <span className="mx-2 text-slate-300">|</span>
          <Link to="/manual" className="font-medium text-blue-700 hover:underline">사용 매뉴얼</Link>
        </p>
      </form>
    </div>
  )
}
