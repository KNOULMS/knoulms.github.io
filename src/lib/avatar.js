import { supabase } from './supabase'

const SIZE = 480 // 저장 크기 (정사각형, px)

// 고른 사진을 가운데 기준 정사각형으로 잘라 줄인 뒤 JPEG 로 변환
async function toSquareJpeg(file) {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(SIZE, side)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('image'))), 'image/jpeg', 0.88)
  )
}

// 사진 올리기 → 프로필에 주소 저장. 새 주소를 돌려줌
export async function uploadAvatar(userId, file) {
  const blob = await toSquareJpeg(file)
  const path = `${userId}/avatar.jpg`
  const { error } = await supabase.storage.from('avatars').upload(path, blob, {
    upsert: true,
    contentType: 'image/jpeg',
    cacheControl: '3600',
  })
  if (error) throw error
  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  const url = `${data.publicUrl}?v=${Date.now()}` // 바꾼 사진이 바로 보이도록
  const { error: e2 } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId)
  if (e2) throw e2
  return url
}

export async function removeAvatar(userId) {
  await supabase.storage.from('avatars').remove([`${userId}/avatar.jpg`])
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId)
  if (error) throw error
}
