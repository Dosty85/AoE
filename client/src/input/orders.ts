import { tileAt } from '@shared/types'
import type { Source } from '@shared/data/effects'
import { TRAINS } from '@shared/constants'
import { needsWork } from '@shared/sim/build'
import { allied, hostile } from '@shared/sim/diplomacy'
import { gatherAt, sourceOf } from '@shared/sim/farm'
import { canHide } from '@shared/sim/garrison'
import { isMonk, monkTarget } from '@shared/sim/monk'
import { isSoldier } from '@shared/sim/nature/merchant'
import { brings } from '@shared/sim/relics'
import { canBombard, tooNear } from '@shared/sim/bombard'
import { hasStance } from '@shared/sim/stance'
import { Entity, GameState, entityById, footprintDist, isAnimal, isUnit, isWorker } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import type { SeenSite } from '@shared/sim/legends/sites'
import { isMerchant, isNumb, mayStrike } from '@shared/sim/wild'
import { NUMB_SAN } from '../ui/names'
import { hasRoom, isShelter } from './hiding'
import { natureOrder } from './natureOrders'
import { altarOrder } from './offering'
import type { Viewed } from './inspect'
import { isFighter } from './selection'
import { hengeOrder, swordOrder } from './siteOrders'
import { escortOrder, visitOrder } from './strangerOrders'

export interface Tile {
  gx: number
  gy: number
}

/** Co je pod kurzorem. */
export interface Hover {
  enemy: Entity | null
  own: Entity | null
  ally?: Entity | null // spojencova budova se dá opravit
  stranger?: Entity | null // pocestný, na kterého se neútočí
  resource: Tile | null // zdroj trefený přes sprite (koruna stromu přesahuje svou dlaždici)
  relic?: Tile | null
  site?: SeenSite | null // legendární místo
  front?: boolean // `own` je v tom bodě nakreslený před místem
  ground: Tile
}

/** Druhy značek na zemi. */
export type OrderKind = 'move' | 'gather' | 'attack' | 'attackMove' | 'patrol' | 'guard' | 'assist' | 'rally' | 'none'
/** Druhy rozkazů. Jemnější než značky, každý má svůj kurzor. */
export type Deed = OrderKind | 'garrison' | 'heal' | 'convert' | 'relic' | 'attackGround' | 'visit' | 'rob' | 'pull' | 'watch' | 'offer' | 'shoo'

const MARK: Partial<Record<Deed, OrderKind>> = {
  garrison: 'rally', heal: 'assist', convert: 'attack', relic: 'gather', attackGround: 'attack',
  visit: 'rally', rob: 'attack', pull: 'gather', watch: 'move', offer: 'gather', shoo: 'move',
}

/** Jakou značkou se rozkaz potvrdí na zemi. */
export const markOf = (deed: Deed): OrderKind => MARK[deed] ?? (deed as OrderKind)

export interface Order {
  kind: Deed
  commands: Command[]
  note?: string // co se u kurzoru napíše: co klik udělá, nebo proč nejde
  opens?: Viewed // místo rozkazu otevře panel
}

const NONE: Order = { kind: 'none', commands: [] }
const idsOf = (all: Entity[]): number[] => all.map((e) => e.id)

/** Co udělá pravý klik s daným výběrem. Jediné místo, kde se to rozhoduje. `hide` = drží se Alt: schovat se, a kupce okrást. `raids` = v zápase chodí nájezdníci. */
export function resolveOrder(state: GameState, selection: Entity[], hover: Hover, hide = false, raids = true): Order {
  const units = selection.filter((e) => isUnit(e.kind))
  if (!units.length) return rallyOrder(state, selection, hover)
  if (hide) return altOrder(state, units, hover, raids)
  if (hover.stranger) return strangerOrder(state, units, hover.stranger)
  const special = natureOrder(state.map, units, hover)
  if (special) return special
  if (hover.enemy) return foeOrder(state, units, hover.enemy)

  const own = hover.own && !units.includes(hover.own) ? hover.own : null
  const shelter = own && isShelter(own, state) ? hideOrder(state, units, own) : null
  // sprite budovy zakrývá i dlaždice za ní, sběr na nich má proto přednost před úkrytem
  return (
    (own && giveOrder(units, own)) ??
    (own && helpOrder(state, units, own)) ??
    (hover.ally && helpOrder(state, units, hover.ally, false)) ??
    (hover.front ? shelter : null) ??
    swordOrder(state, units, hover.site) ??
    altarOrder(units, hover.site, () => moveOrder(state, units, hover.ground)) ??
    relicOrder(units, hover) ??
    hengeOrder(units, hover.site, (ships) => moveOrder(state, ships, hover.ground)) ??
    gatherOrder(state, units, hover) ??
    shelter ??
    moveOrder(state, units, hover.ground)
  )
}

