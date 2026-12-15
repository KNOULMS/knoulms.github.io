import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase, authErrorKo, resendSignupEmail } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { t } from '../../i18n'
import symbol from '../../assets/knou-symbol.png'

export default function Login() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false) // 이메일 미인증 계정
  const [resendMsg, setResendMsg] = useState('')

  if (user) return <Navigate to={location.state?.from || '/'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setResendMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    setUnconfirmed(error?.message === 'Email not confirmed')
    if (error) return setError(authErrorKo(error.message))
    navigate(location.state?.from || '/', { replace: true })
  }

  const resend = async () => {
    setBusy(true)
    const { error } = await resendSignupEmail(email)
    setBusy(false)
    setResendMsg(error ? authErrorKo(error.message) : t("{email} 로 인증 메일을 다시 보냈습니다. 메일함(스팸함 포함)을 확인해주세요.", { email: email }))
  }

  return (
    <div className="mx-auto max-w-md py-2 sm:py-8">
      <div className="mb-6 text-center">
        <img src={symbol} alt="" className="mx-auto h-12 w-auto" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{t("로그인")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("방송통신대학 LMS에 오신 것을 환영합니다.")}</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 sm:!p-8">
        <div>
          <label className="label" htmlFor="email">{t("이메일")}</label>
          <input id="email" type="email" className="input" required autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">{t("비밀번호")}</label>
          <input id="password" type="password" className="input" required autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {unconfirmed && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            {t("메일을 받지 못하셨나요?")}{' '}
            <button type="button" className="font-semibold underline" onClick={resend} disabled={busy}>
              {t("인증 메일 다시 보내기")}
            </button>
            {resendMsg && <p className="mt-2">{resendMsg}</p>}
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>{busy ? t("로그인 중…") : t("로그인")}</button>
        <p className="text-center text-sm text-slate-500">
          {t("계정이 없으신가요?")} <Link to="/signup" className="font-medium text-blue-700 hover:underline">{t("회원가입")}</Link>
          <span className="mx-2 text-slate-300">|</span>
          <Link to="/manual" className="font-medium text-blue-700 hover:underline">{t("사용 매뉴얼")}</Link>
        </p>
      </form>
    </div>
  )
}
