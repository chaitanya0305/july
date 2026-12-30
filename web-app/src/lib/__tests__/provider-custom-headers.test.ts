import { describe, it, expect } from 'vitest'
import {
  customHeaderRowsFor,
  customHeadersEqual,
  customHeadersSecretKey,
  hasHeaderCaseInsensitive,
  isValidHeaderName,
  isValidHeaderValue,
  mergeCustomHeaders,
  normalizeCustomHeaders,
  parseCustomHeadersSecret,
  persistedCustomHeaders,
  secretCustomHeaders,
  setHeaderCaseInsensitive,
} from '../provider-custom-headers'

describe('isValidHeaderName', () => {
  it('accepts RFC token characters', () => {
    expect(isValidHeaderName('X-Portkey-Api-Key')).toBe(true)
    expect(isValidHeaderName('anthropic-version')).toBe(true)
    expect(isValidHeaderName('x_tracking.id')).toBe(true)
  })

  it('rejects names fetch would throw on', () => {
    expect(isValidHeaderName('')).toBe(false)
    expect(isValidHeaderName('X Custom')).toBe(false)
    expect(isValidHeaderName('X-Custom:')).toBe(false)
    expect(isValidHeaderName('Prox(y)')).toBe(false)
    expect(isValidHeaderName('ünïcode')).toBe(false)
  })
})

describe('isValidHeaderValue', () => {
  it('rejects line breaks', () => {
    expect(isValidHeaderValue('Bearer abc.def')).toBe(true)
    expect(isValidHeaderValue('')).toBe(true)
    expect(isValidHeaderValue('a\nb')).toBe(false)
    expect(isValidHeaderValue('a\r\nb')).toBe(false)
  })

  it('rejects NUL and characters above U+00FF, which fetch throws on', () => {
    expect(isValidHeaderValue('a\u0000b')).toBe(false)
    expect(isValidHeaderValue('a\u2014b')).toBe(false) // em dash
    expect(isValidHeaderValue('\u201ctoken\u201d')).toBe(false) // smart quotes
    expect(isValidHeaderValue('key-\u{1F511}')).toBe(false) // emoji
    // Tabs and Latin-1 characters are fine for fetch.
    expect(isValidHeaderValue('a\tb')).toBe(true)
    expect(isValidHeaderValue('caf\u00e9 \u00ff')).toBe(true)
  })

  it('agrees with what Headers accepts', () => {
    for (const value of [
      'Bearer abc',
      'a\tb',
      'caf\u00e9',
      'a\u0000b',
      'a\u2014b',
      'a\nb',
    ]) {
      let accepted = true
      try {
        new Headers({ 'X-Test': value })
      } catch {
        accepted = false
      }
      expect(isValidHeaderValue(value)).toBe(accepted)
    }
  })
})

describe('normalizeCustomHeaders', () => {
  it('trims and drops blank rows', () => {
    expect(
      normalizeCustomHeaders([
        { header: '  X-Trace  ', value: '  abc ' },
        { header: '', value: 'ignored' },
        { header: '   ', value: '' },
      ])
    ).toEqual([{ header: 'X-Trace', value: 'abc' }])
  })

  it('drops rows with an invalid name or a multi-line value', () => {
    expect(
      normalizeCustomHeaders([
        { header: 'Bad Name', value: 'v' },
        { header: 'X-Ok', value: 'line1\nline2' },
        { header: 'X-Dash', value: 'a\u2014b' },
        { header: 'X-Keep', value: 'v' },
      ])
    ).toEqual([{ header: 'X-Keep', value: 'v' }])
  })

  it('keeps an empty value so a header can be sent blank', () => {
    expect(normalizeCustomHeaders([{ header: 'X-Empty', value: '' }])).toEqual([
      { header: 'X-Empty', value: '' },
    ])
  })

  it('lets the last duplicate win, case-insensitively, keeping its position', () => {
    expect(
      normalizeCustomHeaders([
        { header: 'X-A', value: '1' },
        { header: 'X-B', value: '2' },
        { header: 'x-a', value: '3' },
      ])
    ).toEqual([
      { header: 'X-B', value: '2' },
      { header: 'x-a', value: '3' },
    ])
  })
})

