import { SIM_HZ } from '../constants'
import { Attack, EntityDef, ShotKind } from '../data/defs'
import type { UnitDef } from '../data/units'
import { hostile } from './diplomacy'
import { speedOf } from './movement'
import { roll } from './rng'
import { Entity, GameState, Shot, Vec, defOf, entityById, footprintDist, isUnit } from './state'
import { civOf, defFor, defUnder } from './stats'
import { isDown, leaveAlone } from './wild'

const SPEED: Record<ShotKind, number> = { arrow: 18, bolt: 22, axe: 16, stone: 6, ball: 28, fire: 10 } // dlaždic za sekundu
const HIT = 0.5 // jak blízko dopadu musí cíl být
const STRAY = 0.4 // koho cizího trefí střela, která minula
const EDGE = 0.5 // díl poškození na kraji plochy a pro další v řadě

const NOBODY = 0 // střela na zem, takové id nikdo nemá

export const dist = (a: Vec, b: Vec): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)

/** Brnění a třídy cíle. Rozložený trebuchet má jiné než složený. */
function shieldOf(state: GameState, e: Entity): Pick<EntityDef, 'armour' | 'classes' | 'classArmor'> {
  const def = defFor(state, e)
  const unpacked = isUnit(e.kind) && e.mode === 'unpacked' ? (def as UnitDef).unpacked : undefined
  return unpacked ? { ...def, ...unpacked } : def
}

/** Kolik zdraví ubere jeden úder. Aspoň jedno ubere vždy. */
export function damageTo(target: Entity, attack: Attack, shield: ReturnType<typeof shieldOf> = defOf(target.kind)): number {
  const { armour, classes, classArmor } = shield
  let extra = 0
  let times = 1
  for (const c of classes) {
    extra += Math.max(0, (attack.bonus?.[c] ?? 0) - (classArmor?.[c] ?? 0))
    times *= attack.versus?.[c] ?? 1
  }
  return Math.max(1, (Math.max(0, attack.damage - armour[attack.type]) + extra) * times)
}

/** Úder i s výhodou proti odvěkému soupeři. Tu mají jen jednotky. */
function damageBy(state: GameState, owner: number, unit: boolean, attack: Attack, target: Entity): number {
  const [me, foe] = [state.players[owner], state.players[target.owner]]
  const rival = unit && me && foe ? civOf(me).rival : undefined
  const spite = rival && rival.civ === foe.civ ? rival.attack : 0
  return damageTo(target, spite ? { ...attack, damage: attack.damage + spite } : attack, shieldOf(state, target))
}

export type Hurt = (state: GameState, target: Entity, damage: number, owner: number, by: Entity | undefined) => void

/** Kde cíl bude za danou dobu, když půjde dál svou cestou. Loď v chapadlech i ležící cestu mají, ale stojí. */
function ahead(state: GameState, e: Entity, seconds: number): Vec {
  if (e.heldBy !== null || isDown(e)) return { x: e.x, y: e.y }
  let left = speedOf(state, e) * seconds
  let at: Vec = { x: e.x, y: e.y }
  for (const p of e.path) {
    const d = dist(at, p)
    if (d >= left) return { x: at.x + ((p.x - at.x) / d) * left, y: at.y + ((p.y - at.y) / d) * left }
    left -= d
    at = { x: p.x, y: p.y }
  }
  return at
}

/** Místo vedle cíle, kam dopadne nepřesná střela. */
function beside(state: GameState, { x, y }: Vec): Vec {
  const side = (): number => (0.6 + roll(state)) * (roll(state) < 0.5 ? -1 : 1)
  return { x: x + side(), y: y + side() }
}

const flightOf = (from: Vec, to: Vec, attack: Attack): number => Math.max(1, Math.round((dist(from, to) / SPEED[attack.shot!]) * SIM_HZ))

/** Vystřelí na místo, na nikoho nemíří. Poškození spočítá až dopad, podle toho, kdo tam bude. */
export function launchAt(state: GameState, e: Entity, { x, y }: Vec, attack: Attack): void {
  state.shots.push({
    id: state.nextId++,
    kind: attack.shot!,
    from: { x: e.x, y: e.y },
    to: { x, y },
    target: NOBODY,
    start: state.tick,
    land: state.tick + flightOf(e, { x, y }, attack),
    damage: attack.damage,
    by: e.id,
    owner: e.owner,
    unit: e.kind,
  })
}

/** Vystřelí. Letí na místo, takže se dá uhnout, a poškození dopadne až se střelou. */
export function launch(state: GameState, e: Entity, target: Entity, attack: Attack): void {
  const flight = flightOf(e, target, attack)
  let to: Vec = { x: target.x, y: target.y }
  if (isUnit(target.kind)) {
    if (attack.lead) to = ahead(state, target, flight / SIM_HZ)
    if (attack.accuracy !== undefined && roll(state) >= attack.accuracy) to = beside(state, to)
  }
  state.shots.push({
    id: state.nextId++,
    kind: attack.shot!,
    from: { x: e.x, y: e.y },
    to,
    target: target.id,
    start: state.tick,
    land: state.tick + flight,
    damage: damageBy(state, e.owner, isUnit(e.kind), attack, target),
    by: e.id,
    owner: e.owner,
    unit: e.kind,
  })
}

