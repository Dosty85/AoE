import { SIM_HZ } from '../constants'
import { FOG, HENGE } from '../data/nature'
import type { FogMode } from '../match'
import { sharesSight } from './diplomacy'
import { watchers } from './legends/henge'
import { sightFactor } from './nature/fog'
import { forgetSurvey } from './spots'
import { Entity, Footprint, GameState, Vec, createEntity, entityById, isUnit, reachOf } from './state'
import { defFor } from './stats'
import type { ResourceKind } from '../types'

// Mlha války. Kdo co vidí, rozhoduje jen tenhle soubor: simulace, filtr snapshotů i klient se ptají stejných funkcí.
// Paměť na viděné budovy je ve stavu hry, ne u klienta: hráč o ni nepřijde obnovením stránky, server pozná, kdy místo
// znovu uviděl, a počítačový soupeř i hra bez serveru používají totéž.

export interface Fog {
  mode: FogMode
  /** Kdo dlaždici právě vidí vlastníma očima, bit za hráče. */
  seen: Uint8Array
  /** Kdo ji už někdy viděl, i očima spojence. */
  explored: Uint8Array
  /** Čí oči každý hráč používá, bit za hráče. ALL = vidí všechno. */
  share: number[]
  /** Cizí budovy, které hráč viděl a teď na ně nevidí, tak jak vypadaly naposledy. */
  memory: Map<number, Entity>[]
  /** Kde na zemi hráč viděl relikvie, viz relics.ts. */
  relics: (readonly Vec[])[]
  /** Kdo smí vidět všechno od začátku. */
  seers: readonly number[]
  resources: number[] // dlaždice, na kterých ještě je surovina
  cleared: number[] // vytěžené dlaždice
  knows: Uint8Array // kdo už o vytěžení ví, bit za hráče
  grown: { tile: number; kind: ResourceKind; knows: number }[] // ložiska, která přibyla až za hry, a kdo o nich ví
  rev: number // zvedne se s každou změnou výhledu
  spare: Uint8Array
}

const EVERY = 5 // kroků mezi přepočty výhledu
const SITE_SIGHT = 1 // staveniště vidí jen těsně kolem sebe
const LOST = 3 * SIM_HZ // kroků, po které jednotka honí nepřítele, i když ho nikdo nevidí
const ALL = -1

export function blankFog({ map, players }: GameState, mode: FogMode, seers: readonly number[] = []): Fog {
  const n = map.size * map.size
  return {
    mode,
    seen: new Uint8Array(n),
    explored: new Uint8Array(n),
    share: players.map((p) => 1 << p.id),
    memory: players.map(() => new Map()),
    relics: players.map(() => []),
    seers,
    resources: map.tiles.flatMap((t, i) => (t.resource ? [i] : [])),
    cleared: [],
    knows: new Uint8Array(n),
    grown: [],
    rev: 0,
    spare: new Uint8Array(n),
  }
}

/** Zapne mlhu. Volá se, až když jsou na mapě hráči a jejich základny. Bez ní každý vidí všechno. */
export function startFog(state: GameState, mode: FogMode, seers: readonly number[] = []): void {
  state.fog = blankFog(state, mode, seers)
  look(state, state.fog, shares(state, state.fog))
}

// ---- dotazy ----
const eyesOf = ({ fog }: GameState, player: number): number => (fog && player >= 0 ? (fog.share[player] ?? ALL) : ALL)

export function seesTile(state: GameState, player: number, gx: number, gy: number): boolean {
  const eyes = eyesOf(state, player)
  return eyes === ALL || (state.fog!.seen[gy * state.map.size + gx] & eyes) !== 0
}

/** Zná hráč terén celé mapy? */
export const knowsLand = (state: GameState, player: number): boolean => eyesOf(state, player) === ALL || state.fog!.mode !== 'hidden'

/** Zná hráč terén a suroviny na dlaždici? */
export function isExplored(state: GameState, player: number, gx: number, gy: number): boolean {
  if (knowsLand(state, player)) return true
  return ((state.fog!.explored[gy * state.map.size + gx] >> player) & 1) === 1
}