describe('customHeadersEqual', () => {
  it('treats null, undefined and [] as the same', () => {
    expect(customHeadersEqual(null, undefined)).toBe(true)
    expect(customHeadersEqual([], null)).toBe(true)
  })

  it('compares names, values and order', () => {
    const a = [{ header: 'X-A', value: '1' }]
    expect(customHeadersEqual(a, [{ header: 'X-A', value: '1' }])).toBe(true)
    expect(customHeadersEqual(a, [{ header: 'X-A', value: '2' }])).toBe(false)
    expect(customHeadersEqual(a, [{ header: 'x-a', value: '1' }])).toBe(false)
    expect(
      customHeadersEqual(
        [...a, { header: 'X-B', value: '2' }],
        [{ header: 'X-B', value: '2' }, ...a]
      )
    ).toBe(false)
  })
})

describe('customHeaderRowsFor', () => {
  it('gives one blank row when the provider has no headers', () => {
    expect(customHeaderRowsFor(undefined)).toEqual([{ header: '', value: '' }])
    expect(customHeaderRowsFor([])).toEqual([{ header: '', value: '' }])
  })

  it('copies stored headers into fresh row objects', () => {
    const stored = [{ header: 'X-A', value: '1' }]
    const rows = customHeaderRowsFor(stored)
    expect(rows).toEqual(stored)
    expect(rows[0]).not.toBe(stored[0])
  })
})

describe('custom header secrets', () => {
  const headers = [
    { header: 'anthropic-version', value: '2023-06-01' },
    { header: 'X-Portkey-Api-Key', value: 'pk-secret' },
  ]

  it('keeps only July-shipped headers on disk', () => {
    expect(persistedCustomHeaders('anthropic', headers)).toEqual([
      { header: 'anthropic-version', value: '2023-06-01' },
    ])
    expect(persistedCustomHeaders('openai', headers)).toEqual([])
    expect(persistedCustomHeaders('openai', undefined)).toEqual([])
  })

  it('puts every user-added header in the keyring part', () => {
    expect(secretCustomHeaders('anthropic', headers)).toEqual([
      { header: 'X-Portkey-Api-Key', value: 'pk-secret' },
    ])
    expect(secretCustomHeaders('anthropic', undefined)).toEqual([])
  })

  it('recombines persisted and keyring headers', () => {
    expect(
      mergeCustomHeaders('anthropic', headers, [
        { header: 'x-portkey-api-key', value: 'pk-new' },
        { header: 'X-Other', value: 'v' },
      ])
    ).toEqual([
      { header: 'anthropic-version', value: '2023-06-01' },
      { header: 'x-portkey-api-key', value: 'pk-new' },
      { header: 'X-Other', value: 'v' },
    ])
  })

  it('parses the stored JSON and ignores bad data', () => {
    expect(customHeadersSecretKey('openai')).toBe(
      'provider-custom-headers:openai'
    )
    expect(parseCustomHeadersSecret(null)).toEqual([])
    expect(parseCustomHeadersSecret('not json')).toEqual([])
    expect(parseCustomHeadersSecret('{"header":"X"}')).toEqual([])
    expect(
      parseCustomHeadersSecret(
        JSON.stringify([
          { header: 'X-A', value: '1' },
          { header: 'Bad Name', value: '2' },
          { header: 'X-B', value: 'a\u0000b' },
          null,
        ])
      )
    ).toEqual([{ header: 'X-A', value: '1' }])
  })
})

describe('case-insensitive header merge', () => {
  it('replaces a differently-cased header instead of adding a second one', () => {
    const headers: Record<string, string> = {
      Authorization: 'Bearer key',
      'Content-Type': 'application/json',
    }
    setHeaderCaseInsensitive(headers, 'authorization', 'Custom gw')
    expect(headers).toEqual({
      'Content-Type': 'application/json',
      authorization: 'Custom gw',
    })
    expect(hasHeaderCaseInsensitive(headers, 'AUTHORIZATION')).toBe(true)
    expect(hasHeaderCaseInsensitive(headers, 'x-other')).toBe(false)
  })
})
