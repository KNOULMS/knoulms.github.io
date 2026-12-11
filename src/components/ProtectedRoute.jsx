import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

// roles 를 주면 해당 역할만 접근 가능 (관리자는 항상 허용)
export default function ProtectedRoute({ roles, children }) {
  const { user, role, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="text-slate-500">불러오는 중…</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && role !== 'admin' && !roles.includes(role)) {
    return (
      <div className="card text-center">
        <p className="text-lg font-semibold">접근 권한이 없습니다.</p>
        <p className="mt-2 text-sm text-slate-500">이 화면은 {roles.join(', ')} 역할만 사용할 수 있습니다.</p>
      </div>
    )
  }
  return children
}
