// Nastavení hráče. Přežije zavření stránky, kdo ho používá, přihlásí se k odběru změn.

export interface Settings {
  cameraSpeed: number // násobek běžné rychlosti kamery z klávesnice
  wasd: boolean // WASD hýbe kamerou místo příkazů
  edgeScroll: boolean // kamera jede, když je myš u kraje okna
  edgeSpeed: number
  zoomSpeed: number // násobek kroku kolečka
  defaultZoom: number // přiblížení na začátku zápasu
  confirmDemolish: boolean // zeptat se před zbořením a rozpuštěním
  healthBars: HealthBars
  palette: Palette
  statsMode: StatsMode
  lightArt: boolean // obrázky v polovičním rozlišení, čtvrtina paměti grafické karty
  flashes: boolean // blesk smí ozářit celou obrazovku
  uiSize: number // násobek velikosti panelů a písma
  guide: boolean // cíle a rady ve hře proti počítači
  scores: boolean // rozbalené skóre všech hráčů
  muteAll: boolean // hlasitosti pod tím zůstanou, jak byly
  muteMusic: boolean
  chatHidden: boolean
  volumeMaster: number // hlasitosti 0–1
  volumeEffects: number
  volumeAlert: number // poplach při útoku a vzkazy spoluhráčů
  volumeAmbient: number
  volumeMusic: number
}

export type HealthBars = 'always' | 'damaged' | 'selected'
/** `safe` rozliší i barvoslepý hráč, viz palette.ts. */
export type Palette = 'normal' | 'safe'
export type StatsMode = 'normal' | 'military' | 'economy'

/** Paměť zařízení v GB prozradí jen některé prohlížeče. */
export const wantsLightArt = (memory: number | undefined): boolean => memory !== undefined && memory <= 4

export const DEFAULTS: Readonly<Settings> = {
  cameraSpeed: 1,
  wasd: false,
  edgeScroll: true,
  edgeSpeed: 1,
  zoomSpeed: 1,
  defaultZoom: 1,
  confirmDemolish: true,
  healthBars: 'damaged',
  palette: 'normal',
  statsMode: 'normal',
  lightArt: wantsLightArt((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory),
  flashes: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  uiSize: 1,
  guide: true,
  scores: false,
  muteAll: false,
  muteMusic: false,
  chatHidden: false,
  volumeMaster: 0.8,
  volumeEffects: 0.8,
  volumeAlert: 0.8,
  volumeAmbient: 0.5,
  volumeMusic: 0.35, // potichu pod krajinou
}

/** Meze posuvníků. */
export const RANGE = {
  cameraSpeed: [0.4, 2.5],
  edgeSpeed: [0.4, 2.5],
  zoomSpeed: [0.3, 3],
  defaultZoom: [0.5, 2],
  uiSize: [0.85, 1.3],
  volumeMaster: [0, 1],
  volumeEffects: [0, 1],
  volumeAlert: [0, 1],
  volumeAmbient: [0, 1],
  volumeMusic: [0, 1],
} as const
const CHOICES = {
  healthBars: ['always', 'damaged', 'selected'],
  palette: ['normal', 'safe'],
  statsMode: ['normal', 'military', 'economy'],
} as const
const SWITCHES = ['wasd', 'edgeScroll', 'confirmDemolish', 'lightArt', 'flashes', 'guide', 'scores', 'muteAll', 'muteMusic', 'chatHidden'] as const
export type NumberKey = keyof typeof RANGE
export type SwitchKey = (typeof SWITCHES)[number]

const MUSIC_START = 0.4 // kdo má hudbu na nule, po zapnutí tlačítkem ji musí slyšet

/** Slyšitelné hlasitosti, už i se ztlumením. */
export function volumes(s: Readonly<Settings>): Record<'master' | 'effects' | 'alert' | 'ambient' | 'music', number> {
  return {
    master: s.muteAll ? 0 : s.volumeMaster,
    effects: s.volumeEffects,
    alert: s.volumeAlert,
    ambient: s.volumeAmbient,
    music: s.muteMusic ? 0 : s.volumeMusic,
  }
}

/** Co změní tlačítko hudby ve hře. */
export function toggleMusic(s: Readonly<Settings>): Partial<Settings> {
  if (volumes(s).music > 0) return { muteMusic: true }
  return { muteMusic: false, volumeMusic: s.volumeMusic || MUSIC_START }
}

export const showsHealth = (mode: HealthBars, damaged: boolean, selected: boolean): boolean =>
  selected || mode === 'always' || (mode === 'damaged' && damaged)

const KEY = 'aoe.settings'

type Store = Pick<Storage, 'getItem' | 'setItem'>

function load(store: Store | null): Settings {
  const out = { ...DEFAULTS }
  try {
    const saved = JSON.parse(store?.getItem(KEY) ?? '{}') as Record<string, unknown>
    for (const k of SWITCHES) if (typeof saved[k] === 'boolean') out[k] = saved[k]
    for (const k of Object.keys(CHOICES) as (keyof typeof CHOICES)[]) {
      if ((CHOICES[k] as readonly unknown[]).includes(saved[k])) Object.assign(out, { [k]: saved[k] })
    }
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
  const change = (patch: Partial<Settings>): void => {
    current = { ...current, ...patch }
    try {
      store?.setItem(KEY, JSON.stringify(current))
    } catch {
      // plné nebo zakázané úložiště: platí aspoň do zavření stránky
    }
    for (const fn of listeners) fn(current)
  }
  return {
    get: (): Readonly<Settings> => current,
    set<K extends keyof Settings>(key: K, value: Settings[K]): void {
      change({ [key]: value })
    },
    change,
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