function visible(seen: Uint8Array, eyes: number, size: number, e: Entity): boolean {
  if (eyes === ALL || (e.owner >= 0 && (eyes >> e.owner) & 1)) return true
  const [cx, cy, [rx, ry]] = [Math.round(e.x), Math.round(e.y), reachOf(e)]
  for (let y = Math.max(0, cy - ry); y <= Math.min(size - 1, cy + ry); y++) {
    for (let x = Math.max(0, cx - rx); x <= Math.min(size - 1, cx + rx); x++) if (seen[y * size + x] & eyes) return true
  }
  return false
}

/** Vidí hráč (nebo jeho spojenec) právě teď jednotku nebo aspoň kus budovy? Příroda vidí všechno. */
export function canSee(state: GameState, player: number, e: Entity): boolean {
  const eyes = eyesOf(state, player)
  return eyes === ALL || visible(state.fog!.seen, eyes, state.map.size, e)
}

/** Všechno, o čem hráč ví: co vidí a cizí budovy, které si pamatuje. Seřazené podle id. Jen ke čtení. */
export function knownTo(state: GameState, player: number): Entity[] {
  if (eyesOf(state, player) === ALL) return state.entities
  const out = state.entities.filter((e) => canSee(state, player, e))
  const live = out.length
  for (const g of state.fog!.memory[player].values()) if (!canSee(state, player, g)) out.push(g)
  return out.length > live ? out.sort((a, b) => a.id - b.id) : out
}

export function knownById(state: GameState, player: number, id: number): Entity | undefined {
  const e = entityById(state, id)
  if (e && canSee(state, player, e)) return e
  const ghost = state.fog?.memory[player]?.get(id)
  return ghost && !canSee(state, player, ghost) ? ghost : undefined
}

/** Vytěžené dlaždice, o kterých hráč ví. Na ostatních pro něj surovina pořád je. */
export function knownCleared({ fog }: GameState, player: number): number[] {
  if (!fog) return []
  return fog.share[player] === ALL ? fog.cleared : fog.cleared.filter((i) => (fog.knows[i] >> player) & 1)
}

/** Přidá na dlaždici ložisko. Kdo ho nevidí, o něm neví. Dlaždice, kde už jednou surovina byla, se nepoužívá. */
export function growResource(state: GameState, tile: number, kind: ResourceKind, amount: number): void {
  Object.assign(state.map.tiles[tile], { resource: kind, amount, blocked: true })
  forgetSurvey(state)
  state.fog?.resources.push(tile)
  state.fog?.grown.push({ tile, kind, knows: 0 })
}

/** Nová ložiska, o kterých hráč ví, i ta, která mezitím někdo vytěžil. */
export function knownGrown({ fog }: GameState, player: number): Fog['grown'] {
  if (!fog) return []
  return fog.share[player] === ALL ? fog.grown : fog.grown.filter((g) => (g.knows >> player) & 1)
}

/** Přibylo na dlaždici ložisko a hráč o něm neví? */
export function secretlyGrown(state: GameState, player: number, gx: number, gy: number): boolean {
  const i = gy * state.map.size + gx
  return !!state.fog?.grown.some((g) => g.tile === i) && !knownGrown(state, player).some((g) => g.tile === i)
}

/** Byla na dlaždici surovina, kterou někdo vytěžil, a hráč o tom neví? */
export function secretlyCleared(state: GameState, player: number, gx: number, gy: number): boolean {
  const i = gy * state.map.size + gx
  return !!state.fog?.cleared.includes(i) && isExplored(state, player, gx, gy) && !knownCleared(state, player).includes(i) && !secretlyGrown(state, player, gx, gy)
}

/** Kolik procent mapy hráč viděl. Počítá se i na odkryté mapě. */
export function exploredPercent({ fog }: GameState, player: number): number {
  if (!fog) return 0
  let n = 0
  for (const bits of fog.explored) n += (bits >> player) & 1
  return Math.round((100 * n) / fog.explored.length)
}

/** Je cíl už moc dlouho z dohledu? Jinak si jednotka zapamatuje, že ho právě vidí. */
export function lostSight(state: GameState, e: Entity, foe: Entity): boolean {
  if (canSee(state, e.owner, foe)) e.seenAt = state.tick
  return state.tick - e.seenAt > LOST
}

// ---- přepočet ----
/** Čí oči kdo používá. Poražený a po zápase každý vidí všechno. */
function shares(state: GameState, fog: Fog): number[] {
  return state.players.map((p) => (fog.mode === 'revealed' || state.over || p.out || fog.seers.includes(p.id) ? ALL : friends(state, p.id)))
}

