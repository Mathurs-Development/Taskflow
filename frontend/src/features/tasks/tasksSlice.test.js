import { describe, expect, it } from 'vitest'
import reducer, { optimisticStatusChanged, selectGroupedTasks, statusRolledBack, taskUpserted } from './tasksSlice'

describe('task selectors and optimistic status updates', () => {
  it('groups normalized tasks by status', () => {
    let state = { tasks: reducer(undefined, { type: '@@init' }) }
    for (const task of [
      { id: 1, status: 'todo' },
      { id: 2, status: 'in_progress' },
      { id: 3, status: 'done' },
      { id: 4, status: 'todo' },
    ]) state = { tasks: reducer(state.tasks, taskUpserted(task)) }
    const grouped = selectGroupedTasks(state)
    expect(grouped.todo.map((task) => task.id)).toEqual([1, 4])
    expect(grouped.in_progress).toHaveLength(1)
    expect(grouped.done[0].id).toBe(3)
  })

  it('updates a status immediately and restores it after a failed request', () => {
    let state = reducer(undefined, taskUpserted({ id: 5, status: 'todo', title: 'Ship it' }))
    state = reducer(state, optimisticStatusChanged({ id: 5, status: 'done' }))
    expect(state.entities[5].status).toBe('done')
    state = reducer(state, statusRolledBack({ id: 5, status: 'todo' }))
    expect(state.entities[5].status).toBe('todo')
  })
})
