import './lib/authRedirect' // 인증 메일 링크로 돌아온 주소를 가장 먼저 확인
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { LanguageProvider, useLanguage } from './i18n'
import App from './App'
import './index.css'

// 언어가 바뀌면 화면 전체를 새 언어로 다시 그림 (로그인 상태는 유지)
function LocalizedApp() {
  const { lang } = useLanguage()
  return <App key={lang} />
}

// HashRouter: GitHub Pages는 새로고침 시 하위 경로를 찾지 못하므로 #/경로 방식 사용
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <HashRouter>
        <AuthProvider>
          <LocalizedApp />
        </AuthProvider>
      </HashRouter>
    </LanguageProvider>
  </StrictMode>
)
