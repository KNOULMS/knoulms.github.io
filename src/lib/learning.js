// 출석·성적 계산과 강좌 기록 불러오기 (학생·교수 화면에서 함께 씀)
import { supabase } from './supabase'
import { t } from '../i18n'

// ── 출석 상태 ──────────────────────────────────────────────
// present 출석 · late 지각 · absent 결석 · upcoming 기간 전
// pending 마감 전 미완료(지금 점수에서 뺌) · open 마감 없는 강의 미완료(0점)
export const ATTEND = {
  present: { get label() { return t('출석') }, mark: '○', cls: 'bg-green-50 text-green-700' },
  late: { get label() { return t('지각') }, mark: '△', cls: 'bg-amber-50 text-amber-700' },
  absent: { get label() { return t('결석') }, mark: '✕', cls: 'bg-red-50 text-red-700' },
  open: { get label() { return t('미수강') }, mark: '·', cls: 'bg-slate-100 text-slate-600' },
  pending: { get label() { return t('미수강') }, mark: '·', cls: 'bg-slate-100 text-slate-600' },
  upcoming: { get label() { return t('기간 전') }, mark: '', cls: 'bg-slate-50 text-slate-400' },
}

/** lecture: { available_from, due_at } / done: lecture_progress 행 또는 null */
export function attendanceOf(lecture, done, now = new Date()) {
  if (done) {
    if (done.manual) return 'present'
    if (lecture.due_at && new Date(done.completed_at) > new Date(lecture.due_at)) return 'late'
    return 'present'
  }
  if (lecture.available_from && now < new Date(lecture.available_from)) return 'upcoming'
  if (lecture.due_at) return now > new Date(lecture.due_at) ? 'absent' : 'pending'
  return 'open'
}

/** 출석 점수(0~100): 출석 1, 지각 0.5. 기간 전·마감 전 미완료 강의는 빼고 계산 */
export function attendanceScore(statuses) {
  const counted = statuses.filter((s) => s !== 'upcoming' && s !== 'pending')
  if (!counted.length) return null
  const pts = counted.reduce((s, x) => s + (x === 'present' ? 1 : x === 'late' ? 0.5 : 0), 0)
  return (pts / counted.length) * 100
}

export const countBy = (statuses) =>
  statuses.reduce((acc, s) => ({ ...acc, [s]: (acc[s] ?? 0) + 1 }), { present: 0, late: 0, absent: 0, open: 0, pending: 0, upcoming: 0 })

// ── 성적 ──────────────────────────────────────────────────
export function letterGrade(score) {
  if (score == null) return '-'
  const cut = [[95, 'A+'], [90, 'A'], [85, 'B+'], [80, 'B'], [75, 'C+'], [70, 'C'], [65, 'D+'], [60, 'D']]
  return cut.find(([min]) => score >= min)?.[1] ?? 'F'
}

/** 퀴즈별 가장 높은 점수 응시 기록 { quiz_id: attempt } */
export function bestAttempts(attempts) {
  const best = {}
  for (const a of attempts) if (!best[a.quiz_id] || a.score > best[a.quiz_id].score) best[a.quiz_id] = a
  return best
}

/**
 * 최종 점수 계산
 * course: { w_attendance, w_assignment, w_quiz }
 * statuses: 강의별 출석 상태 배열
 * assignments: [{ max_score, score|null, due_at, ungraded }]  (미제출은 0점)
 * quizzes: [{ max, score|null, due_at }]
 * 아직 마감 전인데 안 낸 것, 내고 채점을 기다리는 것은 지금 점수에서 뺌
 */
export function finalScore(course, statuses, assignmentsAll, quizzesAll, now = new Date()) {
  const counts = (x) => x.score != null || !(x.ungraded || (x.due_at && new Date(x.due_at) > now))
  const assignments = assignmentsAll.filter(counts)
  const quizzes = quizzesAll.filter(counts)
  const parts = {
    attendance: attendanceScore(statuses),
    assignment: ratio(assignments.reduce((s, a) => s + (a.score ?? 0), 0), assignments.reduce((s, a) => s + a.max_score, 0)),
    quiz: ratio(quizzes.reduce((s, q) => s + (q.score ?? 0), 0), quizzes.reduce((s, q) => s + q.max, 0)),
  }
  const w = {
    attendance: course.w_attendance ?? 20,
    assignment: course.w_assignment ?? 30,
    quiz: course.w_quiz ?? 50,
  }
  // 아직 항목이 없는(과제가 하나도 없는 등) 부분은 빼고 나머지 비율로 환산
  const active = Object.keys(parts).filter((k) => parts[k] != null && w[k] > 0)
  const wsum = active.reduce((s, k) => s + w[k], 0)
  const total = wsum ? active.reduce((s, k) => s + parts[k] * w[k], 0) / wsum : null
  return { parts, weights: w, total: total == null ? null : Math.round(total * 10) / 10, letter: letterGrade(total) }
}

