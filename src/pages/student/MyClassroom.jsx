import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import ProgressBar from '../../components/ProgressBar'
import { t } from '../../i18n'

// 학생: 내 강의실 (수강 중인 강좌 + 진도율)
export default function MyClassroom() {
  const { user } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([
      supabase
        .from('enrollments')
        .select('created_at, course:courses(id, title, status, instructor:profiles(name), lectures(id))')
        .eq('student_id', user.id)
        .order('created_at', { ascending: false }),
      supabase.from('lecture_progress').select('lecture_id').eq('student_id', user.id),
    ]).then(([e, p]) => {
      setError(e.error || p.error)
      const done = new Set((p.data ?? []).map((r) => r.lecture_id))
      setItems(
        (e.data ?? [])
          .filter((r) => r.course) // 관리자가 비공개 처리한 강좌는 제외
          .map((r) => {
            const ids = r.course.lectures.map((l) => l.id)
            return { ...r.course, total: ids.length, done: ids.filter((id) => done.has(id)).length }
          })
      )
    })
  }, [user.id])

  return (
    <div>
      <h1 className="page-title">{t("내 강의실")}</h1>
      <ErrorBox error={error} />
      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty>
          {t("수강 중인 강좌가 없습니다.")}{' '}
          <Link to="/courses" className="font-medium text-blue-700 hover:underline">{t("강좌 목록에서 수강신청하세요.")}</Link>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <Link key={c.id} to={`/learn/${c.id}`} className="card flex flex-col transition hover:border-blue-300 hover:shadow-md">
              <h2 className="font-semibold text-slate-900">{c.title}</h2>
              <p className="mt-1 flex-1 text-xs text-slate-500">{t("{name} 교수", { name: c.instructor?.name ?? "" })}</p>
              <ProgressBar done={c.done} total={c.total} className="mt-4" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
