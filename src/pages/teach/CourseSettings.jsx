import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { ErrorBox } from '../../components/ui'
import { t } from '../../i18n'

// 교수자: 출석 인정 기준·건너뛰기 방지·성적 비율
export default function CourseSettings({ course, onSaved }) {
  const [f, setF] = useState({
    attend_ratio: course.attend_ratio ?? 90,
    block_seek: !!course.block_seek,
    w_attendance: course.w_attendance ?? 20,
    w_assignment: course.w_assignment ?? 30,
    w_quiz: course.w_quiz ?? 50,
  })
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const sum = Number(f.w_attendance) + Number(f.w_assignment) + Number(f.w_quiz)

  const submit = async (e) => {
    e.preventDefault()
    if (sum !== 100) return setError({ message: t("성적 비율의 합이 100이 되어야 합니다. (지금 {n})", { n: sum }) })
    setError(null)
    const values = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'boolean' ? v : Number(v)]))
    const { data, error } = await supabase.from('courses').update(values).eq('id', course.id).select().single()
    if (error) return setError(error)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    onSaved?.(data)
  }

  const num = (k, min, max) => (
    <input type="number" min={min} max={max} required className="input w-24" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  )

  return (
    <form onSubmit={submit} className="card space-y-5">
      <h2 className="font-semibold">{t("출석·성적 설정")}</h2>
      <div className="space-y-3">
        <label className="flex flex-wrap items-center gap-3 text-sm">
          <span className="w-40 text-slate-700">{t("출석 인정 시청 비율")}</span>
          {num('attend_ratio', 50, 100)} %
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-blue-700" checked={f.block_seek} onChange={(e) => setF({ ...f, block_seek: e.target.checked })} />
          <span>{t("아직 보지 않은 부분으로 건너뛰기 막기")}</span>
        </label>
      </div>
      <div>
        <p className="mb-2 text-sm text-slate-700">{t("최종 성적 비율 (합계 100)")}</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">{t("출석")} {num('w_attendance', 0, 100)}</label>
          <label className="flex items-center gap-2">{t("과제")} {num('w_assignment', 0, 100)}</label>
          <label className="flex items-center gap-2">{t("퀴즈")} {num('w_quiz', 0, 100)}</label>
          <span className={`self-center font-semibold ${sum === 100 ? 'text-green-700' : 'text-red-600'}`}>= {sum}</span>
        </div>
      </div>
      <ErrorBox error={error} />
      {saved && <p className="text-sm text-green-700">{t("저장되었습니다.")}</p>}
      <button className="btn-primary">{t("설정 저장")}</button>
    </form>
  )
}
