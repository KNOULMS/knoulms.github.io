import { useLocation } from 'react-router-dom'
import ChatPanel from './ChatPanel'
import { t } from '../i18n'

// 매뉴얼 챗봇 (모든 화면 오른쪽 아래)
// - Flowise 챗플로우의 Prediction API 를 부름: POST {host}/api/v1/prediction/{chatflowId}
// - 주소·ID 는 .env.local / GitHub Actions 의 VITE_FLOWISE_HOST, VITE_FLOWISE_CHATFLOW_ID
//   (둘 다 브라우저에 공개되는 값. 챗플로우에 API 키를 걸면 여기서는 쓸 수 없음)
// - 값이 없으면 챗봇을 숨김
const HOST = (import.meta.env.VITE_FLOWISE_HOST ?? '').trim().replace(/\/+$/, '')
const FLOW = (import.meta.env.VITE_FLOWISE_CHATFLOW_ID ?? '').trim()

const SUGGESTIONS = ['수강신청은 어떻게 하나요?', '출석은 어떻게 인정되나요?', '과제는 어디서 제출하나요?', '교수자 권한은 어떻게 받나요?']

// Flowise 후속 질문: 배열이 JSON 문자열로 (때로는 두 번) 감싸여 옴
function followUpsOf(value) {
  try {
    for (let i = 0; i < 3 && typeof value === 'string'; i++) value = JSON.parse(value)
  } catch {
    return []
  }
  const list = Array.isArray(value) ? value : value?.questions
  return Array.isArray(list) ? [...new Set(list.filter((q) => typeof q === 'string' && q.trim()).map((q) => q.trim()))].slice(0, 3) : []
}

async function send(question, { chatId }) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 60000)
  try {
    const res = await fetch(`${HOST}/api/v1/prediction/${FLOW}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, ...(chatId ? { chatId } : {}) }),
      signal: ctrl.signal,
    })
    if (!res.ok) throw new Error(res.status === 429 ? 'limit' : `HTTP ${res.status}`)
    const data = await res.json()
    return { text: (typeof data === 'string' ? data : data.text ?? data.json?.text ?? '').trim(), chatId: data.chatId, followUps: followUpsOf(data.followUpPrompts) }
  } catch (err) {
    throw new Error(err.message === 'limit'
      ? t('질문이 너무 많습니다. 잠시 후 다시 시도해 주세요.')
      : err.name === 'AbortError'
        ? t('답변이 너무 오래 걸립니다. 잠시 후 다시 시도해 주세요.')
        : t('챗봇에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
  } finally {
    clearTimeout(timer)
  }
}

export default function ChatBot() {
  const { pathname } = useLocation()
  if (!HOST || !FLOW) return null
  const compact = pathname.startsWith('/lectures/') // 강의 시청 화면에서는 버튼을 조금 작게 (영상 가림 최소화)

  return (
    <ChatPanel
      store="lms-chatbot"
      icon="💬"
      title={t('매뉴얼 도우미')}
      subtitle={t('LMS 사용법을 물어보세요')}
      greeting={t('안녕하세요! LMS 사용 매뉴얼 도우미입니다. 수강신청, 강의 시청, 과제·퀴즈, 성적 등 사용법을 물어보세요.')}
      suggestions={SUGGESTIONS.map((q) => t(q))}
      footnote={t('AI 답변은 틀릴 수 있습니다. 정확한 내용은 사용 매뉴얼을 확인하세요.')}
      send={send}
    >
      {({ open, toggle }) => (
        <button
          onClick={toggle}
          aria-label={open ? t('매뉴얼 도우미 닫기') : t('매뉴얼 도우미 열기')}
          aria-expanded={open}
          className={`fixed bottom-5 right-5 z-50 flex items-center justify-center rounded-full bg-[#0054A7] text-white shadow-lg transition hover:bg-[#00468c] sm:right-6 ${
            compact ? 'h-12 w-12 text-xl' : 'h-14 w-14 text-2xl'
          }`}
        >
          {open ? '✕' : '💬'}
        </button>
      )}
    </ChatPanel>
  )
}
