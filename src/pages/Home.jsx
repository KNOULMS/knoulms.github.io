import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ROLE_LABEL } from '../lib/supabase'
import { t } from '../i18n'

const SHORTCUTS = {
  student: [
    { to: '/courses', title: '강좌 목록', desc: '개설된 강좌를 보고 수강신청합니다.' },
    { to: '/my', title: '내 강의실', desc: '수강 중인 강좌의 강의·과제·퀴즈로 이동합니다.' },
    { to: '/grades', title: '내 성적', desc: '과제·퀴즈 점수와 진도율을 확인합니다.' },
  ],
  instructor: [
    { to: '/teach', title: '내 강좌 관리', desc: '강좌를 만들고 강의·과제·퀴즈·공지를 운영합니다.' },
    { to: '/courses', title: '강좌 목록', desc: '공개된 전체 강좌를 봅니다.' },
  ],
  admin: [
    { to: '/admin/users', title: '사용자 관리', desc: '회원 목록을 보고 역할을 변경합니다.' },
    { to: '/admin/courses', title: '강좌 관리', desc: '신규 강좌를 승인하거나 삭제합니다.' },
  ],
}

export default function Home() {
  const { user, profile, role, loading } = useAuth()

  if (loading) return <p className="text-slate-500">{t("불러오는 중…")}</p>

  if (!user) {
    return (
      <section className="mx-auto mt-4 max-w-2xl rounded-2xl bg-white/70 px-6 py-10 text-center shadow-sm backdrop-blur-sm sm:mt-12 sm:py-16">
        <h1 className="text-3xl font-bold text-slate-900 sm:text-4xl">{t("언제 어디서나 배우는")}<br className="sm:hidden" /> {t("원격 학습")}</h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-600">
          {t("강의 시청, 과제 제출, 퀴즈 응시, 성적 확인까지 한 곳에서.")}
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/signup" className="btn-primary">{t("회원가입")}</Link>
          <Link to="/login" className="btn-secondary">{t("로그인")}</Link>
        </div>
        <p className="mt-6 text-sm text-slate-500">
          {t("처음이신가요?")} <Link to="/manual" className="font-medium text-blue-700 hover:underline">{t("사용 매뉴얼 보기 →")}</Link>
        </p>
      </section>
    )
  }

  if (!profile) {
    return (
      <div className="card">
        <p className="font-semibold">{t("프로필 정보를 불러오지 못했습니다.")}</p>
        <p className="mt-2 text-sm text-slate-500">
          {t("데이터베이스 설정(supabase/schema.sql)이 아직 적용되지 않았을 수 있습니다.")}
        </p>
      </div>
    )
  }

  return (
    <div>
      <h1 className="page-title">
        {t("{name}님, 환영합니다", { name: profile.name })} <span className="text-base font-normal text-slate-400">({ROLE_LABEL[role]})</span>
      </h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(SHORTCUTS[role] ?? []).map((s) => (
          <Link key={s.to} to={s.to} className="card transition hover:border-blue-300 hover:shadow-md">
            <h2 className="font-semibold text-slate-900">{t(s.title)}</h2>
            <p className="mt-1 text-sm text-slate-500">{t(s.desc)}</p>
          </Link>
        ))}
        <Link to={`/manual?role=${role}`} className="card border-dashed transition hover:border-blue-300 hover:shadow-md">
          <h2 className="font-semibold text-slate-900">{t("📖 사용 매뉴얼")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("{role} 기능 사용법과 자주 묻는 질문을 봅니다.", { role: ROLE_LABEL[role] })}</p>
        </Link>
      </div>
    </div>
  )
}
