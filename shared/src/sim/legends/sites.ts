import { DRAWN, DRAWN_ISLES, SITE, SITES, SiteKind } from '../../data/nature'
import type { MapSize, MapType, Mood } from '../../match'
import { MIDDLE_ISLE } from '../mapgen'
import { pick } from '../nature/luck'
import { tilesAround } from '../nature/places'
import { waysFrom } from '../relicSpots'
import { dist } from '../shots'
import { hasSeen } from '../sight'
import { GameState, Vec, footprintDist } from '../state'

export { DRAWN } from '../../data/nature'
export type { SiteKind } from '../../data/nature'

// Legendární místa: která v zápase jsou, kde leží a kdo o nich ví. Co se na nich děje, má každé ve svém souboru.

export interface Site {
  id: number // z jedné řady s postavami, ať si je příkaz nesplete
  kind: SiteKind
  x: number
  y: number
  radius: number
  unit?: number // postava, která na místě stojí
  readyAt: number // krok, od kdy zase něco dá
  tries: Record<number, number> // kolikrát to kdo zkusil
  taken?: true // už je po všem
}

/** Co o místě ví klient. */
export type SeenSite = Pick<Site, 'id' | 'kind' | 'x' | 'y' | 'radius' | 'readyAt' | 'taken'>

const KINDS = Object.keys(SITES) as SiteKind[]

/** Která místa se v tomhle Rázu a na téhle mapě losují. */
export const allowed = (mood: Mood, map: MapType): SiteKind[] => KINDS.filter((k) => SITES[k].moods.includes(mood) && (map !== 'islands' || SITES[k].isle))

/** Která to tentokrát budou. V Rázu Drsné je obětiště vždycky, chodí z něj obr. */
function draw(state: GameState): SiteKind[] {
  const { mood, mapType } = state.nature!
  const count = mapType === 'islands' ? DRAWN_ISLES : DRAWN[state.map.size as MapSize]
  const left = allowed(mood, mapType)
  const out: SiteKind[] = mood === 'harsh' ? left.splice(left.indexOf('altar'), 1) : []
  while (out.length < count && left.length) out.push(...left.splice(left.indexOf(pick(state, left)), 1))
  return out
}

/** Místa, kam to mají všichni podobně daleko: napřed ta s menším rozdílem, další skupina platí, jen když se do předchozí nevejde. */
function evenSpots({ map, nature }: GameState, ways: readonly Float64Array[]): Vec[][] {
  const { size, starts } = map
  const isles = nature!.mapType === 'islands'
  const mid = (size - 1) / 2
  const out: Vec[][] = SITE.fair.map(() => [])
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      if (isles && (x - mid) ** 2 + (y - mid) ** 2 > MIDDLE_ISLE) continue
      const air = starts.map((s) => dist(s, { x, y }))
      if (Math.min(...air) < SITE.hall) continue
      // na Ostrovech se jede lodí, tam platí vzdušná čára
      const far = isles ? air : ways.map((cost) => cost[y * size + x])
      const group = Math.max(...far) < Infinity ? SITE.fair.findIndex((most) => Math.max(...far) <= Math.min(...far) * most) : -1
      if (group >= 0) out[group].push({ x, y })
    }
  }
  return out
}

/** Vejde se sem místo? Celé leží na volné souši a nic na něm nestojí. */
function fits(state: GameState, at: Vec, radius: number): boolean {
  const { size, tiles } = state.map
  const open = ({ x, y }: Vec): boolean => {
    const t = tiles[y * size + x]
    return !t.blocked && !t.resource && t.terrain !== 'shallow'
  }
  return (
    state.nature!.sites.every((s) => dist(s, at) >= SITE.apart) &&
    tilesAround(state, at, radius).every(open) &&
    state.relics.every((r) => dist(r, at) >= radius + 1.5) &&
    !state.entities.some((e) => footprintDist(e, at.x, at.y) < radius + 1.5)
  )
}

/** Vylosuje legendární místa a rozloží je po mapě. Co se nevejde, vynechá. Losuje jen z náhody přírody, ze semínka mapy je klient nespočítá. */
export function placeSites(state: GameState, ways = waysFrom(state.map)): void {
  const { nature } = state
  if (!nature?.legends) return
  const kinds = draw(state)
  const spots = kinds.length ? evenSpots(state, ways) : []
  for (const kind of kinds) {
    const { radius } = SITES[kind]
    for (const group of spots) {
      // vybírá se rovnou z míst, která vyhovují, takže stačí jeden pokus
      const room = group.filter((at) => fits(state, at, radius))
      if (!room.length) continue
      nature.sites.push({ id: state.nextId++, kind, ...pick(state, room), radius, readyAt: 0, tries: {} })
      break
    }
  }
}

export const siteById = (state: GameState, id: number): Site | undefined => state.nature?.sites.find((s) => s.id === id)

/** Zná hráč místo? Stačí, že někdy viděl jeho kus. */
const knows = (state: GameState, me: number, s: SeenSite): boolean => tilesAround(state, s, s.radius).some((t) => hasSeen(state, me, t.x, t.y))

/** Místa, o kterých hráč ví, a jen to, co o nich vědět smí. */
export function sitesFor(state: GameState, me: number): SeenSite[] {
  const known = state.nature?.sites.filter((s) => knows(state, me, s)) ?? []
  return known.map(({ id, kind, x, y, radius, readyAt, taken }) => ({ id, kind, x, y, radius, readyAt, ...(taken && { taken }) }))
}

/** Legendární místo, do kterého by zasáhla budova. Klient najde jen to, o kterém ví. */
export function siteUnder(state: GameState, gx: number, gy: number, radius: number): SeenSite | undefined {
  const gap = (a: number, b: number): number => Math.max(0, Math.abs(a - b) - radius)
  return (state.nature?.sites ?? state.seenSites).find((s) => gap(s.x, gx) ** 2 + gap(s.y, gy) ** 2 <= s.radius ** 2)
}
