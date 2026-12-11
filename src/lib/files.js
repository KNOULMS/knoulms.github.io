import { supabase } from './supabase'

export const BUCKET = 'submissions'
export const MAX_FILE_MB = 10

// 저장 경로: {학생id}/{과제id}/{시각}.{확장자}  (한글 파일명은 경로에 쓰지 않고 DB에 원래 이름 저장)
export function submissionPath(userId, assignmentId, file) {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'bin'
  return `${userId}/${assignmentId}/${Date.now()}.${ext}`
}

export async function downloadSubmissionFile(path, fileName) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60, { download: fileName || true })
  if (error) throw error
  window.open(data.signedUrl, '_blank', 'noopener')
}
