import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { groupByDepartment } from '../lib/departments'
import { PlayIcon, Thumb } from './LecturePreview'
import { t } from '../i18n'

const AUTO_MS = 5000
const AVATAR_TONES = [
  'from-blue-700 to-sky-500',
  'from-blue-900 to-blue-600',
  'from-sky-600 to-sky-400',
  'from-blue-800 to-sky-500',
]

function Avatar({ name, className = '' }) {
  const n = [...(name ?? '')].reduce((s, ch) => s + ch.charCodeAt(0), 0)
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-inner ${AVATAR_TONES[n % AVATAR_TONES.length]} ${className}`} aria-hidden="true">
      {[...(name || '?')][0]}
    </span>
  )
}

const lectureCount = (c) => (Array.isArray(c.lectures) ? (c.lectures[0]?.count ?? c.lectures.length) : 0)
const firstLecture = (c) => (Array.isArray(c.lectures) && c.lectures[0]?.id ? c.lectures[0] : null)

// 학과 탭 → 학과별 교수자(큰 카드 1 + 작은 카드 목록)
// courses: department, instructor_id, instructor_name, title, description, created_at, lectures
export default function DepartmentBrowser({ courses, enrolled, onPreview }) {
  const groups = useMemo(() => groupByDepartment(courses), [courses])
  const [deptCode, setDeptCode] = useState(null)
  const [profIdx, setProfIdx] = useState(0)
  const [hold, setHold] = useState(false) // 마우스·키보드가 머무는 동안 잠시 멈춤
  const [auto, setAuto] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  const group = groups.find((g) => g.dept.code === deptCode) ?? groups.find((g) => g.professors.length) ?? groups[0]
  const profs = group?.professors ?? []
  const featured = profs[Math.min(profIdx, profs.length - 1)]

  // 교수자를 차례대로 자동으로 넘김
  useEffect(() => {
    if (!auto || hold || profs.length < 2) return
    const id = setInterval(() => setProfIdx((i) => (i + 1) % profs.length), AUTO_MS)
    return () => clearInterval(id)
  }, [auto, hold, profs.length])

  // 휴대폰처럼 작은 카드가 가로로 넘어가는 화면에서는 지금 교수 카드가 보이도록 옆으로 이동
  const rowRef = useRef(null)
  useEffect(() => {
    const row = rowRef.current
    const li = row?.children[profIdx]
    if (!row || !li || row.scrollWidth <= row.clientWidth) return
    row.scrollTo({ left: li.offsetLeft - row.offsetLeft - 16, behavior: 'smooth' })
  }, [profIdx, deptCode])

  const pickDept = (code) => {
    setDeptCode(code)
    setProfIdx(0)
  }

  if (!group) return null

  return (
    <div onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      {/* 학과 탭 */}
      <div role="tablist" aria-label={t("학과")} className="no-scrollbar -mx-4 flex overflow-x-auto border-y border-slate-200 bg-white sm:mx-0 sm:rounded-t-2xl sm:border-x">
        {groups.map((g) => {
          const on = g.dept.code === group.dept.code
          return (
            <button
              key={g.dept.code}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => pickDept(g.dept.code)}
              className={`min-h-12 shrink-0 grow px-4 text-[15px] font-semibold whitespace-nowrap transition sm:px-5 ${
                on ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-blue-800'
              }`}
            >
              {t(g.dept.name)}
              {g.professors.length > 0 && <span className={`ml-1.5 text-xs ${on ? 'text-sky-300' : 'text-slate-400'}`}>{g.professors.length}</span>}
            </button>
          )
        })}
      </div>

      {profs.length === 0 ? (
        <div className="-mx-4 border-b border-slate-200 bg-white px-6 py-16 text-center sm:mx-0 sm:rounded-b-2xl sm:border-x">
          <p className="font-semibold text-slate-700">{t("이 학과에 개설된 강좌가 아직 없습니다.")}</p>
          <p className="mt-1 text-sm text-slate-500">{t("강좌가 공개되면 이곳에 교수님별로 표시됩니다.")}</p>
        </div>
      ) : (
        <div role="tabpanel" className="-mx-4 grid border-b border-slate-200 bg-white sm:mx-0 sm:rounded-b-2xl sm:border-x lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* 큰 카드: 지금 소개 중인 교수 */}
          <FeaturedProfessor key={`${group.dept.code}-${featured.id}`} dept={group.dept} prof={featured} enrolled={enrolled} onPreview={onPreview} />

          {/* 작은 카드: 같은 학과 교수 목록 */}
          <div className="flex min-w-0 flex-col border-t border-slate-100 lg:border-t-0 lg:border-l">
            <div className="flex items-center justify-between px-5 pt-4 text-sm">
              <span className="font-semibold text-slate-700">{t("{dept} 교수진", { dept: t(group.dept.name) })} <span className="text-slate-400">{profIdx + 1} / {profs.length}</span></span>
              {profs.length > 1 && (
                <button type="button" className="min-h-9 rounded-lg px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100" onClick={() => setAuto((v) => !v)} aria-pressed={!auto}>
                  {auto ? `❚❚ ${t("자동 넘김 멈춤")}` : `▶ ${t("자동 넘김")}`}
                </button>
              )}
            </div>
            <ul ref={rowRef} className="no-scrollbar flex flex-1 gap-3 overflow-x-auto p-4 pt-3 lg:grid lg:grid-cols-3 lg:content-start lg:overflow-visible">
              {profs.map((p, i) => {
                const on = p === featured
                const c = p.courses[0]
                return (
                  <li key={p.id} className="w-40 shrink-0 lg:w-auto">
                    <button
                      type="button"
                      onClick={() => setProfIdx(i)}
                      aria-current={on}
                      className={`flex h-full w-full flex-col items-center rounded-2xl border px-3 pt-4 pb-3 text-center transition ${
                        on ? 'border-blue-700 bg-blue-50/60 ring-2 ring-blue-700/15' : 'border-transparent bg-slate-50 hover:border-blue-200 hover:bg-white'
                      }`}
                    >
                      <span className="text-xs text-slate-500">{p.courses.length > 1 ? t("강좌 {n}개", { n: p.courses.length }) : t("강의 {n}개", { n: lectureCount(c) })}</span>
                      <span className="mt-0.5 line-clamp-2 min-h-10 text-sm leading-5 font-bold text-slate-900">{c.title}</span>
                      <Avatar name={p.name} className="mt-3 h-16 w-16 text-2xl" />
                      <span className="mt-2 text-sm font-semibold text-slate-700">{p.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

function FeaturedProfessor({ dept, prof, enrolled, onPreview }) {
  const main = prof.courses[0]
  const lec = firstLecture(main)
  return (
    <div className="animate-[fadeIn_.35s_ease] relative overflow-hidden bg-gradient-to-br from-sky-50 via-blue-50/60 to-white p-6 sm:p-8 lg:rounded-bl-2xl">
      <div className="absolute -right-10 -bottom-10 h-48 w-48 rounded-full bg-sky-400/15 blur-2xl" aria-hidden="true" />
      <div className="relative flex items-start gap-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-500">{dept.college ? `${t(dept.college)} · ${t(dept.name)}` : t(dept.name)}</p>
          <h3 className="mt-2 text-2xl leading-tight font-bold text-slate-900 sm:text-[28px]">{t("{name} 교수", { name: prof.name })}</h3>
        </div>
        <Avatar name={prof.name} className="h-20 w-20 text-3xl ring-4 ring-white sm:h-24 sm:w-24 sm:text-4xl" />
      </div>

      <ul className="relative mt-5 space-y-2">
        {prof.courses.slice(0, 3).map((c) => (
          <li key={c.id}>
            <Link to={`/courses/${c.id}`} className="group flex items-center gap-3 rounded-xl bg-white/80 p-2 pr-3 shadow-sm ring-1 ring-slate-100 transition hover:ring-blue-200">
              <Thumb url={firstLecture(c)?.youtube_url} className="aspect-video w-24 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 font-semibold text-slate-900 group-hover:text-blue-800">{c.title}</span>
                <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  {t("강의 {n}개", { n: lectureCount(c) })}
                  {enrolled?.has(c.id) && <span className="chip bg-blue-50 text-blue-700">{t("수강 중")}</span>}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {prof.courses.length > 3 && <li className="px-1 text-xs text-slate-500">{t("외 {n}개 강좌", { n: prof.courses.length - 3 })}</li>}
      </ul>

      {main.description && <p className="relative mt-4 line-clamp-2 text-sm text-slate-600">{main.description}</p>}

      <div className="relative mt-5 flex flex-wrap gap-2">
        {onPreview && lec && (
          <button type="button" className="btn-secondary" onClick={() => onPreview(main.id, lec.id)}>
            <PlayIcon className="h-4 w-4" /> {t("맛보기")}
          </button>
        )}
        <Link to={`/courses/${main.id}`} className="btn-primary">{t("강좌 보기")} →</Link>
      </div>
    </div>
  )
}