const ratio = (got, max) => (max > 0 ? (got / max) * 100 : null)
export const fmt = (v) => (v == null ? '-' : String(Math.round(v * 10) / 10))

// ── CSV 내려받기 (엑셀에서 한글이 깨지지 않도록 BOM 포함) ────────
export function downloadCsv(filename, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const sortLectures = (ls) => [...ls].sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id)

// ── 교수자: 강좌 전체 기록 ────────────────────────────────────
export async function loadCourseRecords(courseId) {
  const [co, en, le, as, qz] = await Promise.all([
    supabase.from('courses').select('id, title, attend_ratio, w_attendance, w_assignment, w_quiz').eq('id', courseId).maybeSingle(),
    supabase.from('enrollments').select('student_id, created_at, student:profiles(name, email)').eq('course_id', courseId).order('created_at'),
    supabase.from('lectures').select('id, week, title, sort_order, available_from, due_at').eq('course_id', courseId),
    supabase.from('assignments').select('id, title, max_score, due_at').eq('course_id', courseId).order('created_at'),
    supabase.from('quizzes').select('id, title, due_at, quiz_questions(points)').eq('course_id', courseId).order('created_at'),
  ])
  const lectures = sortLectures(le.data ?? [])
  const assignments = as.data ?? []
  const quizzes = (qz.data ?? [])
    .map((q) => ({ ...q, max: q.quiz_questions.reduce((s, x) => s + x.points, 0) }))
    .filter((q) => q.max > 0)
  const lids = lectures.map((l) => l.id)
  const [pr, wa, su, at] = await Promise.all([
    lids.length ? supabase.from('lecture_progress').select('lecture_id, student_id, completed_at, manual').in('lecture_id', lids) : { data: [] },
    lids.length ? supabase.from('lecture_watch').select('lecture_id, student_id, watched_sec, duration_sec, updated_at').in('lecture_id', lids) : { data: [] },
    assignments.length ? supabase.from('submissions').select('assignment_id, student_id, score, submitted_at').in('assignment_id', assignments.map((a) => a.id)) : { data: [] },
    quizzes.length ? supabase.from('quiz_attempts').select('quiz_id, student_id, score, max_score, attempt_no').in('quiz_id', quizzes.map((q) => q.id)) : { data: [] },
  ])
  const error = co.error || en.error || le.error || as.error || qz.error || pr.error || wa.error || su.error || at.error
  const now = new Date()
  const students = (en.data ?? []).map((e) => {
    const sid = e.student_id
    const done = Object.fromEntries((pr.data ?? []).filter((p) => p.student_id === sid).map((p) => [p.lecture_id, p]))
    const watch = Object.fromEntries((wa.data ?? []).filter((w) => w.student_id === sid).map((w) => [w.lecture_id, w]))
    const statuses = lectures.map((l) => attendanceOf(l, done[l.id], now))
    const subs = Object.fromEntries((su.data ?? []).filter((s) => s.student_id === sid).map((s) => [s.assignment_id, s]))
    const best = bestAttempts((at.data ?? []).filter((a) => a.student_id === sid))
    const aRows = assignments.map((a) => ({ ...a, sub: subs[a.id], score: subs[a.id]?.score ?? null, ungraded: !!subs[a.id] && subs[a.id].score == null }))
    const qRows = quizzes.map((q) => ({ ...q, att: best[q.id], score: best[q.id]?.score ?? null }))
    const lastActive = Object.values(watch).reduce((m, w) => (!m || w.updated_at > m ? w.updated_at : m), null)
    return {
      id: sid,
      name: e.student?.name || e.student?.email || '-',
      email: e.student?.email ?? '',
      enrolledAt: e.created_at,
      done,
      watch,
      statuses,
      counts: countBy(statuses),
      completed: Object.keys(done).length,
      assignments: aRows,
      quizzes: qRows,
      grade: finalScore(co.data ?? {}, statuses, aRows, qRows),
      lastActive,
    }
  })
  return { course: co.data, lectures, assignments, quizzes, students, error }
}

// ── 날짜 입력칸(datetime-local) ↔ 저장값 ─────────────────────
export function toLocalInput(v) {
  if (!v) return ''
  const d = new Date(v)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (s) => (s ? new Date(s).toISOString() : null)