/** S Altem se napřed schovává jako všude jinde, teprve potom se krade. */
function altOrder(state: GameState, units: Entity[], hover: Hover, raids: boolean): Order {
  const inside = resolveHide(state, units, hover)
  const { stranger } = hover
  return inside.kind === 'none' && stranger && isMerchant(stranger) ? (visitOrder(state, units, stranger.id, raids) ?? NONE) : inside
}

/** Pocestný: kupec se doprovází, s ostatními se jedná. Kde není co, tam se jen dojde. Ke kupci dojde i ten, kdo ho hlídat nemůže. */
function strangerOrder(state: GameState, units: Entity[], who: Entity): Order {
  const walk = moveOrder(state, units, { gx: Math.round(who.x), gy: Math.round(who.y) })
  if (who.kind === 'piper') return shooOrder(units, walk, who)
  const deal = isMerchant(who) ? escortOrder(units, who) : visitOrder(state, units, who.id)
  if (!deal) return walk
  return isMerchant(who) && deal.kind === 'none' ? { ...walk, note: deal.note } : deal
}

/** Schování do vlastní budovy nebo vozu, na jakýkoli jiný cíl nic. */
export function resolveHide(state: GameState, selection: Entity[], { own }: Hover): Order {
  return (own && hideOrder(state, selection.filter((e) => isUnit(e.kind)), own)) ?? NONE
}

/** Krysaře stačí zahnat, dojde k němu jen voják. Za utíkajícím se už nechodí. */
function shooOrder(units: Entity[], walk: Order, piper: Entity): Order {
  if (!piper.carry) return walk
  const able = units.filter(isSoldier)
  return able.length ? { kind: 'shoo', commands: [{ type: 'visit', ids: idsOf(able), targetId: piper.id }] } : NONE
}

function foeOrder(state: GameState, units: Entity[], foe: Entity): Order {
  if (isNumb(state, foe)) return { ...NONE, note: NUMB_SAN }
  const able = units.filter((e) => (isMonk(e) ? monkTarget(state, e, foe) : isWorker(e) || isFighter(e.kind)))
  if (!able.length) return NONE
  return { kind: able.every(isMonk) ? 'convert' : 'attack', commands: [{ type: 'attack', ids: idsOf(able), targetId: foe.id }] }
}

/** Stavba, oprava nebo léčení. Spojenci se opravuje a léčí, ale nestaví. */
function helpOrder(state: GameState, units: Entity[], own: Entity, mine = true): Order | null {
  const helpers = (all: Entity[], kind: Deed): Order | null =>
    all.length ? { kind, commands: [{ type: 'assist', ids: idsOf(all), buildingId: own.id }] } : null

  const field = own.kind === 'farm' && own.buildLeft <= 0
  const work = !field && needsWork(own) && (mine || own.buildLeft <= 0) ? helpers(units.filter(isWorker), 'assist') : null
  return work ?? helpers(units.filter((e) => isMonk(e) && monkTarget(state, e, own)), 'heal')
}

function hideOrder(state: GameState, units: Entity[], host: Entity): Order | null {
  const fit = hasRoom(state, host) ? units.filter((e) => canHide(e, host)) : []
  return fit.length ? { kind: 'garrison', commands: [{ type: 'garrison', ids: idsOf(fit), targetId: host.id }] } : null
}

/** Mnich s relikvií ji do vlastního kláštera odnese. */
function giveOrder(units: Entity[], host: Entity): Order | null {
  const carriers = units.filter((e) => brings(e, host))
  return carriers.length ? { kind: 'garrison', commands: [{ type: 'garrison', ids: idsOf(carriers), targetId: host.id }] } : null
}

function relicOrder(units: Entity[], { relic }: Hover): Order | null {
  const monks = units.filter((e) => isMonk(e) && !e.relics)
  return relic && monks.length ? { kind: 'relic', commands: [{ type: 'relic', ids: idsOf(monks), ...relic }] } : null
}

function gatherOrder(state: GameState, units: Entity[], hover: Hover): Order | null {
  const villagers = units.filter(isWorker)
  if (!villagers.length) return null
  const { gx, gy } = hover.resource ?? hover.ground
  if (!gatherAt(state, villagers[0].owner, gx, gy)) return null
  return { kind: 'gather', commands: [{ type: 'gather', ids: idsOf(villagers), gx, gy }] }
}

export function gatherSource(state: GameState, { kind, commands: [first] }: Order): Source | undefined {
  if (kind !== 'gather') return
  if (first.type === 'attack') return 'hunt'
  if (first.type !== 'gather') return
  const worker = entityById(state, first.ids[0])!
  const target = gatherAt(state, worker.owner, first.gx, first.gy)
  return target ? sourceOf(state, worker, target) : undefined
}

