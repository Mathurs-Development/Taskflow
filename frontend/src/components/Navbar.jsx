import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { logout } from '../features/auth/authSlice'

export default function Navbar() {
  const user = useSelector((state) => state.auth.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await dispatch(logout())
    navigate('/login', { replace: true })
  }

  return (
    <header className="navbar">
      <a className="brand" href="/projects" aria-label="TaskFlow home">
        <span className="brand__mark">T</span> TaskFlow
      </a>
      {user && (
        <div className="navbar__user">
          <span className="avatar" aria-hidden="true">{user.username?.[0]?.toUpperCase()}</span>
          <span className="navbar__name">{user.username}</span>
          <button className="button button--quiet" type="button" onClick={handleLogout}>
            Log out
          </button>
        </div>
      )}
    </header>
  )
}
