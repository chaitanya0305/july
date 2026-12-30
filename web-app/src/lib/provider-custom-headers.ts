/**
 * Custom request headers a user attaches to a remote provider.
 *
 * The settings page edits them as free-form rows; everything that sends a
 * request (model-factory, model listing, the local API server registration)
 * reads `provider.custom_header`. These helpers keep what gets stored valid:
 * a header name that `fetch` rejects would otherwise break every request to
 * the provider.
 */

import { predefinedProviders } from '@/constants/providers'

export type CustomHeaderRow = {
  header: string
  value: string
}

/** Keyring key holding a provider's user-added header values, next to its API keys. */
export function customHeadersSecretKey(providerName: string): string {
  return `provider-custom-headers:${providerName}`
}

/** Header names July ships for a provider itself; their values stay on disk. */
function shippedHeaderNames(providerName: string): Set<string> {
  const shipped =
    (
      predefinedProviders.find((p) => p.provider === providerName) as
        | { custom_header?: ProviderCustomHeader[] }
        | undefined
    )?.custom_header ?? []
  return new Set(shipped.map((h) => h.header.toLowerCase()))
}

/** The part of a provider's custom headers that may be persisted in settings.json. */
export function persistedCustomHeaders(
  providerName: string,
  headers: ReadonlyArray<ProviderCustomHeader> | null | undefined
): ProviderCustomHeader[] {
  const shipped = shippedHeaderNames(providerName)
  return (headers ?? []).filter((h) => shipped.has(h.header.toLowerCase()))
}

/** The user-set headers whose values belong in the OS keyring, not settings.json. */
export function secretCustomHeaders(
  providerName: string,
  headers: ReadonlyArray<ProviderCustomHeader> | null | undefined
): ProviderCustomHeader[] {
  const shipped = shippedHeaderNames(providerName)
  return (headers ?? []).filter((h) => !shipped.has(h.header.toLowerCase()))
}

/** Recombine the headers persisted on disk with the ones loaded from the keyring. */
export function mergeCustomHeaders(
  providerName: string,
  persisted: ReadonlyArray<ProviderCustomHeader> | null | undefined,
  secret: ReadonlyArray<ProviderCustomHeader>
): ProviderCustomHeader[] {
  const byName = new Map<string, ProviderCustomHeader>()
  for (const h of persistedCustomHeaders(providerName, persisted)) {
    byName.set(h.header.toLowerCase(), { ...h })
  }
  for (const h of secret) {
    byName.set(h.header.toLowerCase(), { ...h })
  }
  return [...byName.values()]
}

/** Parse the JSON stored under a provider's header secret; bad data is ignored. */
export function parseCustomHeadersSecret(
  raw: string | null | undefined
): ProviderCustomHeader[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (h): h is ProviderCustomHeader =>
          !!h &&
          typeof h === 'object' &&
          typeof h.header === 'string' &&
          typeof h.value === 'string' &&
          isValidHeaderName(h.header) &&
          isValidHeaderValue(h.value)
      )
      .map((h) => ({ header: h.header, value: h.value }))
  } catch {
    return []
  }
}

/**
 * Set a request header, replacing any existing entry whose name matches only
 * case-insensitively — `fetch` would otherwise join both into one value.
 */
export function setHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string,
  value: string
): void {
  const lower = name.toLowerCase()
  for (const existing of Object.keys(headers)) {
    if (existing !== name && existing.toLowerCase() === lower) {
      delete headers[existing]
    }
  }
  headers[name] = value
}

/** Whether `headers` already carries a header named `name`, in any casing. */
export function hasHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string
): boolean {
  const lower = name.toLowerCase()
  return Object.keys(headers).some((h) => h.toLowerCase() === lower)
}

// RFC 9110 token: the characters `fetch` accepts in a header name.
const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/

export function isValidHeaderName(name: string): boolean {
  return HEADER_NAME_PATTERN.test(name)
}

/**
 * A header value `fetch` accepts: no line breaks or NUL, and only characters
 * up to U+00FF (a pasted smart quote or em dash makes `Headers` throw).
 */
export function isValidHeaderValue(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code === 0x00 || code === 0x0a || code === 0x0d || code > 0xff) {
      return false
    }
  }
  return true
}

export function emptyCustomHeaderRow(): CustomHeaderRow {
  return { header: '', value: '' }
}

/**
 * Turn the editor's rows into what gets persisted on the provider: names are
 * trimmed, blank and invalid rows are dropped, and when two rows share a name
 * (header names are case-insensitive) the last one wins, which is also the
 * order the request builders apply them in.
 */
export function normalizeCustomHeaders(
  rows: ReadonlyArray<CustomHeaderRow>
): ProviderCustomHeader[] {
  const byName = new Map<string, ProviderCustomHeader>()
  for (const row of rows) {
    const header = row.header.trim()
    const value = row.value.trim()
    if (header.length === 0) continue
    if (!isValidHeaderName(header) || !isValidHeaderValue(value)) continue
    const key = header.toLowerCase()
    byName.delete(key)
    byName.set(key, { header, value })
  }
  return [...byName.values()]
}

export function customHeadersEqual(
  a: ReadonlyArray<ProviderCustomHeader> | null | undefined,
  b: ReadonlyArray<ProviderCustomHeader> | null | undefined
): boolean {
  const left = a ?? []
  const right = b ?? []
  if (left.length !== right.length) return false
  return left.every(
    (h, i) => h.header === right[i].header && h.value === right[i].value
  )
}

/** Editor rows for a provider: its stored headers, or one blank row to start with. */
export function customHeaderRowsFor(
  headers: ReadonlyArray<ProviderCustomHeader> | null | undefined
): CustomHeaderRow[] {
  const rows = (headers ?? []).map((h) => ({ header: h.header, value: h.value }))
  return rows.length > 0 ? rows : [emptyCustomHeaderRow()]
}
