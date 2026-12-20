import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Empty, ErrorBox, Loading, formatDate, formatDateTime } from '../../components/ui'
import { ATTEND, downloadCsv, loadCourseRecords } from '../../lib/learning'
import { t } from '../../i18n'

// 관심이 필요한 학생: 결석 2회 이상, 마감 지난 과제 미제출, 7일 넘게 학습 기록 없음
function risks(s, now) {
  const r = []
  if (s.counts.absent >= 2) r.push(t("결석 {n}회", { n: s.counts.absent }))
  const missed = s.assignments.filter((a) => !a.sub && a.due_at && new Date(a.due_at) < now).length
  if (missed) r.push(t("과제 미제출 {n}개", { n: missed }))
  const idle = s.lastActive ? (now - new Date(s.lastActive)) / 864e5 : (now - new Date(s.enrolledAt)) / 864e5
  if (idle > 7) r.push(t("{n}일째 학습 없음", { n: Math.floor(idle) }))
  return r
}

// 교수자: 학습 현황 + 출석부
export default function LearningStatus({ courseId }) {
  const [data, setData] = useState(null)
  const [view, setView] = useState('status')
  const [onlyRisk, setOnlyRisk] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const r = await loadCourseRecords(courseId)
    setError(r.error)
    setData(r)
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  if (!data) return <Loading />
  const { lectures, students, course } = data
  if (students.length === 0) return <Empty>{t("아직 수강생이 없습니다.")}</Empty>
  const now = new Date()

  // 출석 인정·취소 (교수자 직접 처리)
  const toggle = async (s, l) => {
    const cur = s.done[l.id]
    if (cur) {
      if (!confirm(t("{name} 학생의 \"{title}\" 출석 기록을 지울까요?", { name: s.name, title: l.title }))) return
      const { error } = await supabase.from('lecture_progress').delete().eq('lecture_id', l.id).eq('student_id', s.id)
      if (error) return setError(error)
    } else {
      if (!confirm(t("{name} 학생의 \"{title}\" 출석을 인정할까요?", { name: s.name, title: l.title }))) return
      const { error } = await supabase.from('lecture_progress').insert({ lecture_id: l.id, student_id: s.id, manual: true })
      if (error) return setError(error)
    }
    load()
  }

  const exportAttendance = () =>
    downloadCsv(`${t('출석부')}-${course?.title ?? courseId}.csv`, [
      [t('학생'), t('이메일'), ...lectures.map((l) => `${t('{week}주차', { week: l.week })} ${l.title}`), t('출석'), t('지각'), t('결석')],
      ...students.map((s) => [s.name, s.email, ...s.statuses.map((st) => ATTEND[st].label), s.counts.present, s.counts.late, s.counts.absent]),
    ])

  const rows = students.map((s) => ({ ...s, risk: risks(s, now) }))
  const shown = onlyRisk ? rows.filter((s) => s.risk.length) : rows
  const riskCount = rows.filter((s) => s.risk.length).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          {[['status', t('학습 현황')], ['attendance', t('출석부')]].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setView(k)}
              className={`rounded-lg px-4 py-1.5 ${view === k ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-500'}`}>{label}</button>
          ))}
        </div>
        {view === 'status' ? (
          <label className="ml-auto flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-blue-700" checked={onlyRisk} onChange={(e) => setOnlyRisk(e.target.checked)} />
            {t("관심 필요 학생만 ({n}명)", { n: riskCount })}
          </label>
        ) : (
          <button type="button" className="btn-secondary ml-auto" onClick={exportAttendance}>⬇ {t("엑셀(CSV)로 내려받기")}</button>
        )}
      </div>
      <ErrorBox error={error} />

      {view === 'status' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2">{t("학생")}</th>
                <th className="px-3 py-2">{t("진도율")}</th>
                <th className="px-3 py-2">{t("출석 / 지각 / 결석")}</th>
                <th className="px-3 py-2">{t("과제 제출")}</th>
                <th className="px-3 py-2">{t("퀴즈 응시")}</th>
                <th className="px-3 py-2">{t("마지막 학습")}</th>
                <th className="px-3 py-2">{t("확인 필요")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((s) => {
                const pct = lectures.length ? Math.round((s.completed / lectures.length) * 100) : 0
                return (
                  <tr key={s.id} className={s.risk.length ? 'bg-amber-50/40' : ''}>
                    <td className="px-4 py-2">
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-slate-400">{s.email}</p>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600" style={{ width: `${pct}%` }} /></div>
                        <span>{pct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-green-700">{s.counts.present}</span> / <span className="text-amber-700">{s.counts.late}</span> / <span className="text-red-700">{s.counts.absent}</span>
                    </td>
                    <td className="px-3 py-2">{s.assignments.filter((a) => a.sub).length} / {s.assignments.length}</td>
                    <td className="px-3 py-2">{s.quizzes.filter((q) => q.att).length} / {s.quizzes.length}</td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{s.lastActive ? formatDateTime(s.lastActive) : '-'}</td>
                    <td className="px-3 py-2">
                      {s.risk.length ? (
                        <span className="flex flex-wrap gap-1">{s.risk.map((r) => <span key={r} className="chip bg-amber-100 text-amber-800">{r}</span>)}</span>
                      ) : <span className="text-xs text-green-600">{t("양호")}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p className="p-6 text-center text-sm text-slate-500">{t("관심이 필요한 학생이 없습니다.")}</p>}
        </div>
      ) : lectures.length === 0 ? (
        <Empty>{t("등록된 강의가 없습니다.")}</Empty>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-left">{t("학생")}</th>
                  {lectures.map((l) => (
                    <th key={l.id} className="px-2 py-2 text-center font-medium whitespace-nowrap" title={l.title}>
                      {t("{week}주차", { week: l.week })}
                      <br /><span className="font-normal text-slate-400">{l.due_at ? formatDate(l.due_at).slice(5) : ''}</span>
                    </th>
                  ))}
                  <th className="px-3 py-2">{t("출석")}</th><th className="px-3 py-2">{t("지각")}</th><th className="px-3 py-2">{t("결석")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="sticky left-0 z-10 bg-white px-4 py-2 font-medium whitespace-nowrap">{s.name}</td>
                    {lectures.map((l, i) => {
                      const st = s.statuses[i]
                      const w = s.watch[l.id]
                      const pct = w?.duration_sec > 0 ? Math.min(100, Math.round((w.watched_sec / w.duration_sec) * 100)) : 0
                      return (
                        <td key={l.id} className="px-1 py-1 text-center">
                          <button type="button" onClick={() => toggle(s, l)}
                            title={`${ATTEND[st].label}${s.done[l.id]?.manual ? ` (${t('교수 인정')})` : ''} · ${t('시청')} ${pct}%`}
                            className={`h-8 w-10 rounded-lg text-sm font-bold ${ATTEND[st].cls} hover:ring-2 hover:ring-blue-300`}>
                            {ATTEND[st].mark || '-'}{s.done[l.id]?.manual ? '*' : ''}
                          </button>
                        </td>
                      )
                    })}
                    <td className="px-3 py-2 text-center text-green-700">{s.counts.present}</td>
                    <td className="px-3 py-2 text-center text-amber-700">{s.counts.late}</td>
                    <td className="px-3 py-2 text-center text-red-700">{s.counts.absent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400">
            {t("○ 출석 · △ 지각 · ✕ 결석 · · 미수강 · - 기간 전 · * 교수 인정. 칸을 누르면 출석을 인정하거나 기록을 지웁니다.")}
          </p>
        </>
      )}
    </div>
  )
}
