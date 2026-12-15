// YouTube 주소에서 영상 ID 추출. 지원: watch?v=, youtu.be/, embed/, shorts/, live/
export function getYoutubeId(url) {
  if (!url) return null
  const m = String(url).match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  )
  return m ? m[1] : null
}

/** 썸네일 주소. size: mq(320×180, 목록용) | hq(480×360, 큰 화면용) */
export function youtubeThumb(url, size = 'mq') {
  const id = getYoutubeId(url)
  return id ? `https://img.youtube.com/vi/${id}/${size}default.jpg` : null
}

/** 맛보기 재생용 퍼가기 주소 (개인정보 보호 모드) */
export function youtubeEmbed(url) {
  const id = getYoutubeId(url)
  return id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1` : null
}
