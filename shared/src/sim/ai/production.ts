import { SIM_HZ } from '../../constants'
import { Cost } from '../../data/defs'
import { UnitKind } from '../../data/units'
import { needsWork } from '../build'
import { LOT, quote, tradeBlock } from '../market'
import { Entity, GOODS, popCap, popUsed } from '../state'
import { defFor } from '../stats'
import { stranded } from './army'
import { countLine, fighterOf, nowDef, spareFighter, trainable } from './choice'
import { unsafe } from './ground'
import { armyAt, workerGoal } from './plan'
import { usualArmy } from './recall'
import { BREAKERS, RESOURCES, WORKERS, isFighter } from './roles'
import { exhausted, scarce, stalled } from './sources'
import { View, queued, workerCount } from './view'
import { Wish, crew } from './wish'

type Purse = Required<Cost>

const REPAIR_CREW = 3
const BEHIND = 0.7 // s menším dílem cizího vojska už je zle
const GARRISON = 10 // víc vojáků nemá smysl, když se k nepříteli nedá dojít
const WORN = 0.85 // opravuje se, co má méně zdraví

// rezerva může jít do minusu, proto se ptá jen na suroviny, které cena opravdu má
const covers = (p: Purse, c: Cost): boolean => RESOURCES.every((r) => !c[r] || p[r] >= c[r])
const take = (p: Purse, c: Cost): void => RESOURCES.forEach((r) => (p[r] -= c[r] ?? 0))

/** Kolik vojáků má nejsilnější nepřítel. */
function strongest(v: View): number {
  const n = new Map<number, number>()
  for (const f of [...v.foes, ...v.recalled]) if (isFighter(f.kind)) n.set(f.owner, (n.get(f.owner) ?? 0) + 1)
  return Math.max(0, ...n.values())
}

/** Postaví, na co má, a dá cvičit. Na důležitější věc, na kterou ještě nemá, si šetří. */
export function spend(v: View, plan: readonly Wish[], threatened: boolean): void {
  const { wood, food, gold, stone } = v.player
  const purse: Purse = { wood, food, gold, stone }
  const fighters = v.army.length + queued(v, isFighter)
  const idle = stranded(v)
  const room = (idle ? GARRISON : v.profile.army) - fighters
  if (threatened) trainFighters(v, purse, room)
  const settle = (list: readonly Wish[]): void => {
    for (const w of list) if (!covers(purse, w.cost) || w.run()) take(purse, w.cost)
  }
  // opatrný soupeř nenechá cizí vojsko přerůst to své, výzkum zatím počká
  const met = v.profile.careful ? strongest(v) : 0
  const pressed = threatened || stalled(v) || fighters < met * BEHIND
  // koho nevidí, u toho počítá s obvyklým vojskem
  const rival = v.profile.careful ? Math.max(met, usualArmy(v.state)) : 0
  const ready = plan.filter((w) => !pressed || !w.calm)
  settle(ready.filter((w) => !w.late))
  const n = workerCount(v)
  const start = armyAt(v)
  const enough = Math.max(Math.max(0, n - start) * v.profile.armyShare, rival)
  if (n >= start && fighters < enough) trainFighters(v, purse, Math.min(Math.ceil(enough - fighters), room))
  const spent = exhausted(v)
  if (!spent) trainWorkers(v, purse)
  if (n >= start || spent) {
    if (!idle) trainBreakers(v, purse)
    trainFighters(v, purse, room)
  }
  settle(ready.filter((w) => w.late))
}

function order(v: View, purse: Purse, b: Entity, kind: UnitKind): boolean {
  if (popUsed(v.state, v.me) >= popCap(v.state, v.me)) return false
  const { cost } = nowDef(v, kind)
  const ok = covers(purse, cost)
  take(purse, cost) // i když na něj nemá, ať to neutratí za něco míň důležitého
  if (ok) v.send({ type: 'train', buildingId: b.id, unit: kind })
  return ok
}

