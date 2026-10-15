import api from '../../api/axios'

export const registerRequest = (values) => api.post('/auth/register/', values)
export const loginRequest = (values) => api.post('/auth/login/', values)
export const logoutRequest = (refresh) => api.post('/auth/logout/', { refresh })
export const fetchMeRequest = () => api.get('/auth/me/')
export const refreshRequest = (refresh) =>
  api.post('/auth/token/refresh/', { refresh })
