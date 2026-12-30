import { UnitKind } from '../../data/units'
import type { Gift as Goods, NatureKind, SiteKind } from '../../data/nature'
import { ResourceKind } from '../../types'
import type { PlanStep } from '../plan'
import type { Stance } from '../stance'
import { Entity, GameState, Vec } from '../state'

export interface Wave {
  ids: number[]
  foe: number // hráč, na kterého jde
  phase: 'march' | 'assault' | 'retreat'
  stage: Vec // kde se před útokem počká na opozdilce
  since: number // tick začátku fáze
  wall?: number // dílek hradby, který probourává
  search?: Vec // kde hledá hlavní budovu, o které ještě neví
  lair?: number // místo se saní, na kterou jde, pak žádný hráč neplatí
  land?: { until: number; field: Uint16Array } // kam dojde, když se vylodila na cizím ostrově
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

/** Plavba s vojskem: nalodit, přeplout a vyložit. */
export interface Voyage {
  phase: 'board' | 'sail'
  ships: number[]
  ids: number[] // koho veze
  to: Vec // základna, na kterou jde
  at: Vec // kde se vylodí
  back: boolean // jen odveze své lidi domů
  since: number // tick začátku fáze
}

/** Hejno ryb. */
export interface Shoal extends Vec {
  amount: number
}

export interface SeaMemory {
  shoals: { list: Shoal[]; until: number } | null
  isles: { label: Uint16Array; until: number } | null // souvislé kusy souše
  main: { label: Uint16Array; id: number; until: number } | null // hlavní moře
  port: { at: Vec | null; fish: number; until: number } | null // kam s přístavem a kolik jídla u něj plave
  voyage: Voyage | null
  scout: { id: number; goal: Vec; since: number } | null
  sites: Map<string, { at: Vec | null; until: number }> // kde se u které základny vylodit
  looked: Vec[] // kam už se zvědové loď podívala
}

/** Dar přírody, obětiště nebo zlato po sani a kdo tam jde. */
export interface Gift {
  kind: NatureKind | Extract<SiteKind, 'altar' | 'lair'>
  at: Vec
  on: number // tick začátku
  half: number // tick, kdy je událost v půlce
  until: number
  ids: number[]
  back: PlanStep[] // k čemu se vesničan vrátí, vojáci nic nemají
  to: Vec | null // kam je poslal
  since: number // tick, kdy je tam poslal
  spots: Map<number, Vec> // kde koho z nich naposledy viděl
  again: number[] // kdo se zrovna bránil a potřebuje rozkaz znovu
  man?: number // který kupec to je
  goods?: Goods // co nese bohovi
  rest: number // tick, do kterého tam po napadení nikdo nejde, 0 = nikoho tam nenapadli
  over: boolean // už tam nic není nebo se tam nedá dojít, víc se tam nechodí
}

export interface BotMemory {
  sea: SeaMemory
  waves: Wave[]
  sent: number // kolik vln už vyslal
  nextWave: number // tick, dřív další vlnu nepošle
  danger: { x: number; y: number; until: number }[] // kde na vesničany někdo útočil
  sources: Partial<Record<ResourceKind, Survey>>
  land: { until: number; field: Uint16Array } | null // kam se dá z domova dojít
  dry: number | null // tick, od kdy už nejde nikoho vycvičit
  income: { sum: number; at: number } // kolik měl nanošeno, když naposledy znatelně přibylo
  choice: Choice | null
  met: Map<number, { unit: Entity; at: number }> // cizí jednotky, jak je naposledy viděl
  scout: { id: number; goal: Vec; since: number; back?: boolean } | null // back = už se vrací
  scoutAt: number // tick, dřív dalšího zvěda nepošle
  tried: Vec[] // kam se zvěd ani vlna nedostali
  attacked: (Vec & { tick: number })[] // kde na základnu někdo útočil
  courted: { next: number; asked: Map<number, { at: number; times: number }> } // komu už nabídl spojenectví a kdy o tom zas bude přemýšlet
  herd: Vec | null // kde naposledy viděl srny, ke kterým nemá sklad
  dodging: Map<number, { until: number; back: PlanStep[] }> // kdo uhýbá blesku nebo tornádu, do kterého kroku a k čemu se pak vrátí
  gifts: Map<number, Gift> // dary přírody podle id události
  offered: number // kolikrát už obětoval
  blest: boolean // žehnal mu bůh při posledním rozhodnutí?
  lairAt: number // tick, dřív na saň nejde
  quiet: Map<number, Stance> // kdo má kvůli obrovi jiný postoj než útočný
  cutOff: Set<string> // kdo se ke které hořící budově nedostane, „vesničan budova“
  shiftAt: number // tick, od kdy smí zase přesouvat vesničany mezi surovinami
}

const blank = (): BotMemory => ({ sea: { shoals: null, isles: null, main: null, port: null, voyage: null, scout: null, sites: new Map(), looked: [] }, waves: [], sent: 0, nextWave: 0, danger: [], sources: {}, land: null, dry: null, income: { sum: 0, at: 0 }, choice: null, met: new Map(), scout: null, scoutAt: 0, tried: [], attacked: [], courted: { next: 0, asked: new Map() }, herd: null, dodging: new Map(), gifts: new Map(), offered: 0, blest: false, lairAt: 0, quiet: new Map(), cutOff: new Set(), shiftAt: 0 })

// Paměť visí na stavu zápasu: víc místností ani odveta se nepletou a se zápasem zmizí i ona.
const memories = new WeakMap<GameState, Map<number, BotMemory>>()

export function memoryOf(state: GameState, player: number): BotMemory {
  let all = memories.get(state)
  if (!all) memories.set(state, (all = new Map()))
  let m = all.get(player)
  if (!m) all.set(player, (m = blank()))
  return m
}
