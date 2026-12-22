import { useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { youtubeThumb } from '../../lib/youtube'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import ProgressBar from '../../components/ProgressBar'
import Notices from '../../components/Notices'
import Board from '../../components/Board'
import CourseChat from '../../components/CourseChat'
import { AssignmentList, QuizList } from './ClassroomTabs'
import { EvaluationForm } from './Evaluation'
import { ATTEND, attendanceOf, countBy, sortLectures } from '../../lib/learning'
import { formatDateTime } from '../../components/ui'
import { t } from '../../i18n'

const TABS = [
  { key: 'lectures', label: '강의' },
  { key: 'assignments', label: '과제' },
  { key: 'quizzes', label: '퀴즈' },
  { key: 'notices', label: '공지' },
  { key: 'board', label: '질문 게시판' },
  { key: 'evaluation', label: '강의 평가' },
]

// 학생: 강의실 (주차별 강의 + 과제·퀴즈·공지·게시판 탭)
export default function Classroom() {
  const { courseId } = useParams()
  const { user, role } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'lectures'
  const [data, setData] = useState(undefined)
  const [error, setError] = useState(null)

  useEffect(() => {
    ;(async () => {
      const [c, e] = await Promise.all([
        supabase
          .from('courses')
          .select('id, title, eval_open, attend_ratio, instructor:profiles(name), lectures(id, week, title, description, youtube_url, sort_order, available_from, due_at)')
          .eq('id', courseId)
          .maybeSingle(),
        supabase.from('enrollments').select('id').eq('course_id', courseId).eq('student_id', user.id).maybeSingle(),
      ])
      const lectures = sortLectures(c.data?.lectures ?? [])
      let done = new Map()
      if (lectures.length) {
        const p = await supabase
          .from('lecture_progress')
          .select('lecture_id, completed_at, manual')
          .eq('student_id', user.id)
          .in('lecture_id', lectures.map((l) => l.id))
        done = new Map((p.data ?? []).map((r) => [r.lecture_id, r]))
      }
      setError(c.error || e.error)
      setData({ course: c.data, lectures, done, enrolled: !!e.data })
    })()
  }, [courseId, user.id])

  if (data === undefined) return <Loading />
  if (!data.course) return <Navigate to="/my" replace />
  if (!data.enrolled && role !== 'admin') return <Navigate to={`/courses/${courseId}`} replace />

  const { course, lectures, done } = data
  const tabs = TABS.filter((x) => x.key !== 'evaluation' || course.eval_open)
  const current = tabs.find((x) => x.key === tab) ?? tabs[0]
  const now = new Date()
  const statusOf = (l) => attendanceOf(l, done.get(l.id), now)
  const counts = countBy(lectures.map(statusOf))
  const weeks = lectures.reduce((acc, l) => {
    ;(acc[l.week] ??= []).push(l)
    return acc
  }, {})
  const nextLecture = lectures.find((l) => !done.has(l.id) && statusOf(l) !== 'upcoming')

  return (
    <div>
      <Link to="/my" className="inline-flex min-h-10 items-center text-sm font-semibold text-slate-500 hover:text-blue-700">{t("← 내 강의실")}</Link>

      <div className="card mt-1 flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{course.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("{name} 교수", { name: course.instructor?.name ?? '' })}</p>
          {lectures.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5 text-xs">
              {['present', 'late', 'absent'].map((k) => (
                <span key={k} className={`chip ${ATTEND[k].cls}`}>{ATTEND[k].label} {counts[k]}</span>
              ))}
              <span className="chip bg-slate-50 text-slate-500">{t("출석 인정: {ratio}% 이상 시청", { ratio: course.attend_ratio ?? 90 })}</span>
            </p>
          )}
        </div>
        <div className="w-full sm:w-64">
          <ProgressBar done={lectures.filter((l) => done.has(l.id)).length} total={lectures.length} />
          {nextLecture && (
            <Link to={`/lectures/${nextLecture.id}`} className="btn-primary mt-3 w-full">
              {t("이어서 학습: {week}주차", { week: nextLecture.week })}
            </Link>
          )}
        </div>
      </div>

      <nav className="no-scrollbar -mx-4 my-6 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setParams({ tab: tb.key }, { replace: true })}
            className={`min-h-12 shrink-0 border-b-[3px] px-3.5 text-[15px] font-semibold transition sm:px-4 ${
              current.key === tb.key ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            {t(tb.label)}
          </button>
        ))}
      </nav>

      <ErrorBox error={error} />

      {current.key === 'lectures' &&
        (lectures.length === 0 ? (
          <Empty>{t("아직 등록된 강의가 없습니다.")}</Empty>
        ) : (
          <div className="space-y-6">
            {Object.entries(weeks).map(([week, items]) => (
              <section key={week}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-blue-800"><span className="h-4 w-1 rounded-full bg-blue-700" />{t("{week}주차", { week })}</h2>
                <ul className="space-y-2">
                  {items.map((l) => (
                    <li key={l.id}>
                      <Link to={`/lectures/${l.id}`} className="card flex items-center gap-3 !p-3 transition hover:border-blue-200 hover:bg-blue-50/40 sm:gap-4">
                        <img src={youtubeThumb(l.youtube_url)} alt="" loading="lazy" className="aspect-video w-24 shrink-0 rounded-lg bg-slate-100 object-cover sm:w-32" />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-semibold text-slate-800">{l.title}</p>
                          {l.description && <p className="truncate text-xs text-slate-500">{l.description}</p>}
                          {l.due_at && (
                            <p className="truncate text-xs text-slate-400">🗓 {l.available_from ? formatDateTime(l.available_from) : ''} ~ {formatDateTime(l.due_at)}</p>
                          )}
                        </div>
                        <span className={`chip shrink-0 ${ATTEND[statusOf(l)].cls}`}>{ATTEND[statusOf(l)].label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ))}

      {current.key === 'assignments' && <AssignmentList courseId={course.id} />}
      {current.key === 'quizzes' && <QuizList courseId={course.id} />}
      {current.key === 'notices' && <Notices courseId={course.id} />}
      {current.key === 'board' && <Board courseId={course.id} />}
      {current.key === 'evaluation' && <EvaluationForm courseId={course.id} />}

      <CourseChat courseId={course.id} courseTitle={course.title} />
    </div>
  )
}
