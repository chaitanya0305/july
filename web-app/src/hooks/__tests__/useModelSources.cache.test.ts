import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { localStorageKey } from '@/constants/localStorage'
import { DefaultModelsService } from '@/services/models/default'
import { useModelSources } from '../useModelSources'

vi.mock('@/hooks/useServiceHub', () => ({
  getServiceHub: () => ({ models: () => new DefaultModelsService() }),
}))

const model = { model_name: 'org/model', downloads: 1, description: 'test' }
const quant = { model_id: 'q4', path: 'model.gguf', file_size: '1 GB' }
const cached = { ...model, is_mlx: false }
const key = localStorageKey.modelSources
const request = vi.fn<typeof fetch>()
const refresh = () => useModelSources.getState().fetchSources()

describe('Hub catalog cache', () => {
  beforeEach(() => {
    vi.stubGlobal('MODEL_CATALOG_URL', 'https://example.com/catalog.json')
    vi.stubGlobal('IS_MACOS', false)
    vi.stubGlobal('fetch', request)
    request.mockReset()
    useModelSources.setState({ sources: [cached], loading: false, error: null })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.removeItem(key)
  })

  it.each([
    ['offline', () => Promise.reject(new Error('offline'))],
    ['rate limited', () => new Response(null, { status: 429 })],
    ['invalid JSON', () => new Response('{')],
    ['invalid description', () => Response.json([{ ...model, description: {} }])],
    ['invalid developer', () => Response.json([{ ...model, developer: 3 }])],
    ['missing model name', () => Response.json([{}])],
    ['non-array response', () => Response.json(model)],
    ['empty catalog', () => Response.json([])],
    ['invalid downloads', () => Response.json([{ ...model, downloads: {} }])],
    ['negative downloads', () => Response.json([{ ...model, downloads: -1 }])],
    ['invalid quant', () => Response.json([{ ...model, quants: [{ ...quant, model_id: '' }] }])],
    ['invalid file size', () => Response.json([{ ...model, quants: [{ ...quant, file_size: {} }] }])],
    ['invalid path', () => Response.json([{ ...model, quants: [{ ...quant, path: {} }] }])],
    ['blank path', () => Response.json([{ ...model, quants: [{ ...quant, path: ' ' }] }])],
  ] as const)('keeps the last good catalog when %s', async (_, response) => {
    request.mockImplementationOnce(async () => response())
    await refresh()
    expect(useModelSources.getState().sources).toEqual([cached])
    expect(useModelSources.getState().error).toBeInstanceOf(Error)
    expect(JSON.parse(localStorage.getItem(key)!).state.sources).toEqual([cached])
  })

  it('accepts zero downloads and a valid quant', async () => {
    const next = { ...model, downloads: 0, quants: [quant] }
    request.mockResolvedValueOnce(Response.json([next]))
    await refresh()
    expect(useModelSources.getState().sources).toEqual([{ ...next, is_mlx: false }])
  })

  it.each([true, false])('keeps valid entries in order (cold start: %s)', async (cold) => {
    if (cold) useModelSources.setState({ sources: [] })
    const first = { ...model, model_name: 'org/first' }
    const last = { ...model, model_name: 'org/last' }
    request.mockResolvedValueOnce(Response.json([
      null, first, { ...model, quants: [{}] }, last, { ...model, model_name: ' ' },
    ]))
    await refresh()
    const sources = [first, last].map((entry) => ({ ...entry, is_mlx: false }))
    expect(useModelSources.getState()).toMatchObject({ sources, error: null, loading: false })
    expect(JSON.parse(localStorage.getItem(key)!).state.sources).toEqual(sources)
  })

  it('keeps cached models without an error for a platform-filtered catalog', async () => {
    request.mockResolvedValueOnce(Response.json([{ ...model, library_name: 'mlx' }]))
    await refresh()
    expect(useModelSources.getState()).toMatchObject({ sources: [cached], error: null })
  })

  it('rejects a corrupted cache and recovers after a cold offline start', async () => {
    useModelSources.setState({ sources: [] })
    localStorage.setItem(key, JSON.stringify({ state: { sources: [{}] }, version: 0 }))
    await useModelSources.persist.rehydrate()
    request.mockRejectedValueOnce(new Error('offline'))
    await refresh()
    expect(useModelSources.getState().sources).toEqual([])
    request.mockResolvedValueOnce(Response.json([model]))
    await refresh()
    expect(useModelSources.getState()).toMatchObject({
      sources: [cached], error: null, loading: false,
    })
  })

  it('restores only the catalog from a legacy cache', async () => {
    useModelSources.setState({ sources: [] })
    localStorage.setItem(key, JSON.stringify({
      state: { sources: [cached], loading: true, error: {} }, version: 0,
    }))
    await useModelSources.persist.rehydrate()
    expect(useModelSources.getState()).toMatchObject({
      sources: [cached], loading: false, error: null,
    })
  })

  it('persists a fresh catalog without transient state', async () => {
    const next = { ...model, model_name: 'org/new' }
    request.mockResolvedValueOnce(Response.json([next]))
    await refresh()
    expect(JSON.parse(localStorage.getItem(key)!).state).toEqual({
      sources: [{ ...next, is_mlx: false }],
    })
  })

  it.each([true, false])('ignores a stale refresh (success: %s)', async (success) => {
    let finish!: (response: Response) => void
    request.mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve }))
    const first = refresh()
    const next = { ...model, model_name: 'org/new' }
    request.mockResolvedValueOnce(Response.json([next]))
    await refresh()
    finish(success ? Response.json([model]) : new Response(null, { status: 429 }))
    await first
    expect(useModelSources.getState()).toMatchObject({
      sources: [{ ...next, is_mlx: false }], loading: false, error: null,
    })
  })

  it.each([true, false])('retains the only success on cold start (429 first: %s)', async (failFirst) => {
    useModelSources.setState({ sources: [] })
    let succeed!: (response: Response) => void
    let fail!: (response: Response) => void
    request.mockReturnValueOnce(new Promise<Response>((resolve) => { succeed = resolve }))
    request.mockReturnValueOnce(new Promise<Response>((resolve) => { fail = resolve }))
    const older = refresh()
    const newer = refresh()
    if (failFirst) {
      fail(new Response(null, { status: 429 }))
      await newer
      succeed(Response.json([model]))
    } else {
      succeed(Response.json([model]))
      await older
      expect(useModelSources.getState().loading).toBe(true)
      fail(new Response(null, { status: 429 }))
    }
    await Promise.all([older, newer])
    expect(useModelSources.getState().sources).toEqual([cached])
    expect(useModelSources.getState().loading).toBe(false)
    expect(useModelSources.getState().error?.message).toContain('429')
    expect(JSON.parse(localStorage.getItem(key)!).state.sources).toEqual([cached])
  })

  it('uses the new catalog in memory when storage is full', async () => {
    const previous = localStorage.getItem(key)
    const next = { ...model, model_name: 'org/new' }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    })
    request.mockResolvedValueOnce(Response.json([next]))
    await refresh()
    expect(useModelSources.getState()).toMatchObject({
      sources: [{ ...next, is_mlx: false }], loading: false, error: null,
    })
    expect(localStorage.getItem(key)).toEqual(previous)
  })
})
