import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, authErrorKo } from '../lib/supabase'
import { authRedirect, cleanAuthUrl } from '../lib/authRedirect'
import { t } from '../i18n'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (user) => {
    if (!user) {
      setProfile(null)
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
    if (error) console.error('프로필 조회 실패:', error.message)
    setProfile(data ?? null)
  }, [])

  // 인증 메일 링크로 돌아왔을 때 보여줄 안내 { type: 'success' | 'error', text }
  const [notice, setNotice] = useState(() =>
    authRedirect.error ? { type: 'error', text: authErrorKo(authRedirect.error) } : null
  )

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user)
      setLoading(false)

      if (authRedirect.hadCode) {
        authRedirect.hadCode = false // StrictMode 이중 실행 방지
        if (data.session) {
          cleanAuthUrl('/')
          setNotice({ type: 'success', text: t("이메일 인증이 완료되었습니다. 환영합니다!") })
        } else {
          // 다른 기기·브라우저에서 링크를 연 경우: 인증은 되었지만 자동 로그인은 안 됨
          cleanAuthUrl('/login')
          setNotice({ type: 'success', text: t("이메일 인증이 완료되었습니다. 가입한 이메일과 비밀번호로 로그인해주세요.") })
        }
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      // 콜백 안에서 바로 await 하면 supabase 내부 잠금과 충돌할 수 있어 다음 틱으로 미룸
      setTimeout(() => loadProfile(newSession?.user), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    role: profile?.role ?? null,
    loading,
    notice,
    clearNotice: () => setNotice(null),
    refreshProfile: () => loadProfile(session?.user),
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
