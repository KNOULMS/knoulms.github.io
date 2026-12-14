import { t, currentLocale } from '../i18n'
// 여러 화면에서 함께 쓰는 작은 UI 조각들

export const COURSE_STATUS = {
  pending: { get label() { return t('승인 대기') }, cls: 'bg-amber-50 text-amber-700' },
  approved: { get label() { return t('공개') }, cls: 'bg-green-50 text-green-700' },
  rejected: { get label() { return t('반려') }, cls: 'bg-red-50 text-red-700' },
}

export function StatusBadge({ status }) {
  const s = COURSE_STATUS[status] ?? { label: status, cls: 'bg-slate-100 text-slate-600' }
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
}

export function Loading() {
  return <p className="py-10 text-center text-slate-500">{t("불러오는 중…")}</p>
}

export function ErrorBox({ error }) {
  if (!error) return null
  return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error.message ?? String(error)}</p>
}

export function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</p>
}

export function formatDate(v) {
  if (!v) return '-'
  return new Date(v).toLocaleDateString(currentLocale(), { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export function formatDateTime(v) {
  if (!v) return '-'
  return new Date(v).toLocaleString(currentLocale(), { dateStyle: 'medium', timeStyle: 'short' })
}
