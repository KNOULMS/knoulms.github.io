// 다국어 (한국어 · English · 简体中文 · 日本語)
// - 화면 문구는 한국어 원문을 그대로 키로 씀: t('강좌 목록')
// - 번역은 translations.js 에 { '한국어': { en, zh, ja } } 형태로 모음. 번역이 없으면 한국어가 그대로 나옴
// - 변수: t('{name}님, 환영합니다', { name })
// - 언어를 바꾸면 App 전체를 다시 그려서(key) 모든 화면에 바로 반영
import { createContext, useContext, useEffect, useState } from 'react'
import { TRANSLATIONS } from './translations'

export const LANGUAGES = [
  { code: 'ko', label: '한국어' },
  { code: 'en', label: 'English' },
  { code: 'zh', label: '简体中文' },
  { code: 'ja', label: '日本語' },
]

const LOCALES = { ko: 'ko-KR', en: 'en-US', zh: 'zh-CN', ja: 'ja-JP' }
const HTML_LANG = { ko: 'ko', en: 'en', zh: 'zh-Hans', ja: 'ja' }
const STORAGE_KEY = 'lms-lang'

function initialLang() {
  const saved = localStorage.getItem(STORAGE_KEY)
  return LANGUAGES.some((l) => l.code === saved) ? saved : 'ko'
}

let current = initialLang()

/** 현재 언어로 번역. 번역이 없으면 원문(한국어)
 *  같은 한국어가 뜻이 다를 때는 '반려|버튼' 처럼 | 뒤에 구분 표시 (화면에는 앞부분만 나옴) */
export function t(text, vars) {
  let s = (current !== 'ko' && TRANSLATIONS[text]?.[current]) || text.split('|')[0]
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
  return s
}

/** 날짜·숫자 표시용 로케일 (ko-KR 등) */
export const currentLocale = () => LOCALES[current]
export const currentLang = () => current

const LanguageContext = createContext({ lang: current, setLang: () => {} })

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(current)
  current = lang // 자식이 그려지기 전에 반영

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang]
    document.title = t('방송통신대학 LMS')
  }, [lang])

  const setLang = (code) => {
    localStorage.setItem(STORAGE_KEY, code)
    setLangState(code)
  }

  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>
}

export const useLanguage = () => useContext(LanguageContext)
