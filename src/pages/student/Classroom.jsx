import { useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { youtubeThumb } from '../../lib/youtube'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import ProgressBar from '../../components/ProgressBar'
import Notices from '../../components/Notices'
import Board from '../../components/Board'
import { AssignmentList, QuizList } from './ClassroomTabs'
import { t } from '../../i18n'

const TABS = [
  { key: 'lectures', label: '강의' },
  { key: 'assignments', label: '과제' },
  { key: 'quizzes', label: '퀴즈' },
  { key: 'notices', label: '공지' },
  { key: 'board', label: '질문 게시판' },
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
          .select('id, title, instructor:profiles(name), lectures(id, week, title, description, youtube_url, sort_order)')
          .eq('id', courseId)
          .maybeSingle(),
        supabase.from('enrollments').select('id').eq('course_id', courseId).eq('student_id', user.id).maybeSingle(),
      ])
      const lectures = [...(c.data?.lectures ?? [])].sort(
        (a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id
      )
      let done = new Set()
      if (lectures.length) {
        const p = await supabase
          .from('lecture_progress')
          .select('lecture_id')
          .eq('student_id', user.id)
          .in('lecture_id', lectures.map((l) => l.id))
        done = new Set((p.data ?? []).map((r) => r.lecture_id))
      }
      setError(c.error || e.error)
      setData({ course: c.data, lectures, done, enrolled: !!e.data })
    })()
  }, [courseId, user.id])

  if (data === undefined) return <Loading />
  if (!data.course) return <Navigate to="/my" replace />
  if (!data.enrolled && role !== 'admin') return <Navigate to={`/courses/${courseId}`} replace />

  const { course, lectures, done } = data
  const current = TABS.find((x) => x.key === tab) ?? TABS[0]
  const weeks = lectures.reduce((acc, l) => {
    ;(acc[l.week] ??= []).push(l)
    return acc
  }, {})
  const nextLecture = lectures.find((l) => !done.has(l.id))

  return (
    <div>
      <Link to="/my" className="text-sm text-slate-500 hover:underline">{t("← 내 강의실")}</Link>

      <div className="card mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-slate-900">{course.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("{name} 교수", { name: course.instructor?.name ?? '' })}</p>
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

      <nav className="my-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setParams({ tab: tb.key }, { replace: true })}
            className={`shrink-0 border-b-2 px-4 py-2 text-sm font-medium ${
              current.key === tb.key ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'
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
                <h2 className="mb-2 text-sm font-bold text-blue-800">{t("{week}주차", { week })}</h2>
                <ul className="space-y-2">
                  {items.map((l) => (
                    <li key={l.id}>
                      <Link to={`/lectures/${l.id}`} className="card flex items-center gap-3 p-3 transition hover:border-blue-300">
                        <img src={youtubeThumb(l.youtube_url)} alt="" className="hidden aspect-video w-28 shrink-0 rounded-md object-cover sm:block" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{l.title}</p>
                          {l.description && <p className="truncate text-xs text-slate-500">{l.description}</p>}
                        </div>
                        {done.has(l.id) ? (
                          <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">{t("✓ 완료")}</span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{t("미시청")}</span>
                        )}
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
    </div>
  )
}
