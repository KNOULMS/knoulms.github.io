// 강좌별 학습 AI: 수강생의 질문을 Flowise 로 전달. 그 강좌에서 공개한 강의 문서만 검색하게 함
//  요청: { action: 'info', course_id }  → { ready }
//        { action: 'ask', course_id, question, session, lecture_id?, position? } → { text, refs }
//  필요한 비밀값: FLOWISE_COURSE_FLOW(챗플로우 ID), FLOWISE_COURSE_KEY(API 키), AXCMS_USER, AXCMS_PASSWORD
//  선택: FLOWISE_URL, AXCMS_URL, AXCMS_WORKSPACE, COURSE_CHAT_LIMIT(1인 하루 질문 수, 기본 50)
//  설치 방법: docs/course-chat-setup.md
import { createClient } from 'npm:@supabase/supabase-js@2'

const env = (k: string, d = '') => (Deno.env.get(k) || d).trim()
const FLOW_URL = env('FLOWISE_URL', 'https://flow.edutrack.kr').replace(/\/+$/, '')
const FLOW_ID = env('FLOWISE_COURSE_FLOW')
const FLOW_KEY = env('FLOWISE_COURSE_KEY')
const AX_URL = env('AXCMS_URL', 'https://axcms.edutrack.kr').replace(/\/+$/, '')
const AX_WS = env('AXCMS_WORKSPACE', '8dfb99f5-4483-488d-9f62-4d9c9c3b94d9')
const AX_USER = env('AXCMS_USER')
const AX_PASSWORD = env('AXCMS_PASSWORD')
const LIMIT = Number(env('COURSE_CHAT_LIMIT', '50')) || 50
const MAX_LEN = 500
const DOCS_MS = 60_000 // AxCMS 문서 목록을 기억하는 시간

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (keys) {
    try {
      const k = JSON.parse(keys).default
      if (k) return k
    } catch { /* 예전 방식 키 사용 */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } })

// ---------- 강의 문서 ----------
type Section = { title: string; start: number; end: number; label: string; body: string }
type Lecture = { id: number; week: number; title: string; sections: Section[] }

const HEAD = /^##\s+(?:\d+[.)]\s*)?(.+?)\s*[([]\s*((?:\d+:)?\d{1,3}:\d{2})\s*[~\-–]\s*((?:\d+:)?\d{1,3}:\d{2})\s*[)\]]\s*$/
const toSec = (v: string) => v.split(':').reduce((a, x) => a * 60 + Number(x), 0)
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function sectionsOf(notes: string): Section[] {
  const out: Section[] = []
  for (const line of notes.split(/\r?\n/)) {
    const m = line.match(HEAD)
    if (m) out.push({ title: m[1], start: toSec(m[2]), end: toSec(m[3]), label: `${m[2]}~${m[3]}`, body: '' })
    else if (out.length && !/^##\s+/.test(line)) out[out.length - 1].body += line + '\n'
  }
  return out
}

// 공개했고 학습 기간이 시작된 강의만
async function lecturesOf(courseId: number): Promise<Lecture[]> {
  const { data, error } = await db.from('lectures').select('id, week, title, available_from').eq('course_id', courseId).order('week')
  if (error) throw error
  const open = (data ?? []).filter((l) => !l.available_from || new Date(l.available_from) <= new Date())
  if (!open.length) return []
  const s = await db.from('lecture_summaries').select('lecture_id, notes').eq('status', 'published').in('lecture_id', open.map((l) => l.id))
  if (s.error) throw s.error
  const notes = new Map((s.data ?? []).filter((r) => r.notes.trim()).map((r) => [r.lecture_id, r.notes as string]))
  return open.filter((l) => notes.has(l.id)).map((l) => ({ id: l.id, week: l.week, title: l.title, sections: sectionsOf(notes.get(l.id)!) }))
}

// 질문에 나온 시각("1분", "2분 30초", "2:30", "지금 이 부분")의 강의 내용을 직접 찾음. 문서 검색은 시각을 잘 못 찾기 때문
function atTime(question: string, lectures: Lecture[], currentId: number, position: number): string {
  const week = Number(question.match(/(\d{1,2})\s*주차/)?.[1] ?? 0)
  const targets = week ? lectures.filter((l) => l.week === week) : lectures.filter((l) => l.id === currentId)
  const c = question.match(/(?:(\d{1,2}):)?(\d{1,3}):(\d{2})/)
  const h = question.match(/(\d{1,2})\s*시간/)
  const m = question.match(/(\d{1,3})\s*분(?!의)/)
  const s = question.match(/(\d{1,2})\s*초/)
  let sec = -1
  if (c) sec = Number(c[1] ?? 0) * 3600 + Number(c[2]) * 60 + Number(c[3])
  else if (m || s) sec = Number(h?.[1] ?? 0) * 3600 + Number(m?.[1] ?? 0) * 60 + Number(s?.[1] ?? 0)
  else if (!week && position >= 0 && /지금|방금|현재|이\s*(부분|장면|내용)|여기/.test(question)) sec = position
  if (sec < 0) return ''
  return targets.flatMap((l) => {
    const x = l.sections.filter((v) => v.start <= sec).pop()
    return x && sec <= Math.max(x.end, x.start + 60) ? [`${l.week}주차 「${l.title}」 ${x.label} ${x.title}\n${x.body.trim()}`] : []
  }).join('\n\n')
}

// 답변에 나온 시각을 그 장면으로 가는 버튼으로
function refsOf(text: string, lectures: Lecture[]) {
  const times = new Set([...text.matchAll(/(?:\d+:)?\d{1,3}:\d{2}/g)].map((m) => toSec(m[0])))
  for (const m of text.matchAll(/(?:(\d{1,2})\s*시간\s*)?(\d{1,3})\s*분(?:\s*(\d{1,2})\s*초)?/g)) times.add(Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0))
  const weeks = new Set([...text.matchAll(/(\d{1,2})\s*주차/g)].map((m) => Number(m[1])))
  return lectures
    .filter((l) => weeks.has(l.week) || (!weeks.size && lectures.length === 1))
    .flatMap((l) => l.sections.filter((s) => times.has(s.start)).map((s) => ({ lecture_id: l.id, week: l.week, title: s.title, sec: s.start })))
    .slice(0, 4)
}

