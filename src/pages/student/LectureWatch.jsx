import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { getYoutubeId } from '../../lib/youtube'
import { Thumb } from '../../components/LecturePreview'
import { loadYoutubeApi } from '../../lib/youtubeApi'
import { ErrorBox, Loading } from '../../components/ui'
import { t } from '../../i18n'

const COMPLETE_RATIO = 0.9 // 실제 재생한 시간이 영상 길이의 90% 이상이면 자동 완료
const TICK = 1 // 초

// 학생: 강의 시청 (F4)
export default function LectureWatch() {
  const { lectureId } = useParams()
  const { user, role } = useAuth()
  const [state, setState] = useState(undefined) // { lecture, course, siblings, enrolled }
  const [done, setDone] = useState(false)
  const [watched, setWatched] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState(null)

  const playerBox = useRef(null)
  const doneRef = useRef(false)
  const watchedRef = useRef(0)

  // 강의·강좌·같은 강좌의 다른 강의·시청 완료 여부 불러오기
  useEffect(() => {
    setState(undefined)
    setWatched(0)
    setDuration(0)
    watchedRef.current = 0
    ;(async () => {
      const { data: lecture, error } = await supabase.from('lectures').select('*').eq('id', lectureId).maybeSingle()
      if (error || !lecture) {
        setError(error)
        return setState(null)
      }
      const [c, s, e, p] = await Promise.all([
        supabase.from('courses').select('id, title, instructor:profiles(name)').eq('id', lecture.course_id).maybeSingle(),
        supabase.from('lectures').select('id, week, title, sort_order, youtube_url').eq('course_id', lecture.course_id),
        supabase.from('enrollments').select('id').eq('course_id', lecture.course_id).eq('student_id', user.id).maybeSingle(),
        supabase.from('lecture_progress').select('lecture_id').eq('student_id', user.id),
      ])
      const siblings = (s.data ?? []).sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id)
      const doneIds = new Set((p.data ?? []).map((r) => r.lecture_id))
      doneRef.current = doneIds.has(lecture.id)
      setDone(doneIds.has(lecture.id))
      setState({ lecture, course: c.data, siblings, enrolled: !!e.data, doneIds })
    })()
  }, [lectureId, user.id])

  const markDone = useCallback(async () => {
    if (doneRef.current) return
    doneRef.current = true
    const { error } = await supabase
      .from('lecture_progress')
      .upsert({ lecture_id: Number(lectureId), student_id: user.id }, { onConflict: 'lecture_id,student_id', ignoreDuplicates: true })
    if (error) {
      doneRef.current = false
      return setError(error)
    }
    setDone(true)
  }, [lectureId, user.id])

  const unmarkDone = async () => {
    const { error } = await supabase.from('lecture_progress').delete().eq('lecture_id', lectureId).eq('student_id', user.id)
    if (error) return setError(error)
    doneRef.current = false
    setDone(false)
  }

  // YouTube 플레이어 + 실제 재생 시간 측정 (건너뛰기는 시청 시간에 포함하지 않음)
  const videoId = state?.lecture ? getYoutubeId(state.lecture.youtube_url) : null
  useEffect(() => {
    if (!videoId || !playerBox.current) return
    let player
    let timer
    let last = null
    let cancelled = false

    loadYoutubeApi()
      .then((YT) => {
        if (cancelled) return
        const el = document.createElement('div')
        playerBox.current.replaceChildren(el)
        player = new YT.Player(el, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
          events: {
            onReady: () => setDuration(player.getDuration() || 0),
            onStateChange: (ev) => {
              if (ev.data === YT.PlayerState.PLAYING) setDuration(player.getDuration() || 0)
            },
          },
        })
        timer = setInterval(() => {
          if (!player?.getPlayerState || player.getPlayerState() !== YT.PlayerState.PLAYING) {
            last = null
            return
          }
          const now = player.getCurrentTime()
          const rate = player.getPlaybackRate?.() || 1
          // 정상 재생 구간만 누적 (앞으로 크게 건너뛴 경우 제외)
          if (last !== null && now > last && now - last <= TICK * rate + 1.5) {
            watchedRef.current += now - last
            setWatched(watchedRef.current)
          }
          last = now
          const d = player.getDuration()
          if (d > 0 && watchedRef.current >= d * COMPLETE_RATIO) markDone()
        }, TICK * 1000)
      })
      .catch(setError)

    return () => {
      cancelled = true
      clearInterval(timer)
      player?.destroy?.()
    }
  }, [videoId, markDone])

  if (state === undefined) return <Loading />
  if (state === null) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{t("강의를 찾을 수 없거나 볼 권한이 없습니다.")}</p>
        <ErrorBox error={error} />
        <Link to="/my" className="btn-secondary mt-4">{t("내 강의실")}</Link>
      </div>
    )
  }

  const { lecture, course, siblings, enrolled, doneIds } = state
  if (!enrolled && role !== 'admin') return <Navigate to={`/courses/${lecture.course_id}`} replace />

  const idx = siblings.findIndex((l) => l.id === lecture.id)
  const prev = siblings[idx - 1]
  const next = siblings[idx + 1]
  const pct = duration ? Math.min(100, Math.round((watched / duration) * 100)) : 0

  const isDone = (l) => (l.id === lecture.id ? done : doneIds.has(l.id))
  const doneCount = siblings.filter(isDone).length

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to={`/learn/${lecture.course_id}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-slate-500 hover:text-blue-700">
          ← {course?.title ?? t("강의실")}
        </Link>
        <span className="text-xs text-slate-400">
          {t("진도율")} {siblings.length ? Math.round((doneCount / siblings.length) * 100) : 0}% ({doneCount}/{siblings.length})
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* 왼쪽: 영상 + 강의 정보 */}
        <div className="min-w-0">
          <div className="-mx-4 aspect-video overflow-hidden bg-slate-900 sm:mx-0 sm:rounded-3xl sm:shadow-lg sm:shadow-blue-900/10" ref={playerBox}>
            {!videoId && <p className="p-6 text-white">{t("영상 주소가 올바르지 않습니다. 교수자에게 문의하세요.")}</p>}
          </div>

          <ErrorBox error={error} />

          <div className="card mt-4">
            <div className="flex flex-wrap gap-1.5">
              <span className="chip bg-blue-50 text-blue-700">{t("{week}주차", { week: lecture.week })}</span>
              {done ? (
                <span className="chip bg-green-50 text-green-700">{t("✓ 완료")}</span>
              ) : (
                <span className="chip bg-sky-50 text-sky-600">{t("이번 시청")} {pct}%</span>
              )}
            </div>
            <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{lecture.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {course?.title}
              {course?.instructor?.name && <> · {t("{name} 교수", { name: course.instructor.name })}</>}
            </p>

            <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                {done ? (
                  <p className="text-sm font-semibold text-green-700">{t("✓ 시청 완료된 강의입니다.")}</p>
                ) : (
                  <>
                    <p className="text-sm text-slate-700">
                      {t("이번 시청")} <b className="text-blue-700">{pct}%</b>
                      <span className="text-slate-400"> {t("· 90% 이상 시청하면 자동으로 완료 처리됩니다.")}</span>
                    </p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.min(100, (pct / 90) * 100)}%` }} />
                    </div>
                  </>
                )}
              </div>
              {done ? (
                <button className="btn-ghost min-h-9 text-xs text-slate-400" onClick={unmarkDone}>{t("완료 취소")}</button>
              ) : (
                <button className="btn-secondary" onClick={markDone}>{t("시청 완료로 표시")}</button>
              )}
            </div>

            {lecture.description && (
              <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{lecture.description}</p>
            )}
          </div>

          {/* 이전·다음 강의 */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {prev ? (
              <Link to={`/lectures/${prev.id}`} className="btn-secondary justify-start truncate">← <span className="truncate">{t("{week}주차", { week: prev.week })} {prev.title}</span></Link>
            ) : <span />}
            {next && (
              <Link to={`/lectures/${next.id}`} className="btn-primary justify-end truncate"><span className="truncate">{t("{week}주차", { week: next.week })} {next.title}</span> →</Link>
            )}
          </div>
        </div>

        {/* 오른쪽: 강의 목차 */}
        <aside className="card self-start !p-0 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="font-bold text-slate-900">{t("강의 목차")}</h2>
            <span className="text-sm text-slate-400">{t("총 {n}개", { n: siblings.length })}</span>
          </div>
          <ol className="divide-y divide-slate-50 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto">
            {siblings.map((l, i) => {
              const active = l.id === lecture.id
              return (
                <li key={l.id}>
                  <Link
                    to={`/lectures/${l.id}`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-4 py-3 transition ${active ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
                  >
                    <span className={`num-badge ${active ? '' : 'bg-blue-100 text-blue-800'}`}>{i + 1}</span>
                    <Thumb url={l.youtube_url} className="aspect-video w-24 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className={`line-clamp-2 text-sm font-semibold ${active ? 'text-blue-800' : 'text-slate-800'}`}>{l.title}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400">{t("{week}주차", { week: l.week })}</span>
                        {isDone(l) && <span className="font-semibold text-green-600">{t("✓ 완료")}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </aside>
      </div>
    </div>
  )
}
