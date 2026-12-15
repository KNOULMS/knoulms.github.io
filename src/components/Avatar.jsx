// 프로필 사진. 사진이 없거나 못 불러오면 이름 첫 글자
import { useState } from 'react'

const TONES = [
  'from-blue-700 to-sky-500',
  'from-blue-900 to-blue-600',
  'from-sky-600 to-sky-400',
  'from-blue-800 to-sky-500',
]

export default function Avatar({ name, src, className = '' }) {
  const [broken, setBroken] = useState(false)
  if (src && !broken) {
    return <img src={src} alt="" onError={() => setBroken(true)} className={`shrink-0 rounded-full bg-slate-100 object-cover ${className}`} />
  }
  const n = [...(name ?? '')].reduce((s, ch) => s + ch.charCodeAt(0), 0)
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-inner ${TONES[n % TONES.length]} ${className}`} aria-hidden="true">
      {[...(name || '?')][0]}
    </span>
  )
}
