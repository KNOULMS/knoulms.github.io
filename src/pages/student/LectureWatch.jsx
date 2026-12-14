import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { getYoutubeId } from '../../lib/youtube'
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
        supabase.from('courses').select('id, title').eq('id', lecture.course_id).maybeSingle(),
        supabase.from('lectures').select('id, week, title, sort_order').eq('course_id', lecture.course_id),
        supabase.from('enrollments').select('id').eq('course_id', lecture.course_id).eq('student_id', user.id).maybeSingle(),
        supabase.from('lecture_progress').select('lecture_id').eq('lecture_id', lecture.id).eq('student_id', user.id).maybeSingle(),
      ])
      const siblings = (s.data ?? []).sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id)
      doneRef.current = !!p.data
      setDone(!!p.data)
      setState({ lecture, course: c.data, siblings, enrolled: !!e.data })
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

  const { lecture, course, siblings, enrolled } = state
  if (!enrolled && role !== 'admin') return <Navigate to={`/courses/${lecture.course_id}`} replace />

  const idx = siblings.findIndex((l) => l.id === lecture.id)
  const prev = siblings[idx - 1]
  const next = siblings[idx + 1]
  const pct = duration ? Math.min(100, Math.round((watched / duration) * 100)) : 0

  return (
    <div className="mx-auto max-w-4xl">
      <Link to={`/learn/${lecture.course_id}`} className="text-sm text-slate-500 hover:underline">← {course?.title ?? t("강의실")}</Link>

      <h1 className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">
        <span className="mr-2 text-blue-800">{t("{week}주차", { week: lecture.week })}</span>
        {lecture.title}
      </h1>

      <div className="mt-4 aspect-video w-full overflow-hidden rounded-xl bg-black" ref={playerBox}>
        {!videoId && <p className="p-6 text-white">{t("영상 주소가 올바르지 않습니다. 교수자에게 문의하세요.")}</p>}
      </div>

      <ErrorBox error={error} />

      <div className="card mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          {done ? (
            <p className="font-semibold text-green-700">{t("✓ 시청 완료된 강의입니다.")}</p>
          ) : (
            <>
              <p className="text-sm text-slate-700">
                {t("이번 시청")} <b>{pct}%</b>
                <span className="text-slate-400"> {t("· 90% 이상 시청하면 자동으로 완료 처리됩니다.")}</span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-blue-600" style={{ width: `${Math.min(100, (pct / 90) * 100)}%` }} />
              </div>
            </>
          )}
        </div>
        {done ? (
          <button className="text-xs text-slate-400 hover:underline" onClick={unmarkDone}>{t("완료 취소")}</button>
        ) : (
          <button className="btn-secondary" onClick={markDone}>{t("시청 완료로 표시")}</button>
        )}
      </div>

      {lecture.description && (
        <div className="card mt-4 whitespace-pre-wrap text-sm text-slate-700">{lecture.description}</div>
      )}

      <div className="mt-6 flex justify-between gap-2">
        {prev ? (
          <Link to={`/lectures/${prev.id}`} className="btn-secondary max-w-[48%] truncate">← {t("{week}주차", { week: prev.week })} {prev.title}</Link>
        ) : <span />}
        {next && (
          <Link to={`/lectures/${next.id}`} className="btn-primary max-w-[48%] truncate">{t("{week}주차", { week: next.week })} {next.title} →</Link>
        )}
      </div>
    </div>
  )
}
