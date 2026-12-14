// 인증 메일의 링크를 눌러 사이트로 돌아왔을 때의 주소를 가장 먼저 읽어 둔다.
// (main.jsx 에서 다른 모듈보다 먼저 import)
//  - 성공: https://사이트/?code=...       → supabase 가 code 로 로그인 처리 (PKCE)
//  - 실패: ...#error=...&error_description=... 또는 ?error=...  (링크 만료·재사용 등)
// HashRouter 가 '#error=...' 를 화면 주소로 오해하지 않도록 오류 주소는 즉시 정리한다.

const search = new URLSearchParams(window.location.search)
const hash = new URLSearchParams(window.location.hash.replace(/^#\/?/, ''))

export const authRedirect = {
  hadCode: search.has('code'),
  error: search.get('error_description') || hash.get('error_description') || search.get('error') || hash.get('error') || null,
}

if (authRedirect.error) {
  window.history.replaceState(null, '', window.location.pathname + '#/login')
}

/** 인증 처리가 끝난 뒤 주소창의 ?code=... 를 지우고 원하는 화면으로 */
export function cleanAuthUrl(route) {
  window.history.replaceState(null, '', window.location.pathname + '#' + route)
  // replaceState 는 라우터에 알려지지 않으므로 popstate 로 화면 갱신
  window.dispatchEvent(new PopStateEvent('popstate'))
}
