import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { getYoutubeId } from '../../lib/youtube'
import { Thumb } from '../../components/LecturePreview'
import { loadYoutubeApi } from '../../lib/youtubeApi'
import { ErrorBox, Loading, formatDateTime } from '../../components/ui'
import { ATTEND, attendanceOf, sortLectures } from '../../lib/learning'
import { MaterialList } from '../../components/Materials'
import { SummaryView } from '../../components/LectureSummary'
import CourseChat from '../../components/CourseChat'
import { t } from '../../i18n'

const TICK = 1 // 초
const SAVE_EVERY = 15 // 초마다 서버에 저장

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

// 학생: 강의 시청 — 실제 재생 시간을 저장하고, 출석 인정 비율 이상 보면 서버가 출석 처리
export default function LectureWatch() {
  const { lectureId } = useParams()
  const [params, setParams] = useSearchParams()
  const jump = params.get('t') // 학습 AI 가 알려 준 장면(초)으로 이동
  const { user, role } = useAuth()
  const [state, setState] = useState(undefined) // { lecture, course, siblings, enrolled, doneMap, watch }
  const [done, setDone] = useState(null) // lecture_progress 행
  const [watched, setWatched] = useState(0)
  const [duration, setDuration] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(null)

  const playerBox = useRef(null)
  const playerRef = useRef(null)
  const [playerReady, setPlayerReady] = useState(false)
  const rec = useRef({ watched: 0, position: 0, maxPos: 0, duration: 0, dirty: false, sinceSave: 0 })

  useEffect(() => {
    setState(undefined)
    setWatched(0)
    setDuration(0)
    setNotice('')
    ;(async () => {
      const { data: lecture, error } = await supabase.from('lectures').select('*').eq('id', lectureId).maybeSingle()
      if (error || !lecture) {
        setError(error)
        return setState(null)
      }
      const [c, s, e, p, w] = await Promise.all([
        supabase.from('courses').select('id, title, attend_ratio, block_seek, instructor:profiles(name)').eq('id', lecture.course_id).maybeSingle(),
        supabase.from('lectures').select('id, week, title, sort_order, youtube_url, available_from, due_at').eq('course_id', lecture.course_id),
        supabase.from('enrollments').select('id').eq('course_id', lecture.course_id).eq('student_id', user.id).maybeSingle(),
        supabase.from('lecture_progress').select('lecture_id, completed_at, manual').eq('student_id', user.id),
        supabase.from('lecture_watch').select('*').eq('lecture_id', lectureId).eq('student_id', user.id).maybeSingle(),
      ])
      setError(c.error || s.error || p.error || w.error)
      const doneMap = Object.fromEntries((p.data ?? []).map((r) => [r.lecture_id, r]))
      const wr = w.data
      rec.current = {
        watched: Number(wr?.watched_sec ?? 0),
        position: Number(wr?.position_sec ?? 0),
        maxPos: Number(wr?.max_position_sec ?? 0),
        duration: Number(wr?.duration_sec ?? 0),
        dirty: false,
        sinceSave: 0,
      }
      setWatched(rec.current.watched)
      setDuration(rec.current.duration)
      setDone(doneMap[lecture.id] ?? null)
      setState({ lecture, course: c.data, siblings: sortLectures(s.data ?? []), enrolled: !!e.data, doneMap })
    })()
  }, [lectureId, user.id])

  const ratio = state?.course?.attend_ratio ?? 90

  // 서버에 시청 기록 저장 → 출석 비율을 넘으면 서버가 완료 처리
  const save = useCallback(async () => {
    const r = rec.current
    if (!r.dirty || !state?.enrolled) return
    r.dirty = false
    r.sinceSave = 0
    const sent = r.watched
    const { data, error } = await supabase
      .from('lecture_watch')
      .upsert(
        {
          lecture_id: Number(lectureId),
          student_id: user.id,
          watched_sec: Math.round(r.watched),
          position_sec: Math.round(r.position),
          max_position_sec: Math.round(r.maxPos),
          duration_sec: Math.round(r.duration),
        },
        { onConflict: 'lecture_id,student_id' }
      )
      .select()
      .single()
    if (error) return setError(error)
    // 서버가 줄여서 저장했으면 맞춤
    if (Number(data.watched_sec) < sent) r.watched = Number(data.watched_sec) + (r.watched - sent)
    if (!done && data.duration_sec > 0 && data.watched_sec >= (data.duration_sec * ratio) / 100) {
      const p = await supabase.from('lecture_progress').select('lecture_id, completed_at, manual')
        .eq('lecture_id', lectureId).eq('student_id', user.id).maybeSingle()
      if (p.data) setDone(p.data)
    }
  }, [lectureId, user.id, state?.enrolled, done, ratio])

  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  }, [save])

  // 화면을 떠나거나 탭을 숨기면 저장
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && saveRef.current()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
      saveRef.current()
    }
  }, [lectureId])

  const now = new Date()
  const notYet = state?.lecture?.available_from && now < new Date(state.lecture.available_from)
  const videoId = state?.lecture && !notYet ? getYoutubeId(state.lecture.youtube_url) : null
  const blockSeek = !!state?.course?.block_seek

  // YouTube 플레이어: 이어보기, 실제 재생 시간 측정, (설정 시) 앞으로 건너뛰기 막기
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
        const r = rec.current
        const start = r.duration && r.position > r.duration - 5 ? 0 : Math.floor(r.position)
        player = new YT.Player(el, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { rel: 0, modestbranding: 1, playsinline: 1, start },
          events: {
            onReady: () => {
              playerRef.current = player
              setPlayerReady(true)
              r.duration = player.getDuration() || r.duration
              setDuration(r.duration)
              if (start > 5) setNotice(t("지난번 보던 {time} 부터 이어서 재생합니다.", { time: fmtTime(start) }))
            },
            onStateChange: (ev) => {
              if (ev.data === YT.PlayerState.PLAYING) {
                r.duration = player.getDuration() || r.duration
                setDuration(r.duration)
              }
              if (ev.data === YT.PlayerState.PAUSED || ev.data === YT.PlayerState.ENDED) saveRef.current()
            },
          },
        })
        timer = setInterval(() => {
          if (!player?.getPlayerState) return
          const playing = player.getPlayerState() === YT.PlayerState.PLAYING
          const cur = player.getCurrentTime?.() ?? 0
          if (!playing) {
            last = null
            return
          }
          // 건너뛰기 막기: 지금까지 본 곳보다 앞으로 가면 되돌림
          if (blockSeek && cur > r.maxPos + 3) {
            player.seekTo(r.maxPos, true)
            setNotice(t("이 강좌는 아직 보지 않은 부분으로 건너뛸 수 없습니다."))
            last = null
            return
          }
          const rate = player.getPlaybackRate?.() || 1
          // 정상 재생 구간만 누적 (앞으로 크게 건너뛴 경우 제외)
          if (last !== null && cur > last && cur - last <= TICK * rate + 1.5) {
            r.watched = Math.min(r.watched + (cur - last), (r.duration || Infinity) * 1.05)
            r.maxPos = Math.max(r.maxPos, cur)
            r.dirty = true
            setWatched(r.watched)
          }
          r.position = cur
          last = cur
          r.sinceSave += TICK
          if (r.sinceSave >= SAVE_EVERY) saveRef.current()
        }, TICK * 1000)
      })
      .catch(setError)

    return () => {
      cancelled = true
      clearInterval(timer)
      playerRef.current = null
      setPlayerReady(false)
      player?.destroy?.()
    }
  }, [videoId, blockSeek])

  // ?t=초 로 들어오면 그 장면으로 이동하고 주소에서 지움
  useEffect(() => {
    if (jump === null || !playerReady || !playerRef.current) return
    const sec = Math.max(0, Math.floor(Number(jump)) || 0)
    if (blockSeek && sec > rec.current.maxPos + 3) setNotice(t("이 강좌는 아직 보지 않은 부분으로 건너뛸 수 없습니다."))
    else {
      playerRef.current.seekTo(sec, true)
      playerRef.current.playVideo()
      setNotice('')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    setParams({}, { replace: true })
  }, [jump, playerReady, blockSeek, setParams])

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

  const { lecture, course, siblings, enrolled, doneMap } = state
  if (!enrolled && role !== 'admin') return <Navigate to={`/courses/${lecture.course_id}`} replace />

  const idx = siblings.findIndex((l) => l.id === lecture.id)
  const prev = siblings[idx - 1]
  const next = siblings[idx + 1]
  const pct = duration ? Math.min(100, Math.round((watched / duration) * 100)) : 0
  const status = attendanceOf(lecture, done, now)
  const doneOf = (l) => (l.id === lecture.id ? done : doneMap[l.id])
  const doneCount = siblings.filter(doneOf).length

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
            {notYet ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-white">
                <p className="text-lg font-bold">{t("아직 학습 기간이 아닙니다.")}</p>
                <p className="text-sm text-slate-300">{t("{date} 부터 볼 수 있습니다.", { date: formatDateTime(lecture.available_from) })}</p>
              </div>
            ) : !videoId && <p className="p-6 text-white">{t("영상 주소가 올바르지 않습니다. 교수자에게 문의하세요.")}</p>}
          </div>

          {notice && <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-800">{notice}</p>}
          <ErrorBox error={error} />

          <div className="card mt-4">
            <div className="flex flex-wrap gap-1.5">
              <span className="chip bg-blue-50 text-blue-700">{t("{week}주차", { week: lecture.week })}</span>
              <span className={`chip ${ATTEND[status].cls}`}>{ATTEND[status].label}</span>
              {blockSeek && <span className="chip bg-slate-100 text-slate-600">{t("건너뛰기 불가")}</span>}
            </div>
            <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{lecture.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {course?.title}
              {course?.instructor?.name && <> · {t("{name} 교수", { name: course.instructor.name })}</>}
            </p>
            {(lecture.available_from || lecture.due_at) && (
              <p className="mt-2 text-sm text-slate-600">
                🗓 {t("학습 기간")}: {lecture.available_from ? formatDateTime(lecture.available_from) : t("지금부터")} ~ {lecture.due_at ? formatDateTime(lecture.due_at) : t("제한 없음")}
                <span className="text-xs text-slate-400"> {t("· 기간이 지나서 다 보면 지각으로 처리됩니다.")}</span>
              </p>
            )}

            <div className="mt-5 rounded-2xl bg-slate-50 p-4">
              {done ? (
                <p className="text-sm font-semibold text-green-700">
                  {done.manual ? t("✓ 교수자가 출석을 인정한 강의입니다.") : t("✓ 시청 완료된 강의입니다.")}
                  <span className="ml-1 font-normal text-slate-500">{formatDateTime(done.completed_at)}</span>
                </p>
              ) : (
                <>
                  <p className="text-sm text-slate-700">
                    {t("누적 시청")} <b className="text-blue-700">{pct}%</b>
                    {duration > 0 && <span className="text-slate-500"> ({fmtTime(watched)} / {fmtTime(duration)})</span>}
                    <span className="text-slate-400"> {t("· {ratio}% 이상 보면 자동으로 출석 처리됩니다. 나눠서 봐도 이어서 쌓입니다.", { ratio })}</span>
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                    <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.min(100, (pct / ratio) * 100)}%` }} />
                  </div>
                </>
              )}
            </div>

            {lecture.description && (
              <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{lecture.description}</p>
            )}

            <MaterialList lectureId={lecture.id} className="mt-5" />
          </div>

          <SummaryView lectureId={lecture.id} done={!!done} />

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
              const st = attendanceOf(l, doneOf(l), now)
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
                        {st !== 'open' && st !== 'pending' && <span className={`rounded px-1 font-semibold ${ATTEND[st].cls}`}>{ATTEND[st].label}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </aside>
      </div>

      <CourseChat courseId={lecture.course_id} courseTitle={course?.title} lectureId={lecture.id}
        getPosition={() => playerRef.current?.getCurrentTime?.() ?? rec.current.position} />
    </div>
  )
}