/** Koho může střela trefit. Neutrála jen ta, která na něj mířila (`aim`). */
const foesOf = (state: GameState, owner: number, aim: number = NOBODY): Entity[] =>
  state.entities.filter((o) => hostile(state, owner, o.owner) && o.hp > 0 && (!o.neutral || o.id === aim))

/** Plošný zásah: uprostřed naplno, ke kraji slábne na polovinu. S pevným `splash` dostane naplno jen zasažený cíl a ostatní všichni stejně. Kámen zraní i vlastní a spojence, neutrála jen když mířil na něj (`aim`). */
export function blast(state: GameState, at: Vec, owner: number, attack: Attack, hurt: Hurt, by: Entity | undefined, skip?: Entity, aim: number = NOBODY): void {
  const { blast: radius = 0, splash } = attack
  const around = splash === undefined ? attack : { ...attack, damage: splash }
  for (const o of [...state.entities]) {
    if (o === skip || o === by || o.hp <= 0 || (o.neutral && o.id !== aim)) continue
    if (!hostile(state, owner, o.owner) && (!attack.friendlyFire || !isUnit(o.kind))) continue
    const d = footprintDist(o, at.x, at.y)
    if (d > radius) continue
    const full = o.id === aim && d <= HIT
    const fade = splash === undefined ? 1 - (1 - EDGE) * (d / radius) : 1
    hurt(state, o, damageBy(state, owner, true, full ? attack : around, o) * fade, owner, by)
  }
}

/** Kolik zdraví by plocha vzala vlastním a kolik cizím jednotkám. Podle toho se střílí samo, nebo ne. */
export function hurtsOwnMore(state: GameState, e: Entity, target: Entity, attack: Attack): boolean {
  let own = 0
  let foes = 0
  for (const o of state.entities) {
    if ((!isUnit(o.kind) || leaveAlone(o)) && o !== target) continue
    if (footprintDist(o, target.x, target.y) > attack.blast!) continue
    if (!hostile(state, e.owner, o.owner)) own++
    else foes++
  }
  return own > foes
}

/** Střela projde řadou: první dostane naplno, další na přímce polovinu. */
function pierceLine(state: GameState, s: Shot, attack: Attack, hurt: Hurt, by: Entity | undefined): void {
  const length = dist(s.from, s.to)
  if (length === 0) return
  const [ux, uy] = [(s.to.x - s.from.x) / length, (s.to.y - s.from.y) / length]
  const hit = foesOf(state, s.owner, s.target)
    .map((o) => ({ o, along: (o.x - s.from.x) * ux + (o.y - s.from.y) * uy }))
    .filter(({ o, along }) => {
      const at = Math.min(along, attack.range)
      return along > 0 && at >= along - o.radius - HIT && footprintDist(o, s.from.x + ux * at, s.from.y + uy * at) <= HIT
    })
    .sort((a, b) => a.along - b.along || a.o.id - b.o.id)
  hit.forEach(({ o }, i) => hurt(state, o, damageBy(state, s.owner, true, attack, o) * (i ? EDGE : 1), s.owner, by))
}

function land(state: GameState, s: Shot, hurt: Hurt): void {
  const by = entityById(state, s.by)
  const attack = defUnder(state, s.owner, s.unit, by?.hero).attack!
  if (attack.blast) return blast(state, s.to, s.owner, attack, hurt, by, undefined, s.target)
  if (attack.through) return pierceLine(state, s, attack, hurt, by)
  const target = entityById(state, s.target)
  if (target && hostile(state, s.owner, target.owner) && footprintDist(target, s.to.x, s.to.y) <= HIT) return hurt(state, target, s.damage, s.owner, by)
  const stray = foesOf(state, s.owner).find((o) => isUnit(o.kind) && dist(o, s.to) <= STRAY)
  if (stray) hurt(state, stray, damageBy(state, s.owner, isUnit(s.unit), attack, stray), s.owner, by)
}

export function landShots(state: GameState, hurt: Hurt): void {
  if (!state.shots.length) return
  const done = state.shots.filter((s) => s.land <= state.tick)
  if (!done.length) return
  state.shots = state.shots.filter((s) => s.land > state.tick)
  for (const s of done) land(state, s, hurt)
}

/** Úder zblízka i s plochou u beranidel. Pevné poškození okolí má střed v cíli. */
export function smash(state: GameState, e: Entity, target: Entity, attack: Attack, hurt: Hurt): void {
  hurt(state, target, damageBy(state, e.owner, isUnit(e.kind), attack, target), e.owner, e)
  if (attack.blast) blast(state, attack.splash === undefined ? e : target, e.owner, attack, hurt, e, target)
}
