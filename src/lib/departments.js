import { t } from '../i18n'

// 한국방송통신대학교 대표 학과 (탭 순서대로)
// code 는 DB courses.department 에 저장되는 값
export const DEPARTMENTS = [
  { code: 'korean', name: '국어국문학과', college: '인문과학대학' },
  { code: 'english', name: '영어영문학과', college: '인문과학대학' },
  { code: 'law', name: '법학과', college: '사회과학대학' },
  { code: 'business', name: '경영학과', college: '사회과학대학' },
  { code: 'welfare', name: '사회복지학과', college: '사회과학대학' },
  { code: 'computer', name: '컴퓨터과학과', college: '자연과학대학' },
  { code: 'nursing', name: '간호학과', college: '자연과학대학' },
  { code: 'childhood', name: '유아교육과', college: '교육과학대학' },
  { code: 'physicalai', name: '피지컬AI학과', college: '' },
]

export const OTHER_DEPT = { code: 'other', name: '기타 학과', college: '' }

export function deptOf(code) {
  return DEPARTMENTS.find((d) => d.code === code) ?? OTHER_DEPT
}

export function deptName(code) {
  return t(deptOf(code).name)
}

// 강좌 목록 → 학과별 교수자 묶음
// [{ dept, professors: [{ id, name, courses: [...] }] }]
// 교수자 순서: 그 학과에 강좌를 먼저 연 교수부터
export function groupByDepartment(courses) {
  const map = new Map()
  for (const c of courses) {
    const code = DEPARTMENTS.some((d) => d.code === c.department) ? c.department : 'other'
    if (!map.has(code)) map.set(code, new Map())
    const profs = map.get(code)
    const pid = c.instructor_id ?? c.instructor_name ?? '-'
    if (!profs.has(pid)) profs.set(pid, { id: pid, name: c.instructor_name ?? '', avatar: c.instructor_avatar ?? null, courses: [] })
    profs.get(pid).courses.push(c)
  }
  const first = (p) => Math.min(...p.courses.map((c) => new Date(c.created_at).getTime()))
  const groups = [...DEPARTMENTS, OTHER_DEPT].map((dept) => ({
    dept,
    professors: [...(map.get(dept.code)?.values() ?? [])]
      .map((p) => ({ ...p, courses: [...p.courses].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)) }))
      .sort((a, b) => first(a) - first(b)),
  }))
  // 기타 학과는 강좌가 있을 때만 탭으로 보여 줌
  return groups.filter((g) => g.dept.code !== 'other' || g.professors.length)
}
