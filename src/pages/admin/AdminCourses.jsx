import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { COURSE_STATUS, ErrorBox, Loading, StatusBadge, formatDate } from '../../components/ui'

// 관리자: 강좌 승인·반려·삭제
export default function AdminCourses() {
  const [courses, setCourses] = useState(null)
  const [filter, setFilter] = useState('pending')
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('courses')
      .select('*, instructor:profiles(name, email), lectures(count), enrollments(count)')
      .order('created_at', { ascending: false })
    setError(error)
    setCourses(data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const setStatus = async (c, status) => {
    const { error } = await supabase.from('courses').update({ status }).eq('id', c.id)
    if (error) return setError(error)
    load()
  }

  const remove = async (c) => {
    if (!confirm(`"${c.title}" 강좌를 삭제할까요?\n강의·과제·퀴즈·수강 기록이 모두 함께 삭제되며 되돌릴 수 없습니다.`)) return
    const { error } = await supabase.from('courses').delete().eq('id', c.id)
    if (error) return setError(error)
    load()
  }

  const counts = (courses ?? []).reduce((a, c) => ({ ...a, [c.status]: (a[c.status] ?? 0) + 1 }), {})
  const list = (courses ?? []).filter((c) => !filter || c.status === filter)

  return (
    <div>
      <h1 className="page-title">강좌 관리</h1>

      <div className="mb-4 flex flex-wrap gap-2">
        {[['pending', '승인 대기'], ['approved', '공개'], ['rejected', '반려'], ['', '전체']].map(([k, label]) => (
          <button
            key={k || 'all'}
            onClick={() => setFilter(k)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              filter === k ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {label} ({k ? counts[k] ?? 0 : courses?.length ?? 0})
          </button>
        ))}
      </div>

      <ErrorBox error={error} />

      {!courses ? (
        <Loading />
      ) : list.length === 0 ? (
        <p className="card text-center text-sm text-slate-500">
          {filter ? `${COURSE_STATUS[filter].label} 상태의 강좌가 없습니다.` : '강좌가 없습니다.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <li key={c.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/teach/${c.id}`} className="font-semibold hover:underline">{c.title}</Link>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-slate-500">{c.description || '설명 없음'}</p>
                <p className="mt-1 text-xs text-slate-400">
                  교수자 {c.instructor?.name || c.instructor?.email} · 강의 {c.lectures?.[0]?.count ?? 0}개 · 수강생{' '}
                  {c.enrollments?.[0]?.count ?? 0}명 · {formatDate(c.created_at)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {c.status !== 'approved' && (
                  <button className="btn-primary px-3 py-1.5" onClick={() => setStatus(c, 'approved')}>승인</button>
                )}
                {c.status !== 'rejected' && (
                  <button className="btn-secondary px-3 py-1.5" onClick={() => setStatus(c, 'rejected')}>
                    {c.status === 'approved' ? '비공개(반려)' : '반려'}
                  </button>
                )}
                <button className="rounded-lg px-3 py-1.5 text-sm text-red-600 hover:bg-red-50" onClick={() => remove(c)}>삭제</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
