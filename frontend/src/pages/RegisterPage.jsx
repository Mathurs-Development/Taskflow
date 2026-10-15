import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import ErrorMessage from '../components/ErrorMessage'
import { clearAuthError, register } from '../features/auth/authSlice'

const initialValues = { username: '', email: '', password: '', password2: '' }

export default function RegisterPage() {
  const [values, setValues] = useState(initialValues)
  const [validation, setValidation] = useState(null)
  const { user, status, error } = useSelector((state) => state.auth)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  if (user) return <Navigate to="/projects" replace />

  const update = (event) => {
    dispatch(clearAuthError())
    setValues({ ...values, [event.target.name]: event.target.value })
  }

  const submit = async (event) => {
    event.preventDefault()
    const issues = {}
    if (!values.username.trim()) issues.username = 'Username is required.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) issues.email = 'Enter a valid email address.'
    if (values.password.length < 8) issues.password = 'Use at least 8 characters.'
    if (values.password !== values.password2) issues.password2 = 'Passwords do not match.'
    if (Object.keys(issues).length) {
      setValidation(issues)
      return
    }
    setValidation(null)
    const result = await dispatch(register(values))
    if (register.fulfilled.match(result)) navigate('/projects', { replace: true })
  }

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="register-title">
        <p className="eyebrow">GET STARTED</p>
        <h1 id="register-title">Create your account</h1>
        <p className="muted">One place for your team’s work.</p>
        <ErrorMessage error={validation ?? error} />
        <form onSubmit={submit} noValidate>
          <label htmlFor="username">Username</label>
          <input id="username" name="username" autoComplete="username" value={values.username} onChange={update} required />
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" value={values.email} onChange={update} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" value={values.password} onChange={update} required minLength={8} />
          <label htmlFor="password2">Confirm password</label>
          <input id="password2" name="password2" type="password" autoComplete="new-password" value={values.password2} onChange={update} required />
          <button className="button button--primary button--wide" type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        <p className="auth-footer">Already have an account? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  )
}
