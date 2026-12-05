import { describe, expect, it } from 'vitest'
import { homeFor } from './routes'

describe('homeFor', () => {
  it('sends hosts to their overview', () => {
    expect(homeFor('host')).toBe('/host')
  })
})

describe('homeFor admin', () => {
  it('sends admins to the admin overview', () => {
    expect(homeFor('admin')).toBe('/admin')
  })
})
