import { SIM_HZ } from '../../constants'
import { arenaShift } from '../../data/maps'
import { DRAWN, DRAWN_ISLES, Gift, SITE, SITES, SWORD, SiteKind } from '../../data/nature'
import type { MapSize, MapType, Mood } from '../../match'
import { MIDDLE_ISLE } from '../mapgen'
import { pick } from '../nature/luck'
import type { NatureState } from '../nature'
import { tilesAround } from '../nature/places'
import { waysFrom } from '../relicSpots'
import { dist } from '../shots'
import { seesTile } from '../sight'
import { GameState, Vec, footprintDist } from '../state'
import { giantAbout } from '../wild'
import { wrathOf } from './altar'
import { pulling } from './sword'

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
  taken?: true // už je po všem, u meče dokud žije hrdina
  pull?: { by: number; since: number; last: number } // kdo táhne meč, od kterého kroku a kdy u něj stál naposledy
  rest?: Record<number, number> // krok, od kdy ho hráč smí zkusit znovu
  blest?: { player: number; gift: Gift; since: number; until: number } // komu bůh u obětiště žehná
  inside?: 'gold' | 'soldiers' // co skrývá trojský kůň, klient se to nesmí dozvědět
  knockAt?: number // krok, kdy z něj zase zaťukají, jen s vojáky
  nearSince?: number // krok, od kdy je u spící saně pořád někdo
  calmSince?: number // krok, od kdy je vzbuzená saň zase doma a nikoho nehoní
}

/** Co o místě ví klient. U meče je `readyAt` jen jeho vlastní čekání a `busy` krok, kdy skončí pokus, který tam právě běží. `numb` = saň teď nejde vzbudit. */
export type SeenSite = Pick<Site, 'id' | 'kind' | 'x' | 'y' | 'radius' | 'readyAt' | 'taken'> & { busy?: number; numb?: true } & SeenAltar
/** U obětiště: jeho šance, že boha urazí, do kdy bůh někomu žehná, čím, když jemu, a že v Rázu Drsné oběti nepřijímá. */
interface SeenAltar {
  wrath?: number
  bless?: number
  gift?: Gift
  closed?: true
}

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

/** Dlaždice a kolikrát dál to na ni má nejvzdálenější hráč než nejbližší, po zemi (Infinity = někdo nedojde) a vzdušnou čarou. */
interface Spot extends Vec {
  ratio: number
  air: number
  reach: number // kolik hráčů tam na začátku dojde, na Ostrovech doplují všichni
}

const spread = (far: readonly number[]): number => (Math.max(...far) < Infinity ? Math.max(...far) / Math.min(...far) : Infinity)

/** Dlaždice dost daleko od všech Town Center. */
function spotsOn({ map, nature }: GameState, ways: readonly Float64Array[]): Spot[] {
  const { size, starts } = map
  const isles = nature!.mapType === 'islands'
  const mid = (size - 1) / 2
  const hall = SITE.hall + arenaShift(nature!.mapType, { size, starts })
  const out: Spot[] = []
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      if (isles && (x - mid) ** 2 + (y - mid) ** 2 > MIDDLE_ISLE) continue
      const far = starts.map((s) => dist(s, { x, y }))
      if (Math.min(...far) < hall) continue
      const air = spread(far)
      // na Ostrovech se jede lodí, tam platí vzdušná čára
      const walk = isles ? far : ways.map((cost) => cost[y * size + x])
      out.push({ x, y, air, ratio: spread(walk), reach: walk.filter((d) => d < Infinity).length })
    }
  }
  return out
}

/** Leží místo celé na volné souši a není pod ním relikvie? */
function isOpen(state: GameState, at: Vec, radius: number): boolean {
  const { size, tiles } = state.map
  const free = ({ x, y }: Vec): boolean => {
    const t = tiles[y * size + x]
    return !t.blocked && !t.resource && t.terrain !== 'shallow'
  }
  return tilesAround(state, at, radius).every(free) && state.relics.every((r) => dist(r, at) > radius)
}

/** Vejde se sem místo i s odstupem od ostatních míst, relikvií a zvířat? */
const fits = (state: GameState, at: Vec, radius: number): boolean =>
  state.nature!.sites.every((s) => dist(s, at) >= SITE.apart) &&
  isOpen(state, at, radius) &&
  state.relics.every((r) => dist(r, at) >= radius + 1.5) &&
  !state.entities.some((e) => footprintDist(e, at.x, at.y) < radius + 1.5)

/** Bez obětiště by v Rázu Drsné nepřišel obr a na Ostrovech je místo jen jedno. Ta být musí, i když to má někdo o hodně dál. */
const isMust = ({ mood, mapType }: NatureState, kind: SiteKind): boolean => mapType === 'islands' || (mood === 'harsh' && kind === 'altar')

