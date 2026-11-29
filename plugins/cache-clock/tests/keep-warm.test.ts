import { expect, test } from 'claude-code/testing'

import { minutesOf } from '../hooks/register'

test('the keep-warm length is read from the answer or the typed argument', async () => {
  expect(minutesOf('40 min (default)')).toBe(40)
  expect(minutesOf('15 min')).toBe(15)
  expect(minutesOf('25')).toBe(25)
  expect(minutesOf('1h')).toBe(60)
  expect(minutesOf('1,5h')).toBe(90)
  // Never past the two-hour ceiling, whatever is typed.
  expect(minutesOf('500')).toBe(120)
  expect(minutesOf('Cancel')).toBeUndefined()
  expect(minutesOf('soon')).toBeUndefined()
  expect(minutesOf('0')).toBeUndefined()
})
