import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import api from '../../api/axios'

export const fetchActivity = createAsyncThunk('activity/fetch', async (projectId, apiTools) => {
  try {
    const { data } = await api.get('/projects/' + projectId + '/activity/')
    return { projectId: Number(projectId), entries: Array.isArray(data) ? data : data.results ?? [] }
  } catch (error) {
    return apiTools.rejectWithValue(error.response?.data ?? { detail: 'Could not load activity.' })
  }
})

const activitySlice = createSlice({
  name: 'activity',
  initialState: { projectId: null, entries: [], status: 'idle', error: null },
  reducers: {
    activityPrepended(state, action) {
      if (!state.entries.some((entry) => entry.id === action.payload.id)) state.entries.unshift(action.payload)
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchActivity.pending, (state) => { state.status = 'loading'; state.error = null })
      .addCase(fetchActivity.fulfilled, (state, action) => {
        state.projectId = action.payload.projectId
        state.entries = action.payload.entries
        state.status = 'succeeded'
      })
      .addCase(fetchActivity.rejected, (state, action) => { state.status = 'failed'; state.error = action.payload })
  },
})

export const { activityPrepended } = activitySlice.actions
export default activitySlice.reducer