const friends = (state: GameState, player: number): number =>
  state.players.reduce((bits, o) => (sharesSight(state, player, o.id) ? bits | (1 << o.id) : bits), 0)

/** Kruh kolem půdorysu entity. Dlaždice se počítá, když její střed leží nejvýš půl dlaždice za dohledem. */
function stamp(seen: Uint8Array, size: number, e: Footprint & Pick<Entity, 'owner'>, sight: number): void {
  const [cx, cy, [rx, ry], bit] = [Math.round(e.x), Math.round(e.y), reachOf(e), 1 << e.owner]
  const reach = (sight + 0.5) ** 2
  const far = ry + Math.floor(sight + 0.5)
  for (let y = Math.max(0, cy - far); y <= Math.min(size - 1, cy + far); y++) {
    const dy = Math.max(0, Math.abs(y - cy) - ry)
    const half = rx + Math.floor(Math.sqrt(Math.max(0, reach - dy * dy)))
    const end = y * size + Math.min(size - 1, cx + half)
    for (let i = y * size + Math.max(0, cx - half); i <= end; i++) seen[i] |= bit
  }
}

/** Výhled v mlze. Kdo i jinak vidí nejvýš tak daleko, kolik v ní zbude nejmíň, tomu zůstane. */
const dimmed = (sight: number, factor: number): number => (factor < 1 ? Math.min(sight, Math.max(FOG.least, sight * factor)) : sight)

/** Budova v paměti: jen to, co je na ní vidět zvenku. */
const ghostOf = (b: Entity): Entity =>
  Object.assign(createEntity(b.id, b.owner, b.kind, b.x, b.y), { hp: b.hp, maxHp: b.maxHp, buildLeft: b.buildLeft, face: b.face, axis: b.axis })

function look(state: GameState, fog: Fog, share: number[]): void {
  const { map, players, entities } = state
  const [before, eyesBefore, after] = [fog.seen, fog.share, fog.spare.fill(0)]
  const factor = sightFactor(state)
  for (const e of entities) {
    if (e.owner >= 0) stamp(after, map.size, e, e.buildLeft > 0 ? SITE_SIGHT : dimmed(defFor(state, e).sight, factor))
  }
  const henge = state.nature?.sites.find((s) => s.kind === 'henge')
  if (henge) for (const owner of watchers(state, henge)) stamp(after, map.size, { x: henge.x, y: henge.y, radius: 0, owner }, dimmed(HENGE.sight, factor))
  // kdo co viděl, si pamatují i ti, kdo se právě dívali s ním; padlému už se nic nepřipisuje
  const reveals = new Uint8Array(1 << players.length)
  const eyes = players.map((p) => (p.out ? 0 : friends(state, p.id)))
  for (let bits = 1; bits < reveals.length; bits++) eyes.forEach((mask, p) => (reveals[bits] |= mask & bits ? 1 << p : 0))
  for (let i = 0; i < after.length; i++) if (after[i]) fog.explored[i] |= reveals[after[i]]

  players.forEach(({ id }) => {
    const memory = fog.memory[id]
    if (share[id] === ALL) return memory.clear()
    for (const e of entities) {
      if (isUnit(e.kind) || e.owner === id) continue
      if (visible(before, eyesBefore[id], map.size, e) && !visible(after, share[id], map.size, e)) memory.set(e.id, ghostOf(e))
    }
    for (const [key, g] of memory) if (visible(after, share[id], map.size, g)) memory.delete(key)
  })

  const gone = fog.resources.filter((i) => !map.tiles[i].resource)
  if (gone.length) {
    fog.resources = fog.resources.filter((i) => map.tiles[i].resource)
    fog.cleared.push(...gone)
  }
  for (const i of fog.cleared) fog.knows[i] |= reveals[after[i]]
  for (const g of fog.grown) if (map.tiles[g.tile].resource) g.knows |= reveals[after[g.tile]]

  Object.assign(fog, { seen: after, spare: before, share })
  fog.rev++
}

/** Poslední v kroku. Změna spojenectví, prohra a konec zápasu platí hned, pohyb jednotek několikrát za sekundu. */
export function sightSystem(state: GameState): void {
  const { fog } = state
  if (!fog) return
  const share = shares(state, fog)
  if (state.tick % EVERY === 0 || share.some((bits, i) => bits !== fog.share[i])) look(state, fog, share)
}
