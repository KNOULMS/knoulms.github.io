import { useEffect, useState } from 'react'
import { supabase, ROLE_LABEL } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { t } from '../../i18n'
import Avatar from '../../components/Avatar'
import { removeAvatar, uploadAvatar } from '../../lib/avatar'

// 프로필 사진 올리기·바꾸기·지우기
function AvatarCard({ user, profile, refreshProfile }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!/^image\//.test(file.type)) return setMsg({ ok: false, text: t("이미지 파일만 올릴 수 있습니다.") })
    if (file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: t("10MB 이하 사진을 골라 주세요.") })
    setBusy(true)
    setMsg(null)
    try {
      await uploadAvatar(user.id, file)
      await refreshProfile()
      setMsg({ ok: true, text: t("사진이 저장되었습니다.") })
    } catch (err) {
      setMsg({ ok: false, text: err.message === 'image' ? t("사진을 읽지 못했습니다. 다른 사진을 골라 주세요.") : err.message })
    }
    setBusy(false)
  }

  const remove = async () => {
    if (!confirm(t("프로필 사진을 지울까요?"))) return
    setBusy(true)
    try {
      await removeAvatar(user.id)
      await refreshProfile()
      setMsg({ ok: true, text: t("사진을 지웠습니다.") })
    } catch (err) {
      setMsg({ ok: false, text: err.message })
    }
    setBusy(false)
  }

  return (
    <section className="card">
      <h2 className="font-semibold">{t("프로필 사진")}</h2>
      <p className="mt-1 text-xs text-slate-500">{t("강좌 목록의 교수 소개 카드에 표시됩니다. 사진 가운데를 기준으로 정사각형으로 잘라 저장합니다.")}</p>
      <div className="mt-4 flex items-center gap-5">
        <Avatar name={profile.name} src={profile.avatar_url} className="h-24 w-24 text-4xl ring-4 ring-blue-50" />
        <div className="flex flex-wrap gap-2">
          <label className={`btn-primary cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            {busy ? t("저장 중…") : profile.avatar_url ? t("사진 바꾸기") : t("사진 올리기")}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={busy} />
          </label>
          {profile.avatar_url && (
            <button type="button" className="btn-ghost text-red-600" onClick={remove} disabled={busy}>{t("사진 지우기")}</button>
          )}
        </div>
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.text}</p>}
    </section>
  )
}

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

      {/* 교수자·관리자: 프로필 사진 (사진 SQL 실행 후 표시) */}
      {(profile?.role === 'instructor' || profile?.role === 'admin') && profile && 'avatar_url' in profile && (
        <AvatarCard user={user} profile={profile} refreshProfile={refreshProfile} />
      )}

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
