// AI 강의 정리: YouTube 공개 영상을 Gemini 로 읽어 학생용 정리와 챗봇용 상세 문서 초안을 만들고 lecture_summaries 에 저장
//  요청: { action: 'start' | 'check' | 'watch', lecture_id }  (로그인한 담당 교수자·관리자만)
//   start = 새로 만들기, check = 끝났는지 한 번 확인, watch = 끝날 때까지 뒤에서 확인(함수가 스스로 호출)
//  필요한 비밀값: GEMINI_API_KEY   (선택: GEMINI_MODEL)
//  설치 방법: docs/lecture-summary-setup.md
import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash'
const GEMINI_KEY = Deno.env.get('GEMINI_API_KEY') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!

const POLL_MS = 10_000
const ROUND_MS = 100_000 // 무료 요금제의 함수 실행 한도(150초)보다 짧게 끊어서 이어 감
const MAX_ROUNDS = 20 // 약 30분
const STALE_MS = 40 * 60_000 // 이보다 오래된 '작성 중'은 멈춘 것으로 봄

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
const db = createClient(SUPABASE_URL, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } })

const youtubeId = (url: string) =>
  url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1]

const DIVIDER = '===챗봇용 문서==='
const SYSTEM = `너는 대학 강의를 복습용으로 정리하는 조교다.
- 반드시 영상에서 실제로 말하거나 화면에 보여 준 내용만 쓴다. 영상에 없는 지식, 예시, 수치를 덧붙이지 않는다.
- 잘 들리지 않거나 확실하지 않은 부분은 지어내지 말고 "(확인 필요)"라고 표시한다.
- 한국어로 쓴다. 전문 용어는 처음 나올 때 원어를 괄호로 함께 쓴다.
- 인사말이나 맺음말 없이 아래 두 부분을 순서대로, 사이에 "${DIVIDER}" 한 줄을 넣어 마크다운으로만 출력한다.

[첫째 부분: 학생용 정리]

## 핵심 요약
(강의 전체를 3~5문장으로)

## 주요 개념
- **용어**: 강의에서 설명한 뜻

## 시간대별 내용
- **[분:초] 소주제**: 그 부분의 내용 1~2문장

## 복습 포인트
- 강의에서 강조한 내용 3~5개

${DIVIDER}

[둘째 부분: 챗봇이 질문에 답할 때 찾아볼 상세 문서]
## 소주제 (시작 분:초~끝 분:초)
그 구간에서 설명한 내용을 자세히 쓴다.

둘째 부분의 규칙:
- 영상 처음부터 끝까지 빠짐없이, 내용이 바뀌는 지점마다 구간을 나눈다. 구간 하나는 1~4분 정도로 하고, 시간은 겹치지 않게 순서대로 쓴다.
- 제목은 반드시 "## 소주제 (02:30~05:10)" 형식으로 쓴다. 1시간이 넘으면 (1:02:30~1:05:10)처럼 쓴다. 시간은 영상의 실제 재생 시각이어야 한다.
- 소주제는 학생이 질문할 만한 낱말이 들어가게 구체적으로 쓴다.
- 정의, 이유, 순서, 예시, 화면에 나온 수치·표·코드까지 3~8문장이나 목록으로 자세히 쓴다.
- 구간마다 따로 읽히므로 "앞에서 말한 것", "이것"처럼 다른 구간을 가리키는 말 대신 이름을 직접 쓴다.`

