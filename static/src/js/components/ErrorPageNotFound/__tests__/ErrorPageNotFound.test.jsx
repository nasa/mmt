import {
  MemoryRouter,
  Route,
  Routes
} from 'react-router'
import { render, screen } from '@testing-library/react'
import React from 'react'

import AuthContext from '@/js/context/AuthContext'
import errorLogger from '@/js/utils/errorLogger'

import ErrorPageNotFound from '../ErrorPageNotFound'

vi.mock('@/js/utils/errorLogger')
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    useNavigate: vi.fn(),
    useParams: vi.fn(actual.useParams)
  }
})

const setup = () => {
  const context = {
    login: vi.fn()
  }
  render(
    <AuthContext.Provider value={context}>
      <MemoryRouter initialEntries={['/404']}>
        <Routes>
          <Route path="/404" element={<ErrorPageNotFound />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )

  return {
    context
  }
}

describe('ErrorPageNotFound', () => {
  describe('when a user tries to navigate to a page that does not exist', () => {
    test('renders the 404 page', () => {
      setup()

      expect(screen.getByText('Sorry! The page you were looking for does not exist.')).toBeInTheDocument()
      expect(screen.getByText('mock-uuid')).toBeInTheDocument()

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        expect.any(Error),
        'ErrorPageNotFound',
        'The page you were looking for does not exist.'
      )
    })
  })
})
