// AI 답변·강의 정리용 간단한 마크다운: 제목, 목록, 표, 인용, 구분선, 코드, **굵게**, 링크 (HTML 은 글자 그대로 표시)
export default function Markdown({ text }) {
  const blocks = []
  const last = () => blocks[blocks.length - 1]
  const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
  let code = null
  text.split('\n').forEach((raw) => {
    const line = raw.trimEnd()
    if (/^\s*```/.test(line)) {
      if (code) code = null
      else blocks.push((code = { type: 'code', lines: [] }))
      return
    }
    if (code) return code.lines.push(raw)
    if (!line.trim()) return blocks.push({ type: 'gap' })
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) return blocks.push({ type: 'hr' })
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (last()?.type !== 'table') blocks.push({ type: 'table', rows: [] })
      // |---|:---:| 구분 줄은 건너뜀
      if (!/^[\s|:-]+$/.test(line)) last().rows.push(cells(line))
      return
    }
    const item = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/)
    if (item) {
      const type = item[1] ? 'ol' : 'ul'
      if (last()?.type !== type) blocks.push({ type, start: Number(item[1] ?? 1), items: [] })
      return last().items.push(item[2])
    }
    if (/^\s*>/.test(line)) return blocks.push({ type: 'quote', text: line.replace(/^\s*>\s?/, '') })
    const heading = line.match(/^#{1,6}\s+(.*)$/)
    blocks.push(heading ? { type: 'heading', text: heading[1] } : { type: 'p', text: line })
  })
  return (
    <div className="space-y-1.5 break-words">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'gap': return null
          case 'hr': return <hr key={i} className="border-slate-200" />
          case 'code': return <pre key={i} className="overflow-x-auto rounded-lg bg-slate-100 p-2 text-xs">{b.lines.join('\n')}</pre>
          case 'ol': return <ol key={i} start={b.start} className="list-decimal space-y-0.5 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ol>
          case 'ul': return <ul key={i} className="list-disc space-y-0.5 pl-5">{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</ul>
          case 'quote': return <p key={i} className="border-l-2 border-slate-300 pl-2 text-xs text-slate-500"><Inline text={b.text} /></p>
          case 'heading': return <p key={i} className="pt-1.5 font-bold text-slate-900"><Inline text={b.text} /></p>
          case 'table': return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <tbody>
                  {b.rows.map((r, j) => (
                    <tr key={j}>
                      {r.map((c, k) => {
                        const Cell = j === 0 ? 'th' : 'td'
                        return <Cell key={k} className={`border border-slate-200 px-2 py-1 text-left align-top ${j === 0 ? 'bg-slate-50 font-semibold' : ''}`}><Inline text={c} /></Cell>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
          default: return <p key={i}><Inline text={b.text} /></p>
        }
      })}
    </div>
  )
}

// **굵게**, [글](주소), 맨 주소 — 링크는 http(s) 와 사이트 안 주소(#/...)만 허용
function Inline({ text }) {
  const parts = []
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|#\/)[^)\s]+)\)|(https?:\/\/[^\s)]+)/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    if (m[1]) parts.push(<strong key={m.index}>{m[1]}</strong>)
    else {
      const href = m[3] ?? m[4]
      const external = href.startsWith('http')
      parts.push(
        <a key={m.index} href={href} className="font-medium text-blue-700 underline" {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
          {m[2] ?? href}
        </a>,
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
