// 번역 사전 모음: { '한국어 원문': { en, zh, ja } }
// 각 파일은 '한국어': [English, 简体中文, 日本語] 형태로 작성
// ※ 강의·공지·댓글·강좌명 등 사용자가 입력한 내용은 번역하지 않음 (화면 문구만)
import common from './common.js'
import teach from './teach.js'
import manual from './manual.js'
import advanced from './advanced.js'
import chatbot from './chatbot.js'
import manual2 from './manual2.js'
import summary from './summary.js'

export const TRANSLATIONS = {}
for (const dict of [common, teach, manual, advanced, chatbot, manual2, summary]) {
  for (const [ko, [en, zh, ja]] of Object.entries(dict)) TRANSLATIONS[ko] = { en, zh, ja }
}
