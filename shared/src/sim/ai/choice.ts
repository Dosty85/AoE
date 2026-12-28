import { SIM_HZ } from '../../constants'
import { reached } from '../../data/ages'
import { Cost, EntityDef } from '../../data/defs'
import { baseOf } from '../../data/effects'
import { UNITS, UnitKind } from '../../data/units'
import { trainBlock } from '../availability'
import { damageTo } from '../combat'
import { Entity, isUnit } from '../state'
import { buildingDef, currentKind, hasUnit, unitDef } from '../stats'
import { hit } from './forecast'
import { Choice } from './memory'
import { statsOf } from './recall'
import { FIGHTERS, RESOURCES, isFighter, total } from './roles'
import { scarce, supply } from './sources'
import { View, once } from './view'
import { allowed } from './wish'

const BETTER = 1.2 // o tolik musí být nová volba lepší, aby kvůli ní změnil názor
const SECOND = 0.35 // jaký díl vojska má tvořit druhý druh
const DEAR = 3 // kolikrát se zdraží jednotka za zlato, když dochází
const BATCH = 12 // na kolik jednotek se rozpočítá cena budovy, která ještě nestojí
const FEW = 5 // míň nepřátel o složení jejich vojska nic neřekne

/** Dnešní stupeň jednotky a jeho hodnoty. */
export const nowDef = (v: View, k: UnitKind) => unitDef(v.player, currentKind(v.player, k))

/** Koho umí budova cvičit, i když na to zrovna nejsou suroviny nebo místo. */
export const trainable = (v: View, b: Entity, kinds: readonly UnitKind[]): UnitKind[] =>
  kinds.filter((k) => {
    const block = trainBlock(v.state, b, k)
    return !block || block.why === 'resources' || block.why === 'population'
  })

/** Cena, ve které docházející surovina váží víc. */
function price(v: View, cost: Cost): number {
  return RESOURCES.reduce((n, r) => n + (cost[r] ?? 0) * (r === 'gold' && cost[r] && scarce(v, r) ? DEAR : 1), 0)
}

/** Z čeho se skládá nepřátelské vojsko. Dokud ho nezná, počítá se základní pěchotou. */
const opponents = (v: View): { def: EntityDef; n: number }[] =>
  once(v, 'opponents', () => {
    const out = new Map<string, { def: EntityDef; n: number }>()
    const foes = [...v.foes, ...v.recalled].filter((f) => isFighter(f.kind))
    for (const f of foes) {
      const key = `${f.owner} ${f.kind}`
      const g = out.get(key)
      if (g) g.n++
      else out.set(key, { def: statsOf(v.state, f), n: 1 })
    }
    if (foes.length < FEW) out.set('', { def: nowDef(v, FIGHTERS[0]), n: FEW - foes.length })
    return [...out.values()]
  })

const anyone = {} as Entity // damageTo se ptá jen na štít

/** Výdrž a síla jednotky proti tomu, co má nepřítel, za její cenu. */
export const rate = (v: View, k: UnitKind): number =>
  once(v, `rate ${k}`, () => {
    const def = nowDef(v, k)
    let dealt = 0
    let taken = 0
    for (const { def: foe, n } of opponents(v)) {
      dealt += (n * hit(def.attack!) * damageTo(anyone, def.attack!, foe)) / def.attack!.reload
      if (foe.attack) taken += (n * hit(foe.attack) * damageTo(anyone, foe.attack, def)) / foe.attack.reload
    }
    const home = v.built.some((b) => b.kind === def.trainedAt) ? 0 : total(buildingDef(v.player, def.trainedAt).cost) / BATCH
    return Math.sqrt((def.hp * dealt) / Math.max(taken, 0.1)) / (price(v, def.cost) + home)
  })

/** Dá se na něj ještě vůbec sehnat, i s budovou, když chybí? Jídlo a dřevo se s tržištěm dají koupit. */
function payable(v: View, k: UnitKind): boolean {
  const { cost, trainedAt } = nowDef(v, k)
  const has = (kind: string): boolean => v.built.some((b) => b.kind === kind)
  const home: Cost = has(trainedAt) ? {} : buildingDef(v.player, trainedAt).cost
  return RESOURCES.every((r) => {
    const need = (cost[r] ?? 0) + (home[r] ?? 0)
    return !need || (r !== 'gold' && r !== 'stone' && has('market')) || supply(v, r) >= need
  })
}

/** Koho by šlo cvičit, třeba až po stavbě budovy. */
const options = (v: View): UnitKind[] =>
  once(v, 'options', () =>
    FIGHTERS.filter((k) => {
      const { age, requiresTech, trainedAt } = unitDef(v.player, k)
      if (!hasUnit(v.player, k) || !reached(v.player.age, age)) return false
      if (requiresTech && !v.player.techs.includes(requiresTech as never)) return false
      if (!payable(v, k)) return false
      const home = v.built.find((b) => b.kind === trainedAt)
      return home ? trainable(v, home, [k]).length > 0 : allowed(v, trainedAt)
    }),
  )

const best = (v: View, kinds: readonly UnitKind[]): UnitKind | null =>
  kinds.reduce<UnitKind | null>((top, k) => (top && rate(v, top) >= rate(v, k) ? top : k), null)

const sameArms = (a: UnitKind, b: UnitKind): boolean => UNITS[a].classes.join() === UNITS[b].classes.join()

/** Z čeho teď skládat vojsko. Názor nemění pořád, jen když je nová volba o dost lepší. */
export const choice = (v: View): Choice | null =>
  once(v, 'choice', () => {
    const { mem, profile, state } = v
    const kinds = options(v)
    const main = best(v, kinds)
    if (!main) return null
    const old = mem.choice
    const stay = old && kinds.includes(old.main) && (state.tick - old.at < profile.rethink * SIM_HZ || rate(v, main) < BETTER * rate(v, old.main))
    if (stay) return old
    const others = kinds.filter((k) => !sameArms(k, main))
    mem.choice = { main, second: profile.kinds > 1 ? best(v, others) : null, at: state.tick }
    return mem.choice
  })

/** Kolik kusů linie má, i ve frontách. */
export function countLine(v: View, line: UnitKind): number {
  const same = (k: Entity['kind']): boolean => isUnit(k) && baseOf(k) === line
  return v.army.filter((e) => same(e.kind)).length + v.built.reduce((n, b) => n + b.queue.filter((q) => isUnit(q.kind) && same(q.kind)).length, 0)
}

/** Koho má budova cvičit. Stejné budovy umějí totéž. */
export const fighterOf = (v: View, b: Entity): UnitKind | null =>
  once(v, `fighter ${b.kind}`, () => {
    const can = trainable(v, b, FIGHTERS)
    const plan = choice(v)
    if (!can.length || !plan) return null
    const { main, second } = plan
    const low = !second || countLine(v, second) < SECOND * (countLine(v, main) + countLine(v, second) + 1)
    if (second && low && can.includes(second)) return second
    const has = (k: UnitKind, times: number): boolean => RESOURCES.every((r) => v.player[r] >= times * (nowDef(v, k).cost[r] ?? 0))
    if (can.includes(main) && (has(main, 1) || v.profile.kinds < 2)) return main
    // jiné druhy jen z přebytku, ať budova ani suroviny nestojí
    return best(v, can.filter((k) => has(k, 3))) ?? (can.includes(main) ? main : null)
  })
