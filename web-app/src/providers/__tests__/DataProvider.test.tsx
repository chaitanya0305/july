import { render, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Stub the build-time define used by DataProvider
;(globalThis as unknown as { UPDATE_CHECK_INTERVAL_MS: number }).UPDATE_CHECK_INTERVAL_MS = 60_000

// Hoisted shared mocks/state
const h = vi.hoisted(() => {
  return {
    setProviders: vi.fn(),
    updateProvider: vi.fn(),
    getProviderByName: vi.fn(),
    providers: [] as Array<Record<string, unknown>>,
    checkForUpdate: vi.fn(),
    setServers: vi.fn(),
    setSettings: vi.fn(),
    setAssistants: vi.fn(),
    setThreads: vi.fn(),
    setThreadsLoading: vi.fn(),
    threadsInStore: {} as Record<string, unknown>,
    markThreadsHydrated: vi.fn(),
    sweepThreadWorkspaces: vi.fn(),
    coworkSessions: [] as Array<{ id: string }>,
    setLastServerModels: vi.fn(),
    setServerPort: vi.fn(),
    setServerStatus: vi.fn(),
    navigate: vi.fn(),
    invoke: vi.fn().mockResolvedValue(undefined),
    isDev: vi.fn().mockReturnValue(false),
    providerHasRemoteApiKeys: vi.fn().mockReturnValue(true),
    providerRemoteApiKeyChain: vi.fn().mockReturnValue(['key-1']),
    eventsOn: vi.fn(),
    eventsOff: vi.fn(),
    localApi: {
      enableOnStartup: false,
      serverHost: '127.0.0.1',
      serverPort: 1337,
      apiPrefix: '/v1',
      apiKey: '',
      trustedHosts: [],
      corsEnabled: true,
      verboseLogs: false,
      proxyTimeout: 0,
      lastServerModels: [] as Array<{ model: string; provider: string }>,
      defaultModelLocalApiServer: null as null | { model: string; provider: string },
    },
  }
})

// Zustand-style hook with getState support
vi.mock('@/hooks/useModelProvider', () => {
  const state = () => ({
    providers: h.providers,
    setProviders: h.setProviders,
    getProviderByName: h.getProviderByName,
    updateProvider: h.updateProvider,
  })
  const useModelProvider = vi.fn(
    (selector?: (s: ReturnType<typeof state>) => unknown) =>
      selector ? selector(state()) : state()
  ) as unknown as {
    (selector?: (s: unknown) => unknown): unknown
    getState: () => ReturnType<typeof state>
  }
  useModelProvider.getState = state
  return { useModelProvider }
})

vi.mock('@/hooks/useExtensionProviders', () => ({
  useExtensionProviders: vi.fn(),
}))
vi.mock('@/hooks/useAppUpdater', () => ({
  useAppUpdater: () => ({ checkForUpdate: h.checkForUpdate }),
}))

vi.mock('@/hooks/useMCPServers', () => ({
  useMCPServers: () => ({ setServers: h.setServers, setSettings: h.setSettings }),
  DEFAULT_MCP_SETTINGS: { foo: 'bar' },
}))

vi.mock('@/hooks/useAssistant', () => ({
  useAssistant: () => ({ setAssistants: h.setAssistants }),
}))

vi.mock('@/lib/agentTools', () => ({
  sweepThreadWorkspaces: h.sweepThreadWorkspaces,
}))
vi.mock('@/hooks/useCoworkSessions', () => ({
  useCoworkSessions: { getState: () => ({ sessions: h.coworkSessions }) },
}))
vi.mock('@/hooks/useThreads', () => {
  const state = () => ({
    setThreads: h.setThreads,
    setThreadsLoading: h.setThreadsLoading,
    threads: h.threadsInStore,
  })
  const useThreads = vi.fn((selector?: (s: unknown) => unknown) =>
    selector ? selector(state()) : state()
  ) as unknown as {
    (selector?: (s: unknown) => unknown): unknown
    getState: () => { threads: Record<string, unknown> }
  }
  useThreads.getState = () => ({
    threads: h.threadsInStore,
    markThreadsHydrated: h.markThreadsHydrated,
  })
  return { useThreads }
})

vi.mock('@/hooks/useLocalApiServer', () => ({
  useLocalApiServer: () => ({
    ...h.localApi,
    setLastServerModels: h.setLastServerModels,
    setServerPort: h.setServerPort,
  }),
}))

vi.mock('@/hooks/useAppState', () => ({
  useAppState: (sel: (s: { setServerStatus: unknown }) => unknown) =>
    sel({ setServerStatus: h.setServerStatus }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
}))

vi.mock('@/lib/utils', () => ({
  isDev: () => h.isDev(),
}))

vi.mock('@/lib/provider-api-keys', () => ({
  providerHasRemoteApiKeys: (p: unknown) => h.providerHasRemoteApiKeys(p),
  providerRemoteApiKeyChain: (p: unknown) => h.providerRemoteApiKeyChain(p),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => h.invoke(...args),
}))

vi.mock('@janhq/core', () => ({
  HUGGINGFACE_TOKEN_SECRET_KEY: 'huggingface',
  AppEvent: { onModelImported: 'onModelImported' },
  events: {
    on: (...a: unknown[]) => h.eventsOn(...a),
    off: (...a: unknown[]) => h.eventsOff(...a),
  },
}))

vi.mock('@/types/events', () => ({
  SystemEvent: { DEEP_LINK: 'deep-link' },
}))

vi.mock('@/constants/routes', () => ({
  route: { hub: { model: '/hub/model' } },
}))

// Override serviceHub per-test needs. We extend the global setup's mock.
const hubState = vi.hoisted(() => ({
  unsubscribe: vi.fn(),
  deeplinkGetCurrent: vi.fn().mockResolvedValue(null),
  deeplinkOnOpenUrl: vi.fn().mockResolvedValue(vi.fn()),
  eventsListen: vi.fn(),
  getProviders: vi.fn().mockResolvedValue([]),
  getMCPConfig: vi.fn().mockResolvedValue({ mcpServers: { a: 1 }, mcpSettings: { s: 1 } }),
  getAssistants: vi.fn().mockResolvedValue([]),
  fetchThreads: vi.fn().mockResolvedValue([]),
  getServerStatus: vi.fn().mockResolvedValue(false),
  setServerRunInBackground: vi.fn().mockResolvedValue(undefined),
  setCloseToTray: vi.fn().mockResolvedValue(undefined),
  startModel: vi.fn().mockResolvedValue(undefined),
  getActiveModels: vi.fn().mockResolvedValue([]),
  startServer: vi.fn().mockResolvedValue(1337),
}))

vi.mock('@/hooks/useServiceHub', () => {
  const hub = {
    providers: () => ({ getProviders: hubState.getProviders }),
    mcp: () => ({ getMCPConfig: hubState.getMCPConfig }),
    assistants: () => ({ getAssistants: hubState.getAssistants }),
    threads: () => ({ fetchThreads: hubState.fetchThreads }),
    deeplink: () => ({
      getCurrent: hubState.deeplinkGetCurrent,
      onOpenUrl: hubState.deeplinkOnOpenUrl,
    }),
    events: () => ({
      listen: (...args: unknown[]) => {
        hubState.eventsListen(...args)
        return Promise.resolve(hubState.unsubscribe)
      },
    }),
    app: () => ({
      getServerStatus: hubState.getServerStatus,
      setServerRunInBackground: hubState.setServerRunInBackground,
      setCloseToTray: hubState.setCloseToTray,
    }),
    models: () => ({
      startModel: hubState.startModel,
      getActiveModels: hubState.getActiveModels,
    }),
  }
  return {
    useServiceHub: () => hub,
    getServiceHub: () => hub,
    initializeServiceHubStore: vi.fn(),
    isServiceHubInitialized: () => true,
  }
})

// Import after mocks
import { DataProvider } from '../DataProvider'
import { useGeneralSetting } from '@/hooks/useGeneralSetting'

const resetHubState = () => {
  hubState.getProviders.mockResolvedValue([])
  hubState.getMCPConfig.mockResolvedValue({ mcpServers: { a: 1 }, mcpSettings: { s: 1 } })
  hubState.getAssistants.mockResolvedValue([])
  hubState.fetchThreads.mockResolvedValue([])
  hubState.getServerStatus.mockResolvedValue(false)
  hubState.getActiveModels.mockResolvedValue([])
  hubState.startServer.mockResolvedValue(1337)
  hubState.startModel.mockResolvedValue(undefined)
  hubState.deeplinkGetCurrent.mockResolvedValue(null)
  hubState.deeplinkOnOpenUrl.mockResolvedValue(vi.fn())
}

describe('DataProvider', () => {
  const originalWindowCore = (window as unknown as { core?: unknown }).core

  beforeEach(() => {
    vi.clearAllMocks()
    resetHubState()
    h.providers = []
    h.threadsInStore = {}
    h.markThreadsHydrated.mockClear()
    h.sweepThreadWorkspaces.mockClear()
    h.coworkSessions = []
    h.isDev.mockReturnValue(false)
    h.providerHasRemoteApiKeys.mockReturnValue(true)
    h.providerRemoteApiKeyChain.mockReturnValue(['key-1'])
    h.invoke.mockResolvedValue(undefined)
    h.localApi.enableOnStartup = false
    h.localApi.defaultModelLocalApiServer = null
    h.localApi.lastServerModels = []
    ;(window as unknown as { core: unknown }).core = {
      api: { startServer: hubState.startServer },
    }
  })

  afterEach(() => {
    ;(window as unknown as { core?: unknown }).core = originalWindowCore
  })

  it('renders null (no DOM output)', () => {
    const { container } = render(<DataProvider />)
    expect(container.firstChild).toBeNull()
  })

  it('hydrates providers, mcp config, assistants, threads on mount', async () => {
    hubState.getProviders.mockResolvedValue([
      { provider: 'openai', active: true, models: [{ id: 'gpt' }], custom_header: [] },
    ])
    hubState.getAssistants.mockResolvedValue([{ id: 'a1' }])
    hubState.fetchThreads.mockResolvedValue([{ id: 't1' }])

    render(<DataProvider />)

    await waitFor(() => {
      expect(hubState.getProviders).toHaveBeenCalled()
      expect(hubState.getMCPConfig).toHaveBeenCalled()
      expect(hubState.getAssistants).toHaveBeenCalled()
      expect(hubState.fetchThreads).toHaveBeenCalled()
    })

    await waitFor(() => {
      expect(h.setProviders).toHaveBeenCalledWith([
        expect.objectContaining({ provider: 'openai' }),
      ])
      expect(h.setServers).toHaveBeenCalledWith({ a: 1 })
      expect(h.setSettings).toHaveBeenCalledWith({ s: 1 })
      expect(h.setAssistants).toHaveBeenCalledWith([{ id: 'a1' }])
      expect(h.setThreads).toHaveBeenCalledWith([{ id: 't1' }])
    })
  })

  it('retries fetchThreads when it throws (backend not ready) and never wipes the list on failure', async () => {
    hubState.fetchThreads
      .mockRejectedValueOnce(new Error('backend not ready'))
      .mockResolvedValueOnce([{ id: 't1' }])

    render(<DataProvider />)

    await waitFor(() => {
      expect(hubState.fetchThreads).toHaveBeenCalledTimes(2)
    })
    // The failed first attempt must not push an empty array.
    expect(h.setThreads).not.toHaveBeenCalledWith([])
    await waitFor(() => {
      expect(h.setThreads).toHaveBeenCalledWith([{ id: 't1' }])
    })
  })

  it('marks the thread list hydrated only after a successful listing (an empty one counts), never on a failed attempt', async () => {
    hubState.fetchThreads
      .mockRejectedValueOnce(new Error('backend not ready'))
      .mockResolvedValueOnce([])
    render(<DataProvider />)
    await waitFor(() => expect(hubState.fetchThreads).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(h.markThreadsHydrated).toHaveBeenCalledTimes(1))
  })

  it('keeps the sandbox of a live Cowork session that has no thread.json yet when sweeping', async () => {
    h.coworkSessions = [{ id: 'live-unsaved' }]
    hubState.fetchThreads.mockResolvedValue([{ id: 't1' }])
    render(<DataProvider />)
    await waitFor(() => expect(h.sweepThreadWorkspaces).toHaveBeenCalledTimes(1))
    expect(h.sweepThreadWorkspaces.mock.calls[0][0].sort()).toEqual(['live-unsaved', 't1'])
  })

  it('never marks the thread list hydrated when every attempt fails', async () => {
    hubState.fetchThreads.mockRejectedValue(new Error('backend not ready'))
    render(<DataProvider />)
    await waitFor(() => expect(hubState.fetchThreads).toHaveBeenCalled())
    expect(h.markThreadsHydrated).not.toHaveBeenCalled()
  })

  it('does not wipe a populated thread list when fetchThreads resolves empty', async () => {
    h.threadsInStore = { t1: { id: 't1' } }
    hubState.fetchThreads.mockResolvedValue([])

    render(<DataProvider />)

    await waitFor(() => {
      expect(hubState.fetchThreads).toHaveBeenCalled()
    })
    expect(h.setThreads).not.toHaveBeenCalled()
  })

  it('writes an empty thread list when the store is also empty', async () => {
    hubState.fetchThreads.mockResolvedValue([])

    render(<DataProvider />)

    await waitFor(() => {
      expect(h.setThreads).toHaveBeenCalledWith([])
    })
  })

  it('gives up after the bounded retries and stops the loading state', async () => {
    vi.useFakeTimers()
    try {
      hubState.fetchThreads.mockRejectedValue(new Error('not ready'))

      render(<DataProvider />)

      // 1 initial attempt + 20 bounded retries (backoff capped at 1s).
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000)
      })
      expect(hubState.fetchThreads).toHaveBeenCalledTimes(21)
      expect(h.setThreads).not.toHaveBeenCalled()
      expect(h.setThreadsLoading).toHaveBeenCalledWith(false)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000)
      })
      expect(hubState.fetchThreads).toHaveBeenCalledTimes(21)
    } finally {
      vi.useRealTimers()
    }
  })

  it('passes DEFAULT_MCP_SETTINGS when mcp config lacks values', async () => {
    hubState.getMCPConfig.mockResolvedValue({})
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.setServers).toHaveBeenCalledWith({})
      expect(h.setSettings).toHaveBeenCalledWith({ foo: 'bar' })
    })
  })

  it('sets assistants to null when service returns empty array', async () => {
    hubState.getAssistants.mockResolvedValue([])
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.setAssistants).toHaveBeenCalledWith(null)
    })
  })

  it('handles assistants service rejection without crashing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    hubState.getAssistants.mockRejectedValue(new Error('boom'))
    render(<DataProvider />)
    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        'Failed to load assistants, keeping default:',
        expect.any(Error),
      )
    })
    warn.mockRestore()
  })

  it('subscribes to deep link system events and cleans up on unmount', async () => {
    const { unmount } = render(<DataProvider />)
    await waitFor(() => {
      expect(hubState.eventsListen).toHaveBeenCalledWith('deep-link', expect.any(Function))
    })
    // Let the listen().then(unsub => unsubscribe = unsub) resolve
    await act(async () => {
      await Promise.resolve()
    })
    unmount()
    expect(hubState.unsubscribe).toHaveBeenCalled()
  })

  it('registers remote providers with the backend for active providers', async () => {
    const fetched = [
      {
        provider: 'openai',
        active: true,
        models: [{ id: 'gpt-4' }],
        custom_header: [{ header: 'X', value: 'Y' }],
        base_url: 'https://api',
      },
      {
        provider: 'llamacpp',
        active: true,
        models: [],
        custom_header: [],
      },
    ]
    hubState.getProviders.mockResolvedValue(fetched)
    // Registration reads the store after setProviders merges the fetched list.
    h.providers = fetched
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith(
        'register_provider_config',
        expect.objectContaining({
          request: expect.objectContaining({
            provider: 'openai',
            api_key: 'key-1',
            models: ['gpt-4'],
          }),
        }),
      )
    })
    // llamacpp should be skipped
    const calls = h.invoke.mock.calls.filter(
      (c) => c[0] === 'register_provider_config' && (c[1] as { request: { provider: string } }).request.provider === 'llamacpp',
    )
    expect(calls.length).toBe(0)
  })

  it('skips registration when provider has no API key chain', async () => {
    h.providerRemoteApiKeyChain.mockReturnValue([])
    h.providers = [
      { provider: 'openai', active: true, models: [], custom_header: [] },
    ]
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.providerRemoteApiKeyChain).toHaveBeenCalled()
    })
    const regCalls = h.invoke.mock.calls.filter((c) => c[0] === 'register_provider_config')
    expect(regCalls.length).toBe(0)
  })

  it('logs provider registration failures without throwing', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.invoke.mockRejectedValue(new Error('nope'))
    const fetched = [
      { provider: 'openai', active: true, models: [], custom_header: [] },
    ]
    hubState.getProviders.mockResolvedValue(fetched)
    h.providers = fetched
    render(<DataProvider />)
    await waitFor(() => {
      expect(err).toHaveBeenCalledWith(
        expect.stringContaining('Failed to register provider openai'),
        expect.any(Error),
      )
    })
    err.mockRestore()
  })

  it('re-seeds keyring custom headers into the provider at boot', async () => {
    const fetched = [
      {
        provider: 'openai',
        active: true,
        models: [{ id: 'gpt' }],
        base_url: 'https://api',
        custom_header: [],
      },
    ]
    h.providers = fetched
    hubState.getProviders.mockResolvedValue(fetched)
    h.invoke.mockImplementation(async (cmd: string, args?: { key?: string }) => {
      if (cmd === 'get_provider_keys') return ['sk-1']
      if (cmd === 'get_secret' && args?.key === 'provider-custom-headers:openai') {
        return JSON.stringify([
          { header: 'X-Portkey-Api-Key', value: 'pk-1' },
        ])
      }
      return undefined
    })

    render(<DataProvider />)

    await waitFor(() => {
      expect(h.updateProvider).toHaveBeenCalledWith(
        'openai',
        expect.objectContaining({
          api_key: 'sk-1',
          custom_header: [{ header: 'X-Portkey-Api-Key', value: 'pk-1' }],
        }),
      )
    })
  })

  it('moves custom header values already in settings storage into the keyring', async () => {
    h.providerHasRemoteApiKeys.mockReturnValue(false)
    const legacyHeaders = [
      { header: 'anthropic-version', value: '2023-06-01' },
      { header: 'X-Portkey-Api-Key', value: 'pk-legacy' },
    ]
    const fetched = [
      {
        provider: 'anthropic',
        active: true,
        models: [],
        base_url: 'https://api.anthropic.com',
        custom_header: legacyHeaders,
      },
    ]
    h.providers = fetched
    hubState.getProviders.mockResolvedValue(fetched)
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'get_provider_keys') return []
      if (cmd === 'get_secret') return null
      return undefined
    })

    render(<DataProvider />)

    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith('set_secret', {
        key: 'provider-custom-headers:anthropic',
        value: JSON.stringify([
          { header: 'X-Portkey-Api-Key', value: 'pk-legacy' },
        ]),
      })
    })
    // The provider is rewritten so the stripped custom_header hits disk.
    await waitFor(() => {
      expect(h.updateProvider).toHaveBeenCalledWith(
        'anthropic',
        expect.objectContaining({
          custom_header: legacyHeaders,
        }),
      )
    })
  })

  // A keyring that keeps state, like the real one: `set_secret` with '' deletes
  // the record (it becomes `delete_provider_keys` on the Rust side).
  const statefulKeyring = (
    initial: Record<string, string>,
    opts: { failReads?: boolean } = {}
  ) => {
    const store = new Map(Object.entries(initial))
    h.invoke.mockImplementation(
      async (cmd: string, args?: { key?: string; value?: string }) => {
        if (cmd === 'get_provider_keys') return []
        if (cmd === 'get_secret') {
          if (opts.failReads) throw new Error('keyring locked')
          return store.get(args!.key!) ?? null
        }
        if (cmd === 'set_secret') {
          if (args!.value) store.set(args!.key!, args!.value)
          else store.delete(args!.key!)
        }
        return undefined
      }
    )
    return store
  }

  // updateProvider that changes what the store hook returns, like Zustand.
  const statefulUpdateProvider = () => {
    h.updateProvider.mockImplementation(
      (name: string, patch: Record<string, unknown>) => {
        h.providers = h.providers.map((p) =>
          p.provider === name ? { ...p, ...patch } : p
        )
      }
    )
  }

  const headerWrites = (key: string) =>
    h.invoke.mock.calls.filter(
      ([cmd, args]) =>
        cmd === 'set_secret' && (args as { key?: string })?.key === key
    )

  it('keeps the custom header values in the keyring across a restart', async () => {
    const key = 'provider-custom-headers:my-gateway'
    const stored = JSON.stringify([{ header: 'X-Token', value: 'secret' }])
    // settings.json holds the stripped headers; the values are in the keyring.
    const gateway = {
      provider: 'my-gateway',
      active: true,
      models: [{ id: 'm' }],
      base_url: 'http://localhost:8000/v1',
      custom_header: [],
    }
    h.providers = [gateway]
    hubState.getProviders.mockResolvedValue([gateway])
    statefulUpdateProvider()
    const keyring = statefulKeyring({ [key]: stored })

    const { rerender } = render(<DataProvider />)

    await waitFor(() => {
      expect(h.updateProvider).toHaveBeenCalledWith(
        'my-gateway',
        expect.objectContaining({
          custom_header: [{ header: 'X-Token', value: 'secret' }],
        })
      )
    })
    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith(
        'register_provider_config',
        expect.anything()
      )
    })
    // The seeded store re-renders the provider effect.
    rerender(<DataProvider />)
    await act(async () => {})

    expect(keyring.get(key)).toBe(stored)
    expect(headerWrites(key)).toEqual([])
  })

  it('leaves the stored header record alone when the keyring read fails at boot', async () => {
    const key = 'provider-custom-headers:my-gateway'
    const stored = JSON.stringify([{ header: 'X-Token', value: 'secret' }])
    const gateway = {
      provider: 'my-gateway',
      active: true,
      models: [{ id: 'm' }],
      custom_header: [],
    }
    h.providers = [gateway]
    hubState.getProviders.mockResolvedValue([gateway])
    statefulUpdateProvider()
    const keyring = statefulKeyring({ [key]: stored }, { failReads: true })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { rerender } = render(<DataProvider />)

    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith(
        'register_provider_config',
        expect.anything()
      )
    })
    rerender(<DataProvider />)
    await act(async () => {})

    expect(keyring.get(key)).toBe(stored)
    expect(headerWrites(key)).toEqual([])
    warn.mockRestore()
  })

  it('deletes the stored header record when the user removes all custom headers', async () => {
    const key = 'provider-custom-headers:openai'
    const stored = JSON.stringify([{ header: 'X-Portkey-Api-Key', value: 'pk-1' }])
    const openai = {
      provider: 'openai',
      active: true,
      models: [{ id: 'gpt' }],
      base_url: 'https://api',
      custom_header: [],
    }
    h.providers = [openai]
    hubState.getProviders.mockResolvedValue([openai])
    statefulUpdateProvider()
    const keyring = statefulKeyring({ [key]: stored })

    const { rerender } = render(<DataProvider />)
    await waitFor(() => {
      expect(h.updateProvider).toHaveBeenCalledWith(
        'openai',
        expect.objectContaining({
          custom_header: [{ header: 'X-Portkey-Api-Key', value: 'pk-1' }],
        })
      )
    })
    rerender(<DataProvider />)
    await act(async () => {})
    expect(keyring.get(key)).toBe(stored)

    // The user removes every header on the provider page.
    h.providers = h.providers.map((p) => ({ ...p, custom_header: [] }))
    rerender(<DataProvider />)

    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith('set_secret', { key, value: '' })
    })
    expect(keyring.has(key)).toBe(false)
  })

  it('stores header edits for a provider without an API key', async () => {
    h.providerHasRemoteApiKeys.mockReturnValue(false)
    const fetched = [
      {
        provider: 'my-gateway',
        active: true,
        models: [],
        base_url: 'http://localhost:8000/v1',
        custom_header: [{ header: 'Authorization', value: 'Bearer gw' }],
      },
    ]
    h.providers = fetched
    hubState.getProviders.mockResolvedValue(fetched)
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'get_provider_keys') return []
      if (cmd === 'get_secret') return null
      return undefined
    })

    render(<DataProvider />)

    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith('set_secret', {
        key: 'provider-custom-headers:my-gateway',
        value: JSON.stringify([{ header: 'Authorization', value: 'Bearer gw' }]),
      })
    })
  })

  it('writes the header secret again after a provider is removed and re-added', async () => {
    h.providerHasRemoteApiKeys.mockReturnValue(false)
    const headers = [{ header: 'X-Token', value: 'secret' }]
    const gateway = {
      provider: 'my-gateway',
      active: true,
      models: [],
      custom_header: headers,
    }
    h.providers = [gateway]
    hubState.getProviders.mockResolvedValue([gateway])
    h.invoke.mockImplementation(async (cmd: string) => {
      if (cmd === 'get_provider_keys') return []
      if (cmd === 'get_secret') return null
      return undefined
    })

    const { rerender } = render(<DataProvider />)
    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith('set_secret', {
        key: 'provider-custom-headers:my-gateway',
        value: JSON.stringify(headers),
      })
    })

    // The provider is removed (its secrets are deleted with it) …
    h.providers = []
    rerender(<DataProvider />)
    await act(async () => {})
    h.invoke.mockClear()

    // … and later added back with the same headers.
    h.providers = [gateway]
    rerender(<DataProvider />)
    await waitFor(() => {
      expect(h.invoke).toHaveBeenCalledWith('set_secret', {
        key: 'provider-custom-headers:my-gateway',
        value: JSON.stringify(headers),
      })
    })
  })

  it('registers a listener for onModelImported events', async () => {
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.eventsOn).toHaveBeenCalledWith('onModelImported', expect.any(Function))
    })
  })

  it('skips update check when in dev mode', async () => {
    h.isDev.mockReturnValue(true)
    render(<DataProvider />)
    // Yield microtasks
    await act(async () => {
      await Promise.resolve()
    })
    expect(h.checkForUpdate).not.toHaveBeenCalled()
  })

  it('checks for no update outside dev until the user turns automatic checks on', async () => {
    vi.useFakeTimers()
    h.isDev.mockReturnValue(false)
    render(<DataProvider />)
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    expect(h.checkForUpdate).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('defers initial update check off mount and schedules periodic checks outside dev', async () => {
    vi.useFakeTimers()
    h.isDev.mockReturnValue(false)
    useGeneralSetting.setState({ autoUpdateCheck: true })
    render(<DataProvider />)
    // Initial check is deferred to idle (setTimeout fallback in jsdom), not on mount
    expect(h.checkForUpdate).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    expect(h.checkForUpdate).toHaveBeenCalledTimes(1)
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    expect(h.checkForUpdate).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
    useGeneralSetting.setState({ autoUpdateCheck: false })
  })

  it('does not start server on mount when enableOnStartup is false', async () => {
    render(<DataProvider />)
    await waitFor(() => {
      expect(hubState.getServerStatus).toHaveBeenCalled()
    })
    expect(h.setServerStatus).not.toHaveBeenCalledWith('pending')
    expect(hubState.startServer).not.toHaveBeenCalled()
  })

  it('reflects an already-running server on boot even when enableOnStartup is false', async () => {
    hubState.getServerStatus.mockResolvedValue(true)
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.setServerStatus).toHaveBeenCalledWith('running')
    })
    expect(hubState.startServer).not.toHaveBeenCalled()
  })

  it('short-circuits when server is already running', async () => {
    h.localApi.enableOnStartup = true
    hubState.getServerStatus.mockResolvedValue(true)
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.setServerStatus).toHaveBeenCalledWith('running')
    })
    expect(hubState.startServer).not.toHaveBeenCalled()
  })

  it('starts default model and local API server when enabled', async () => {
    h.localApi.enableOnStartup = true
    h.localApi.defaultModelLocalApiServer = { model: 'm1', provider: 'openai' }
    h.getProviderByName.mockReturnValue({ provider: 'openai' })
    hubState.getServerStatus.mockResolvedValue(false)
    hubState.startServer.mockResolvedValue(2000)
    hubState.getActiveModels.mockResolvedValue(['m1'])
    h.providers = [{ provider: 'openai', models: [{ id: 'm1' }] }]

    render(<DataProvider />)

    await waitFor(() => {
      expect(h.setServerStatus).toHaveBeenCalledWith('pending')
      expect(hubState.startModel).toHaveBeenCalled()
      expect(hubState.startServer).toHaveBeenCalled()
    })

    await waitFor(() => {
      expect(h.setServerPort).toHaveBeenCalledWith(2000)
      expect(h.setServerStatus).toHaveBeenCalledWith('running')
      expect(h.setLastServerModels).toHaveBeenCalledWith([
        { model: 'm1', provider: 'openai' },
      ])
    })
  })

  it('sets server status to stopped when the startup start fails', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.localApi.enableOnStartup = true
    hubState.getServerStatus.mockResolvedValue(false)
    hubState.startServer.mockRejectedValue(new Error('fail'))
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.setServerStatus).toHaveBeenCalledWith('stopped')
    })
    err.mockRestore()
  })

  it('leaves the status alone when only the status query fails', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    hubState.getServerStatus.mockRejectedValue(new Error('fail'))
    render(<DataProvider />)
    await waitFor(() => {
      expect(err).toHaveBeenCalled()
    })
    expect(h.setServerStatus).not.toHaveBeenCalled()
    err.mockRestore()
  })

  it('navigates to hub model route when handling a valid deep link', async () => {
    const deeplinkUrl = 'jan://host/action/owner/repo'
    hubState.deeplinkGetCurrent.mockResolvedValue([deeplinkUrl])
    render(<DataProvider />)
    await waitFor(() => {
      expect(h.navigate).toHaveBeenCalledWith({
        to: '/hub/model',
        search: { repo: 'owner/repo' },
      })
    })
  })

  it('ignores deep links with insufficient path segments', async () => {
    hubState.deeplinkGetCurrent.mockResolvedValue(['jan://only'])
    render(<DataProvider />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('ignores null deep link payload', async () => {
    hubState.deeplinkGetCurrent.mockResolvedValue(null)
    render(<DataProvider />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(h.navigate).not.toHaveBeenCalled()
  })
})
