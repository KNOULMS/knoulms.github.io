import './authRedirect' // supabase 가 주소를 읽기 전에 인증 결과를 먼저 기록
import { createClient } from '@supabase/supabase-js'
import { t } from '../i18n'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error('.env.local 에 VITE_SUPABASE_URL 과 VITE_SUPABASE_ANON_KEY 를 설정하세요.')
}

// PKCE: 인증 메일 링크가 '?code=...' 형태로 돌아와서 HashRouter(#/경로)와 충돌하지 않음
export const supabase = createClient(url, key, {
  auth: { flowType: 'pkce' },
})

/** 인증 메일 링크를 누르면 돌아올 주소 (사이트 첫 화면). Supabase Redirect URLs 에 등록 필요 */
export const authRedirectUrl = () => window.location.origin + window.location.pathname

/** 인증 메일 다시 보내기 */
export const resendSignupEmail = (email) =>
  supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: authRedirectUrl() } })

/** Supabase 인증 오류 문구를 한국어로 */
export function authErrorKo(message = '') {
  if (message === 'Invalid login credentials') return t("이메일 또는 비밀번호가 올바르지 않습니다.")
  if (message === 'Email not confirmed') return t("이메일 인증이 아직 완료되지 않았습니다. 받은 메일의 [이메일 인증하기] 링크를 눌러주세요.")
  if (message === 'User already registered') return t("이미 가입된 이메일입니다.")
  if (/at least 6 characters/i.test(message)) return t("비밀번호는 6자 이상이어야 합니다.")
  if (/rate limit/i.test(message)) return t("메일 발송 한도를 넘었습니다. 잠시 후(최대 1시간) 다시 시도해주세요.")
  const wait = message.match(/after (\d+) seconds?/i)
  if (wait) return t("보안을 위해 {n}초 후에 다시 요청할 수 있습니다.", { n: wait[1] })
  if (/expired|(link|token|otp|code).*invalid|invalid.*(link|token|otp|code)/i.test(message)) return t("인증 링크가 만료되었거나 이미 사용되었습니다. 인증 메일을 다시 받아주세요.")
  return message
}

// 역할 이름 (읽을 때마다 현재 언어로 번역)
export const ROLE_LABEL = {
  get student() { return t('학생') },
  get instructor() { return t('교수자') },
  get admin() { return t('관리자') },
}
