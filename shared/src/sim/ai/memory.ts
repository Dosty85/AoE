import { UnitKind } from '../../data/units'
import { ResourceKind } from '../../types'
import { Entity, GameState, Vec } from '../state'

export interface Wave {
  ids: number[]
  foe: number // hráč, na kterého jde
  phase: 'march' | 'assault' | 'retreat'
  stage: Vec // kde se před útokem počká na opozdilce
  since: number // tick začátku fáze
  wall?: number // dílek hradby, který probourává
  search?: Vec // kde hledá hlavní budovu, o které ještě neví
}

/** Dlaždice se surovinou a jak daleko je od ní do skladu. */
export interface Source {
  gx: number
  gy: number
  cost: number
}

/** Nejbližší dostupné dlaždice jedné suroviny a kolik jí je na mapě celkem. */
export interface Survey {
  until: number
  drops: number // podle skladů se pozná, že přehled zastaral
  near: Source[]
  total: number
}

/** Z čeho se skládá vojsko. Jmenují se první stupně linií. */
export interface Choice {
  main: UnitKind
  second: UnitKind | null
  at: number // tick, kdy se rozhodl
}

export interface BotMemory {
  waves: Wave[]
  sent: number // kolik vln už vyslal
  nextWave: number // tick, dřív další vlnu nepošle
  danger: { x: number; y: number; until: number }[] // kde na vesničany někdo útočil
  sources: Partial<Record<ResourceKind, Survey>>
  land: { until: number; field: Uint16Array } | null // kam se dá z domova dojít
  dry: number | null // tick, od kdy už nejde nikoho vycvičit
  choice: Choice | null
  met: Map<number, { unit: Entity; at: number }> // cizí jednotky, jak je naposledy viděl
  scout: { id: number; goal: Vec; since: number; back?: boolean } | null // back = už se vrací
  scoutAt: number // tick, dřív dalšího zvěda nepošle
  tried: Vec[] // kam se zvěd ani vlna nedostali
  shiftAt: number // tick, od kdy smí zase přesouvat vesničany mezi surovinami
}

const blank = (): BotMemory => ({ waves: [], sent: 0, nextWave: 0, danger: [], sources: {}, land: null, dry: null, choice: null, met: new Map(), scout: null, scoutAt: 0, tried: [], shiftAt: 0 })

// Paměť visí na stavu zápasu: víc místností ani odveta se nepletou a se zápasem zmizí i ona.
const memories = new WeakMap<GameState, Map<number, BotMemory>>()

export function memoryOf(state: GameState, player: number): BotMemory {
  let all = memories.get(state)
  if (!all) memories.set(state, (all = new Map()))
  let m = all.get(player)
  if (!m) all.set(player, (m = blank()))
  return m
}
