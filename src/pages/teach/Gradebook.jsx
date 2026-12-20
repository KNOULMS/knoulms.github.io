import { useEffect, useState } from 'react'
import { Empty, ErrorBox, Loading } from '../../components/ui'
import { downloadCsv, fmt, loadCourseRecords } from '../../lib/learning'
import { t } from '../../i18n'

// 교수자: 수강생별 출석·과제·퀴즈 점수와 최종 성적 (성적 비율은 [강좌 정보]에서 설정)
export default function Gradebook({ courseId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    loadCourseRecords(courseId).then((r) => {
      setError(r.error)
      setData(r)
    })
  }, [courseId])

  if (!data) return <Loading />
  const { students, assignments, quizzes, lectures, course } = data
  if (students.length === 0) return <Empty>{t("아직 수강생이 없습니다.")}</Empty>
  const w = students[0].grade.weights

  const exportCsv = () =>
    downloadCsv(`${t('성적')}-${course?.title ?? courseId}.csv`, [
      [
        t('학생'), t('이메일'), t('진도율'),
        ...assignments.map((a) => `${t('과제')}: ${a.title} (/${a.max_score})`),
        ...quizzes.map((q) => `${t('퀴즈')}: ${q.title} (/${q.max})`),
        `${t('출석 점수')} (${w.attendance}%)`, `${t('과제 점수')} (${w.assignment}%)`, `${t('퀴즈 점수')} (${w.quiz}%)`,
        t('최종 점수'), t('등급'),
      ],
      ...students.map((s) => [
        s.name, s.email, lectures.length ? Math.round((s.completed / lectures.length) * 100) + '%' : '-',
        ...s.assignments.map((a) => (a.sub ? a.score ?? t('채점 전') : '')),
        ...s.quizzes.map((q) => q.score ?? ''),
        fmt(s.grade.parts.attendance), fmt(s.grade.parts.assignment), fmt(s.grade.parts.quiz),
        fmt(s.grade.total), s.grade.letter,
      ]),
    ])

  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm text-slate-500">
          {t("수강생 {students}명 · 과제 {assignments}개 · 퀴즈 {quizzes}개 · 강의 {lectures}개", { students: students.length, assignments: assignments.length, quizzes: quizzes.length, lectures: lectures.length })}
          <br />
          {t("성적 비율: 출석 {a}% · 과제 {b}% · 퀴즈 {c}% ([강좌 정보] 탭에서 변경)", { a: w.attendance, b: w.assignment, c: w.quiz })}
        </p>
        <button type="button" className="btn-secondary" onClick={exportCsv}>⬇ {t("엑셀(CSV)로 내려받기")}</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="sticky left-0 bg-slate-50 px-4 py-2">{t("학생")}</th>
              <th className="px-3 py-2">{t("진도율")}</th>
              {assignments.map((a) => <th key={`a${a.id}`} className="px-3 py-2 whitespace-nowrap">📝 {a.title}<br /><span className="font-normal">/{a.max_score}</span></th>)}
              {quizzes.map((q) => <th key={`q${q.id}`} className="px-3 py-2 whitespace-nowrap">✅ {q.title}<br /><span className="font-normal">/{q.max}</span></th>)}
              <th className="px-3 py-2 whitespace-nowrap">{t("출석")}<br /><span className="font-normal">{w.attendance}%</span></th>
              <th className="px-3 py-2 whitespace-nowrap">{t("과제")}<br /><span className="font-normal">{w.assignment}%</span></th>
              <th className="px-3 py-2 whitespace-nowrap">{t("퀴즈")}<br /><span className="font-normal">{w.quiz}%</span></th>
              <th className="px-3 py-2">{t("최종")}</th>
              <th className="px-3 py-2">{t("등급")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((s) => (
              <tr key={s.id}>
                <td className="sticky left-0 bg-white px-4 py-2 font-medium whitespace-nowrap">{s.name}</td>
                <td className="px-3 py-2">{lectures.length ? Math.round((s.completed / lectures.length) * 100) : 0}%</td>
                {s.assignments.map((a) => (
                  <td key={`a${a.id}`} className="px-3 py-2">{!a.sub ? <span className="text-slate-300">-</span> : a.score ?? <span className="text-amber-600">{t("채점 전")}</span>}</td>
                ))}
                {s.quizzes.map((q) => (
                  <td key={`q${q.id}`} className="px-3 py-2">{q.att ? q.score : <span className="text-slate-300">-</span>}</td>
                ))}
                <td className="px-3 py-2">{fmt(s.grade.parts.attendance)}</td>
                <td className="px-3 py-2">{fmt(s.grade.parts.assignment)}</td>
                <td className="px-3 py-2">{fmt(s.grade.parts.quiz)}</td>
                <td className="px-3 py-2 font-semibold">{fmt(s.grade.total)}</td>
                <td className="px-3 py-2 font-bold text-blue-800">{s.grade.letter}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">
        {t("\"-\" 는 미제출·미응시(0점)입니다. 퀴즈는 가장 높은 점수, 출석은 출석 1·지각 0.5로 계산합니다. 마감 전이거나 채점 전인 항목은 빼고, 항목이 없는 부분은 나머지 비율로 환산합니다.")}
      </p>
      <p className="text-xs text-slate-400">{t("등급: A+ 95 · A 90 · B+ 85 · B 80 · C+ 75 · C 70 · D+ 65 · D 60 · F 60 미만")}</p>
    </div>
  )
}
