import { create } from 'zustand'
import { localStorageKey } from '@/constants/localStorage'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getServiceHub } from '@/hooks/useServiceHub'
import type { CatalogModel } from '@/services/models/types'
import { sanitizeModelId } from '@/lib/utils'

// Zustand store for model sources
type ModelSourcesState = {
  sources: CatalogModel[]
  error: Error | null
  loading: boolean
  fetchSources: () => Promise<void>
}

// Check the fields the Hub relies on before replacing a usable snapshot.
function isUsableModel(model: CatalogModel): boolean {
  return (
    typeof model?.model_name === 'string' &&
    model.model_name.trim() !== '' &&
    Number.isSafeInteger(model.downloads) &&
    model.downloads >= 0 &&
    (model.description == null || typeof model.description === 'string') &&
    (model.developer == null || typeof model.developer === 'string') &&
    (model.quants == null ||
      (Array.isArray(model.quants) &&
        model.quants.every(
          (quant) =>
            typeof quant?.model_id === 'string' &&
            sanitizeModelId(quant.model_id).length > 0 &&
            typeof quant.path === 'string' &&
            quant.path.trim() !== '' &&
            typeof quant.file_size === 'string' &&
            quant.file_size.trim() !== ''
        )))
  )
}

function isUsableCatalog(sources: unknown): sources is CatalogModel[] {
  return Array.isArray(sources) && sources.every(isUsableModel)
}

// The Hub and model detail pages can refresh the same store concurrently.
// Only the latest request owns loading/error. An earlier success is still
// useful until a newer request actually supplies a usable catalog.
let latestRequest = 0
let latestSuccess = 0

export const useModelSources = create<ModelSourcesState>()(
  persist(
    (set) => ({
      sources: [],
      error: null,
      loading: false,
      fetchSources: async () => {
        const request = ++latestRequest
        set({ loading: true, error: null })
        try {
          const catalog = await getServiceHub().models().fetchModelCatalog()
          if (request < latestSuccess) return
          const validModels = Array.isArray(catalog) ? catalog.filter(isUsableModel) : []
          if (!validModels.length) throw new Error('Invalid model catalog')

          const newSources = validModels
            .filter((model) => IS_MACOS || model.library_name !== 'mlx')
            .map((model) => ({
              ...model,
              quants: model.quants?.map((quant) => ({
                ...quant,
                model_id: sanitizeModelId(quant.model_id),
              })),
              is_mlx: model.library_name === 'mlx',
            }))

          if (newSources.length) {
            latestSuccess = request
            set(request === latestRequest
              ? { sources: newSources, loading: false }
              : { sources: newSources })
          } else if (request === latestRequest) {
            set({ loading: false })
          }
        } catch (error) {
          if (request !== latestRequest) return
          set({ error: error as Error, loading: false })
        }
      },
    }),
    {
      // Kept in webview localStorage, not the backend settings store: this is a
      // re-fetchable network cache (the full Hub catalog, ~500 KB), not a user
      // setting. Persisting it to settings.json rewrote the whole file on every
      // Hub visit. localStorage is synchronous, so no skipHydration needed.
      name: localStorageKey.modelSources,
      partialize: ({ sources }) => ({ sources }),
      // Older snapshots also contain loading and error from the previous session.
      merge: (persisted, current) => {
        const sources = (persisted as Partial<ModelSourcesState> | undefined)?.sources
        return isUsableCatalog(sources) ? { ...current, sources } : current
      },
      storage: createJSONStorage(() => ({
        getItem: (key) => localStorage.getItem(key),
        removeItem: (key) => localStorage.removeItem(key),
        setItem: (key, value) => {
          try {
            localStorage.setItem(key, value)
          } catch {
            // A full or disabled cache must not interrupt in-memory updates.
          }
        },
      })),
    }
  )
)
