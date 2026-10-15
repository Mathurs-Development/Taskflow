import { createAsyncThunk, createEntityAdapter, createSelector, createSlice } from '@reduxjs/toolkit'
import api from '../../api/axios'

const tasksAdapter = createEntityAdapter()
const errorData = (error, message) => error.response?.data ?? { detail: message }

export const fetchTasks = createAsyncThunk('tasks/fetch', async ({ projectId, filters = {} }, apiTools) => {
  try {
    const all = []
    let page = 1
    let hasNext = true
    while (hasNext) {
      const { data } = await api.get('/projects/' + projectId + '/tasks/', {
        params: { ...filters, page },
      })
      if (Array.isArray(data)) {
        all.push(...data)
        hasNext = false
      } else {
        all.push(...(data.results ?? []))
        hasNext = Boolean(data.next)
        page += 1
      }
    }
    return { projectId: Number(projectId), tasks: all }
  } catch (error) {
    return apiTools.rejectWithValue(errorData(error, 'Could not load tasks.'))
  }
})
export const createTask = createAsyncThunk('tasks/create', async ({ projectId, ...values }, apiTools) => {
  try { return (await api.post('/projects/' + projectId + '/tasks/', values)).data }
  catch (error) { return apiTools.rejectWithValue(errorData(error, 'Could not create task.')) }
})
export const updateTask = createAsyncThunk('tasks/update', async ({ projectId, taskId, ...values }, apiTools) => {
  try { return (await api.patch('/projects/' + projectId + '/tasks/' + taskId + '/', values)).data }
  catch (error) { return apiTools.rejectWithValue(errorData(error, 'Could not update task.')) }
})
export const deleteTask = createAsyncThunk('tasks/delete', async ({ projectId, taskId }, apiTools) => {
  try { await api.delete('/projects/' + projectId + '/tasks/' + taskId + '/'); return Number(taskId) }
  catch (error) { return apiTools.rejectWithValue(errorData(error, 'Could not delete task.')) }
})

const tasksSlice = createSlice({
  name: 'tasks',
  initialState: tasksAdapter.getInitialState({ projectStatus: {}, activeProjectId: null, currentRequestId: null, error: null }),
  reducers: {
    taskUpserted: tasksAdapter.upsertOne,
    taskRemoved: tasksAdapter.removeOne,
    optimisticStatusChanged(state, action) {
      const task = state.entities[action.payload.id]
      if (task) task.status = action.payload.status
    },
    statusRolledBack(state, action) {
      const task = state.entities[action.payload.id]
      if (task) task.status = action.payload.status
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTasks.pending, (state, action) => {
        const projectId = Number(action.meta.arg.projectId)
        if (state.activeProjectId !== projectId) tasksAdapter.removeAll(state)
        state.activeProjectId = projectId
        state.currentRequestId = action.meta.requestId
        state.projectStatus[action.meta.arg.projectId] = 'loading'
        state.error = null
      })
      .addCase(fetchTasks.fulfilled, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return
        const projectId = action.payload.projectId
        const oldIds = Object.values(state.entities)
          .filter((task) => Number(task.project) === projectId || Number(task.project_id) === projectId)
          .map((task) => task.id)
        tasksAdapter.removeMany(state, oldIds.filter((id) => !action.payload.tasks.some((task) => task.id === id)))
        tasksAdapter.upsertMany(state, action.payload.tasks)
        state.projectStatus[projectId] = 'succeeded'
      })
      .addCase(fetchTasks.rejected, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return
        state.projectStatus[action.meta.arg.projectId] = 'failed'
        state.error = action.payload
      })
      .addCase(createTask.fulfilled, tasksAdapter.upsertOne)
      .addCase(updateTask.fulfilled, tasksAdapter.upsertOne)
      .addCase(deleteTask.fulfilled, (state, action) => tasksAdapter.removeOne(state, action.payload))
      .addMatcher((action) => [createTask, updateTask, deleteTask].some((thunk) => thunk.rejected.match(action)), (state, action) => {
        state.error = action.payload
      })
  },
})

export const { optimisticStatusChanged, statusRolledBack, taskRemoved, taskUpserted } = tasksSlice.actions
const adapterSelectors = tasksAdapter.getSelectors((state) => state.tasks)
export const selectAllTasks = adapterSelectors.selectAll
export const selectGroupedTasks = createSelector([selectAllTasks], (tasks) => ({
  todo: tasks.filter((task) => task.status === 'todo'),
  in_progress: tasks.filter((task) => task.status === 'in_progress'),
  done: tasks.filter((task) => task.status === 'done'),
}))
export default tasksSlice.reducer
