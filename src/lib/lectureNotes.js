import { getYoutubeId } from './youtube'

// 챗봇용 문서: '## 소주제 (분:초~분:초)' 제목마다 한 구간. (시:분:초도 가능)
const HEAD = /^##\s+(?:\d+[.)]\s*)?(.+?)\s*[([]\s*((?:\d+:)?\d{1,3}:\d{2})\s*[~\-–]\s*((?:\d+:)?\d{1,3}:\d{2})\s*[)\]]\s*$/

export const toSec = (v) => v.split(':').reduce((a, x) => a * 60 + Number(x), 0)

/** 구간 목록 [{ title, start, end, body }]. 시간이 없는 제목은 start 가 null */
export function parseNotes(text) {
  const out = []
  for (const line of (text ?? '').split(/\r?\n/)) {
    const m = line.match(HEAD)
    if (m) out.push({ title: m[1], start: m[2], end: m[3], body: '' })
    else if (/^##\s+/.test(line)) out.push({ title: line.replace(/^##\s+/, '').trim(), start: null, end: null, body: '' })
    else if (out.length) out[out.length - 1].body += line + '\n'
  }
  return out.map((s) => ({ ...s, body: s.body.trim() }))
}

/** 시간이 없거나, 끝이 시작보다 빠르거나, 앞 구간보다 되돌아간 구간의 번호(1부터) */
export function badSections(sections) {
  let prev = -1
  return sections.flatMap((s, i) => {
    if (!s.start) return [i + 1]
    const a = toSec(s.start)
    const bad = toSec(s.end) <= a || a < prev
    prev = a
    return bad ? [i + 1] : []
  })
}

/** 강의 하나의 md. 구간만 잘라 읽어도 강좌·주차·시간을 알 수 있도록 제목과 첫 줄에 되풀이해서 적음 */
export function lectureMd(courseTitle, lecture, notes) {
  const id = getYoutubeId(lecture.youtube_url)
  const parts = [`# ${lecture.week}주차. ${lecture.title}`]
  parseNotes(notes).forEach((s, i) => {
    const time = s.start ? ` (${s.start}~${s.end})` : ''
    const link = s.start && id ? ` · 영상: https://www.youtube.com/watch?v=${id}&t=${toSec(s.start)}s` : ''
    parts.push(`## ${lecture.week}주차 ${i + 1}. ${s.title}${time}`)
    parts.push(`위치: ${courseTitle} ${lecture.week}주차 「${lecture.title}」${s.start ? ` ${s.start}~${s.end}` : ''}${link}`)
    if (s.body) parts.push(s.body)
  })
  return parts.join('\n\n') + '\n'
}

export function downloadMd(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
