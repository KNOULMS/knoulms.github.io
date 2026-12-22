import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox, Loading, StatusBadge } from '../../components/ui'
import CourseForm from './CourseForm'
import LectureManager from './LectureManager'
import AssignmentManager from './AssignmentManager'
import QuizManager from './QuizManager'
import Gradebook from './Gradebook'
import LearningStatus from './LearningStatus'
import CourseSettings from './CourseSettings'
import { EvaluationResult } from '../student/Evaluation'
import Notices from '../../components/Notices'
import Board from '../../components/Board'
import { t } from '../../i18n'

const TABS = [
  { key: 'lectures', label: '강의' },
  { key: 'assignments', label: '과제' },
  { key: 'quizzes', label: '퀴즈' },
  { key: 'notices', label: '공지' },
  { key: 'board', label: '질문 게시판' },
  { key: 'progress', label: '학습 현황·출석부' },
  { key: 'students', label: '수강생·성적' },
  { key: 'evaluation', label: '강의 평가' },
  { key: 'info', label: '강좌 정보' },
]

// 교수자: 강좌 운영 화면 (탭)
export default function CourseManage() {
  const { courseId } = useParams()
  const { user, role } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'lectures'
  const [course, setCourse] = useState(undefined)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .maybeSingle()
      .then(({ data, error }) => {
        setError(error)
        setCourse(data)
      })
  }, [courseId])

  if (course === undefined) return <Loading />
  if (!course || (course.instructor_id !== user.id && role !== 'admin')) {
    return (
      <div className="card text-center">
        <p className="font-semibold">{t("강좌를 찾을 수 없거나 관리 권한이 없습니다.")}</p>
        <ErrorBox error={error} />
        <Link to="/teach" className="btn-secondary mt-4">{t("내 강좌 목록")}</Link>
      </div>
    )
  }

  const current = TABS.find((x) => x.key === tab) ?? TABS[0]

  return (
    <div>
      <Link to="/teach" className="text-sm text-slate-500 hover:underline">{t("← 내 강좌 관리")}</Link>
      <div className="mt-2 mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{course.title}</h1>
        <StatusBadge status={course.status} />
      </div>

      {course.status !== 'approved' && (
        <p className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {course.status === 'pending'
            ? t("관리자 승인 대기 중입니다. 승인되면 학생들이 강좌 목록에서 볼 수 있습니다.")
            : t("반려된 강좌입니다. 내용을 보완한 뒤 관리자에게 문의하세요.")}
        </p>
      )}

      <nav className="no-scrollbar -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
        {TABS.map((tb) => (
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

      {current.key === 'lectures' && <LectureManager courseId={course.id} courseTitle={course.title} />}
      {current.key === 'info' && (
        <div className="max-w-2xl space-y-6">
          <CourseForm course={course} onSaved={setCourse} />
          <CourseSettings course={course} onSaved={setCourse} />
        </div>
      )}
      {current.key === 'assignments' && <AssignmentManager courseId={course.id} />}
      {current.key === 'quizzes' && <QuizManager courseId={course.id} />}
      {current.key === 'notices' && <Notices courseId={course.id} canEdit />}
      {current.key === 'board' && <Board courseId={course.id} canModerate />}
      {current.key === 'students' && <Gradebook courseId={course.id} />}
      {current.key === 'progress' && <LearningStatus courseId={course.id} />}
      {current.key === 'evaluation' && <EvaluationResult course={course} onCourse={setCourse} />}
    </div>
  )
}
