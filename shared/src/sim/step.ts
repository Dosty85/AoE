import type { Gift } from '../data/nature'
import type { TechId } from '../data/techs'
import type { ResourceKind } from '../types'
import { BuildingKind, GameState, Goods, UnitKind } from './state'
import { buildSystem } from './build'
import { planSystem } from './commands'
import { gatherSystem, trainSystem } from './economy'
import { activitySystem } from './activity'
import { attackMoveSystem, combatSystem, removeDead } from './combat'
import { garrisonSystem } from './garrison'
import { guardSystem } from './guard'
import { customsSystem } from './customs'
import { diplomacySystem } from './diplomacy'
import { monkSystem } from './monk'
import { natureSystem } from './nature'
import { rememberBubbles } from './nature/kraken'
import { rememberSites } from './legends/sites'
import { relicSystem, rememberRelics } from './relics'
import { scoreSystem } from './score'
import { sightSystem } from './sight'
import type { Formation } from './formation'
import type { Stance } from './stance'
import { transportSystem } from './transport'
import { checkVictory } from './victory'
import { visitSystem } from './visit'
import { wildlifeSystem } from './wildlife'
import { wonderSystem } from './wonder'
import { moveSystem, regroupSystem } from './movement'

export { applyCommand, canAfford, canPlace, gateAxis, lineTiles, siteFree, siteKnown } from './commands'

/** Se Shiftem se rozkaz zařadí za ty, které jednotky už mají (plan.ts). Bez něj fronta zmizí. */
interface Queued {
  queue?: true
}

export type Command =
  | ({ type: 'move'; ids: number[]; tx: number; ty: number } & Queued)
  | ({ type: 'gather'; ids: number[]; gx: number; gy: number; kind?: ResourceKind } & Queued) // `kind` dává jen hra sama, viz plan.ts
  | { type: 'train'; buildingId: number; unit: UnitKind }
  | ({ type: 'build'; player: number; ids: number[]; kind: BuildingKind; gx: number; gy: number } & Queued) // ids = stavitelé
  | ({ type: 'attack'; ids: number[]; targetId: number } & Queued) // vesničan zvíře i zpracuje, i vlastní ovci
  | ({ type: 'attackMove'; ids: number[]; tx: number; ty: number } & Queued)
  | ({ type: 'patrol'; ids: number[]; tx: number; ty: number } & Queued) // tam a zpátky, cestou bojují
  | ({ type: 'guard'; ids: number[]; targetId: number } & Queued) // doprovod vlastní nebo spojenecké jednotky či budovy
  | { type: 'stance'; ids: number[]; stance: Stance } // do čeho se pustí samy, rozkazy ani frontu nemění
  | { type: 'formation'; ids: number[]; formation: Formation } // jak se srovnají v cíli, 'none' = jako dosud
  | ({ type: 'attackGround'; ids: number[]; tx: number; ty: number } & Queued) // stroje střílí na místo
  | { type: 'stop'; ids: number[] }
  | ({ type: 'assist'; ids: number[]; buildingId: number } & Queued) // pomoz stavět, oprav, mnich vyléčí
  | { type: 'research'; buildingId: number; tech: TechId } // věk, vylepšení linie nebo technologie
  | { type: 'cancelTrain'; buildingId: number; index: number } // výcvik i výzkum
  | ({ type: 'buildLine'; player: number; ids: number[]; kind: BuildingKind; gx: number; gy: number; tx: number; ty: number } & Queued) // zeď od–do
  | ({ type: 'garrison'; ids: number[]; targetId: number } & Queued) // schovat do vlastní budovy nebo vozu
  | ({ type: 'relic'; ids: number[]; gx: number; gy: number } & Queued) // mnich zvedne relikvii, do kláštera ji nese přes garrison
  | ({ type: 'visit'; ids: number[]; targetId: number; gift?: Gift } & Queued) // dojít k pocestnému nebo legendárnímu místu a jednat, viz visit.ts
  | { type: 'ungarrison'; id: number; who?: number[] } // vypustit ven všechny, nebo jen vybrané
  | { type: 'bell'; player: number; on: boolean } // zvon: vesničané do úkrytu a zpátky do práce
  | ({ type: 'unload'; ids: number[]; tx: number; ty: number } & Queued) // transport přistane co nejblíž a vyloží náklad
  | { type: 'trade'; player: number; goods: Goods; buy: boolean } // stovka suroviny za zlato
  | { type: 'rally'; buildingId: number; gx: number; gy: number }
  | { type: 'demolish'; id: number } // vlastní jednotka nebo budova
  | { type: 'lock'; id: number; on: boolean }
  | { type: 'resign'; player: number }
  | { type: 'diplomacy'; player: number; to: number; act: 'offer' | 'accept' | 'decline' | 'cancel' } // cancel = vypovědět spojenectví nebo stáhnout nabídku
  | { type: 'gift'; player: number; to: number; goods: ResourceKind; amount: number } // suroviny spojenci

type Instant = 'stop' | 'stance' | 'formation'

/** Dá se příkaz zařadit do fronty? Jen rozkaz jednotkám, postoj, formace a stop platí hned. */
export const canQueue = (c: Command): c is Extract<Exclude<Command, { type: Instant }>, { ids: number[] }> =>
  'ids' in c && c.type !== 'stop' && c.type !== 'stance' && c.type !== 'formation'

/** Jeden krok simulace o pevný čas dt (sekundy). */
export function step(state: GameState, dt: number): void {
  state.tick++
  diplomacySystem(state)
  moveSystem(state, dt)
  gatherSystem(state, dt)
  buildSystem(state, dt)
  trainSystem(state, dt)
  garrisonSystem(state)
  relicSystem(state, dt)
  transportSystem(state)
  visitSystem(state, dt)
  customsSystem(state)
  natureSystem(state, dt)
  wildlifeSystem(state, dt)
  planSystem(state)
  combatSystem(state, dt)
  monkSystem(state, dt)
  attackMoveSystem(state)
  regroupSystem(state)
  guardSystem(state)
  removeDead(state)
  activitySystem(state)
  scoreSystem(state, dt)
  wonderSystem(state)
  checkVictory(state)
  sightSystem(state)
  rememberRelics(state)
  rememberSites(state)
  rememberBubbles(state)
}
