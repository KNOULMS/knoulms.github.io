import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox } from '../../components/ui'
import { DEPARTMENTS, deptName } from '../../lib/departments'
import { t } from '../../i18n'

// 교수자 소속 학과. 학과 SQL(professor_department.sql) 실행 전이면 undefined
export function useMyDepartment() {
  const { profile, role } = useAuth()
  const fixed = role === 'instructor' && !!profile && 'department' in profile
  return { fixed, department: fixed ? profile.department ?? null : undefined }
}

// 강좌 생성(course 없음) / 수정(course 있음) 겸용 폼
export default function CourseForm({ course, onSaved }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const my = useMyDepartment()
  const [title, setTitle] = useState(course?.title ?? '')
  const [description, setDescription] = useState(course?.description ?? '')
  const [department, setDepartment] = useState(course?.department ?? '')
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  // 소속 학과가 없는 교수는 새 강좌를 만들 수 없음
  const blocked = !course && my.fixed && !my.department

  const submit = async (e) => {
    e.preventDefault()
    if (blocked) return
    setBusy(true)
    setError(null)
    setSaved(false)
    const values = { title: title.trim(), description: description.trim() }
    // 교수 학과가 정해져 있으면 학과는 서버가 교수 학과로 맞춤.
    // 아니면(학과 SQL 실행 전) 바뀐 경우에만 보냄
    if (!my.fixed && department !== (course?.department ?? '')) values.department = department || null
    const query = course
      ? supabase.from('courses').update(values).eq('id', course.id).select().single()
      : supabase.from('courses').insert({ ...values, instructor_id: user.id }).select().single()
    const { data, error } = await query
    setBusy(false)
    if (error) return setError(error)
    if (course) {
      setSaved(true)
      onSaved?.(data)
    } else {
      navigate(`/teach/${data.id}`, { replace: true })
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      {blocked && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {t("소속 학과가 지정되지 않아 강좌를 만들 수 없습니다. 관리자에게 학과 지정을 요청하세요.")}
        </p>
      )}
      <div>
        <label className="label" htmlFor="title">{t("강좌명")}</label>
        <input id="title" className="input" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} disabled={blocked} />
      </div>
      <div>
        <span className="label">{t("학과")}</span>
        {my.fixed ? (
          <>
            <p className="input flex items-center bg-slate-100 text-slate-700">
              {my.department ? deptName(my.department) : course?.department ? deptName(course.department) : t("학과 없음")}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t("강좌는 교수님의 소속 학과로 등록됩니다. 학과 변경은 관리자에게 요청하세요.")}</p>
          </>
        ) : (
          <>
            <select id="dept" aria-label={t("학과")} className="input" value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">{t("학과 선택 (선택 안 하면 기타 학과)")}</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>{t(d.name)}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-400">{t("강좌 목록의 학과 탭에 이 학과로 표시됩니다.")}</p>
          </>
        )}
      </div>
      <div>
        <label className="label" htmlFor="desc">{t("강좌 소개")}</label>
        <textarea id="desc" className="input min-h-32" value={description} onChange={(e) => setDescription(e.target.value)} disabled={blocked}
          placeholder={t("학습 목표, 대상, 진행 방식 등을 적어주세요.")} />
      </div>
      <ErrorBox error={error} />
      {saved && <p className="text-sm text-green-700">{t("저장되었습니다.")}</p>}
      <button className="btn-primary" disabled={busy || blocked}>
        {busy ? t("저장 중…") : course ? t("변경 내용 저장") : t("강좌 만들기")}
      </button>
    </form>
  )
}

export function CourseNew() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="page-title">{t("새 강좌 만들기")}</h1>
      <CourseForm />
      <p className="mt-4 text-xs text-slate-400">{t("만든 뒤 바로 주차별 강의를 등록할 수 있습니다. 학생 공개는 관리자 승인 후입니다.")}</p>
    </div>
  )
}
