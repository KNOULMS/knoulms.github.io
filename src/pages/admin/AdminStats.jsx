import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, ROLE_LABEL } from '../../lib/supabase'
import { COURSE_STATUS, ErrorBox, Loading, formatDate } from '../../components/ui'
import { deptName } from '../../lib/departments'
import { t } from '../../i18n'

// 큰 숫자 칸
function Stat({ label, value, sub }) {
  return (
    <div className="card !p-4">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-blue-900 tabular-nums">{value ?? 0}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  )
}

// 가로 막대 (한 가지 색, 값은 글자로 함께 표시)
function Bars({ rows, unit = '' }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="group grid grid-cols-[7.5rem_1fr_3.5rem] items-center gap-3 text-sm" title={`${r.label}: ${r.value}${unit}`}>
          <span className="truncate text-slate-700">{r.label}</span>
          <span className="h-3 rounded-r bg-slate-50">
            <span className="block h-full rounded-r-[4px] bg-[#0054A7] transition group-hover:bg-[#00428E]" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-semibold text-slate-800 tabular-nums">{r.value}{unit}</span>
        </li>
      ))}
    </ul>
  )
}

// 관리자: 사이트 이용 통계
export default function AdminStats() {
  const [s, setS] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error }) => {
      setError(error)
      setS(data ?? null)
    })
  }, [])

  if (!s && !error) return <Loading />

  // 최근 12주 가입자: 비어 있는 주는 0 으로 채움
  const weeks = []
  if (s) {
    const monday = new Date()
    monday.setHours(0, 0, 0, 0)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    const byWeek = Object.fromEntries((s.signups ?? []).map((x) => [x.week, x.n]))
    for (let i = 11; i >= 0; i--) {
      const d = new Date(monday)
      d.setDate(d.getDate() - i * 7)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      weeks.push({ key, label: formatDate(d).slice(5), value: byWeek[key] ?? 0 })
    }
  }
  const users = s ? Object.values(s.roles ?? {}).reduce((a, b) => a + b, 0) : 0

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t("통계")}</h1>
      <ErrorBox error={error} />
      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("회원")} value={users}
              sub={['student', 'instructor', 'admin'].map((r) => `${ROLE_LABEL[r]} ${s.roles?.[r] ?? 0}`).join(' · ')} />
            <Stat label={t("공개 강좌")} value={s.course_status?.approved ?? 0}
              sub={`${COURSE_STATUS.pending.label} ${s.course_status?.pending ?? 0} · ${COURSE_STATUS.rejected.label} ${s.course_status?.rejected ?? 0}`} />
            <Stat label={t("수강 신청")} value={s.totals.enrollments} sub={t("강의 {n}개 등록", { n: s.totals.lectures })} />
            <Stat label={t("평균 진도율")} value={s.avg_progress == null ? '-' : `${s.avg_progress}%`}
              sub={t("시청 완료 {a} · 과제 제출 {b} · 퀴즈 응시 {c}", { a: s.totals.completions, b: s.totals.submissions, c: s.totals.attempts })} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <h2 className="mb-4 font-bold">{t("학과별 수강 신청")}</h2>
              {s.departments.length === 0 ? (
                <p className="text-sm text-slate-400">{t("공개 강좌가 없습니다.")}</p>
              ) : (
                <>
                  <Bars rows={[...s.departments].sort((a, b) => b.enrollments - a.enrollments)
                    .map((d) => ({ key: d.dept, label: deptName(d.dept), value: d.enrollments }))} />
                  <p className="mt-3 text-xs text-slate-400">
                    {s.departments.map((d) => `${deptName(d.dept)} ${t("강좌 {n}개", { n: d.courses })}`).join(' · ')}
                  </p>
                </>
              )}
            </section>

            <section className="card">
              <h2 className="mb-4 font-bold">{t("주별 신규 가입 (최근 12주)")}</h2>
              <div className="flex h-40 items-end gap-1.5" role="img" aria-label={t("주별 신규 가입")}>
                {weeks.map((w) => {
                  const max = Math.max(1, ...weeks.map((x) => x.value))
                  return (
                    <div key={w.key} className="group relative flex h-full flex-1 flex-col justify-end" title={`${w.label}: ${w.value}`}>
                      <span className="mb-1 text-center text-[10px] font-semibold text-slate-600 opacity-0 group-hover:opacity-100">{w.value}</span>
                      <span className="block rounded-t-[4px] bg-[#0054A7] group-hover:bg-[#00428E]" style={{ height: `${(w.value / max) * 85}%`, minHeight: w.value ? 3 : 0 }} />
                    </div>
                  )
                })}
              </div>
              <div className="mt-1 flex gap-1.5 border-t border-slate-200 pt-1 text-[10px] text-slate-400">
                {weeks.map((w, i) => <span key={w.key} className="flex-1 text-center">{i % 3 === 0 ? w.label : ''}</span>)}
              </div>
            </section>
          </div>

          <section className="card">
            <h2 className="mb-3 font-bold">{t("수강생이 많은 강좌")}</h2>
            {s.top_courses.length === 0 ? (
              <p className="text-sm text-slate-400">{t("공개 강좌가 없습니다.")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="text-left text-xs text-slate-500">
                    <tr><th className="py-2">{t("강좌")}</th><th className="py-2">{t("교수자")}</th><th className="py-2 text-right">{t("강의")}</th><th className="py-2 text-right">{t("수강생")}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {s.top_courses.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2"><Link to={`/courses/${c.id}`} className="font-medium hover:underline">{c.title}</Link></td>
                        <td className="py-2 text-slate-600">{c.instructor}</td>
                        <td className="py-2 text-right tabular-nums">{c.lectures}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{c.enrollments}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
