import { useCallback, useEffect, useState } from 'react'
import { supabase, ROLE_LABEL } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { Empty, ErrorBox, Loading, formatDateTime } from './ui'
import { t } from '../i18n'

// 강좌 질문 게시판 (F7). canModerate=true 이면 교수자: 모든 글·댓글 삭제 가능
export default function Board({ courseId, canModerate = false }) {
  const [posts, setPosts] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [writing, setWriting] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('posts')
      .select('id, title, created_at, author_id, author:profiles(name, role), comments(count)')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false })
    setError(error)
    setPosts(data ?? [])
  }, [courseId])

  useEffect(() => {
    load()
  }, [load])

  if (openId) {
    return <PostView postId={openId} canModerate={canModerate} onBack={() => { setOpenId(null); load() }} />
  }

  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      {writing ? (
        <PostForm courseId={courseId} onDone={(id) => { setWriting(false); if (id) setOpenId(id); else load() }} />
      ) : (
        <button className="btn-primary" onClick={() => setWriting(true)}>{t("+ 질문하기")}</button>
      )}
      {!posts ? (
        <Loading />
      ) : posts.length === 0 ? (
        <Empty>{t("아직 질문이 없습니다. 궁금한 점을 남겨보세요.")}</Empty>
      ) : (
        <ul className="card divide-y divide-slate-100 p-0">
          {posts.map((p) => (
            <li key={p.id}>
              <button className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50" onClick={() => setOpenId(p.id)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.title}</span>
                  <span className="text-xs text-slate-400">
                    {p.author?.name}
                    {p.author?.role !== 'student' && ` (${ROLE_LABEL[p.author?.role] ?? ''})`} · {formatDateTime(p.created_at)}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                  {t("댓글 {n}", { n: p.comments?.[0]?.count ?? 0 })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PostForm({ courseId, post, onDone }) {
  const { user } = useAuth()
  const [title, setTitle] = useState(post?.title ?? '')
  const [content, setContent] = useState(post?.content ?? '')
  const [error, setError] = useState(null)

  const save = async (e) => {
    e.preventDefault()
    const values = { title: title.trim(), content: content.trim() }
    if (post) {
      const { error } = await supabase.from('posts').update(values).eq('id', post.id)
      if (error) return setError(error)
      return onDone(post.id)
    }
    const { data, error } = await supabase
      .from('posts')
      .insert({ ...values, course_id: courseId, author_id: user.id })
      .select('id')
      .single()
    if (error) return setError(error)
    onDone(data.id)
  }

  return (
    <form onSubmit={save} className="card space-y-3">
      <input className="input" required placeholder={t("제목")} value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="input min-h-32" required placeholder={t("질문 내용")} value={content} onChange={(e) => setContent(e.target.value)} />
      <ErrorBox error={error} />
      <div className="flex gap-2">
        <button className="btn-primary">{post ? t("수정 저장") : t("등록")}</button>
        <button type="button" className="btn-secondary" onClick={() => onDone(post?.id ?? null)}>{t("취소")}</button>
      </div>
    </form>
  )
}

function PostView({ postId, canModerate, onBack }) {
  const { user } = useAuth()
  const [post, setPost] = useState(undefined)
  const [comment, setComment] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('posts')
      .select('*, author:profiles(name, role), comments(id, content, created_at, author_id, author:profiles(name, role))')
      .eq('id', postId)
      .order('created_at', { referencedTable: 'comments' })
      .maybeSingle()
    setError(error)
    setPost(data)
  }, [postId])

  useEffect(() => {
    load()
  }, [load])

  const addComment = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('comments').insert({ post_id: postId, author_id: user.id, content: comment.trim() })
    if (error) return setError(error)
    setComment('')
    load()
  }

  const removePost = async () => {
    if (!confirm(t("글을 삭제할까요? 댓글도 함께 삭제됩니다."))) return
    const { error } = await supabase.from('posts').delete().eq('id', postId)
    if (error) return setError(error)
    onBack()
  }

  const removeComment = async (c) => {
    if (!confirm(t("댓글을 삭제할까요?"))) return
    const { error } = await supabase.from('comments').delete().eq('id', c.id)
    if (error) return setError(error)
    load()
  }

  if (post === undefined) return <Loading />
  if (!post) return <p className="card">{t("글을 찾을 수 없습니다.")} <button className="text-blue-700" onClick={onBack}>{t("목록")}</button></p>
  if (editing) return <PostForm courseId={post.course_id} post={post} onDone={() => { setEditing(false); load() }} />

  const Name = ({ a }) => (
    <>
      <b className="text-slate-700">{a?.name}</b>
      {a?.role && a.role !== 'student' && (
        <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">{ROLE_LABEL[a.role]}</span>
      )}
    </>
  )

  return (
    <div className="space-y-4">
      <button className="text-sm text-slate-500 hover:underline" onClick={onBack}>{t("← 질문 목록")}</button>
      <ErrorBox error={error} />
      <article className="card">
        <h2 className="text-lg font-bold">{post.title}</h2>
        <p className="mt-1 text-xs text-slate-400"><Name a={post.author} /> · {formatDateTime(post.created_at)}</p>
        <p className="mt-4 whitespace-pre-wrap text-slate-700">{post.content}</p>
        <div className="mt-4 flex gap-3 text-xs">
          {post.author_id === user.id && <button className="text-slate-600 hover:underline" onClick={() => setEditing(true)}>{t("수정")}</button>}
          {(post.author_id === user.id || canModerate) && <button className="text-red-600 hover:underline" onClick={removePost}>{t("삭제")}</button>}
        </div>
      </article>

      <section className="card space-y-3">
        <h3 className="font-semibold">{t("댓글 {n}", { n: post.comments.length })}</h3>
        {post.comments.map((c) => (
          <div key={c.id} className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-400"><Name a={c.author} /> · {formatDateTime(c.created_at)}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{c.content}</p>
            {(c.author_id === user.id || canModerate) && (
              <button className="mt-1 text-xs text-red-600 hover:underline" onClick={() => removeComment(c)}>{t("삭제")}</button>
            )}
          </div>
        ))}
        <form onSubmit={addComment} className="flex gap-2">
          <input className="input" required placeholder={t("댓글을 입력하세요")} value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className="btn-primary shrink-0">{t("등록")}</button>
        </form>
      </section>
    </div>
  )
}
