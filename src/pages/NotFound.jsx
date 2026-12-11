import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="card text-center">
      <p className="text-lg font-semibold">페이지를 찾을 수 없습니다.</p>
      <Link to="/" className="btn-primary mt-4">홈으로</Link>
    </div>
  )
}
