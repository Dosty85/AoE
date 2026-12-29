import { SIM_HZ } from '../../constants'
import { KRAKEN } from '../../data/nature'
import { MatchSettings, NATURES } from '../../match'
import { tileAt } from '../../types'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { dist } from '../shots'
import { seesTile } from '../sight'
import { Entity, GameState, NewsKind, Vec, entityById, spawn } from '../state'
import { afloat } from '../water'
import { mayHarm } from './fair'
import { spoil } from './harm'
import { pick } from './luck'

// Chobotnice: hlídá jedno hluboké místo s rybami a loď, která se tam zdrží, stáhne pod hladinu. Z místa se nehne a jinak nikomu nic nedělá.

/** Co jedna chobotnice hlídá. Celé to zná jen server. */
export interface Den {
  at: Vec | null // null = ještě tu žádná nebyla
  unit: number | null // null = teď tu není
  backAt: number // krok, od kdy smí přijít další
  restUntil: number // krok, do kdy nic nechytá
  full: number // kolik měla HP, když loď chytila
  since: Map<number, number> // která loď je v dosahu a od kterého kroku
}

const LEVELS = Object.keys(NATURES)

/** Kolik chobotnic v zápase bude. Přijdou, až když smí škodit. */
export function densFor({ nature = 'off', mood = 'both', mapType, size }: MatchSettings): Den[] {
  const { from, maps, moods, big } = KRAKEN
  const lives = LEVELS.indexOf(nature) >= LEVELS.indexOf(from) && maps.some((m) => m === mapType) && moods.some((m) => m === mood)
  return Array.from({ length: !lives ? 0 : size >= big ? 2 : 1 }, () => ({ at: null, unit: null, backAt: 0, restUntil: 0, full: 0, since: new Map() }))
}

/** Je tu ještě hejno na hloubce, kam se z břehu nedosáhne? */
function isShoal({ map }: GameState, { x, y }: Vec): boolean {
  const t = tileAt(map, x, y)
  if (t?.terrain !== 'water' || !t.resource) return false
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (tileAt(map, x + a, y + b)?.blocked === false) return false
  return true
}

/** Smí tu hlídat? Ryby tu jsou, je to daleko ode všech Town Center a nehlídá tu jiná. */
function isOpen(state: GameState, at: Vec, others: readonly Vec[]): boolean {
  if (!isShoal(state, at)) return false
  const halls = [...state.map.starts, ...state.entities.filter((e) => e.kind === 'townCenter')]
  return halls.every((h) => dist(h, at) >= KRAKEN.hall) && others.every((o) => dist(o, at) >= KRAKEN.apart)
}

/** Z čeho se vybírá: co projde nejpřísnějším pravidlem, podle kterého se nějaké místo najde, jinak to nejspravedlivější. */
function shoals(state: GameState, others: readonly Vec[]): Vec[] {
  const { size, tiles, starts } = state.map
  const open = tiles.flatMap((t, i) => {
    const at = { x: i % size, y: Math.floor(i / size) }
    if (!t.resource || !isOpen(state, at, others)) return []
    const far = starts.map((s) => dist(s, at))
    return [{ at, ratio: Math.max(...far) / Math.min(...far) }]
  })
  const least = open.reduce((min, o) => Math.min(min, o.ratio), Infinity)
  const most = KRAKEN.fair.find((m) => least <= m) ?? least
  return open.filter((o) => o.ratio <= most).map((o) => o.at)
}

/** Přijde na stejné místo, a když je vylovené nebo u něj vyrostlo město, na jiné. Když žádné není, zkusí to zase za čas. */
function arrive(state: GameState, den: Den): void {
  const others = state.nature!.dens.flatMap((d) => (d === den ? [] : (d.at ?? [])))
  if (!den.at || !isOpen(state, den.at, others)) {
    const open = shoals(state, others)
    den.at = open.length ? pick(state, open) : null
  }
  if (!den.at) {
    den.backAt = state.tick + KRAKEN.back * SIM_HZ
    return
  }
  den.unit = Object.assign(spawn(state, -1, 'kraken', den.at.x, den.at.y), { face: KRAKEN.face }).id
}

/** Loď, kterou smí chytit: čí je, je jedno, jen naložená proklouzne. */
const isPrey = (den: Den, e: Entity): boolean =>
  Math.abs(e.x - den.at!.x) <= KRAKEN.reach && dist(e, den.at!) <= KRAKEN.reach && e.owner >= 0 && e.hp > 0 && !e.garrison.length && afloat(e.kind)

/** Zapíše si, kdo je v dosahu. Kdo odplul, tomu se čas příště počítá znovu. */
function watch(state: GameState, den: Den): Entity[] {
  const near = state.entities.filter((e) => isPrey(den, e))
  den.since = new Map(near.map((e) => [e.id, den.since.get(e.id) ?? state.tick]))
  return near
}

