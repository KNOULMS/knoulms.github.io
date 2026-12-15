import { t } from '../i18n'
export default function ProgressBar({ done, total, className = '' }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className={className}>
      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span>{t("진도율")}</span>
        <span>
          <b className="text-slate-800">{pct}%</b> ({done}/{total})
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${pct === 100 ? 'bg-green-500' : 'bg-gradient-to-r from-blue-700 to-sky-500'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
