import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  MemoryRouter,
  Routes,
  Route,
  useSearchParams
} from 'react-router'

import AdvancedSearchModal from '../AdvancedSearchModal'

// Renders the current URL search string so tests can assert on real navigation (this
// modal doesn't mock useNavigate -- it relies on the real URL to resync its text field,
// which is exactly the behavior under test).
const SearchParamsProbe = () => {
  const [searchParams] = useSearchParams()

  return <div data-testid="search-params-probe">{searchParams.toString()}</div>
}

// Simulates some other part of the page (the main list's own "Clear" button) removing
// advancedQuery from the URL while this modal is closed.
const ClearAdvancedQueryButton = () => {
  const [, setSearchParams] = useSearchParams()

  return (
    <button
      type="button"
      onClick={
        () => setSearchParams((current) => {
          current.delete('advancedQuery')

          return current
        })
      }
    >
      Simulate external clear
    </button>
  )
}

const setup = ({ overrideProps = {}, initialEntries = ['/collections'] } = {}) => {
  const user = userEvent.setup()

  const props = {
    show: true,
    toggleModal: vi.fn(),
    ...overrideProps
  }

  const { container, rerender } = render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route
          path="/:type"
          element={
            (
              <>
                <SearchParamsProbe />
                <ClearAdvancedQueryButton />
                <AdvancedSearchModal {...props} />
              </>
            )
          }
        />
      </Routes>
    </MemoryRouter>
  )

  return {
    container,
    props,
    rerender: (nextProps) => rerender(
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route
            path="/:type"
            element={
              (
                <>
                  <SearchParamsProbe />
                  <ClearAdvancedQueryButton />
                  <AdvancedSearchModal {...props} {...nextProps} />
                </>
              )
            }
          />
        </Routes>
      </MemoryRouter>
    ),
    user
  }
}

describe('when show is false', () => {
  test('does not render the modal', () => {
    setup({
      overrideProps: {
        show: false
      }
    })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('when show is true', () => {
  test('renders the query textarea and the Cancel/Search actions', () => {
    setup()

    expect(screen.getByText('Advanced Search')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument()
  })

  test('pre-fills the query from an already-active ?advancedQuery= filter', () => {
    setup({ initialEntries: ['/collections?advancedQuery=short_name%20%3D%20%22ABC%22'] })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' }))
      .toHaveValue('short_name = "ABC"')
  })

  test('does not show the example queries until "Show examples" is clicked', () => {
    setup()

    expect(screen.queryByText('short_name = "ABC"')).not.toBeInTheDocument()
  })
})

describe('when clicking "Show examples"', () => {
  test('reveals a list of example queries, and clicking it again hides them', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('button', { name: 'Show examples' }))

    expect(screen.getByText('short_name = "ABC"')).toBeInTheDocument()
    expect(screen.getByText('Exact match on a field')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide examples' }))

    expect(screen.queryByText('short_name = "ABC"')).not.toBeInTheDocument()
  })
})

describe('when the Cancel button is clicked', () => {
  test('calls toggleModal with false without navigating', async () => {
    const { props, user } = setup()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(props.toggleModal).toHaveBeenCalledTimes(1)
    expect(props.toggleModal).toHaveBeenCalledWith(false)
    expect(screen.getByTestId('search-params-probe')).toHaveTextContent('')
  })

  test('discards unsaved edits so the next open shows the still-active filter (or blank, if none)', async () => {
    const { rerender, user } = setup()

    await user.type(
      screen.getByRole('textbox', { name: 'Advanced search query' }),
      'short_name = "ABC"'
    )

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    rerender({ show: false })
    rerender({ show: true })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toHaveValue('')
  })
})

describe('when the X close button is clicked', () => {
  test('discards unsaved edits so the next open starts fresh', async () => {
    const { props, rerender, user } = setup()

    await user.type(
      screen.getByRole('textbox', { name: 'Advanced search query' }),
      'short_name = "ABC"'
    )

    await user.click(screen.getByRole('button', { name: /Close/i }))

    expect(props.toggleModal).toHaveBeenCalledWith(false)

    rerender({ show: false })
    rerender({ show: true })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toHaveValue('')
  })
})

describe('when a valid query is submitted', () => {
  test('navigates to ?advancedQuery=<query> and closes the modal', async () => {
    const { props, user } = setup()

    await user.type(
      screen.getByRole('textbox', { name: 'Advanced search query' }),
      'platform.short_name = "MODIS" and not keyword = "snow"'
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(screen.getByTestId('search-params-probe')).toHaveTextContent(
      'advancedQuery=platform.short_name+%3D+%22MODIS%22+and+not+keyword+%3D+%22snow%22'
    )

    expect(props.toggleModal).toHaveBeenCalledWith(false)
  })

  test('reopening shows the now-active filter', async () => {
    const { rerender, user } = setup()

    await user.type(
      screen.getByRole('textbox', { name: 'Advanced search query' }),
      'platform.short_name = "MODIS" and not keyword = "snow"'
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))

    rerender({ show: false })
    rerender({ show: true })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' }))
      .toHaveValue('platform.short_name = "MODIS" and not keyword = "snow"')
  })
})

describe('when an "advancedQuery" is cleared elsewhere (e.g. the main list\'s Clear button)', () => {
  test('the next open shows a blank query instead of the old one', async () => {
    const { rerender, user } = setup({
      initialEntries: ['/collections?advancedQuery=short_name%20%3D%20%22ABC%22']
    })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' }))
      .toHaveValue('short_name = "ABC"')

    rerender({ show: false })
    await user.click(screen.getByRole('button', { name: 'Simulate external clear' }))
    rerender({ show: true })

    expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toHaveValue('')
  })
})

describe('when an invalid query is submitted', () => {
  test('shows the parser error instead of navigating', async () => {
    const { user } = setup()

    await user.type(
      screen.getByRole('textbox', { name: 'Advanced search query' }),
      'not_a_field = "A"'
    )

    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText(/Unknown field 'not_a_field'/)).toBeInTheDocument()
    expect(screen.getByTestId('search-params-probe')).toHaveTextContent('')
  })

  test('clears a previous error once the query is edited again', async () => {
    const { user } = setup()

    const textbox = screen.getByRole('textbox', { name: 'Advanced search query' })

    await user.type(textbox, 'not_a_field = "A"')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText(/Unknown field 'not_a_field'/)).toBeInTheDocument()

    await user.type(textbox, ' ')

    expect(screen.queryByText(/Unknown field 'not_a_field'/)).not.toBeInTheDocument()
  })
})
