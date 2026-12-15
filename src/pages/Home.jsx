import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase, ROLE_LABEL } from '../lib/supabase'
import { useLanguage, t } from '../i18n'
import campusPhoto from '../assets/knou-campus.jpg'
import slogan from '../assets/knou-slogan.png'
import LecturePreview, { PlayIcon, Thumb } from '../components/LecturePreview'

// 역할별 바로가기 (아이콘은 path 하나짜리 선 아이콘)
const SHORTCUTS = {
  student: [
    { to: '/courses', title: '강좌 목록', desc: '개설된 강좌를 보고 수강신청합니다.', icon: 'M4 6h16M4 12h16M4 18h10' },
    { to: '/my', title: '내 강의실', desc: '수강 중인 강좌의 강의·과제·퀴즈로 이동합니다.', icon: 'M3 10l9-6 9 6v10H3zM9 20v-6h6v6' },
    { to: '/grades', title: '내 성적', desc: '과제·퀴즈 점수와 진도율을 확인합니다.', icon: 'M5 20V10M12 20V4M19 20v-7' },
  ],
  instructor: [
    { to: '/teach', title: '내 강좌 관리', desc: '강좌를 만들고 강의·과제·퀴즈·공지를 운영합니다.', icon: 'M4 5h16v11H4zM8 20h8M12 16v4' },
    { to: '/courses', title: '강좌 목록', desc: '공개된 전체 강좌를 봅니다.', icon: 'M4 6h16M4 12h16M4 18h10' },
  ],
  admin: [
    { to: '/admin/users', title: '사용자 관리', desc: '회원 목록을 보고 역할을 변경합니다.', icon: 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
    { to: '/admin/courses', title: '강좌 관리', desc: '신규 강좌를 승인하거나 삭제합니다.', icon: 'M5 12l4 4 10-10' },
  ],
}

// 공개 강좌·강의 목록. 먼저 공개용 함수(public_catalog)를 쓰고,
// 아직 함수가 없으면(SQL 미실행) 로그인한 사용자에 한해 직접 조회
async function loadCatalog(loggedIn) {
  const rpc = await supabase.rpc('public_catalog')
  if (!rpc.error) return { courses: rpc.data ?? [], rpcMissing: false }
  if (!loggedIn) return { courses: [], rpcMissing: true }
  const { data, error } = await supabase
    .from('courses')
    .select('id, title, description, created_at, instructor:profiles(name), lectures(id, week, title, youtube_url, sort_order)')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
  if (error) throw error
  const courses = data.map((c) => ({
    ...c,
    instructor_name: c.instructor?.name,
    lectures: [...c.lectures].sort((a, b) => a.week - b.week || a.sort_order - b.sort_order || a.id - b.id),
  }))
  return { courses, rpcMissing: true }
}

export default function Home() {
  const { user, profile, role, loading } = useAuth()
  const { lang } = useLanguage()
  const [catalog, setCatalog] = useState(null)
  const [courseId, setCourseId] = useState(null)
  const [lectureId, setLectureId] = useState(null)
  const previewRef = useRef(null)

  useEffect(() => {
    if (loading) return
    let alive = true
    loadCatalog(!!user)
      .then((r) => {
        if (!alive) return
        setCatalog(r)
        // 처음에는 강의가 있는 첫 강좌를 맛보기로
        const first = r.courses.find((c) => c.lectures.length) ?? r.courses[0]
        setCourseId(first?.id ?? null)
      })
      .catch(() => alive && setCatalog({ courses: [], rpcMissing: true }))
    return () => { alive = false }
  }, [loading, user])

  const courses = catalog?.courses ?? []
  const course = courses.find((c) => c.id === courseId)
  const lectureTotal = courses.reduce((n, c) => n + c.lectures.length, 0)

  const previewCourse = (id, lecture) => {
    setCourseId(id)
    setLectureId(lecture ?? null)
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="space-y-10 sm:space-y-14">
      {/* ── 히어로: 슬로건 + 학교 전경 ── */}
      <section className="relative -mx-4 -mt-6 overflow-hidden bg-white sm:mx-0 sm:mt-0 sm:rounded-3xl sm:shadow-[0_20px_50px_-24px_rgba(0,66,142,0.35)]">
        <img src={campusPhoto} alt="" className="absolute inset-0 h-full w-full object-cover object-[60%_40%]" />
        {/* 사진 위 흰색 덮개: 휴대폰은 아래쪽, 큰 화면은 왼쪽을 밝게 */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-white/85 to-white sm:bg-gradient-to-r sm:from-white sm:via-white/90 sm:to-white/0" />
        <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" aria-hidden="true" />

        <div className="relative px-6 pt-36 pb-9 sm:max-w-[620px] sm:px-12 sm:py-16 lg:py-20">
          <span className="chip bg-blue-800 text-white">{t("한국방송통신대학교 원격 학습 시스템")}</span>
          <h1 className="mt-5">
            <img
              src={slogan}
              alt={t("원격으로 내 인생을 바꾼 대학")}
              className="h-auto w-[270px] max-w-full sm:w-[380px]"
            />
          </h1>
          {/* 슬로건 이미지는 한국어라 다른 언어에서는 뜻을 함께 표시 */}
          {lang !== 'ko' && <p className="mt-2 text-sm font-semibold text-blue-900">{t("원격으로 내 인생을 바꾼 대학")}</p>}
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600 sm:text-base">
            {t("강의 시청, 과제 제출, 퀴즈 응시, 성적 확인까지 한 곳에서.")}
          </p>

          {user ? (
            <div className="mt-7">
              <p className="text-sm text-slate-500">
                <b className="text-base text-slate-900">{t("{name}님, 환영합니다", { name: profile?.name ?? '' })}</b>
                {role && <span className="ml-1.5 chip bg-blue-50 text-blue-700">{ROLE_LABEL[role]}</span>}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {SHORTCUTS[role]?.[role === 'student' ? 1 : 0] && (
                  <Link to={SHORTCUTS[role][role === 'student' ? 1 : 0].to} className="btn-primary px-5">
                    {t(SHORTCUTS[role][role === 'student' ? 1 : 0].title)} →
                  </Link>
                )}
                {courses.length > 0 && (
                  <button type="button" className="btn-secondary" onClick={() => previewCourse(courseId)}>
                    <PlayIcon className="h-4 w-4" /> {t("강의 맛보기")}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-7 flex flex-wrap gap-2">
              <Link to="/signup" className="btn-primary px-6">{t("회원가입")}</Link>
              <Link to="/login" className="btn-secondary px-6">{t("로그인")}</Link>
              {courses.length > 0 && (
                <button type="button" className="btn-ghost" onClick={() => previewCourse(courseId)}>
                  <PlayIcon className="h-4 w-4" /> {t("강의 맛보기")}
                </button>
              )}
            </div>
          )}

          {courses.length > 0 && (
            <dl className="mt-8 flex gap-6 text-sm">
              <div>
                <dt className="text-slate-500">{t("개설 강좌")}</dt>
                <dd className="text-2xl font-bold text-blue-800">{courses.length}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t("등록 강의")}</dt>
                <dd className="text-2xl font-bold text-blue-800">{lectureTotal}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {/* ── 로그인 사용자: 바로가기 ── */}
      {user && profile && (SHORTCUTS[role] ?? []).length > 0 && (
        <section>
          <h2 className="section-title mb-4">{t("바로가기")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SHORTCUTS[role].map((s) => (
              <Link key={s.to + s.title} to={s.to} className="card group flex items-center gap-4 !p-4 transition hover:-translate-y-0.5 hover:border-blue-200 sm:!p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={s.icon} /></svg>
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-slate-900">{t(s.title)}</span>
                  <span className="mt-0.5 line-clamp-1 text-xs text-slate-500 sm:text-sm">{t(s.desc)}</span>
                </span>
              </Link>
            ))}
            <Link to={`/manual?role=${role}`} className="card group flex items-center gap-4 border-dashed !p-4 transition hover:border-blue-200 sm:!p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-xl">📖</span>
              <span className="min-w-0">
                <span className="block font-bold text-slate-900">{t("사용 매뉴얼")}</span>
                <span className="mt-0.5 line-clamp-1 text-xs text-slate-500 sm:text-sm">{t("{role} 기능 사용법과 자주 묻는 질문을 봅니다.", { role: ROLE_LABEL[role] })}</span>
              </span>
            </Link>
          </div>
        </section>
      )}
      {user && !loading && !profile && (
        <div className="card">
          <p className="font-semibold">{t("프로필 정보를 불러오지 못했습니다.")}</p>
          <p className="mt-2 text-sm text-slate-500">{t("데이터베이스 설정(supabase/schema.sql)이 아직 적용되지 않았을 수 있습니다.")}</p>
        </div>
      )}

      {/* ── 강의 맛보기 ── */}
      <section ref={previewRef} className="scroll-mt-20">
        <div className="mb-4 flex flex-col gap-1 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="section-title">{t("강의 맛보기")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("등록된 강의를 미리 시청해 보세요.")}</p>
          </div>
        </div>

        {/* 강좌 고르기 (가로로 넘김) */}
        {courses.length > 1 && (
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => { setCourseId(c.id); setLectureId(null) }}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition ${
                  c.id === courseId ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        )}

        {catalog === null ? (
          <div className="card animate-pulse">
            <div className="aspect-video rounded-2xl bg-slate-100" />
          </div>
        ) : course ? (
          <LecturePreview course={course} lectureId={lectureId} onSelect={setLectureId} />
        ) : (
          <div className="card py-12 text-center">
            <p className="font-semibold text-slate-700">{t("아직 공개된 강의가 없습니다.")}</p>
            <p className="mt-1 text-sm text-slate-500">{t("강좌가 공개되면 이곳에서 미리 볼 수 있습니다.")}</p>
          </div>
        )}
        {catalog?.rpcMissing && role === 'admin' && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            {t("관리자 안내: Supabase SQL Editor 에서 {file} 을 실행해야 로그인하지 않은 방문자에게도 강의 목록이 보입니다.", { file: 'supabase/public_catalog.sql' })}
          </p>
        )}
      </section>

      {/* ── 개설 강좌 ── */}
      {courses.length > 0 && (
        <section>
          <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
            <div>
              <h2 className="section-title">{t("개설 강좌")}</h2>
              <p className="mt-1 text-sm text-slate-500">{t("LMS에 등록된 강좌와 강의를 확인하세요.")}</p>
            </div>
            {user && <Link to="/courses" className="shrink-0 text-sm font-semibold text-blue-700 hover:underline">{t("전체 보기")} →</Link>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => {
              const first = c.lectures[0]
              return (
                <article key={c.id} className="card flex flex-col overflow-hidden !p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <button
                    type="button"
                    className="group relative block text-left"
                    onClick={() => previewCourse(c.id, first?.id)}
                    disabled={!first}
                    aria-label={t("{title} 맛보기", { title: c.title })}
                  >
                    <Thumb url={first?.youtube_url} size="hq" className="aspect-video">
                      {first ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/10 transition group-hover:bg-slate-950/30">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-blue-700 shadow-lg transition group-hover:scale-110">
                            <PlayIcon className="ml-0.5 h-5 w-5" />
                          </span>
                        </span>
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-sm text-white/80">{t("강의 준비 중")}</span>
                      )}
                    </Thumb>
                    <span className="chip absolute top-3 left-3 bg-white/95 text-blue-800 shadow-sm">{t("강의 {n}개", { n: c.lectures.length })}</span>
                  </button>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="line-clamp-2 text-base font-bold text-slate-900">{c.title}</h3>
                    {c.instructor_name && <p className="mt-1 text-sm text-slate-500">{t("{name} 교수", { name: c.instructor_name })}</p>}
                    <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">{c.description || t("설명 없음")}</p>
                    <div className="mt-4 flex gap-2">
                      {first && (
                        <button type="button" className="btn-secondary flex-1" onClick={() => previewCourse(c.id, first.id)}>
                          <PlayIcon className="h-4 w-4" /> {t("맛보기")}
                        </button>
                      )}
                      <Link to={`/courses/${c.id}`} className="btn-primary flex-1">{t("강좌 보기")}</Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
          {!user && (
            <p className="mt-5 text-center text-sm text-slate-500">
              {t("수강신청은 로그인 후 할 수 있습니다.")}{' '}
              <Link to="/signup" className="font-semibold text-blue-700 hover:underline">{t("회원가입")} →</Link>
            </p>
          )}
        </section>
      )}

      {!user && (
        <p className="text-center text-sm text-slate-500">
          {t("처음이신가요?")} <Link to="/manual" className="font-semibold text-blue-700 hover:underline">{t("사용 매뉴얼 보기 →")}</Link>
        </p>
      )}
    </div>
  )
}
