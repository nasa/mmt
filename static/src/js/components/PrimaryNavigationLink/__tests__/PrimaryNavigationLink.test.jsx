import React from 'react'
import {
  render,
  screen,
  within
} from '@testing-library/react'

import { BrowserRouter, MemoryRouter } from 'react-router'

import PrimaryNavigationLink from '../PrimaryNavigationLink'

const setup = ({
  overrideProps = {}
} = {}) => {
  render(
    <BrowserRouter>
      <PrimaryNavigationLink
        to="/collections"
        title="All Collections"
        {...overrideProps}
      />
    </BrowserRouter>
  )
}

describe('PrimaryNavigationLink', () => {
  test('renders a link inside a list item', () => {
    setup()

    const listitem = screen.getByRole('listitem')

    expect(listitem).toBeInTheDocument()

    expect(within(listitem).getByRole('link')).toBeDefined()
    expect(within(listitem).getByRole('link')).toHaveAttribute('href', '/collections')
  })

  describe('when a tabIndex is defined', () => {
    test('adds a tabIndex', () => {
      setup({
        overrideProps: {
          tabIndex: '0'
        }
      })

      expect(screen.getByRole('link')).toBeDefined()
      expect(screen.getByRole('link')).toHaveAttribute('tabindex', '0')
    })
  })

  describe('when a visible is false', () => {
    test('does not display a listitem', () => {
      setup({
        overrideProps: {
          visible: false
        }
      })

      expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
    })
  })

  describe('when isActive is true', () => {
    test('marks the link as the current page', () => {
      render(
        <MemoryRouter initialEntries={['/collections']}>
          <PrimaryNavigationLink to="/collections" title="All Collections" isActive />
        </MemoryRouter>
      )

      expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'page')
    })
  })

  // Regression check: react-router's own NavLink would otherwise mark this link current too,
  // since the URL still matches its `to` as a prefix -- even though a more specific sibling
  // (e.g. "Bulk Actions" under "/collections/bulk-actions") is the one that should be active.
  describe('when isActive is false even though the URL still matches `to` as a prefix', () => {
    test('does not mark the link as the current page', () => {
      render(
        <MemoryRouter initialEntries={['/collections/bulk-actions']}>
          <PrimaryNavigationLink to="/collections" title="All Collections" isActive={false} />
        </MemoryRouter>
      )

      expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'false')
    })
  })
})
