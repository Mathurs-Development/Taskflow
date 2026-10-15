import { configureStore } from '@reduxjs/toolkit'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import authReducer, { fetchMe, login, logout, register, sessionCleared, tokensUpdated } from './authSlice'

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const makeStore = () => configureStore({ reducer: { auth: authReducer } })

describe('auth slice', () => {
  beforeEach(() => vi.clearAllMocks())

  it('stores rotated tokens and persists only the refresh token', () => {
    const state = authReducer(undefined, tokensUpdated({ access: 'a1', refresh: 'r1' }))
    expect(state.accessToken).toBe('a1')
    expect(state.refreshToken).toBe('r1')
    expect(localStorage.getItem('refreshToken')).toBe('r1')
  })

  it('clears the session and saved refresh token', () => {
    localStorage.setItem('refreshToken', 'old')
    const state = authReducer({ ...authReducer(undefined, { type: '@@init' }), user: { id: 1 } }, sessionCleared())
    expect(state.user).toBeNull()
    expect(state.accessToken).toBeNull()
    expect(localStorage.getItem('refreshToken')).toBeNull()
  })

  it('logs in and stores the returned user and token pair', async () => {
    api.post.mockResolvedValue({ data: { id: 8, username: 'alex', email: 'a@example.com', access: 'access', refresh: 'refresh' } })
    const store = makeStore()
    await store.dispatch(login({ username: 'alex', password: 'safe-pass' })).unwrap()
    expect(api.post).toHaveBeenCalledWith('/auth/login/', { username: 'alex', password: 'safe-pass' })
    expect(store.getState().auth.user.username).toBe('alex')
    expect(localStorage.getItem('refreshToken')).toBe('refresh')
  })

  it('keeps API validation errors from a failed login', async () => {
    api.post.mockRejectedValue({ response: { data: { detail: ['Invalid credentials.'] } } })
    const store = makeStore()
    const result = await store.dispatch(login({ username: 'alex', password: 'bad' }))
    expect(login.rejected.match(result)).toBe(true)
    expect(store.getState().auth.error.detail[0]).toBe('Invalid credentials.')
  })

  it('registers and saves the refresh token', async () => {
    api.post.mockResolvedValue({ data: { user: { id: 9, username: 'new' }, access: 'access', refresh: 'refresh' } })
    const store = makeStore()
    await store.dispatch(register({ username: 'new', email: 'new@example.com', password: 'secret' })).unwrap()
    expect(store.getState().auth.user.username).toBe('new')
    expect(localStorage.getItem('refreshToken')).toBe('refresh')
  })

  it('fetches the current user with the access token', async () => {
    api.get.mockResolvedValue({ data: { id: 8, username: 'alex', email: 'a@example.com' } })
    const store = makeStore()
    store.dispatch(tokensUpdated({ access: 'access', refresh: 'refresh' }))
    await store.dispatch(fetchMe()).unwrap()
    expect(api.get).toHaveBeenCalledWith('/auth/me/')
    expect(store.getState().auth.user.username).toBe('alex')
  })

  it('calls logout and clears local state', async () => {
    api.post.mockResolvedValue({ data: {} })
    const store = makeStore()
    store.dispatch(tokensUpdated({ access: 'access', refresh: 'refresh' }))
    await store.dispatch(logout()).unwrap()
    expect(api.post).toHaveBeenCalledWith('/auth/logout/', { refresh: 'refresh' })
    expect(store.getState().auth.refreshToken).toBeNull()
  })
})
