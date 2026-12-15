import { supabase } from './supabase'
import { t } from '../i18n'

// 사이트 게시판 종류 (공지사항 · 알림)
export const BOARDS = {
  notice: { get label() { return t('공지사항') }, get desc() { return t('학교와 LMS 운영 소식을 알려 드립니다.') }, tone: 'bg-blue-50 text-blue-700' },
  alert: { get label() { return t('알림') }, get desc() { return t('학사 일정·점검 등 꼭 확인할 안내입니다.') }, tone: 'bg-sky-50 text-sky-600' },
}

// 테이블이 아직 없으면(SQL 미실행) missing=true 로 알려 줌
export async function loadBoard(board, limit) {
  let q = supabase
    .from('board_posts')
    .select('id, board, title, content, pinned, created_at, updated_at')
    .eq('board', board)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
  if (limit) q = q.limit(limit)
  const { data, error } = await q
  if (error) {
    const missing = error.code === '42P01' || error.code === 'PGRST205' || /board_posts/.test(error.message ?? '')
    return { posts: [], missing, error: missing ? null : error }
  }
  return { posts: data ?? [], missing: false, error: null }
}

// 7일 이내 글은 "새 글" 표시
export function isNew(v) {
  return Date.now() - new Date(v).getTime() < 7 * 24 * 60 * 60 * 1000
}
