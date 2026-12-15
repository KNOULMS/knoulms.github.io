import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading, StatusBadge, formatDate } from '../../components/ui'
import { t } from '../../i18n'
import { deptName } from '../../lib/departments'
import { useMyDepartment } from './CourseForm'

// 교수자: 내 강좌 목록
export default function TeachCourses() {
  const { user } = useAuth()
  const my = useMyDepartment()
  const [courses, setCourses] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('courses')
      .select('*, lectures(count), enrollments(count)')
      .eq('instructor_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        setError(error)
        setCourses(data ?? [])
      })
  }, [user.id])

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title mb-0">{t("내 강좌 관리")}</h1>
          {my.fixed && my.department && (
            <p className="mt-1 text-sm text-slate-500">{t("소속 학과")}: <b className="text-blue-800">{deptName(my.department)}</b></p>
          )}
        </div>
        {!(my.fixed && !my.department) && <Link to="/teach/new" className="btn-primary">{t("+ 새 강좌 만들기")}</Link>}
      </div>
      {my.fixed && !my.department && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {t("소속 학과가 지정되지 않아 강좌를 만들 수 없습니다. 관리자에게 학과 지정을 요청하세요.")}
        </p>
      )}
      <ErrorBox error={error} />
      {!courses ? (
        <Loading />
      ) : courses.length === 0 ? (
        <Empty>{t("아직 만든 강좌가 없습니다. “새 강좌 만들기”로 시작하세요.")}</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Link key={c.id} to={`/teach/${c.id}`} className="card flex flex-col transition hover:border-blue-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{c.title}</h2>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">{c.description || t("설명 없음")}</p>
              <div className="mt-4 flex gap-4 text-xs text-slate-400">
                <span>{t("강의 {n}개", { n: c.lectures?.[0]?.count ?? 0 })}</span>
                <span>{t("수강생 {n}명", { n: c.enrollments?.[0]?.count ?? 0 })}</span>
                <span className="ml-auto">{formatDate(c.created_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-slate-400">
        {t("새 강좌는 관리자 승인 후 학생에게 공개됩니다. 승인 전에도 강의를 미리 등록할 수 있습니다.")}
      </p>
    </div>
  )
}
