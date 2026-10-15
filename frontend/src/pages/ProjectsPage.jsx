import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import ErrorMessage from '../components/ErrorMessage'
import Loader from '../components/Loader'
import { createProject, fetchProjects } from '../features/projects/projectsSlice'

export default function ProjectsPage() {
  const { user } = useSelector((state) => state.auth)
  const { items, status, error } = useSelector((state) => state.projects)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const [showForm, setShowForm] = useState(false)
  const [values, setValues] = useState({ name: '', description: '' })
  const [formError, setFormError] = useState(null)

  useEffect(() => { dispatch(fetchProjects()) }, [dispatch])

  const submit = async (event) => {
    event.preventDefault()
    if (!values.name.trim()) {
      setFormError({ name: ['Project name is required.'] })
      return
    }
    setFormError(null)
    const result = await dispatch(createProject(values))
    if (createProject.fulfilled.match(result)) navigate('/projects/' + result.payload.id)
    else setFormError(result.payload)
  }

  return (
    <main className="page-shell projects-page">
      {location.state?.message && <p className="inline-notice" role="status">{location.state.message}</p>}
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1>Welcome, {user?.username}</h1>
          <p className="muted">Organize work and keep your team moving.</p>
        </div>
        <button className="button button--primary" type="button" onClick={() => { setShowForm((value) => !value); setFormError(null) }}>
          {showForm ? 'Cancel' : '+ New project'}
        </button>
      </div>

      {showForm && (
        <form className="project-form panel" onSubmit={submit}>
          <h2>New project</h2>
          <label htmlFor="project-name">Project name</label>
          <input id="project-name" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} required />
          <label htmlFor="project-description">Description</label>
          <textarea id="project-description" rows="3" value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} />
          <ErrorMessage error={formError} />
          <button className="button button--primary" type="submit">Create project</button>
        </form>
      )}

      <ErrorMessage error={error} />
      {status === 'loading' && <Loader label="Loading projects" />}
      {status === 'failed' && <button className="button button--quiet" type="button" onClick={() => dispatch(fetchProjects())}>Try again</button>}
      {status === 'succeeded' && items.length === 0 && (
        <section className="empty-state panel">
          <span className="empty-state__icon" aria-hidden="true">＋</span>
          <h2>Start with your first project</h2>
          <p>Create a project to bring tasks and teammates together.</p>
          <button className="button button--primary" type="button" onClick={() => setShowForm(true)}>Create a project</button>
        </section>
      )}
      {items.length > 0 && (
        <section className="project-grid" aria-label="Your projects">
          {items.map((project) => (
            <Link className="project-card panel" key={project.id} to={'/projects/' + project.id}>
              <span className="project-card__icon" aria-hidden="true">▦</span>
              <h2>{project.name}</h2>
              <p>{project.description || 'A shared space for your team’s tasks.'}</p>
              <span className="project-card__link">Open project <span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </section>
      )}
    </main>
  )
}
