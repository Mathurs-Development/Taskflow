import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import Loader from './components/Loader'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProjectsPage from './pages/ProjectsPage'
import NotFoundPage from './pages/NotFoundPage'
import ProjectBoardPage from './pages/ProjectBoardPage'
import BoardErrorBoundary from './components/BoardErrorBoundary'
import { fetchMe } from './features/auth/authSlice'

export default function App() {
  const dispatch = useDispatch()
  const { refreshToken, status, user } = useSelector((state) => state.auth)
  const restoreStarted = useRef(false)

  useEffect(() => {
    if (refreshToken && !restoreStarted.current) {
      restoreStarted.current = true
      dispatch(fetchMe())
    }
  }, [dispatch, refreshToken])

  const restoring = Boolean(refreshToken && !user && status === 'loading')

  return (
    <>
      <Navbar />
      {restoring ? <Loader label="Restoring your session" /> : (
        <Routes>
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<BoardErrorBoundary><ProjectBoardPage /></BoardErrorBoundary>} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      )}
    </>
  )
}
