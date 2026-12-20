import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { formatDateTime } from './ui'
import { sortLectures } from '../lib/learning'
import { t } from '../i18n'

const WEEK = 7 * 864e5
const LIMIT = 8

function dday(due, now) {
  if (!due) return null
  const days = Math.ceil((new Date(due) - now) / 864e5)
  if (days < 0) return { text: t("마감 지남"), cls: 'bg-red-50 text-red-700' }
  if (days === 0) return { text: t("오늘 마감"), cls: 'bg-red-600 text-white' }
  return { text: `D-${days}`, cls: days <= 3 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600' }
}

// 학생: 이번 주 할 일 (볼 강의, 낼 과제, 풀 퀴즈)
export default function StudentDashboard() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState(null)

  useEffect(() => {
    ;(async () => {
      const [en, pr, su, at] = await Promise.all([
        supabase.from('enrollments')
          .select('course:courses(id, title, lectures(id, week, title, sort_order, available_from, due_at), assignments(id, title, due_at), quizzes(id, title, due_at, max_attempts, quiz_questions(count)))')
          .eq('student_id', user.id),
        supabase.from('lecture_progress').select('lecture_id').eq('student_id', user.id),
        supabase.from('submissions').select('assignment_id').eq('student_id', user.id),
        supabase.from('quiz_attempts').select('quiz_id').eq('student_id', user.id),
      ])
      if (en.error) return setTasks([])
      const now = new Date()
      const done = new Set((pr.data ?? []).map((r) => r.lecture_id))
      const submitted = new Set((su.data ?? []).map((r) => r.assignment_id))
      const tried = new Set((at.data ?? []).map((r) => r.quiz_id))
      const list = []
      for (const c of (en.data ?? []).map((r) => r.course).filter(Boolean)) {
        // 강의: 학습 기간이 열린 미완료 강의 중 일주일 안에 마감되는 것, 마감 없는 강의는 다음 1개만
        const open = sortLectures(c.lectures).filter(
          (l) => !done.has(l.id) && (!l.available_from || new Date(l.available_from) <= now)
        )
        const soon = open.filter((l) => l.due_at && new Date(l.due_at) - now < WEEK && new Date(l.due_at) > now - WEEK)
        const pick = soon.length ? soon : open.slice(0, 1)
        for (const l of pick) {
          list.push({ key: `l${l.id}`, kind: 'lecture', title: `${t('{week}주차', { week: l.week })} ${l.title}`, course: c.title, due: l.due_at, to: `/lectures/${l.id}` })
        }
        for (const a of c.assignments) {
          if (submitted.has(a.id) || (a.due_at && new Date(a.due_at) < now)) continue
          list.push({ key: `a${a.id}`, kind: 'assignment', title: a.title, course: c.title, due: a.due_at, to: `/assignments/${a.id}` })
        }
        for (const q of c.quizzes) {
          if (tried.has(q.id) || !(q.quiz_questions?.[0]?.count > 0) || (q.due_at && new Date(q.due_at) < now)) continue
          list.push({ key: `q${q.id}`, kind: 'quiz', title: q.title, course: c.title, due: q.due_at, to: `/quizzes/${q.id}` })
        }
      }
      // 마감이 가까운 순, 마감 없는 것은 뒤로
      list.sort((a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity))
      setTasks(list)
    })()
  }, [user.id])

  if (!tasks) return null
  const now = new Date()
  const icon = { lecture: '▶️', assignment: '📝', quiz: '✅' }
  const kindLabel = { lecture: t('강의'), assignment: t('과제'), quiz: t('퀴즈') }
  const counts = tasks.reduce((m, x) => ({ ...m, [x.kind]: (m[x.kind] ?? 0) + 1 }), {})

  return (
    <section className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">{t("이번 주 할 일")}</h2>
        <p className="flex gap-1.5 text-xs">
          {['lecture', 'assignment', 'quiz'].map((k) => (
            <span key={k} className="chip bg-blue-50 text-blue-800">{kindLabel[k]} {counts[k] ?? 0}</span>
          ))}
        </p>
      </div>
      {tasks.length === 0 ? (
        <p className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">{t("지금 해야 할 학습이 없습니다. 잘하고 있어요! 🎉")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {tasks.slice(0, LIMIT).map((x) => {
            const d = dday(x.due, now)
            return (
              <li key={x.key}>
                <Link to={x.to} className="flex items-center gap-3 py-3 transition hover:bg-slate-50 sm:px-2">
                  <span className="text-lg" aria-hidden="true">{icon[x.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{x.title}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {kindLabel[x.kind]} · {x.course}{x.due && ` · ${t("마감 {due}", { due: formatDateTime(x.due) })}`}
                    </span>
                  </span>
                  {d && <span className={`chip shrink-0 ${d.cls}`}>{d.text}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {tasks.length > LIMIT && <p className="mt-2 text-xs text-slate-400">{t("외 {n}개 더 있습니다. 내 강의실에서 확인하세요.", { n: tasks.length - LIMIT })}</p>}
    </section>
  )
}
