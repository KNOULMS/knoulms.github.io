import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { youtubeEmbed, youtubeThumb } from '../lib/youtube'
import { t } from '../i18n'

const MOBILE_LIMIT = 5 // 휴대폰에서 처음에 보여줄 강의 수

export function PlayIcon({ className = 'h-6 w-6' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
    </svg>
  )
}

/** 썸네일 (영상 주소가 잘못되면 회색 상자) */
export function Thumb({ url, size = 'mq', className = '', children }) {
  const src = youtubeThumb(url, size)
  return (
    <div className={`${/\babsolute\b/.test(className) ? '' : 'relative '}overflow-hidden bg-gradient-to-br from-blue-900 to-blue-700 ${className}`}>
      {src && <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
      {children}
    </div>
  )
}

// 메인화면 "강의 맛보기": 왼쪽 플레이어 + 오른쪽 썸네일 강의 목록 (휴대폰은 위아래)
export default function LecturePreview({ course, lectureId, onSelect }) {
  const lectures = course?.lectures ?? []
  const current = lectures.find((l) => l.id === lectureId) ?? lectures[0]
  const [playingId, setPlayingId] = useState(null) // 재생 중인 강의 (다른 강의를 고르면 그 강의로)
  const [showAll, setShowAll] = useState(false)
  const playerRef = useRef(null)

  if (!course) return null
  if (!current) {
    return (
      <div className="card text-center text-sm text-slate-500">{t("이 강좌에는 아직 등록된 강의가 없습니다.")}</div>
    )
  }

  const embed = youtubeEmbed(current.youtube_url)
  const playing = playingId === current.id
  const pick = (l) => {
    onSelect(l.id)
    setPlayingId(l.id)
    // 휴대폰: 목록에서 고르면 플레이어가 보이도록 위로
    if (window.innerWidth < 1024) playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
      {/* 플레이어 */}
      <div ref={playerRef} className="scroll-mt-20">
        <div className="overflow-hidden rounded-2xl bg-slate-900 shadow-lg shadow-blue-900/10 sm:rounded-3xl">
          <div className="relative aspect-video">
            {playing && embed ? (
              <iframe
                key={current.id}
                src={embed}
                title={current.title}
                className="absolute inset-0 h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                className="group absolute inset-0 h-full w-full"
                onClick={() => setPlayingId(current.id)}
                disabled={!embed}
                aria-label={t("맛보기 재생")}
              >
                <Thumb url={current.youtube_url} size="hq" className="absolute inset-0" />
                <span className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
                <span className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-blue-700 shadow-xl transition group-hover:scale-105 sm:h-20 sm:w-20">
                  <PlayIcon className="ml-1 h-7 w-7 sm:h-9 sm:w-9" />
                </span>
                <span className="absolute bottom-3 left-4 text-left text-sm font-semibold text-white sm:bottom-5 sm:left-6 sm:text-base">
                  {embed ? t("▶ 눌러서 맛보기") : t("영상 주소가 올바르지 않습니다.")}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="card mt-3 sm:mt-4">
          <div className="flex flex-wrap gap-1.5">
            <span className="chip bg-blue-50 text-blue-700">{t("{week}주차", { week: current.week })}</span>
            <span className="chip bg-sky-50 text-sky-600">{t("맛보기")}</span>
          </div>
          <h3 className="mt-2.5 text-lg font-bold text-slate-900 sm:text-xl">{current.title}</h3>
          <p className="mt-1 text-sm text-slate-500">
            {course.title}
            {course.instructor_name && <> · {t("{name} 교수", { name: course.instructor_name })}</>}
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">{t("맛보기 시청은 진도율에 반영되지 않습니다.")}</p>
            <Link to={`/courses/${course.id}`} className="btn-primary">{t("강좌 보러 가기")} →</Link>
          </div>
        </div>
      </div>

      {/* 강의 목록 */}
      <div className="card flex flex-col self-start !p-0 lg:sticky lg:top-20">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="font-bold text-slate-900">{t("강의 목차")}</h3>
          <span className="text-sm text-slate-400">{t("총 {n}개", { n: lectures.length })}</span>
        </div>
        <ol className="flex-1 divide-y divide-slate-50 overflow-y-auto lg:max-h-[520px]">
          {lectures.map((l, i) => {
            const active = l.id === current.id
            const hiddenOnMobile = !showAll && i >= MOBILE_LIMIT
            return (
              <li key={l.id} className={hiddenOnMobile ? 'hidden lg:block' : ''}>
                <button
                  type="button"
                  onClick={() => pick(l)}
                  aria-current={active ? 'true' : undefined}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition sm:px-5 ${
                    active ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className={`num-badge ${active ? '' : 'bg-blue-100 text-blue-800'}`}>{i + 1}</span>
                  <Thumb url={l.youtube_url} className="aspect-video w-24 shrink-0 rounded-lg sm:w-28">
                    {active && (
                      <span className="absolute inset-0 flex items-center justify-center bg-blue-900/40 text-white">
                        <PlayIcon className="h-6 w-6" />
                      </span>
                    )}
                  </Thumb>
                  <span className="min-w-0 flex-1">
                    <span className={`line-clamp-2 text-sm font-semibold ${active ? 'text-blue-800' : 'text-slate-800'}`}>{l.title}</span>
                    <span className="mt-0.5 block text-xs text-slate-400">{t("{week}주차", { week: l.week })}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        {lectures.length > MOBILE_LIMIT && (
          <button
            type="button"
            className="min-h-12 border-t border-slate-100 text-sm font-semibold text-blue-700 lg:hidden"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? t("접기") : t("전체 보기 ({n})", { n: lectures.length })}
          </button>
        )}
      </div>
    </div>
  )
}
