import { SIM_HZ } from '../../constants'
import { UNITS } from '../../data/units'
import { Difficulty, MAPS, MapType } from '../../match'
import { allied, hostile } from '../diplomacy'
import { knownTo } from '../sight'
import { Entity, GameState, Player, UnitKind, Vec, isAnimal, isUnit, isWorker } from '../state'
import type { Command } from '../step'
import { BotMemory, memoryOf } from './memory'
import { Profile, Temper, profileOf } from './profile'
import { lastSeen, wildSeen } from './recall'
import { isCenter, isFighter } from './roles'

/** Co má počítač při jednom rozhodnutí před sebou. */
export interface View {
  state: GameState
  me: number
  player: Player
  level: Difficulty
  naval: boolean // na mapě je moře
  apart: boolean // k nepříteli se dá jen po vodě
  profile: Profile
  mem: BotMemory
  send: (cmd: Command) => void
  workers: Entity[] // bez zvěda a těch, kdo šli do posledního útoku nebo pro dar přírody
  army: Entity[]
  built: Entity[]
  sites: Entity[]
  centers: Entity[] // hotové
  home: Vec
  seen: readonly Entity[] // všechno, o čem ví. Nic cizího se odjinud nebere
  foes: Entity[] // kdo je vidět a budovy, které si pamatuje
  wild: Entity[] // kdo je vidět z nepřátel bez hráče: nájezdníci, příšery a smečka
  recalled: Entity[] // nepřátelé, kteří před chvílí zmizeli z očí
  friends: Entity[] // hotové budovy spojenců
  known: Map<string, unknown> // co už se při tomhle rozhodnutí spočítalo, viz once()
}

/** Výsledek, který během jednoho rozhodnutí stačí spočítat jednou. */
export function once<T>(v: View, key: string, compute: () => T): T {
  if (!v.known.has(key)) v.known.set(key, compute())
  return v.known.get(key) as T
}

export const dist = (a: Vec, b: Vec): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)

export const seconds = (state: GameState): number => state.tick / SIM_HZ

/** Je hráč `b` živý nepřítel hráče `a`? Jediné místo, kde se o tom soupeř rozhoduje. */
export const isFoe = (state: GameState, a: number, b: number): boolean => b >= 0 && !state.players[b].out && hostile(state, a, b)

export function look(state: GameState, me: number, level: Difficulty, send: (cmd: Command) => void, temper: Temper = 'balanced', map: MapType = 'arabia', nature = false): View {
  const seen = knownTo(state, me)
  const mine = seen.filter((e) => e.owner === me && e.hp > 0)
  const built = mine.filter((e) => !isUnit(e.kind) && e.buildLeft <= 0)
  const centers = built.filter((e) => isCenter(e.kind))
  const mem = memoryOf(state, me)
  const away = new Set(mem.waves.flatMap((w) => w.ids))
  if (mem.scout) away.add(mem.scout.id)
  for (const g of mem.gifts.values()) for (const id of g.ids) away.add(id)
  const foes = seen.filter((e) => e.hp > 0 && !isAnimal(e.kind) && isFoe(state, me, e.owner))
  const { x, y } = centers[0] ?? built[0] ?? mine[0] ?? state.map.starts[me]
  return {
    state,
    me,
    player: state.players[me],
    level,
    naval: MAPS[map].naval,
    apart: !!MAPS[map].apart,
    profile: profileOf(level, temper),
    mem,
    send: heedful(mem, send),
    workers: mine.filter((e) => isWorker(e) && !away.has(e.id)),
    army: mine.filter((e) => isFighter(e.kind)),
    built,
    sites: mine.filter((e) => !isUnit(e.kind) && e.buildLeft > 0),
    centers,
    home: { x, y },
    seen,
    foes,
    wild: wildSeen(state, me, seen, nature),
    recalled: lastSeen(state, me, mem, foes),
    friends: seen.filter((e) => e.owner >= 0 && e.owner !== me && !isUnit(e.kind) && e.hp > 0 && e.buildLeft <= 0 && allied(state, me, e.owner)),
    known: new Map(),
  }
}

export const isFree = (e: Entity): boolean => e.task === 'idle' && e.target === null && !e.path.length

/** Čeká stranou, než uhodí blesk? Vypadá volně, ale práci má. */
export const dodges = (v: View, e: Entity): boolean => v.mem.dodging.has(e.id)

/** Kdo zrovna uhýbá blesku, toho do rány nic jiného neodvolá. */
function heedful(mem: BotMemory, send: (cmd: Command) => void): (cmd: Command) => void {
  return (cmd) => {
    if (!mem.dodging.size || !('ids' in cmd)) return send(cmd)
    const ids = cmd.ids.filter((id) => !mem.dodging.has(id))
    if (ids.length) send({ ...cmd, ids })
  }
}

/** Kolik jednotek splňujících podmínku se právě cvičí. */
export const queued = (v: View, test: (k: UnitKind) => boolean): number =>
  v.built.reduce((n, b) => n + b.queue.filter((q) => isUnit(q.kind) && test(q.kind)).length, 0)

export const workerCount = (v: View): number => v.workers.length + v.built.reduce((n, b) => n + b.garrison.filter(isWorker).length, 0) + queued(v, (k) => UNITS[k].worker)

export const middle = (es: readonly Vec[]): Vec => ({
  x: es.reduce((n, e) => n + e.x, 0) / es.length,
  y: es.reduce((n, e) => n + e.y, 0) / es.length,
})
