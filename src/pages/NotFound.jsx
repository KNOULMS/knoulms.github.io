import { Link } from 'react-router-dom'
import { t } from '../i18n'

export default function NotFound() {
  return (
    <div className="card text-center">
      <p className="text-lg font-semibold">{t("페이지를 찾을 수 없습니다.")}</p>
      <Link to="/" className="btn-primary mt-4">{t("홈으로")}</Link>
    </div>
  )
}
