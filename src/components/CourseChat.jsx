import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import ChatPanel from './ChatPanel'
import { t } from '../i18n'

// 강좌 학습 AI (강의실·강의 시청 화면). 서버 기능 course-chat 이 수강생인지 확인하고 Flowise 에 전달
const ERRORS = {
  limit: '오늘 질문할 수 있는 횟수를 모두 썼습니다. 내일 다시 이용해 주세요.',
  busy: '질문이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  forbidden: '이 강좌의 수강생만 이용할 수 있습니다.',
  not_ready: '아직 학습 AI가 볼 수 있는 강의 자료가 없습니다.',
}

async function call(body) {
  const { data, error } = await supabase.functions.invoke('course-chat', { body })
  if (!error) return data
  const code = (await error.context?.json?.().catch(() => null))?.error
  throw new Error(ERRORS[code] ? t(ERRORS[code]) : `${t('챗봇에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')} (${code ?? error.context?.status ?? 'network'})`)
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** getPosition: 강의 시청 화면에서 지금 재생 위치(초)를 돌려주는 함수 */
export default function CourseChat({ courseId, courseTitle, lectureId, getPosition }) {
  const [ready, setReady] = useState(false) // 공개된 자료가 없거나 설치 전이면 숨김

  useEffect(() => {
    let stale = false
    setReady(false)
    call({ action: 'info', course_id: courseId }).then((d) => !stale && setReady(!!d.ready)).catch(() => {})
    return () => {
      stale = true
    }
  }, [courseId])

  if (!ready) return null

  const send = (question, { session }) =>
    call({ action: 'ask', course_id: courseId, question, session, ...(lectureId ? { lecture_id: lectureId, position: Math.floor(getPosition?.() ?? 0) } : {}) })

  return (
    <ChatPanel
      key={courseId}
      store={`lms-course-chat-${courseId}`}
      icon="🎓"
      title={t('강좌 학습 AI')}
      subtitle={courseTitle}
      greeting={t('안녕하세요! 이 강좌의 강의 내용을 알려 드리는 학습 AI입니다. 어느 강의 몇 분에 나오는지도 물어보세요.')}
      suggestions={lectureId
        ? [t('지금 보는 부분을 쉽게 설명해 주세요'), t('이 강의의 핵심 내용은 무엇인가요?')]
        : [t('이 강좌에서 꼭 알아야 할 개념은 무엇인가요?'), t('1주차 강의에서는 무엇을 배우나요?')]}
      footnote={t('AI 답변은 틀릴 수 있습니다. 중요한 내용은 강의 영상에서 확인하세요.')}
      send={send}
      renderRefs={(refs, close) => (
        <div className="flex flex-wrap gap-1.5">
          {refs.map((r) => (
            <Link key={`${r.lecture_id}-${r.sec}`} to={`/lectures/${r.lecture_id}?t=${r.sec}`} onClick={close}
              className="max-w-full truncate rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50">
              ▶ {t('{week}주차', { week: r.week })} {clock(r.sec)} {r.title}
            </Link>
          ))}
        </div>
      )}
    >
      {({ open, toggle }) => (
        <button onClick={toggle} aria-expanded={open}
          className="fixed bottom-5 right-[5.25rem] z-50 flex h-12 items-center gap-1.5 rounded-full border border-blue-200 bg-white px-4 text-sm font-bold text-blue-800 shadow-lg transition hover:bg-blue-50 sm:right-24">
          {open ? `✕ ${t('닫기')}` : `🎓 ${t('학습 AI')}`}
        </button>
      )}
    </ChatPanel>
  )
}
