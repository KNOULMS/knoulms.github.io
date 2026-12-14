import { useEffect, useState } from 'react'
import { supabase, ROLE_LABEL } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { t } from '../../i18n'

export default function MyInfo() {
  const { user, profile, refreshProfile } = useAuth()
  const [name, setName] = useState('')
  const [msg, setMsg] = useState(null)
  const [pw, setPw] = useState({ password: '', password2: '' })
  const [pwMsg, setPwMsg] = useState(null)

  useEffect(() => {
    if (profile) setName(profile.name)
  }, [profile])

  const saveName = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ name: name.trim() }).eq('id', user.id)
    if (error) return setMsg({ ok: false, text: error.message })
    await refreshProfile()
    setMsg({ ok: true, text: t("저장되었습니다.") })
  }

  const changePassword = async (e) => {
    e.preventDefault()
    if (pw.password.length < 6) return setPwMsg({ ok: false, text: t("비밀번호는 6자 이상이어야 합니다.") })
    if (pw.password !== pw.password2) return setPwMsg({ ok: false, text: t("비밀번호 확인이 일치하지 않습니다.") })
    const { error } = await supabase.auth.updateUser({ password: pw.password })
    if (error) return setPwMsg({ ok: false, text: error.message })
    setPw({ password: '', password2: '' })
    setPwMsg({ ok: true, text: t("비밀번호가 변경되었습니다.") })
  }

  const Msg = ({ m }) =>
    m && <p className={`text-sm ${m.ok ? 'text-green-700' : 'text-red-700'}`}>{m.text}</p>

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="page-title">{t("내 정보")}</h1>

      <form onSubmit={saveName} className="card space-y-4">
        <div>
          <span className="label">{t("이메일")}</span>
          <p className="text-sm">{user.email}</p>
        </div>
        <div>
          <span className="label">{t("역할")}</span>
          <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {ROLE_LABEL[profile?.role] ?? '-'}
          </span>
        </div>
        <div>
          <label className="label" htmlFor="name">{t("이름")}</label>
          <input id="name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Msg m={msg} />
        <button className="btn-primary">{t("이름 저장")}</button>
      </form>

      <form onSubmit={changePassword} className="card space-y-4">
        <h2 className="font-semibold">{t("비밀번호 변경")}</h2>
        <input type="password" className="input" placeholder={t("새 비밀번호 (6자 이상)")} autoComplete="new-password"
          value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
        <input type="password" className="input" placeholder={t("새 비밀번호 확인")} autoComplete="new-password"
          value={pw.password2} onChange={(e) => setPw({ ...pw, password2: e.target.value })} />
        <Msg m={pwMsg} />
        <button className="btn-secondary">{t("비밀번호 변경")}</button>
      </form>
    </div>
  )
}