const gemini = (path: string, init: RequestInit = {}) =>
  fetch(API + path, {
    ...init,
    headers: { 'x-goog-api-key': GEMINI_KEY, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
    signal: AbortSignal.timeout(60_000),
  })

// 끝난 작업이면 결과를 저장. 아직이면 false
async function collect(lectureId: number): Promise<boolean> {
  const { data: row, error } = await db.from('lecture_summaries').select('status, interaction_id, started_at').eq('lecture_id', lectureId).maybeSingle()
  if (error) throw error
  if (!row || row.status !== 'processing') return true

  // 그사이 다시 만들기를 눌렀으면 예전 결과로 덮어쓰지 않도록 작업 번호까지 확인
  const save = async (values: Record<string, unknown>) => {
    let q = db.from('lecture_summaries').update(values).eq('lecture_id', lectureId).eq('status', 'processing')
    q = row.interaction_id ? q.eq('interaction_id', row.interaction_id) : q.is('interaction_id', null)
    const { error } = await q
    if (error) throw error
    return true
  }
  const stale = Date.now() - new Date(row.started_at).getTime() > STALE_MS
  if (!row.interaction_id) return stale ? save({ status: 'failed', error: 'timeout' }) : false

  const res = await gemini('/' + encodeURIComponent(row.interaction_id))
  if (!res.ok) {
    console.error('poll', res.status, (await res.text()).slice(0, 500))
    return stale || res.status === 404 ? save({ status: 'failed', error: 'timeout' }) : false
  }
  const data = await res.json()
  if (data.status === 'in_progress') return stale ? save({ status: 'failed', error: 'timeout' }) : false

  const text = (data.steps ?? [])
    .filter((s: any) => s.type === 'model_output')
    .flatMap((s: any) => s.content ?? [])
    .filter((c: any) => c.type === 'text')
    .map((c: any) => c.text)
    .join('')
    .trim()
  console.log('usage', lectureId, data.model, JSON.stringify(data.usage ?? {}))
  if (data.status === 'completed' && text) {
    const at = text.indexOf(DIVIDER)
    const content = (at < 0 ? text : text.slice(0, at)).trim()
    const notes = at < 0 ? '' : text.slice(at + DIVIDER.length).trim()
    if (content) return save({ status: 'draft', content, notes, error: '' })
  }
  console.error('failed', lectureId, data.status, JSON.stringify(data.errors ?? data.error ?? {}).slice(0, 500))
  const quota = JSON.stringify(data.errors ?? data.error ?? '').includes('RESOURCE_EXHAUSTED')
  return save({ status: 'failed', error: quota ? 'quota' : 'ai' })
}

// 끝날 때까지 확인. 실행 한도 전에 자신을 다시 불러 이어 감
async function watch(lectureId: number, round: number, headers: Record<string, string>) {
  const until = Date.now() + ROUND_MS
  while (Date.now() < until) {
    await sleep(POLL_MS)
    try {
      if (await collect(lectureId)) return
    } catch (e) {
      console.error('watch', e)
    }
  }
  if (round >= MAX_ROUNDS) return
  const res = await fetch(`${SUPABASE_URL}/functions/v1/lecture-summary`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'watch', lecture_id: lectureId, round: round + 1 }),
  })
  if (!res.ok) console.error('rewatch', res.status)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  try {
    const authorization = req.headers.get('Authorization') ?? ''
    const { data: auth } = await db.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
    if (!auth?.user) return json({ error: 'login' }, 401)

    const body = await req.json().catch(() => ({}))
    const lectureId = Number(body.lecture_id)
    if (!Number.isSafeInteger(lectureId)) return json({ error: 'bad_request' }, 400)

    const { data: lecture, error: lectureError } = await db.from('lectures').select('id, title, youtube_url, course:courses(title, instructor_id)').eq('id', lectureId).maybeSingle()
    if (lectureError) throw lectureError
    if (!lecture) return json({ error: 'not_found' }, 404)
    const course = lecture.course as unknown as { title: string; instructor_id: string }
    if (course.instructor_id !== auth.user.id) {
      const { data: me } = await db.from('profiles').select('role').eq('id', auth.user.id).maybeSingle()
      if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403)
    }

    const headers: Record<string, string> = { Authorization: authorization, 'Content-Type': 'application/json' }
    const apikey = req.headers.get('apikey')
    if (apikey) headers.apikey = apikey
    // deno-lint-ignore no-explicit-any
    const later = (p: Promise<unknown>) => (globalThis as any).EdgeRuntime.waitUntil(p)

    if (body.action === 'check') return json({ done: await collect(lectureId) })
    if (body.action === 'watch') {
      later(watch(lectureId, Math.max(1, Number(body.round) || 1), headers))
      return json({ ok: true })
    }
    if (body.action !== 'start') return json({ error: 'bad_request' }, 400)

    if (!GEMINI_KEY) return json({ error: 'no_key' }, 500)
    const vid = youtubeId(lecture.youtube_url)
    if (!vid) return json({ error: 'bad_url' }, 400)

    // 이미 작성 중이면 중복 요청(중복 비용) 막기
    const { data: old } = await db.from('lecture_summaries').select('status, started_at').eq('lecture_id', lectureId).maybeSingle()
    if (old?.status === 'processing' && Date.now() - new Date(old.started_at).getTime() < STALE_MS) return json({ ok: true })

    const begin = await db.from('lecture_summaries').upsert({
      lecture_id: lectureId, status: 'processing', content: '', notes: '', error: '', interaction_id: null, published_at: null, started_at: new Date().toISOString(),
    })
    if (begin.error) throw begin.error

    const fail = async (code: string) => {
      await db.from('lecture_summaries').update({ status: 'failed', error: code }).eq('lecture_id', lectureId)
      return json({ error: code }, 502)
    }
    let res: Response
    try {
      res = await gemini('', {
        method: 'POST',
        body: JSON.stringify({
          model: MODEL,
          background: true,
          system_instruction: SYSTEM,
          input: [
            { type: 'text', text: `강좌: ${course.title}\n강의 제목: ${lecture.title}\n이 강의 영상을 형식에 맞춰 정리해 줘.` },
            { type: 'video', uri: `https://www.youtube.com/watch?v=${vid}` },
          ],
        }),
      })
    } catch (e) {
      console.error('start', e)
      return await fail('ai')
    }
    if (!res.ok) {
      console.error('start', res.status, (await res.text()).slice(0, 1000))
      return await fail(res.status === 429 ? 'quota' : res.status === 401 || res.status === 403 ? 'key' : 'ai')
    }
    const { id } = await res.json()
    if (!id) return await fail('ai')
    const saved = await db.from('lecture_summaries').update({ interaction_id: id }).eq('lecture_id', lectureId)
    if (saved.error) throw saved.error
    later(watch(lectureId, 1, headers))
    return json({ ok: true })
  } catch (e) {
    console.error(e)
    return json({ error: 'server' }, 500)
  }
})