function moveOrder(state: GameState, units: Entity[], { gx, gy }: Tile): Order {
  if (!tileAt(state.map, gx, gy)) return NONE
  return { kind: 'move', commands: [{ type: 'move', ids: idsOf(units), tx: gx, ty: gy }] }
}

/** Kam půjdou vycvičené jednotky, u všech vybraných budov, které něco cvičí. */
function rallyOrder({ map }: GameState, selection: Entity[], hover: Hover): Order {
  const beast = [hover.own, hover.enemy].find((e) => e && isAnimal(e.kind))
  const { gx, gy } = beast ? { gx: Math.round(beast.x), gy: Math.round(beast.y) } : (hover.resource ?? hover.ground)
  const from = selection.filter((e) => !isUnit(e.kind) && TRAINS[e.kind].length > 0)
  if (!from.length || !tileAt(map, gx, gy)) return NONE
  return { kind: 'rally', commands: from.map((b) => ({ type: 'rally', buildingId: b.id, gx, gy })) }
}

/** Klik v režimu útoku za pochodu: na nepřítele útočí, jinak jdou a cestou napadnou, koho potkají. */
export function resolveAttackMove(state: GameState, selection: Entity[], hover: Hover): Order {
  const units = selection.filter((e) => isUnit(e.kind))
  const { gx, gy } = hover.ground
  if (!units.length) return NONE
  if (hover.stranger?.kind === 'piper') return strangerOrder(state, units, hover.stranger)
  if (hover.enemy) return foeOrder(state, units, hover.enemy)
  if (!tileAt(state.map, gx, gy)) return NONE
  return { kind: 'attackMove', commands: [{ type: 'attackMove', ids: idsOf(units), tx: gx, ty: gy }] }
}

/** Klik v režimu hlídky: tam a zpátky na dlaždici pod kurzorem, ať na ní je kdokoli. */
export function resolvePatrol(state: GameState, selection: Entity[], { ground: { gx, gy } }: Hover): Order {
  const units = selection.filter((e) => isUnit(e.kind))
  if (!units.length || !tileAt(state.map, gx, gy)) return NONE
  return { kind: 'patrol', commands: [{ type: 'patrol', ids: idsOf(units), tx: gx, ty: gy }] }
}

/** Klik v režimu útoku na zem: stroje střílí na dlaždici pod kurzorem. Kdo k ní má moc blízko, zůstane stát. Ve frontě se to pozná, až na rozkaz dojde. */
export function resolveAttackGround(state: GameState, selection: Entity[], { ground: { gx, gy } }: Hover, queue = false): Order {
  const able = selection.filter((e) => canBombard(e.kind) && (queue || !tooNear(state, e, { x: gx, y: gy })))
  if (!able.length || !tileAt(state.map, gx, gy)) return NONE
  return { kind: 'attackGround', commands: [{ type: 'attackGround', ids: idsOf(able), tx: gx, ty: gy }] }
}

/** Klik v režimu doprovodu: na vlastní nebo spojeneckou jednotku či budovu nebo na kupce, jinam nic. */
export function resolveGuard(selection: Entity[], { own, ally, stranger }: Hover): Order {
  const ward = own ?? ally
  const units = selection.filter((e) => hasStance(e.kind) && e !== ward)
  if (!ward && stranger) return escortOrder(units, stranger) ?? NONE
  if (!ward || !units.length || isAnimal(ward.kind)) return NONE
  return { kind: 'guard', commands: [{ type: 'guard', ids: idsOf(units), targetId: ward.id }] }
}

export const isAlly = (state: GameState, me: number, e: Entity): boolean => e.owner !== me && allied(state, me, e.owner)

/** Cizí postava pod kurzorem je nepřítel, nebo pocestný, kterého nejde napadnout. Tvrdě spící saň zůstává nepřítelem, ať hráč dostane důvod. */
export const strangerOr = (e: Entity | null): Pick<Hover, 'enemy' | 'stranger'> => (e?.neutral && !mayStrike(e) ? { enemy: null, stranger: e } : { enemy: e, stranger: null })

/** Co stojí na dlaždici. Pro příkazy zadané přes minimapu, kde není na co mířit přesně. */
export function hoverOnTile(state: GameState, me: number, ground: Tile): Hover {
  const at = (keep: (e: Entity) => boolean): Entity | null =>
    state.entities.find(
      (e) => e.owner >= 0 && keep(e) && footprintDist(e, ground.gx, ground.gy) <= (isUnit(e.kind) ? 0.7 : 0),
    ) ?? null
  const relic = state.relics.some((r) => r.x === ground.gx && r.y === ground.gy) ? ground : null
  const site = state.seenSites.find((s) => Math.hypot(s.x - ground.gx, s.y - ground.gy) <= s.radius)
  return { relic, site, enemy: at((e) => hostile(state, me, e.owner)), own: at((e) => e.owner === me), ally: at((e) => isAlly(state, me, e)), resource: null, ground }
}