/** Zpráva pro hráče a jeho spojence. */
function report(state: GameState, kind: NewsKind, player: number, at: Vec): void {
  const to = state.players.map((p) => p.id).filter((id) => allied(state, id, player))
  tell(state, kind, player, at, { nature: 'kraken', to })
}

/** Chytí tu, která tu je nejdéle, při shodě s nižším číslem. */
function grab(state: GameState, den: Den, kraken: Entity, near: Entity[]): void {
  const since = (e: Entity): number => den.since.get(e.id)!
  const ripe = near.filter((e) => state.tick - since(e) > KRAKEN.waits * SIM_HZ)
  if (!ripe.length) return
  const ship = ripe.reduce((a, b) => (since(b) < since(a) ? b : a))
  Object.assign(ship, { heldBy: kraken.id, heldUntil: state.tick + KRAKEN.holds * SIM_HZ })
  kraken.target = ship.id
  den.full = kraken.hp
  report(state, 'omen', ship.owner, ship)
}

/** Konec držení, ať skončilo jakkoli. Chvíli pak nic nechytá, ať má loď čas odplout. */
function letGo(state: GameState, den: Den, kraken: Entity, ship: Entity | undefined): void {
  if (ship) Object.assign(ship, { heldBy: null, heldUntil: 0 })
  kraken.target = null
  den.restUntil = state.tick + KRAKEN.rests * SIM_HZ
}

/** Drží loď, dokud jí někdo dost neublíží, nebo ji nestáhne pod hladinu. */
function hold(state: GameState, den: Den, kraken: Entity): void {
  const ship = entityById(state, kraken.target!)
  if (!ship || den.full - kraken.hp >= KRAKEN.frees) return letGo(state, den, kraken, ship)
  if (state.tick < ship.heldUntil) return
  spoil(state, ship, 0)
  report(state, 'lost', ship.owner, ship)
  letGo(state, den, kraken, ship)
}

export function krakenSystem(state: GameState): void {
  for (const den of state.nature!.dens) {
    const kraken = den.unit === null ? undefined : entityById(state, den.unit)
    if (!kraken) {
      if (state.tick >= den.backAt && mayHarm(state)) arrive(state, den)
      continue
    }
    const near = watch(state, den)
    if (kraken.target !== null) {
      hold(state, den, kraken)
      continue
    }
    if (state.tick - kraken.hurtAt >= KRAKEN.heals * SIM_HZ) kraken.hp = kraken.maxHp
    if (state.tick >= den.restUntil && mayHarm(state)) grab(state, den, kraken, near)
  }
}

/** Zabitá pustí loď a majitel poslední rány dostane zlato rovnou, na moři by ležet nemohlo. Za čas přijde nová. */
export function endKraken(state: GameState, kraken: Entity): void {
  const den = state.nature?.dens.find((d) => d.unit === kraken.id)
  if (!den) return
  letGo(state, den, kraken, kraken.target === null ? undefined : entityById(state, kraken.target))
  Object.assign(den, { unit: null, backAt: state.tick + KRAKEN.back * SIM_HZ, restUntil: 0, since: new Map() })
  const killer = state.players[kraken.hurtBy]
  if (!killer) return
  killer.gold += KRAKEN.gold
  report(state, 'prize', killer.id, kraken)
}

/** Má postava `o` nechat být, dokud nedostane rozkaz? Chobotnici ano, jen lodě pomůžou té, kterou jejich strana má v chapadlech. */
export function sparesKraken(state: GameState, e: Entity, o: Entity): boolean {
  if (o.kind !== 'kraken') return false
  const ship = o.target === null ? undefined : entityById(state, o.target)
  return !ship || !afloat(e.kind) || !allied(state, e.owner, ship.owner)
}

/** Hlídaná místa, o kterých hráč ví: vidí na ně, nebo je viděl naposledy. Že bubliny zmizely nebo přibyly, zjistí, až se tam zase podívá. */
export function bubblesFor(state: GameState, me: number): Vec[] {
  const { nature } = state
  if (!nature) return []
  const now = nature.dens.flatMap(({ at, unit }) => (at && unit !== null && seesTile(state, me, at.x, at.y) ? [at] : []))
  const before = (nature.bubbles[me] ?? []).filter((b) => !seesTile(state, me, b.x, b.y) && !now.some((at) => at.x === b.x && at.y === b.y))
  return [...now, ...before]
}

/** Každý si zapamatuje, kde o bublinách ví. Je to ve stavu hry, takže o to nepřijde ani ten, kdo vypadl. */
export function rememberBubbles(state: GameState): void {
  const { nature, players } = state
  if (nature && (nature.dens.length || nature.bubbles.length)) nature.bubbles = players.map((p) => bubblesFor(state, p.id))
}
