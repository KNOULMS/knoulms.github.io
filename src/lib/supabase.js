import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error('.env.local 에 VITE_SUPABASE_URL 과 VITE_SUPABASE_ANON_KEY 를 설정하세요.')
}

export const supabase = createClient(url, key)

export const ROLE_LABEL = {
  student: '학생',
  instructor: '교수자',
  admin: '관리자',
}