/** Z čeho se vybírá: co projde nejpřísnějším pravidlem, podle kterého se místo vejde. Které být musí, dostane aspoň nejspravedlivější volnou dlaždici. */
function roomFor(state: GameState, spots: readonly Spot[], kind: SiteKind): Spot[] {
  const { radius } = SITES[kind]
  for (const most of SITE.fair) {
    const room = spots.filter((at) => at.ratio <= most && fits(state, at, radius))
    if (room.length) return room
  }
  if (!isMust(state.nature!, kind)) return []
  // těsná mapa: odstup od relikvií a zvířat neplatí, a když se nikam nedostanou všichni pěšky,
  // bere se, kam jich dojde nejvíc, a mezi tím rozhodne vzdušná čára
  const free = spots.filter((at) => isOpen(state, at, radius))
  const most = free.reduce((max, at) => Math.max(max, at.reach), 0)
  const open = free.filter((at) => at.reach === most)
  const by = most === state.map.starts.length ? 'ratio' : 'air'
  const best = open.reduce((min, at) => Math.min(min, at[by]), Infinity)
  return open.filter((at) => at[by] === best)
}

/** Vylosuje legendární místa a rozloží je po mapě. Co se nevejde, vynechá. Losuje jen z náhody přírody, ze semínka mapy je klient nespočítá. */
export function placeSites(state: GameState, ways = waysFrom(state.map)): void {
  const { nature } = state
  if (!nature?.legends) return
  const kinds = draw(state)
  const spots = kinds.length ? spotsOn(state, ways) : []
  for (const kind of kinds) {
    const room = roomFor(state, spots, kind)
    if (!room.length) continue
    const { x, y } = pick(state, room)
    nature.sites.push({ id: state.nextId++, kind, x, y, radius: SITES[kind].radius, readyAt: 0, tries: {} })
  }
}

export const siteById = (state: GameState, id: number): Site | undefined => state.nature?.sites.find((s) => s.id === id)

/** Vidí hráč právě teď aspoň kus místa? */
export function sees(state: GameState, me: number, s: Pick<Site, 'x' | 'y' | 'radius'>): boolean {
  const { size } = state.map
  const { x: cx, y: cy, radius } = s
  // ptá se každý krok za každého hráče, proto bez seznamu dlaždic
  for (let y = Math.max(0, Math.ceil(cy - radius)); y <= Math.min(size - 1, cy + radius); y++) {
    for (let x = Math.max(0, Math.ceil(cx - radius)); x <= Math.min(size - 1, cx + radius); x++) if (Math.hypot(x - cx, y - cy) <= radius && seesTile(state, me, x, y)) return true
  }
  return false
}

/** Co navíc smí hráč vědět o obětišti. Čím bůh žehná soupeři, se nedozví. */
function altarFor(state: GameState, me: number, { blest }: Site): SeenAltar {
  const now = blest && blest.until > state.tick ? blest : undefined
  return { wrath: wrathOf(state, me), ...(now && { bless: now.until }), ...(now?.player === me && { gift: now.gift }), ...(state.nature!.mood === 'harsh' && { closed: true }) }
}

/** Místa, o kterých hráč ví, a jen to, co o nich vědět smí. Co je v mlze, je takové, jaké ho viděl naposledy. */
export function sitesFor(state: GameState, me: number): SeenSite[] {
  const { nature } = state
  if (!nature?.legends) return [] // i bez jediného místa si hráč může pamatovat to, které už není
  const seen = nature.sites.filter((s) => sees(state, me, s))
  const now = seen.map((s): SeenSite => {
    const { id, kind, x, y, radius, readyAt, taken, rest } = s
    const pull = pulling(state, s)
    return { id, kind, x, y, radius, readyAt: rest?.[me] ?? readyAt, ...(taken && { taken }), ...(pull && { busy: pull.since + SWORD.takes * SIM_HZ }), ...(kind === 'lair' && !taken && giantAbout(state) && { numb: true as const }), ...(kind === 'altar' && altarFor(state, me, s)) }
  })
  const before = (nature.known[me] ?? []).filter((s) => !seen.some((o) => o.id === s.id) && !sees(state, me, s))
  return [...now, ...before].sort((a, b) => a.id - b.id)
}

/** Každý si zapamatuje, co z míst právě vidí, jen ne jak tvrdě saň spí, to se mění. Paměť je ve stavu hry, takže o ni nepřijde ani ten, kdo vypadl. */
export function rememberSites(state: GameState): void {
  const { nature, players } = state
  if (nature?.legends) nature.known = players.map((p) => sitesFor(state, p.id).map(({ numb, ...site }) => site))
}

/** Legendární místo, do kterého by zasáhla budova. Klient najde jen to, o kterém ví. */
export function siteUnder(state: GameState, gx: number, gy: number, radius: number): SeenSite | undefined {
  const gap = (a: number, b: number): number => Math.max(0, Math.abs(a - b) - radius)
  return (state.nature?.sites ?? state.seenSites).find((s) => gap(s.x, gx) ** 2 + gap(s.y, gy) ** 2 <= s.radius ** 2)
}
