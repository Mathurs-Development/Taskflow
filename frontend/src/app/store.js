import { configureStore } from '@reduxjs/toolkit'
import { setAuthStore } from '../api/axios'
import authReducer from '../features/auth/authSlice'
import projectsReducer from '../features/projects/projectsSlice'
import tasksReducer from '../features/tasks/tasksSlice'
import activityReducer from '../features/activity/activitySlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    projects: projectsReducer,
    tasks: tasksReducer,
    activity: activityReducer,
  },
})

setAuthStore(store)
