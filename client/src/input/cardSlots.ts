import { TRAINS } from '@shared/constants'
import type { BuildingKind } from '@shared/data/buildings'
import { TECHS, TECH_IDS, TechId } from '@shared/data/techs'
import { UNITS, UnitKind } from '@shared/data/units'
import type { CivId } from '@shared/match'

// Každá věc má v panelu pořád totéž pole, ať má hráč klávesy v ruce. Co národ nemá, po tom zůstane mezera.

/** Horní dvě řady panelu patří nabídce, spodní rozkazům. */
export const OFFER = 10
const ROW = 5

export const BUILD_PAGES: readonly { name: string; short: string; slots: readonly BuildingKind[] }[] = [
  { name: 'Hospodářské stavby', short: 'práce', slots: ['house', 'lumberCamp', 'mill', 'farm', 'miningCamp', 'townCenter', 'market', 'monastery', 'university', 'orloj'] },
  { name: 'Vojenské stavby', short: 'vojsko', slots: ['barracks', 'archeryRange', 'stable', 'blacksmith', 'siegeWorkshop', 'castle', 'watchTower', 'bombardTower', 'wonder', 'dock'] },
  { name: 'Hradby a brány', short: 'hradby', slots: ['palisadeWall', 'palisadeGate', 'stoneWall', 'gate'] },
]

/** Pražský orloj zabere totéž místo jako brněnský, nikdo nemá oba. */
const SAME_PLACE: Partial<Record<BuildingKind, BuildingKind>> = { orlojPraha: 'orloj' }

/** Kde má stavba (první stupeň linie) místo. */
export function buildSlot(kind: BuildingKind): { page: number; at: number } {
  const place = SAME_PLACE[kind] ?? kind
  const page = BUILD_PAGES.findIndex((p) => p.slots.includes(place))
  return { page, at: BUILD_PAGES[page]?.slots.indexOf(place) ?? -1 }
}

const mine = (civ: CivId, owner: string | undefined): boolean => !owner || owner === civ

/** První technologie řady, která se zkoumá v téže budově. */
function rootOf(id: TechId): TechId {
  let root = id
  for (;;) {
    const before = TECHS[root].requires as TechId | undefined
    if (!before || TECHS[before].building !== TECHS[id].building) return root
    root = before
  }
}

export interface BuildingSlots {
  units: Map<UnitKind, number> // první stupně
  techs: Map<TechId, number>
}

const isAge = (t: TechId): boolean => !!TECHS[t].advances

function layout(building: BuildingKind, civ: CivId): BuildingSlots {
  const units = new Map(TRAINS[building].filter((u) => mine(civ, UNITS[u].civ)).map((u, i) => [u, i]))
  const all = TECH_IDS.filter((t) => TECHS[t].building === building && mine(civ, TECHS[t].civ)).sort((a, b) => +isAge(b) - +isAge(a))
  // vylepšení jednotky sedí pod jednotkou, zbytek vyplní volná místa
  const first = units.size ? ROW : 0
  const taken = new Set(units.values()) // přístav má jednotek víc než na řadu
  const place = new Map<TechId, number>()
  for (const t of all) {
    const column = t === rootOf(t) && t.startsWith('up:') ? units.get(TECHS[t].replaces![0] as UnitKind) : undefined
    if (column === undefined || taken.has(first + column) || first + column >= OFFER) continue
    place.set(t, first + column)
    taken.add(first + column)
  }
  for (const t of all) {
    if (t !== rootOf(t) || place.has(t)) continue
    let at = first
    while (taken.has(at)) at++
    place.set(t, at)
    taken.add(at)
  }
  return { units, techs: new Map(all.map((t) => [t, place.get(rootOf(t))!])) }
}

const known = new Map<string, BuildingSlots>()

/** Pole jednotek a výzkumů v panelu budovy. Závisí jen na národu, během hry se nemění. */
export function buildingSlots(building: BuildingKind, civ: CivId): BuildingSlots {
  const key = `${building}|${civ}`
  let slots = known.get(key)
  if (!slots) known.set(key, (slots = layout(building, civ)))
  return slots
}

