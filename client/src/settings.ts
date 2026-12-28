// Nastavení hráče. Přežije zavření stránky, kdo ho používá, přihlásí se k odběru změn.

export interface Settings {
  cameraSpeed: number // násobek běžné rychlosti
  wasd: boolean // WASD hýbe kamerou místo příkazů
  volumeMaster: number // hlasitosti 0–1
  volumeEffects: number
  volumeAmbient: number
  volumeMusic: number
}

export const DEFAULTS: Readonly<Settings> = {
  cameraSpeed: 1,
  wasd: false,
  volumeMaster: 0.8,
  volumeEffects: 0.8,
  volumeAmbient: 0.5,
  volumeMusic: 0, // hudbu zatím nikdo neposlouchal, hráč si ji zapne sám
}

const RANGE = { cameraSpeed: [0.4, 2.5], volumeMaster: [0, 1], volumeEffects: [0, 1], volumeAmbient: [0, 1], volumeMusic: [0, 1] } as const
const KEY = 'aoe.settings'

type Store = Pick<Storage, 'getItem' | 'setItem'>

function load(store: Store | null): Settings {
  const out = { ...DEFAULTS }
  try {
    const saved = JSON.parse(store?.getItem(KEY) ?? '{}') as Record<string, unknown>
    if (typeof saved.wasd === 'boolean') out.wasd = saved.wasd
    for (const k of Object.keys(RANGE) as (keyof typeof RANGE)[]) {
      const v = saved[k]
      if (typeof v === 'number') out[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], v))
    }
  } catch {
    // poškozený záznam: platí výchozí hodnoty
  }
  return out
}

export function createSettings(store: Store | null) {
  let current = load(store)
  const listeners = new Set<(s: Readonly<Settings>) => void>()
  return {
    get: (): Readonly<Settings> => current,
    set<K extends keyof Settings>(key: K, value: Settings[K]): void {
      current = { ...current, [key]: value }
      try {
        store?.setItem(KEY, JSON.stringify(current))
      } catch {
        // plné nebo zakázané úložiště: platí aspoň do zavření stránky
      }
      for (const fn of listeners) fn(current)
    },
    /** Vrací funkci pro odhlášení. */
    subscribe(fn: (s: Readonly<Settings>) => void): () => void {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

function browserStore(): Store | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null // prohlížeč úložiště zakázal
  }
}

export const settings = createSettings(browserStore())
