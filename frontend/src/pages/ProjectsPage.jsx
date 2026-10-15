import { useSelector } from 'react-redux'

export default function ProjectsPage() {
  const user = useSelector((state) => state.auth.user)
  return (
    <main className="page-shell">
      <section className="welcome-panel">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Welcome, {user?.username}</h1>
        <p className="muted">Your projects will appear here. The workspace is ready for your team’s next step.</p>
        <div className="empty-state">
          <span className="empty-state__icon" aria-hidden="true">↗</span>
          <h2>Your projects are on the way</h2>
          <p>Project boards and team activity will be available in a later phase.</p>
        </div>
      </section>
    </main>
  )
}
