import { t } from '../i18n'
// YouTube IFrame Player API 를 한 번만 불러오기
let promise

export function loadYoutubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (promise) return promise
  promise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      resolve(window.YT)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => {
      promise = null
      reject(new Error(t("YouTube 플레이어를 불러오지 못했습니다.")))
    }
    document.head.appendChild(s)
  })
  return promise
}
