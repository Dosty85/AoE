import { SIM_HZ } from '../../constants'
import { reached } from '../../data/ages'
import { Attack, Cost, EntityDef } from '../../data/defs'
import { baseOf } from '../../data/effects'
import { UNITS, UnitDef, UnitKind } from '../../data/units'
import { trainBlock } from '../availability'
import { damageTo } from '../combat'
import { Entity, isUnit } from '../state'
import { buildingDef, currentKind, hasUnit, unitDef } from '../stats'
import { hit } from './forecast'
import { Choice } from './memory'
import { statsOf } from './recall'
import { FIGHTERS, RESOURCES, isFighter, total } from './roles'
import { scarce, stalled, supply } from './sources'
import { View, once } from './view'
import { allowed } from './wish'

const BETTER = 1.2 // o tolik musí být nová volba lepší, aby kvůli ní změnil názor
const SECOND = 0.4 // jaký díl vojska má tvořit druhý druh
const DEAR = 3 // kolikrát se zdraží jednotka za zlato, když dochází
const BATCH = 20 // na kolik jednotek se rozpočítá cena budovy, která ještě nestojí
const CHASE = { foot: 0.35, horse: 0.75, slow: 0.15 } // jaký díl ran dostane couvající střelec od pěšáka, od jezdce a od toho, kdo jezdci nestačí, změřeno v tools/boj.ts
const BOW = 5 // dostřel, pro který platí `foot`. Kdo střílí dál, vystřelí víckrát, než k němu pěšák dojde
const ROOM = 15 // co stojí místo pro jednotku: díl domu a čas budovy, laciná jednotka není zadarmo
const PLENTY = 400 // co se takhle hromadí ve skladu, to nic nestojí nechat vojáky utratit
const CHEAP = 0.6
const CLUMP = 3 // kolik dalších trefí kámen o poloměru jedné dlaždice
const LINE = 2.5 // kolik jich trefí střela, která projde řadou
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
  return RESOURCES.reduce((n, r) => {
    if (!cost[r]) return n
    const worth = v.player[r] >= PLENTY ? CHEAP : r === 'gold' && scarce(v, r) ? DEAR : 1
    return n + cost[r]! * worth
  }, 0)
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

/** Jakou část ran zblízka střelec opravdu dostane, než ho útočník dožene. */
function caught(shooter: EntityDef, foe: EntityDef): number {
  if (!shooter.classes.includes('archer') || !('speed' in foe) || foe.attack?.shot) return 1
  const lead = (foe as UnitDef).speed / (shooter as UnitDef).speed
  if (lead > 1.1) return CHASE.horse
  return lead < 0.8 ? CHASE.slow : CHASE.foot * Math.min(1, BOW / shooter.attack!.range)
}

/** Poškození jednoho výstřelu, i s těmi, kdo stojí kolem cíle. Víc, než kolik má cíl zdraví, se nepočítá. */
function harm(attack: Attack, foe: EntityDef): number {
  const crowd = attack.blast ? 1 + CLUMP * attack.blast : attack.through ? LINE : 1
  return Math.min(damageTo(anyone, attack, foe), foe.hp) * hit(attack) * crowd
}

/** Výdrž a síla jednotky proti tomu, co má nepřítel, bez ohledu na cenu. */
export const power = (v: View, k: UnitKind): number =>
  once(v, `power ${k}`, () => {
    const def = nowDef(v, k)
    let dealt = 0
    let taken = 0
    for (const { def: foe, n } of opponents(v)) {
      dealt += (n * harm(def.attack!, foe) * caught(foe, def)) / def.attack!.reload
      if (foe.attack) taken += (n * harm(foe.attack, def) * caught(def, foe)) / foe.attack.reload
    }
    return Math.sqrt((def.hp * dealt) / Math.max(taken, 0.1))
  })

/** Síla jednotky za její cenu. */
export const rate = (v: View, k: UnitKind): number =>
  once(v, `rate ${k}`, () => {
    const { cost, trainedAt } = nowDef(v, k)
    const home = v.built.some((b) => b.kind === trainedAt) ? 0 : total(buildingDef(v.player, trainedAt).cost) / BATCH
    return power(v, k) / (price(v, cost) + home + ROOM)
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
      // na hrad se kámen šetří dlouho, s jednotkou z něj se počítá, až stojí
      return home ? trainable(v, home, [k]).length > 0 : !buildingDef(v.player, trainedAt).cost.stone && allowed(v, trainedAt)
    }),
  )

const best = (v: View, kinds: readonly UnitKind[]): UnitKind | null =>
  kinds.reduce<UnitKind | null>((top, k) => (top && rate(v, top) >= rate(v, k) ? top : k), null)

const sameArms = (a: UnitKind, b: UnitKind): boolean => UNITS[a].classes.join() === UNITS[b].classes.join()

/** Dosavadní volba platí, dokud ji jde cvičit a jiná není o dost lepší. */
const keep = (v: View, kinds: readonly UnitKind[], old: UnitKind | null | undefined, now: UnitKind | null): UnitKind | null =>
  old && kinds.includes(old) && (!now || rate(v, now) < BETTER * rate(v, old)) ? old : now

/** Z čeho teď skládat vojsko. Názor nemění pořád, jen když je nová volba o dost lepší. */
export const choice = (v: View): Choice | null =>
  once(v, 'choice', () => {
    const { mem, profile, state } = v
    const kinds = options(v)
    const old = mem.choice
    if (old && kinds.includes(old.main) && state.tick - old.at < profile.rethink * SIM_HZ) return old
    const main = keep(v, kinds, old?.main, best(v, kinds))
    if (!main) return null
    const others = kinds.filter((k) => !sameArms(k, main))
    mem.choice = { main, second: profile.kinds > 1 ? keep(v, others, old?.second, best(v, others)) : null, at: state.tick }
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
    const has = (k: UnitKind): boolean => RESOURCES.every((r) => v.player[r] >= (nowDef(v, k).cost[r] ?? 0))
    if (can.includes(main) && (has(main) || v.profile.kinds < 2)) return main
    return spareFighter(v, b, v.player) ?? (can.includes(main) ? main : null)
  })

/** Jiný druh jen z přebytku, ať budova ani suroviny nestojí. Když nic nepřibývá, tak ze všeho, co zbylo. */
export function spareFighter(v: View, b: Entity, left: Required<Cost>): UnitKind | null {
  const times = stalled(v) ? 1 : 3
  return best(v, trainable(v, b, FIGHTERS).filter((k) => RESOURCES.every((r) => !nowDef(v, k).cost[r] || left[r] >= times * nowDef(v, k).cost[r]!)))
}
