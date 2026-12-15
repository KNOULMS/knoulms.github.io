import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox } from '../../components/ui'
import { DEPARTMENTS } from '../../lib/departments'
import { t } from '../../i18n'

// 강좌 생성(course 없음) / 수정(course 있음) 겸용 폼
export default function CourseForm({ course, onSaved }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [title, setTitle] = useState(course?.title ?? '')
  const [description, setDescription] = useState(course?.description ?? '')
  const [department, setDepartment] = useState(course?.department ?? '')
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    const values = { title: title.trim(), description: description.trim() }
    // 학과는 바뀐 경우에만 보냄 (학과 SQL 실행 전에도 다른 항목은 저장되도록)
    if (department !== (course?.department ?? '')) values.department = department || null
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
      <div>
        <label className="label" htmlFor="title">{t("강좌명")}</label>
        <input id="title" className="input" required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="dept">{t("학과")}</label>
        <select id="dept" className="input" value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="">{t("학과 선택 (선택 안 하면 기타 학과)")}</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.code} value={d.code}>{t(d.name)}</option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-400">{t("강좌 목록의 학과 탭에 이 학과로 표시됩니다.")}</p>
      </div>
      <div>
        <label className="label" htmlFor="desc">{t("강좌 소개")}</label>
        <textarea id="desc" className="input min-h-32" value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder={t("학습 목표, 대상, 진행 방식 등을 적어주세요.")} />
      </div>
      <ErrorBox error={error} />
      {saved && <p className="text-sm text-green-700">{t("저장되었습니다.")}</p>}
      <button className="btn-primary" disabled={busy}>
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
