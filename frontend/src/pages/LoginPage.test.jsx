import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import authReducer from '../features/auth/authSlice'
import LoginPage from './LoginPage'

describe('LoginPage', () => {
  it('shows client validation when required fields are empty', async () => {
    const store = configureStore({ reducer: { auth: authReducer } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes><Route path="/login" element={<LoginPage />} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your username and password.')
  })
})
