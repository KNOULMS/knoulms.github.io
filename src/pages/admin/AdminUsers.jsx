import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, ROLE_LABEL } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ErrorBox, Loading, formatDate } from '../../components/ui'
import { t } from '../../i18n'
import { DEPARTMENTS, deptName } from '../../lib/departments'

// 관리자: 사용자 목록 · 역할 변경
export default function AdminUsers() {
  const { user } = useAuth()
  const [users, setUsers] = useState(null)
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [error, setError] = useState(null)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    setError(error)
    setUsers(data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const changeRole = async (u, role) => {
    if (!confirm(t("{name} 님의 역할을 \"{role}\"(으)로 바꿀까요?", { name: u.name || u.email, role: ROLE_LABEL[role] }))) return
    const { error } = await supabase.from('profiles').update({ role }).eq('id', u.id)
    if (error) return setError(error)
    setMsg(`${u.name || u.email} → ${ROLE_LABEL[role]}`)
    load()
  }

  // 교수 소속 학과 지정 (교수자는 이 학과로만 강좌를 만들 수 있음)
  const changeDept = async (u, department) => {
    const { error } = await supabase.from('profiles').update({ department: department || null }).eq('id', u.id)
    if (error) return setError(error)
    setMsg(`${u.name || u.email} → ${department ? deptName(department) : t("학과 없음")}`)
    load()
  }
  // 학과 SQL(professor_department.sql) 실행 후에만 학과 칸 표시
  const hasDept = (users ?? []).some((u) => 'department' in u)

  const filtered = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (users ?? []).filter(
      (u) =>
        (!roleFilter || u.role === roleFilter) &&
        (!k || u.email.toLowerCase().includes(k) || u.name.toLowerCase().includes(k))
    )
  }, [users, q, roleFilter])

  const counts = (users ?? []).reduce((a, u) => ({ ...a, [u.role]: (a[u.role] ?? 0) + 1 }), {})

  return (
    <div>
      <h1 className="page-title">{t("사용자 관리")}</h1>

      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder={t("이름·이메일 검색")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">{t("전체 ({n})", { n: users?.length ?? 0 })}</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v} ({counts[k] ?? 0})</option>
          ))}
        </select>
      </div>

      <ErrorBox error={error} />
      {msg && <p className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{t("변경 완료: {msg}", { msg })}</p>}

      {!users ? (
        <Loading />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">{t("이름")}</th>
                <th className="px-4 py-3">{t("이메일")}</th>
                <th className="px-4 py-3">{t("가입일")}</th>
                <th className="px-4 py-3">{t("역할")}</th>
                {hasDept && <th className="px-4 py-3">{t("소속 학과 (교수)")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.name || '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(u.created_at)}</td>
                  <td className="px-4 py-3">
                    {u.id === user.id ? (
                      <span className="text-xs text-slate-400">{ROLE_LABEL[u.role]} {t("(본인)")}</span>
                    ) : (
                      <select className="input w-auto py-1" value={u.role} onChange={(e) => changeRole(u, e.target.value)}>
                        {Object.entries(ROLE_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  {hasDept && (
                    <td className="px-4 py-3">
                      {u.role === 'instructor' || u.role === 'admin' ? (
                        <select
                          className={`input w-auto py-1 ${u.role === 'instructor' && !u.department ? 'border-amber-300 bg-amber-50' : ''}`}
                          value={u.department ?? ''}
                          onChange={(e) => changeDept(u, e.target.value)}
                          aria-label={t("소속 학과 (교수)")}
                        >
                          <option value="">{t("학과 없음")}</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d.code} value={d.code}>{t(d.name)}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={hasDept ? 5 : 4}className="px-4 py-8 text-center text-slate-400">{t("해당하는 사용자가 없습니다.")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-slate-400">
        {hasDept && <>{t("교수자는 지정된 소속 학과로만 강좌를 만들 수 있습니다. 학과가 없는 교수자는 강좌를 만들 수 없습니다.")}<br /></>}
        {t("본인 역할은 실수 방지를 위해 여기서 바꿀 수 없습니다. 회원 계정 삭제는 Supabase 대시보드 → Authentication → Users 에서 합니다.")}
      </p>
    </div>
  )
}