// ---------- AxCMS: 강의 번호 → 검색할 문서 번호 ----------
type AxDoc = { id: string; name: string; status: string; reg_date: string }
let cache: { at: number; docs: AxDoc[] } | null = null
async function axDocs(): Promise<AxDoc[]> {
  if (cache && Date.now() - cache.at < DOCS_MS) return cache.docs
  const login = await fetch(`${AX_URL}/api/v1/auth/login`, {
    method: 'POST', body: new URLSearchParams({ username: AX_USER, password: AX_PASSWORD }), signal: AbortSignal.timeout(20_000),
  })
  if (!login.ok) throw new Error(`axcms login ${login.status}`)
  const { access_token } = await login.json()
  const res = await fetch(`${AX_URL}/api/v1/workspaces/${AX_WS}/documents?source_type=file`, {
    headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`axcms documents ${res.status}`)
  const docs = ((await res.json()) as AxDoc[])
    .filter((d) => /^lms-\d+_/.test(d.name) && d.status === 'completed')
    .map(({ id, name, status, reg_date }) => ({ id, name, status, reg_date }))
  cache = { at: Date.now(), docs }
  return docs
}

const hash = async (v: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  try {
    const { data: auth } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''))
    const user = auth?.user
    if (!user) return json({ error: 'login' }, 401)

    const body = await req.json().catch(() => ({}))
    const courseId = Number(body.course_id)
    if (!Number.isSafeInteger(courseId)) return json({ error: 'bad_request' }, 400)

    // 수강생, 담당 교수자, 관리자만
    const { data: course, error } = await db.from('courses').select('id, title, instructor_id').eq('id', courseId).maybeSingle()
    if (error) throw error
    if (!course) return json({ error: 'not_found' }, 404)
    if (course.instructor_id !== user.id) {
      const e = await db.from('enrollments').select('id').eq('course_id', courseId).eq('student_id', user.id).maybeSingle()
      if (e.error) throw e.error
      if (!e.data) {
        const p = await db.from('profiles').select('role').eq('id', user.id).maybeSingle()
        if (p.data?.role !== 'admin') return json({ error: 'forbidden' }, 403)
      }
    }

    const on = !!(FLOW_ID && FLOW_KEY && AX_USER && AX_PASSWORD)
    const lectures = on ? await lecturesOf(courseId) : []
    if (body.action === 'info') return json({ ready: lectures.length > 0 })
    if (body.action !== 'ask') return json({ error: 'bad_request' }, 400)
    if (!lectures.length) return json({ error: 'not_ready' }, 409)

    const question = String(body.question ?? '').trim().slice(0, MAX_LEN)
    const session = String(body.session ?? '')
    if (!question || !/^[\w-]{8,64}$/.test(session)) return json({ error: 'bad_request' }, 400)

    const hit = await db.rpc('course_chat_hit', { p_user: user.id, p_limit: LIMIT })
    if (hit.error) throw hit.error
    if (!hit.data) return json({ error: 'limit' }, 429)

    const docs = await axDocs()
    const ids = lectures.flatMap((l) => docs.filter((d) => d.name.startsWith(`lms-${l.id}_`)).map((d) => d.id))
    if (!ids.length) return json({ error: 'not_ready' }, 409)
    // 이 Flowise 서버는 { where: … } 형식만 검색에 적용함. 다른 형식은 오류 없이 무시되어 전체 문서가 검색됨
    // And 처럼 operands 로 묶는 조건은 서버 오류가 나므로 ContainsAny 사용. document_id 는 UUID 형식이어야 함
    const filter = { where: { operator: 'ContainsAny', path: ['document_id'], valueTextArray: ids } }

    const now = lectures.find((l) => l.id === Number(body.lecture_id))
    const position = Number.isFinite(body.position) ? Number(body.position) : -1
    const exact = atTime(question, lectures, now?.id ?? 0, position)
    const parts = [
      `[강좌] ${course.title}`,
      `[자료가 있는 강의] ${lectures.map((l) => `${l.week}주차 「${l.title}」`).join(', ')}`,
      now ? `[지금 보는 강의] ${now.week}주차 「${now.title}」${position >= 0 ? `, 재생 위치 ${clock(position)}` : ''}` : '',
      exact ? `[질문한 시각의 강의 내용]\n${exact}` : '',
      `[학생 질문]\n${question}`,
    ]

    const res = await fetch(`${FLOW_URL}/api/v1/prediction/${FLOW_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${FLOW_KEY}` },
      body: JSON.stringify({
        question: parts.filter(Boolean).join('\n\n'),
        chatId: await hash(`${user.id}/${courseId}/${session}`), // 다른 사람의 대화를 이어 볼 수 없도록 서버가 정함
        overrideConfig: { weaviateFilter: JSON.stringify(filter) },
      }),
      signal: AbortSignal.timeout(100_000),
    })
    if (!res.ok) {
      console.error('flowise', res.status, (await res.text()).slice(0, 500))
      return json({ error: res.status === 429 ? 'busy' : 'ai' }, 502)
    }
    const data = await res.json()

    // 검색 제한이 풀려 다른 자료가 섞였으면 답을 보내지 않음
    //  근거 문서는 sourceDocuments 와 usedTools 양쪽에 올 수 있음. 검색 결과는 있는데 근거 문서를 알 수 없으면 확인할 수 없으므로 막음
    type Source = { metadata?: { document_id?: string } }
    type Tool = { toolOutput?: unknown; sourceDocuments?: Source[] }
    const tools: Tool[] = (data.usedTools ?? []).filter(Boolean)
    const sources: Source[] = [data.sourceDocuments ?? [], tools.map((t) => t.sourceDocuments ?? [])].flat(3).filter(Boolean)
    const used = sources.map((d) => d.metadata?.document_id ?? '')
    const hidden = !used.length && tools.some((t) => String(t.toolOutput ?? '').trim())
    if (hidden || used.some((id) => !ids.includes(id))) {
      console.error('filter', courseId, hidden ? 'no source documents' : JSON.stringify([...new Set(used)]))
      return json({ error: 'filter' }, 502)
    }
    const text = String(data.text ?? '').trim()
    if (!text) return json({ error: 'ai' }, 502)
    console.log('ask', courseId, 'sources', used.length, 'exact', !!exact)
    return json({ text, refs: refsOf(text, lectures) })
  } catch (e) {
    console.error(e)
    return json({ error: 'server' }, 500)
  }
})
