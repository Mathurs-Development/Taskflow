import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit'
import api from '../../api/axios'

const rows = (data) => (Array.isArray(data) ? data : data?.results ?? [])
const failure = (error, fallback) => error.response?.data ?? { detail: fallback }

export const fetchProjects = createAsyncThunk('projects/fetchAll', async (_, apiTools) => {
  try { return rows((await api.get('/projects/')).data) }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not load projects.')) }
})
export const createProject = createAsyncThunk('projects/create', async (values, apiTools) => {
  try { return (await api.post('/projects/', values)).data }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not create project.')) }
})
export const updateProject = createAsyncThunk('projects/update', async ({ id, ...values }, apiTools) => {
  try { return (await api.patch('/projects/' + id + '/', values)).data }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not update project.')) }
})
export const deleteProject = createAsyncThunk('projects/delete', async (id, apiTools) => {
  try { await api.delete('/projects/' + id + '/'); return id }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not delete project.')) }
})
export const fetchMembers = createAsyncThunk('projects/fetchMembers', async (projectId, apiTools) => {
  try { return { projectId, members: rows((await api.get('/projects/' + projectId + '/members/')).data) } }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not load members.')) }
})
export const addMember = createAsyncThunk('projects/addMember', async ({ projectId, ...values }, apiTools) => {
  try { return (await api.post('/projects/' + projectId + '/members/', values)).data }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not add member.')) }
})
export const changeMemberRole = createAsyncThunk('projects/changeMemberRole', async ({ projectId, userId, role }, apiTools) => {
  try { return (await api.patch('/projects/' + projectId + '/members/' + userId + '/', { role })).data }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not change member role.')) }
})
export const removeMember = createAsyncThunk('projects/removeMember', async ({ projectId, userId }, apiTools) => {
  try { await api.delete('/projects/' + projectId + '/members/' + userId + '/'); return userId }
  catch (error) { return apiTools.rejectWithValue(failure(error, 'Could not remove member.')) }
})

const initialState = { items: [], currentProject: null, members: [], status: 'idle', memberStatus: 'idle', error: null }
const projectsSlice = createSlice({
  name: 'projects', initialState,
  reducers: {
    setCurrentProject(state, action) { state.currentProject = action.payload },
    upsertMember(state, action) {
      const incoming = action.payload
      const id = incoming.user?.id ?? incoming.user_id ?? incoming.id
      const member = { ...incoming, user: incoming.user ?? { id, username: incoming.username } }
      const index = state.members.findIndex((item) => (item.user?.id ?? item.user_id) === id)
      if (index < 0) state.members.push(member)
      else state.members[index] = { ...state.members[index], ...member }
    },
    dropMember(state, action) { state.members = state.members.filter((item) => (item.user?.id ?? item.user_id) !== action.payload) },
    clearProjectError(state) { state.error = null },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProjects.pending, (s) => { s.status = 'loading'; s.error = null })
      .addCase(fetchProjects.fulfilled, (s, a) => { s.status = 'succeeded'; s.items = a.payload })
      .addCase(fetchProjects.rejected, (s, a) => { s.status = 'failed'; s.error = a.payload })
      .addCase(createProject.fulfilled, (s, a) => { s.items.unshift(a.payload) })
      .addCase(updateProject.fulfilled, (s, a) => { s.items = s.items.map((p) => p.id === a.payload.id ? a.payload : p); if (s.currentProject?.id === a.payload.id) s.currentProject = a.payload })
      .addCase(deleteProject.fulfilled, (s, a) => { s.items = s.items.filter((p) => p.id !== a.payload); if (s.currentProject?.id === a.payload) s.currentProject = null })
      .addCase(fetchMembers.pending, (s) => { s.memberStatus = 'loading'; s.error = null })
      .addCase(fetchMembers.fulfilled, (s, a) => { s.memberStatus = 'succeeded'; s.members = a.payload.members })
      .addCase(fetchMembers.rejected, (s, a) => { s.memberStatus = 'failed'; s.error = a.payload })
      .addCase(addMember.fulfilled, (s, a) => { const member = { ...a.payload, user: a.payload.user ?? { id: a.payload.user_id ?? a.payload.id, username: a.payload.username } }; const id = member.user.id; const i = s.members.findIndex((m) => (m.user?.id ?? m.user_id) === id); if (i < 0) s.members.push(member); else s.members[i] = member })
      .addCase(changeMemberRole.fulfilled, (s, a) => { const member = { ...a.payload, user: a.payload.user ?? { id: a.payload.user_id ?? a.payload.id, username: a.payload.username } }; const id = member.user.id; const i = s.members.findIndex((m) => (m.user?.id ?? m.user_id) === id); if (i >= 0) s.members[i] = member })
      .addCase(removeMember.fulfilled, (s, a) => { s.members = s.members.filter((m) => (m.user?.id ?? m.user_id) !== a.payload) })
      .addMatcher((a) => [createProject, updateProject, deleteProject, addMember, changeMemberRole, removeMember].some((t) => t.rejected.match(a)), (s, a) => { s.error = a.payload })
  },
})

export const { clearProjectError, dropMember, setCurrentProject, upsertMember } = projectsSlice.actions
export const selectCurrentUserRole = createSelector(
  [(state) => state.projects.members, (state) => state.auth.user?.id],
  (members, userId) => members.find((member) => (member.user?.id ?? member.user_id) === userId)?.role ?? null,
)
export default projectsSlice.reducer
