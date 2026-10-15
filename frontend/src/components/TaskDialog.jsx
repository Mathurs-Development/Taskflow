import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import Dialog from './Dialog'
import ErrorMessage from './ErrorMessage'
import { createTask, deleteTask, updateTask } from '../features/tasks/tasksSlice'

const blankTask = { title: '', description: '', status: 'todo', priority: 'medium', assignee: '', due_date: '' }

export default function TaskDialog({ projectId, task, members, onClose }) {
  const [values, setValues] = useState(task ? {
    ...blankTask,
    ...task,
    assignee: task.assignee?.id ?? task.assignee ?? '',
    due_date: task.due_date ?? '',
  } : blankTask)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const dispatch = useDispatch()
  const storeError = useSelector((state) => state.tasks.error)

  const set = (event) => setValues({ ...values, [event.target.name]: event.target.value })
  const submit = async (event) => {
    event.preventDefault()
    if (!values.title.trim()) {
      setError({ title: ['Title is required.'] })
      return
    }
    setBusy(true)
    setError(null)
    const body = { ...values, title: values.title.trim(), assignee: values.assignee || null, due_date: values.due_date || null }
    const result = task
      ? await dispatch(updateTask({ projectId, taskId: task.id, ...body }))
      : await dispatch(createTask({ projectId, ...body }))
    setBusy(false)
    if (task ? updateTask.fulfilled.match(result) : createTask.fulfilled.match(result)) onClose()
    else setError(result.payload)
  }
  const remove = async () => {
    if (!window.confirm('Delete this task? This cannot be undone.')) return
    setBusy(true)
    const result = await dispatch(deleteTask({ projectId, taskId: task.id }))
    setBusy(false)
    if (deleteTask.fulfilled.match(result)) onClose()
    else setError(result.payload)
  }

  return (
    <Dialog title={task ? 'Edit task' : 'Create task'} onClose={onClose} className="task-dialog">
      <form onSubmit={submit} className="dialog-form">
        <label htmlFor="task-title">Title</label>
        <input id="task-title" name="title" value={values.title} onChange={set} required />
        <label htmlFor="task-description">Description</label>
        <textarea id="task-description" name="description" rows="3" value={values.description} onChange={set} />
        <div className="form-row">
          <div>
            <label htmlFor="task-status">Status</label>
            <select id="task-status" name="status" value={values.status} onChange={set}>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </div>
          <div>
            <label htmlFor="task-priority">Priority</label>
            <select id="task-priority" name="priority" value={values.priority} onChange={set}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
        <label htmlFor="task-assignee">Assignee</label>
        <select id="task-assignee" name="assignee" value={values.assignee} onChange={set}>
          <option value="">Unassigned</option>
          {members.map((member) => {
            const person = member.user ?? member
            const id = person.id ?? member.user_id
            return <option key={id} value={id}>{person.username}</option>
          })}
        </select>
        <label htmlFor="task-due-date">Due date</label>
        <input id="task-due-date" name="due_date" type="date" value={values.due_date} onChange={set} />
        <ErrorMessage error={error ?? storeError} />
        <div className="dialog-actions">
          {task && <button className="button button--danger" type="button" disabled={busy} onClick={remove}>Delete task</button>}
          <button className="button button--quiet" type="button" onClick={onClose}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save task'}</button>
        </div>
      </form>
    </Dialog>
  )
}
