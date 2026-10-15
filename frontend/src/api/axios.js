import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { 'Content-Type': 'application/json' },
})

let authStore
let refreshing = false
let waiting = []

export const setAuthStore = (store) => {
  authStore = store
}

export const getAccessToken = () => authStore?.getState().auth.accessToken

const settleWaiting = (error, accessToken = null) => {
  waiting.forEach(({ resolve, reject }) => {
    if (error) reject(error)
    else resolve(accessToken)
  })
  waiting = []
}

api.interceptors.request.use((config) => {
  const accessToken = authStore?.getState().auth.accessToken
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const isAuthRequest = /\/auth\/(login|register|token\/refresh|logout)\//.test(
      original?.url ?? '',
    )
    if (error.response?.status !== 401 || !original || original._retried || isAuthRequest) {
      return Promise.reject(error)
    }
    original._retried = true

    if (refreshing) {
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject })
      }).then((token) => {
        original.headers.Authorization = `Bearer ${token}`
        return api(original)
      })
    }

    refreshing = true
    const refreshToken = authStore?.getState().auth.refreshToken
    try {
      if (!refreshToken) throw new Error('No refresh token is available')
      const { data } = await axios.post(
        `${import.meta.env.VITE_API_URL}/auth/token/refresh/`,
        { refresh: refreshToken },
      )
      authStore.dispatch({
        type: 'auth/tokensUpdated',
        payload: { access: data.access, refresh: data.refresh ?? refreshToken },
      })
      settleWaiting(null, data.access)
      original.headers.Authorization = `Bearer ${data.access}`
      return api(original)
    } catch (refreshError) {
      settleWaiting(refreshError)
      authStore?.dispatch({ type: 'auth/sessionCleared' })
      if (window.location.pathname !== '/login') window.location.assign('/login')
      return Promise.reject(refreshError)
    } finally {
      refreshing = false
    }
  },
)

export default api