/** Smí se do fronty přidat? Kdo řadí dopředu, dělá to až těsně před koncem, ať suroviny neleží ve frontě. */
const free = (v: View, b: Entity): boolean =>
  !b.queue.length || (b.queue.length < v.profile.queue && b.queue[0].left * SIM_HZ <= v.profile.think * 1.5)

function trainWorkers(v: View, purse: Purse): void {
  const goal = workerGoal(v)
  for (const b of v.centers) {
    const [kind] = trainable(v, b, WORKERS)
    if (kind && free(v, b) && workerCount(v) < goal && !order(v, purse, b, kind)) return
  }
}

/** Beranidla, trebuchety a kanony na zbourání Town Center. Víc druhů se střídá. */
function trainBreakers(v: View, purse: Purse): void {
  const have = BREAKERS.reduce((n, k) => n + countLine(v, k), 0)
  if (have >= v.profile.rams) return
  for (const b of v.built) {
    if (!free(v, b)) continue // čekat na prázdnou frontu nejde, vojáci ji drží plnou
    const [kind] = trainable(v, b, BREAKERS).sort((a, c) => countLine(v, a) - countLine(v, c))
    if (kind) return void order(v, purse, b, kind)
  }
}

function trainFighters(v: View, purse: Purse, limit: number): void {
  for (const b of v.built) {
    if (limit <= 0) return
    const kind = free(v, b) ? fighterOf(v, b) : null
    if (!kind) continue
    if (!order(v, purse, b, kind)) {
      // na vybraného šetří dál, z přebytku ale cvičí jiného. Lehký zůstává u jednoho druhu, dokud něco přibývá
      const other = v.profile.kinds > 1 || stalled(v) ? spareFighter(v, b, purse) : null
      if (!other || !order(v, purse, b, other)) return
    }
    limit--
  }
}

/** Pošle lidi na opuštěná staveniště a na poškozené budovy. O hořící se stará mend. */
export function tendBuildings(v: View): void {
  const burns = (b: Entity): boolean => b.burnUntil > v.state.tick
  for (const s of v.sites) {
    if (burns(s) || v.workers.some((w) => w.site === s.id) || unsafe(v, s)) continue
    const [w] = crew(v, s, 1)
    if (w) v.send({ type: 'assist', ids: [w.id], buildingId: s.id })
  }
  const worn = v.built.find((b) => needsWork(b) && !burns(b) && b.hp < b.maxHp * WORN && !unsafe(v, b))
  if (!worn || v.workers.some((w) => w.site === worn.id)) return
  const { cost } = defFor(v.state, worn)
  if (RESOURCES.some((r) => v.player[r] < (cost[r] ?? 0) * 0.3)) return
  const ids = crew(v, worn, REPAIR_CREW).map((w) => w.id)
  if (ids.length) v.send({ type: 'assist', ids, buildingId: worn.id })
}

const PLENTY = 500 // z tolika kusů se dá prodávat
const SHORT = 100
const GONE = 300 // co se už nedá těžit, toho drží víc: loď i přístav něco stojí

/** Na tržišti vymění, čeho má moc, za to, co chybí. */
export function barter(v: View): void {
  const { player, state, me } = v
  // dřevo, které už nikde blízko neroste, se kupuje za cokoli, bez něj není loď ani pole
  const treeless = player.wood < GONE && scarce(v, 'wood')
  const lacking = treeless ? 'wood' : GOODS.find((g) => g !== 'stone' && player[g] < SHORT)
  const extra = GOODS.filter((g) => g !== lacking && player[g] >= (treeless ? GONE : PLENTY) + LOT).sort((a, b) => player[b] - player[a])[0]
  const price = lacking ? quote(state, lacking, true) + (treeless ? 0 : PLENTY) : 0
  // zlato, které už nikde blízko není, se dá získat jen prodejem
  const low = scarce(v, 'gold') ? PLENTY : SHORT
  if (extra && player.gold < (treeless ? price : low) && !tradeBlock(state, me, extra, false)) return v.send({ type: 'trade', player: me, goods: extra, buy: false })
  if (lacking && player.gold >= price && !tradeBlock(state, me, lacking, true)) v.send({ type: 'trade', player: me, goods: lacking, buy: true })
}
