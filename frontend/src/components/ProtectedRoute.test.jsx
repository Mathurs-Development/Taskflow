import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import authReducer from '../features/auth/authSlice'
import ProtectedRoute from './ProtectedRoute'

function Location() {
  const location = useLocation()
  return <p>{location.pathname}</p>
}

function renderRoute(user) {
  const store = configureStore({ reducer: { auth: authReducer }, preloadedState: { auth: { ...authReducer(undefined, { type: '@@init' }), user } } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/projects/4']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/projects/:id" element={<p>Secret board</p>} />
          </Route>
          <Route path="/login" element={<Location />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

describe('ProtectedRoute', () => {
  it('redirects logged-out users to login', () => {
    renderRoute(null)
    expect(screen.getByText('/login')).toBeInTheDocument()
  })

  it('renders the protected content for an authenticated user', () => {
    renderRoute({ id: 2, username: 'sam' })
    expect(screen.getByText('Secret board')).toBeInTheDocument()
  })
})
