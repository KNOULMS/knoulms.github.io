import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import Login from './pages/auth/Login'
import Signup from './pages/auth/Signup'
import MyInfo from './pages/auth/MyInfo'
import Manual from './pages/Manual'
import Board from './pages/Board'
import TeachCourses from './pages/teach/TeachCourses'
import { CourseNew } from './pages/teach/CourseForm'
import CourseManage from './pages/teach/CourseManage'
import AdminUsers from './pages/admin/AdminUsers'
import AdminCourses from './pages/admin/AdminCourses'
import AdminStats from './pages/admin/AdminStats'
import CourseList from './pages/student/CourseList'
import CourseDetail from './pages/student/CourseDetail'
import MyClassroom from './pages/student/MyClassroom'
import Classroom from './pages/student/Classroom'
import LectureWatch from './pages/student/LectureWatch'
import AssignmentSubmit from './pages/student/AssignmentSubmit'
import QuizTake from './pages/student/QuizTake'
import Grades from './pages/student/Grades'
import NotFound from './pages/NotFound'

const STUDENT = ['student']
const INSTRUCTOR = ['instructor']
const ADMIN = ['admin']

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />

        {/* 공통 (F1) */}
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="me" element={<ProtectedRoute><MyInfo /></ProtectedRoute>} />

        {/* 학생 */}
        <Route path="courses" element={<ProtectedRoute><CourseList /></ProtectedRoute>} />
        <Route path="courses/:courseId" element={<ProtectedRoute><CourseDetail /></ProtectedRoute>} />
        <Route path="my" element={<ProtectedRoute roles={STUDENT}><MyClassroom /></ProtectedRoute>} />
        <Route path="learn/:courseId" element={<ProtectedRoute roles={STUDENT}><Classroom /></ProtectedRoute>} />
        <Route path="lectures/:lectureId" element={<ProtectedRoute roles={STUDENT}><LectureWatch /></ProtectedRoute>} />
        <Route path="assignments/:assignmentId" element={<ProtectedRoute roles={STUDENT}><AssignmentSubmit /></ProtectedRoute>} />
        <Route path="quizzes/:quizId" element={<ProtectedRoute roles={STUDENT}><QuizTake /></ProtectedRoute>} />
        <Route path="grades" element={<ProtectedRoute roles={STUDENT}><Grades /></ProtectedRoute>} />

        {/* 교수자 */}
        <Route path="teach" element={<ProtectedRoute roles={INSTRUCTOR}><TeachCourses /></ProtectedRoute>} />
        <Route path="teach/new" element={<ProtectedRoute roles={INSTRUCTOR}><CourseNew /></ProtectedRoute>} />
        <Route path="teach/:courseId" element={<ProtectedRoute roles={INSTRUCTOR}><CourseManage /></ProtectedRoute>} />

        {/* 관리자 */}
        <Route path="admin/users" element={<ProtectedRoute roles={ADMIN}><AdminUsers /></ProtectedRoute>} />
        <Route path="admin/courses" element={<ProtectedRoute roles={ADMIN}><AdminCourses /></ProtectedRoute>} />
        <Route path="admin/stats" element={<ProtectedRoute roles={ADMIN}><AdminStats /></ProtectedRoute>} />

        {/* 사용 매뉴얼 (로그인 없이 열람) */}
        <Route path="manual" element={<Manual />} />

        {/* 공지사항 · 알림 게시판 (로그인 없이 열람) */}
        <Route path="board" element={<Board />} />
        <Route path="board/:board" element={<Board />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
