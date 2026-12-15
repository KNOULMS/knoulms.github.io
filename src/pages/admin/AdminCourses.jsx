import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { COURSE_STATUS, ErrorBox, Loading, StatusBadge, formatDate } from '../../components/ui'
import { t } from '../../i18n'
import { DEPARTMENTS } from '../../lib/departments'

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

  const setDepartment = async (c, department) => {
    const { error } = await supabase.from('courses').update({ department: department || null }).eq('id', c.id)
    if (error) return setError(error)
    load()
  }

  const remove = async (c) => {
    if (!confirm(t("\"{title}\" 강좌를 삭제할까요?\n강의·과제·퀴즈·수강 기록이 모두 함께 삭제되며 되돌릴 수 없습니다.", { title: c.title }))) return
    const { error } = await supabase.from('courses').delete().eq('id', c.id)
    if (error) return setError(error)
    load()
  }

  const counts = (courses ?? []).reduce((a, c) => ({ ...a, [c.status]: (a[c.status] ?? 0) + 1 }), {})
  const list = (courses ?? []).filter((c) => !filter || c.status === filter)

  return (
    <div>
      <h1 className="page-title">{t("강좌 관리")}</h1>

      <div className="mb-4 flex flex-wrap gap-2">
        {[['pending', t("승인 대기")], ['approved', t("공개")], ['rejected', t("반려")], ['', t("전체")]].map(([k, label]) => (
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
          {filter ? t("{label} 상태의 강좌가 없습니다.", { label: COURSE_STATUS[filter].label }) : t("강좌가 없습니다.")}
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
                <p className="mt-1 line-clamp-1 text-sm text-slate-500">{c.description || t("설명 없음")}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {t("교수자 {name} · 강의 {lectures}개 · 수강생 {students}명 · {date}", {
                    name: c.instructor?.name || c.instructor?.email,
                    lectures: c.lectures?.[0]?.count ?? 0,
                    students: c.enrollments?.[0]?.count ?? 0,
                    date: formatDate(c.created_at),
                  })}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {/* 학과 지정 (학과 SQL 실행 후 표시) */}
                {"department" in c && (
                  <select className="input !min-h-9 w-auto py-1 text-sm" aria-label={t("학과")} value={c.department ?? ""} onChange={(e) => setDepartment(c, e.target.value)}>
                    <option value="">{t("기타 학과")}</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d.code} value={d.code}>{t(d.name)}</option>
                    ))}
                  </select>
                )}
                {c.status !== 'approved' && (
                  <button className="btn-primary px-3 py-1.5" onClick={() => setStatus(c, 'approved')}>{t("승인")}</button>
                )}
                {c.status !== 'rejected' && (
                  <button className="btn-secondary px-3 py-1.5" onClick={() => setStatus(c, 'rejected')}>
                    {c.status === 'approved' ? t("비공개(반려)") : t("반려|버튼")}
                  </button>
                )}
                <button className="rounded-lg px-3 py-1.5 text-sm text-red-600 hover:bg-red-50" onClick={() => remove(c)}>{t("삭제")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
