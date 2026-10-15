import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd'
import ErrorMessage from '../components/ErrorMessage'
import Loader from '../components/Loader'
import TaskDialog from '../components/TaskDialog'
import MembersDialog from '../components/MembersDialog'
import useProjectSocket from '../hooks/useProjectSocket'
import { deleteProject, fetchMembers, fetchProjects, selectCurrentUserRole, setCurrentProject } from '../features/projects/projectsSlice'
import { fetchTasks, optimisticStatusChanged, selectGroupedTasks, statusRolledBack, updateTask } from '../features/tasks/tasksSlice'
import { fetchActivity } from '../features/activity/activitySlice'

const columns = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
]
const formatDate = (value) => value ? new Date(value + (value.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''
const assigneeName = (task) => task.assignee?.username ?? task.assignee_username ?? ''

function TaskCard({ task, index, canEdit, onEdit }) {
  const overdue = task.due_date && new Date(task.due_date + 'T23:59:59') < new Date() && task.status !== 'done'
  return (
    <Draggable draggableId={String(task.id)} index={index} isDragDisabled={!canEdit}>
      {(provided, snapshot) => (
        <article
          className={'task-card' + (snapshot.isDragging ? ' task-card--dragging' : '')}
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...(canEdit ? provided.dragHandleProps : {})}
        >
          <div className="task-card__top">
            <span className={'priority priority--' + task.priority}>{task.priority}</span>
            {canEdit && <button type="button" className="icon-button task-card__edit" aria-label={'Edit ' + task.title} onClick={onEdit}>···</button>}
          </div>
          <h3>{task.title}</h3>
          {task.description && <p className="task-card__description">{task.description}</p>}
          <div className="task-card__meta">
            {assigneeName(task) && <span className="assignee-chip"><span className="avatar avatar--small">{assigneeName(task)[0]?.toUpperCase()}</span>{assigneeName(task)}</span>}
            {task.due_date && <span className={overdue ? 'due-date due-date--overdue' : 'due-date'}>{overdue ? 'Overdue · ' : 'Due '}{formatDate(task.due_date)}</span>}
          </div>
        </article>
      )}
    </Draggable>
  )
}

export default function ProjectBoardPage() {
  const { id } = useParams()
  const projectId = Number(id)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const projects = useSelector((state) => state.projects.items)
  const members = useSelector((state) => state.projects.members)
  const project = projects.find((item) => Number(item.id) === projectId)
  const role = useSelector(selectCurrentUserRole)
  const currentUser = useSelector((state) => state.auth.user)
  const groupedTasks = useSelector(selectGroupedTasks)
  const taskState = useSelector((state) => state.tasks)
  const activity = useSelector((state) => state.activity)
  const [filters, setFilters] = useState({ status: '', priority: '', assignee: '', search: '' })
  const [searchInput, setSearchInput] = useState('')
  const [taskDialog, setTaskDialog] = useState({ open: false, task: null })
  const [membersOpen, setMembersOpen] = useState(false)
  const [feedOpen, setFeedOpen] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [dragBusy, setDragBusy] = useState(false)
  const pendingDragIds = useRef(new Set())
  const socket = useProjectSocket(projectId, filters)

  useEffect(() => {
    if (!projects.length) dispatch(fetchProjects())
    dispatch(fetchMembers(projectId))
    dispatch(fetchActivity(projectId))
  }, [dispatch, projectId, projects.length])

  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((previous) => ({ ...previous, search: searchInput.trim() })), 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    dispatch(fetchTasks({ projectId, filters: Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '')) }))
  }, [dispatch, projectId, filters])

  useEffect(() => {
    if (project) dispatch(setCurrentProject(project))
  }, [dispatch, project])

  const canEditTasks = role === 'admin' || role === 'member'
  const isAdmin = role === 'admin'
  const filteredGroups = useMemo(() => {
    const grouped = { todo: [], in_progress: [], done: [] }
    for (const column of columns) {
      grouped[column.id] = groupedTasks[column.id].filter((task) => {
        const taskProject = task.project?.id ?? task.project ?? task.project_id
        return taskProject == null || Number(taskProject) === projectId
      })
    }
    return grouped
  }, [groupedTasks, projectId])

  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result
    if (!destination || destination.droppableId === source.droppableId || pendingDragIds.current.has(draggableId)) return
    const taskId = Number(draggableId)
    const before = taskState.entities[taskId]
    if (!before) return
    pendingDragIds.current.add(draggableId)
    setDragBusy(true)
    setActionError(null)
    dispatch(optimisticStatusChanged({ id: taskId, status: destination.droppableId }))
    const update = await dispatch(updateTask({ projectId, taskId, status: destination.droppableId }))
    if (updateTask.rejected.match(update)) {
      dispatch(statusRolledBack({ id: taskId, status: before.status }))
      setActionError(update.payload)
    }
    pendingDragIds.current.delete(draggableId)
    setDragBusy(pendingDragIds.current.size > 0)
  }

  const removeProject = async () => {
    if (!window.confirm('Delete this project and its tasks? This cannot be undone.')) return
    const result = await dispatch(deleteProject(projectId))
    if (deleteProject.fulfilled.match(result)) navigate('/projects')
    else setActionError(result.payload)
  }

  if (!project && projects.length === 0 && taskState.projectStatus[projectId] !== 'failed') {
    return <main className="page-shell"><Loader label="Loading project" /></main>
  }

  return (
    <main className="board-page">
      <header className="board-header">
        <div className="board-header__left">
          <Link className="back-link" to="/projects" aria-label="Back to projects">← Projects</Link>
          <div>
            <div className="board-title-row">
              <h1>{project?.name ?? 'Project board'}</h1>
              <span className={'role-badge role-badge--' + (role ?? 'unknown')}>{role ?? 'loading role'}</span>
              <span className={'connection connection--' + socket.status}><i />{socket.status === 'connected' ? 'Live' : socket.status === 'reconnecting' ? 'Reconnecting' : socket.status}</span>
            </div>
            {project?.description && <p className="muted board-description">{project.description}</p>}
          </div>
        </div>
        <div className="board-header__actions">
          <button className="button button--quiet" type="button" onClick={() => setMembersOpen(true)}>Members <span className="count-pill">{members.length}</span></button>
          {canEditTasks && <button className="button button--primary" type="button" onClick={() => setTaskDialog({ open: true, task: null })}>+ Add task</button>}
          {isAdmin && <button className="button button--danger" type="button" onClick={removeProject}>Delete project</button>}
        </div>
      </header>

      <section className="board-workspace">
        <div className="board-main">
          <div className="filters-bar">
            <label className="filter-search" htmlFor="task-search"><span aria-hidden="true">⌕</span><input id="task-search" placeholder="Search tasks" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></label>
            <label className="sr-only" htmlFor="filter-status">Filter by status</label>
            <select id="filter-status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
              <option value="">All statuses</option><option value="todo">To Do</option><option value="in_progress">In Progress</option><option value="done">Done</option>
            </select>
            <label className="sr-only" htmlFor="filter-priority">Filter by priority</label>
            <select id="filter-priority" value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value })}>
              <option value="">All priorities</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
            <label className="sr-only" htmlFor="filter-assignee">Filter by assignee</label>
            <select id="filter-assignee" value={filters.assignee} onChange={(event) => setFilters({ ...filters, assignee: event.target.value })}>
              <option value="">Everyone</option>{members.map((member) => { const person = member.user ?? member; const memberId = person.id ?? member.user_id; return <option key={memberId} value={memberId}>{person.username}</option> })}
            </select>
          </div>
          {(taskState.error || actionError) && <ErrorMessage error={actionError ?? taskState.error} />}
          {taskState.projectStatus[projectId] === 'loading' && <div className="board-skeleton" aria-label="Loading tasks"><i /><i /><i /></div>}
          <DragDropContext onDragEnd={handleDragEnd}>
            <div className="kanban-board">
              {columns.map((column) => {
                const tasks = filteredGroups[column.id]
                return (
                  <section className="kanban-column" key={column.id} aria-label={column.title}>
                    <div className="kanban-column__heading">
                      <h2><span className={'status-dot status-dot--' + column.id} />{column.title}</h2>
                      <span className="count-pill">{tasks.length}</span>
                    </div>
                    <Droppable droppableId={column.id}>
                      {(provided, snapshot) => (
                        <div className={'kanban-column__drop' + (snapshot.isDraggingOver ? ' kanban-column__drop--over' : '')} ref={provided.innerRef} {...provided.droppableProps}>
                          {tasks.map((task, index) => (
                            <TaskCard key={task.id} task={task} index={index} canEdit={canEditTasks && !dragBusy} onEdit={() => setTaskDialog({ open: true, task })} />
                          ))}
                          {provided.placeholder}
                          {!tasks.length && <div className="column-empty">Drop tasks here</div>}
                        </div>
                      )}
                    </Droppable>
                  </section>
                )
              })}
            </div>
          </DragDropContext>
        </div>
        <aside className={'activity-panel' + (feedOpen ? ' activity-panel--open' : '')}>
          <button className="activity-toggle" type="button" aria-expanded={feedOpen} onClick={() => setFeedOpen((open) => !open)}>Activity <span>⌄</span></button>
          <div className="activity-panel__content">
            <div className="activity-heading"><h2>Activity</h2><span className="live-dot">Live</span></div>
            {activity.status === 'loading' && <p className="muted">Loading activity…</p>}
            {activity.status === 'failed' && <ErrorMessage error={activity.error} />}
            {activity.entries.length === 0 && activity.status !== 'loading' && <p className="muted activity-empty">No activity yet. Changes will show up here.</p>}
            <ol className="activity-list">
              {activity.entries.map((entry) => (
                <li key={entry.id}>
                  <span className="activity-avatar">{(entry.user?.username ?? 'T')[0]?.toUpperCase()}</span>
                  <div><p>{entry.action}</p><small>{entry.user?.username ?? 'A teammate'} · {formatDate(entry.created_at)}</small></div>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </section>

      {taskDialog.open && <TaskDialog projectId={projectId} task={taskDialog.task} members={members} onClose={() => setTaskDialog({ open: false, task: null })} />}
      {membersOpen && <MembersDialog projectId={projectId} members={members} isAdmin={isAdmin} onClose={() => setMembersOpen(false)} />}
      {!currentUser && <Loader />}
    </main>
  )
}
