import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { Empty, ErrorBox, Loading, formatDateTime } from './ui'

// 강좌 공지 (F7). canEdit=true 이면 교수자용 작성·수정·삭제
export default function Notices({ courseId, canEdit = false }) {
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const [form, setForm] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('notices')
      .select('*, author:profiles(name)')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false })
    setError(error)
    setList(data ?? [])
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  const save = async (e) => {
    e.preventDefault()
    const values = { title: form.title.trim(), content: form.content.trim() }
    const { error } = form.id
      ? await supabase.from('notices').update(values).eq('id', form.id)
      : await supabase.from('notices').insert({ ...values, course_id: courseId, author_id: user.id })
    if (error) return setError(error)
    setForm(null)
    load()
  }

  const remove = async (n) => {
    if (!confirm(`"${n.title}" 공지를 삭제할까요?`)) return
    const { error } = await supabase.from('notices').delete().eq('id', n.id)
    if (error) return setError(error)
    load()
  }

  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      {canEdit &&
        (form ? (
          <form onSubmit={save} className="card space-y-3">
            <input className="input" required placeholder="공지 제목" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <textarea className="input min-h-32" placeholder="내용" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            <div className="flex gap-2">
              <button className="btn-primary">{form.id ? '수정 저장' : '공지 등록'}</button>
              <button type="button" className="btn-secondary" onClick={() => setForm(null)}>취소</button>
            </div>
          </form>
        ) : (
          <button className="btn-primary" onClick={() => setForm({ title: '', content: '' })}>+ 공지 작성</button>
        ))}

      {!list ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty>등록된 공지가 없습니다.</Empty>
      ) : (
        <ul className="card divide-y divide-slate-100 p-0">
          {list.map((n) => (
            <li key={n.id}>
              <button className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50" onClick={() => setOpenId(openId === n.id ? null : n.id)}>
                <span className="shrink-0 rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">공지</span>
                <span className="min-w-0 flex-1 truncate font-medium">{n.title}</span>
                <span className="shrink-0 text-xs text-slate-400">{formatDateTime(n.created_at)}</span>
              </button>
              {openId === n.id && (
                <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{n.content || '(내용 없음)'}</p>
                  <p className="mt-3 text-xs text-slate-400">작성: {n.author?.name}</p>
                  {canEdit && (
                    <div className="mt-3 flex gap-3 text-xs">
                      <button className="text-slate-600 hover:underline" onClick={() => setForm(n)}>수정</button>
                      <button className="text-red-600 hover:underline" onClick={() => remove(n)}>삭제</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
