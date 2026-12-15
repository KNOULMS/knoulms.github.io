import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase, authErrorKo, authRedirectUrl, resendSignupEmail } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { t } from '../../i18n'
import symbol from '../../assets/knou-symbol.png'

export default function Signup() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', password2: '' })
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resendMsg, setResendMsg] = useState('')

  if (user && !done) return <Navigate to="/" replace />

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password.length < 6) return setError(t("비밀번호는 6자 이상이어야 합니다."))
    if (form.password !== form.password2) return setError(t("비밀번호 확인이 일치하지 않습니다."))

    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: { name: form.name.trim() },
        emailRedirectTo: authRedirectUrl(),
      },
    })
    setBusy(false)
    if (error) return setError(authErrorKo(error.message))

    // 이메일 인증 ON 상태에서 이미 가입된 이메일이면 오류 대신 빈 identities 가 돌아옴
    if (data.user && data.user.identities?.length === 0) return setError(t("이미 가입된 이메일입니다. 로그인해주세요."))

    // 이메일 인증 OFF → 바로 로그인됨 / ON → 메일 확인 안내
    if (data.session) navigate('/', { replace: true })
    else setDone(true)
  }

  const resend = async () => {
    setBusy(true)
    const { error } = await resendSignupEmail(form.email)
    setBusy(false)
    setResendMsg(error ? authErrorKo(error.message) : t("인증 메일을 다시 보냈습니다."))
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md card text-center sm:!p-8">
        <div className="text-4xl">📧</div>
        <h1 className="mt-2 text-xl font-bold">{t("메일을 확인해주세요")}</h1>
        <p className="mt-3 text-sm text-slate-600">
          {t("{email} 로 인증 메일을 보냈습니다.", { email: form.email })}<br />
          {t("메일의 [이메일 인증하기] 링크를 누르면 가입이 완료됩니다.")}
        </p>
        <ul className="mt-4 space-y-1 rounded-lg bg-slate-50 p-3 text-left text-xs text-slate-500">
          <li>{t("• 메일이 안 보이면 스팸함을 확인하세요.")}</li>
          <li>{t("• 링크는 일정 시간이 지나면 만료됩니다.")}</li>
          <li>{t("• 인증 전에는 로그인할 수 없습니다.")}</li>
        </ul>
        <button className="btn-secondary mt-4 w-full" onClick={resend} disabled={busy}>
          {busy ? t("보내는 중…") : t("인증 메일 다시 보내기")}
        </button>
        {resendMsg && <p className="mt-2 text-sm text-slate-600">{resendMsg}</p>}
        <Link to="/login" className="btn-primary mt-3 w-full">{t("로그인으로")}</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md py-2 sm:py-8">
      <div className="mb-6 text-center">
        <img src={symbol} alt="" className="mx-auto h-12 w-auto" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{t("회원가입")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("이메일로 간단하게 가입하고 바로 학습을 시작하세요.")}</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 sm:!p-8">
        <div>
          <label className="label" htmlFor="name">{t("이름")}</label>
          <input id="name" name="name" className="input" required value={form.name} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="email">{t("이메일")}</label>
          <input id="email" name="email" type="email" className="input" required autoComplete="email"
            value={form.email} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="password">{t("비밀번호 (6자 이상)")}</label>
          <input id="password" name="password" type="password" className="input" required autoComplete="new-password"
            value={form.password} onChange={change} />
        </div>
        <div>
          <label className="label" htmlFor="password2">{t("비밀번호 확인")}</label>
          <input id="password2" name="password2" type="password" className="input" required autoComplete="new-password"
            value={form.password2} onChange={change} />
        </div>
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          {t("모든 회원은 학생으로 가입됩니다. 교수자 권한이 필요하면 관리자에게 요청하세요.")}
        </p>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? t("가입 중…") : t("가입하기")}</button>
        <p className="text-center text-sm text-slate-500">
          {t("이미 계정이 있으신가요?")} <Link to="/login" className="font-medium text-blue-700 hover:underline">{t("로그인")}</Link>
          <span className="mx-2 text-slate-300">|</span>
          <Link to="/manual" className="font-medium text-blue-700 hover:underline">{t("사용 매뉴얼")}</Link>
        </p>
      </form>
    </div>
  )
}
