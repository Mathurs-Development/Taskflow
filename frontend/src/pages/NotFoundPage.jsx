import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <main className="auth-layout">
      <section className="auth-card not-found">
        <p className="eyebrow">404 — NOT FOUND</p>
        <h1>That page isn’t here.</h1>
        <p className="muted">The address may have changed, or the page may not exist.</p>
        <Link className="button button--primary" to="/projects">Go to your workspace</Link>
      </section>
    </main>
  )
}
