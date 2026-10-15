import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import ErrorMessage from '../components/ErrorMessage'
import { clearAuthError, login } from '../features/auth/authSlice'

export default function LoginPage() {
  const [values, setValues] = useState({ username: '', password: '' })
  const [validation, setValidation] = useState(null)
  const { user, status, error } = useSelector((state) => state.auth)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  if (user) return <Navigate to="/projects" replace />

  const update = (event) => {
    dispatch(clearAuthError())
    setValues({ ...values, [event.target.name]: event.target.value })
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!values.username.trim() || !values.password) {
      setValidation({ detail: 'Enter your username and password.' })
      return
    }
    setValidation(null)
    const result = await dispatch(login(values))
    if (login.fulfilled.match(result)) {
      navigate(location.state?.from?.pathname ?? '/projects', { replace: true })
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="login-title">
        <p className="eyebrow">WELCOME BACK</p>
        <h1 id="login-title">Sign in to TaskFlow</h1>
        <p className="muted">Pick up where your team left off.</p>
        <ErrorMessage error={validation ?? error} />
        <form onSubmit={submit} noValidate>
          <label htmlFor="username">Username</label>
          <input id="username" name="username" autoComplete="username" value={values.username} onChange={update} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" value={values.password} onChange={update} required />
          <button className="button button--primary button--wide" type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="auth-footer">New to TaskFlow? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  )
}
