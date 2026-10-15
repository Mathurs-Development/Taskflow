import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import {
  fetchMeRequest,
  loginRequest,
  logoutRequest,
  refreshRequest,
  registerRequest,
} from './authApi'

const savedRefreshToken = localStorage.getItem('refreshToken')

// A persisted refresh token restores sessions but remains readable to JavaScript;
// keeping the short-lived access token only in Redux limits its persistence window.

const tokenPayload = (data) => ({
  user: data.user ?? { id: data.id, username: data.username, email: data.email },
  accessToken: data.access,
  refreshToken: data.refresh,
})

export const register = createAsyncThunk('auth/register', async (values, thunkApi) => {
  try {
    const { data } = await registerRequest(values)
    return tokenPayload(data)
  } catch (error) {
    return thunkApi.rejectWithValue(error.response?.data ?? { detail: 'Registration failed.' })
  }
})

export const login = createAsyncThunk('auth/login', async (values, thunkApi) => {
  try {
    const { data } = await loginRequest(values)
    return tokenPayload(data)
  } catch (error) {
    return thunkApi.rejectWithValue(error.response?.data ?? { detail: 'Login failed.' })
  }
})

export const logout = createAsyncThunk('auth/logout', async (_, thunkApi) => {
  const refresh = thunkApi.getState().auth.refreshToken
  try {
    if (refresh) await logoutRequest(refresh)
  } catch {
    // Clear the local session even if the server has already invalidated the token.
  } finally {
    localStorage.removeItem('refreshToken')
  }
})

export const fetchMe = createAsyncThunk('auth/fetchMe', async (_, thunkApi) => {
  try {
    // Access tokens stay in memory, so restore one from the persisted refresh token on reload.
    let access = thunkApi.getState().auth.accessToken
    let refresh = thunkApi.getState().auth.refreshToken ?? savedRefreshToken
    if (!access && refresh) {
      const { data } = await refreshRequest(refresh)
      access = data.access
      refresh = data.refresh ?? refresh
      thunkApi.dispatch(tokensUpdated({ access, refresh }))
    }
    if (!access) throw new Error('No saved session')
    const { data } = await fetchMeRequest()
    return data
  } catch (error) {
    return thunkApi.rejectWithValue(error.response?.data ?? { detail: error.message })
  }
})

const initialState = {
  user: null,
  accessToken: null,
  refreshToken: savedRefreshToken,
  status: 'idle',
  error: null,
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    tokensUpdated(state, action) {
      state.accessToken = action.payload.access
      state.refreshToken = action.payload.refresh
      if (action.payload.refresh) localStorage.setItem('refreshToken', action.payload.refresh)
    },
    sessionCleared(state) {
      state.user = null
      state.accessToken = null
      state.refreshToken = null
      state.status = 'idle'
      state.error = null
      localStorage.removeItem('refreshToken')
    },
    clearAuthError(state) {
      state.error = null
    },
  },
  extraReducers: (builder) => {
    const addRequest = (thunk) => {
      builder
        .addCase(thunk.pending, (state) => {
          state.status = 'loading'
          state.error = null
        })
        .addCase(thunk.rejected, (state, action) => {
          state.status = 'failed'
          state.error = action.payload ?? action.error.message
        })
    }
    addRequest(register)
    addRequest(login)
    addRequest(fetchMe)
    builder
      .addCase(register.fulfilled, (state, action) => {
        Object.assign(state, action.payload, { status: 'succeeded', error: null })
        localStorage.setItem('refreshToken', action.payload.refreshToken)
      })
      .addCase(login.fulfilled, (state, action) => {
        Object.assign(state, action.payload, { status: 'succeeded', error: null })
        localStorage.setItem('refreshToken', action.payload.refreshToken)
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload
        state.status = 'succeeded'
        state.error = null
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null
        state.accessToken = null
        state.refreshToken = null
        state.status = 'idle'
        state.error = null
      })
  },
})

export const { clearAuthError, sessionCleared, tokensUpdated } = authSlice.actions
export default authSlice.reducer
