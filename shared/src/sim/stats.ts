import { CARRY_CAP } from '../constants'
import { AGES, Age, reached } from '../data/ages'
import { BUILDINGS, BuildingDef, BuildingKind } from '../data/buildings'
import { CIV_DEFS, COMMON_CIV, CivDef, NO_CIV } from '../data/civs'
import { ByClass, ClassTag, Cost, EntityDef } from '../data/defs'
import { Effect, Source, Stat, baseOf, lineFrom, targetsOf } from '../data/effects'
import { SWORD } from '../data/nature'
import { TECHS, TechDef, TechId, raisesOf } from '../data/techs'
import { UNITS, UnitDef, UnitKind } from '../data/units'
import type { Entity, EntityKind, GameState, Player } from './state'

// Jediné místo, kde se skládají hodnoty jednotek, budov a technologií hráče: základ z tabulek, bonusy národa,
// účinky technologií. Klient volá totéž, u soupeře jen nezná jeho technologie.

/** Čísla hospodářství hráče. */
export interface Economy {
  gather: Record<Source, number> // za sekundu
  carry: number
  farmCarry: number
  farmFood: number
  income: number // násobek příjmu z budov
  amount: number // násobek zásob na dlaždici
  villagers: number // navíc na začátku
  food: number // navíc na začátku
}

const GATHER: Record<Source, number> = { wood: 1.3, gold: 1.27, stone: 1.2, berries: 1.03, farm: 1.07, sheep: 1.1, hunt: 1.37, shoreFish: 1.43, shipFish: 2 }
const FARM_FOOD = 175

interface Sheet {
  civ: string
  age: Age
  techs: number
  effects: { effect: Effect; value: number | Age }[]
  defs: Map<EntityKind, EntityDef>
  techDefs: Map<TechId, TechDef>
  economy: Economy | null
}

const sheets = new WeakMap<Player, Sheet>()

/** Čím se národ hráče liší. Hraje-li se bez rozdílů, ničím. */
export const civOf = (p: Player): CivDef => (p.common ? COMMON_CIV : (CIV_DEFS[p.civ] ?? NO_CIV))

/** Hodnota účinku v daném věku, nebo null, když ještě neplatí. */
function valueAt(e: Effect, age: Age): number | Age | null {
  if (e.fromAge && !reached(age, e.fromAge)) return null
  if (!e.byAge) return e.value ?? null
  let value: number | null = null
  for (const a of AGES) if (reached(age, a)) value = e.byAge[a] ?? value
  return value
}

/** Spočítané hodnoty platí, dokud hráč nezíská technologii nebo věk. */
function sheetOf(p: Player): Sheet {
  const old = sheets.get(p)
  if (old && old.techs === p.techs.length && old.age === p.age && old.civ === p.civ) return old
  const effects: Sheet['effects'] = []
  for (const effect of [...civOf(p).effects, ...p.techs.flatMap((t) => TECHS[t].effects ?? [])]) {
    const value = valueAt(effect, p.age)
    if (value !== null) effects.push({ effect, value })
  }
  const sheet: Sheet = { civ: p.civ, age: p.age, techs: p.techs.length, effects, defs: new Map(), techDefs: new Map(), economy: null }
  sheets.set(p, sheet)
  return sheet
}

/** Napřed se přičítá, pak násobí. */
class Tally {
  constructor(private list: Sheet['effects']) {}

  apply(stat: Stat, base: number, by?: ClassTag): number {
    let sum = base
    let times = 1
    for (const { effect: e, value } of this.list) {
      if (e.stat !== stat || e.targetClass !== by || typeof value !== 'number') continue
      if (e.op === 'add') sum += value
      else if (e.op === 'mul') times *= value
      else sum = value
    }
    return sum * times
  }

  /** Násobky nebo přírůstky vázané na třídu cíle. */
  byClass(stat: Stat, start: number): ByClass {
    const out: ByClass = {}
    for (const { effect: e } of this.list) if (e.stat === stat && e.targetClass) out[e.targetClass] = this.apply(stat, start, e.targetClass)
    return out
  }

  cost(base: Cost): Cost {
    const out: Cost = {}
    for (const [k, v] of Object.entries(base) as [keyof Cost, number][]) {
      const own = k === 'wood' ? this.apply('cost.wood', v) : v
      const n = Math.max(0, Math.round(this.apply('cost', own)))
      if (n) out[k] = n
    }
    return out
  }

  age(base: Age): Age {
    return (this.list.find(({ effect }) => effect.stat === 'age')?.value as Age | undefined) ?? base
  }

  get empty(): boolean {
    return !this.list.length
  }
}

const tidy = (v: number): number => Math.round(v * 1000) / 1000

function adjust<D extends EntityDef>(base: D, t: Tally): D {
  const def: D = {
    ...base,
    cost: t.cost(base.cost),
    age: t.age(base.age),
    hp: Math.round(t.apply('hp', base.hp)),
    garrison: t.apply('garrison', base.garrison),
    armour: { melee: t.apply('meleeArmor', base.armour.melee), pierce: t.apply('pierceArmor', base.armour.pierce) },
  }
  const shield = t.byClass('classArmor', 0)
  if (Object.keys(shield).length) {
    def.classArmor = { ...base.classArmor }
    for (const [c, v] of Object.entries(shield) as [ClassTag, number][]) def.classArmor[c] = (def.classArmor[c] ?? 0) + v
  }
  const { attack } = base
  if (attack) {
    const versus = t.byClass('damageVsClass', 1)
    const extra = t.apply('bonusDamage', 1)
    def.attack = {
      ...attack,
      damage: tidy(t.apply('attack', attack.damage)),
      range: t.apply('range', attack.range),
      reload: tidy(attack.reload / t.apply('attackSpeed', 1)),
      ...(t.apply('leadTarget', 0) > 0 && { lead: true }),
      ...(Object.keys(versus).length && { versus }),
      ...(extra !== 1 && {
        bonus: Object.fromEntries(Object.entries(attack.bonus ?? {}).map(([c, v]) => [c, tidy(v * extra)])),
      }),
    }
  }
  if ('speed' in def) (def as unknown as UnitDef).speed = tidy(t.apply('speed', (base as unknown as UnitDef).speed))
  if ('pop' in def) {
    const b = def as unknown as BuildingDef
    if (b.pop) b.pop = t.apply('popProvided', b.pop)
    b.trainSpeed = t.apply('trainSpeed', b.trainSpeed)
  }
  return def
}

const rawDef = (kind: EntityKind): EntityDef => (kind in UNITS ? UNITS[kind as UnitKind] : BUILDINGS[kind as BuildingKind])

function defOfPlayer(p: Player, kind: EntityKind): EntityDef {
  const sheet = sheetOf(p)
  let def = sheet.defs.get(kind)
  if (!def) {
    const t = new Tally(sheet.effects.filter(({ effect }) => targetsOf(effect).has(kind)))
    def = t.empty ? rawDef(kind) : adjust(rawDef(kind), t)
    sheet.defs.set(kind, def)
  }
  return def
}

/** Skutečné hodnoty jednotky pro hráče, i s cenou. */
export const unitDef = (p: Player, kind: UnitKind): UnitDef => defOfPlayer(p, kind) as UnitDef
export const buildingDef = (p: Player, kind: BuildingKind): BuildingDef => defOfPlayer(p, kind) as BuildingDef

const heroes = new WeakMap<EntityDef, EntityDef>()

/** Hodnoty hrdiny s Excaliburem. Počítají se vždycky z dnešních, takže se bonus s vylepšením nesečte dvakrát. */
function heroDef(def: EntityDef): EntityDef {
  let hero = heroes.get(def)
  if (!hero) {
    const { hp, attack } = def
    hero = { ...def, hp: Math.round(hp * SWORD.boost), attack: attack && { ...attack, damage: attack.damage * SWORD.boost } }
    heroes.set(def, hero)
  }
  return hero
}

/** Skutečné hodnoty druhu podle majitele, bez majitele platí tabulka. */
export function defUnder(state: GameState, owner: number, kind: EntityKind, hero = false): EntityDef {
  const p = state.players[owner]
  const def = p ? defOfPlayer(p, kind) : rawDef(kind)
  return hero ? heroDef(def) : def
}

/** Skutečné hodnoty entity podle jejího majitele. */
export const defFor = (state: GameState, e: Entity): EntityDef => defUnder(state, e.owner, e.kind, e.hero)

export function techDef(p: Player, id: TechId): TechDef {
  const sheet = sheetOf(p)
  let def = sheet.techDefs.get(id)
  if (!def) {
    const t = new Tally(sheet.effects.filter(({ effect }) => effect.techs?.includes(id)))
    const base = TECHS[id]
    def = t.empty ? base : { ...base, cost: t.cost(base.cost), age: t.age(base.age) }
    sheet.techDefs.set(id, def)
  }
  return def
}

export function economyOf(p: Player): Economy {
  const sheet = sheetOf(p)
  if (sheet.economy) return sheet.economy
  const at = (r?: Source): Tally => new Tally(sheet.effects.filter(({ effect }) => effect.resource === r))
  const all = at()
  const gather = { ...GATHER }
  for (const r of Object.keys(gather) as Source[]) gather[r] = at(r).apply('gatherRate', gather[r])
  const carry = all.apply('carryCapacity', CARRY_CAP)
  sheet.economy = {
    gather,
    carry: Math.floor(carry),
    farmCarry: Math.floor(carry + all.apply('farmCarryCapacity', 0)),
    farmFood: all.apply('farmFood', FARM_FOOD),
    income: all.apply('income', 1),
    amount: all.apply('resourceAmount', 1),
    villagers: all.apply('startVillagers', 0),
    food: all.apply('startFood', 0),
  }
  return sheet.economy
}

// ---- co národ má ----
const civAllows = (p: Player, civ: string | undefined): boolean => !civ || civ === p.civ

export function hasUnit(p: Player, kind: UnitKind): boolean {
  const { civ, upgradeFrom, requiresTech } = UNITS[kind]
  if (!civAllows(p, civ) || civOf(p).disabledUnits.includes(kind)) return false
  if (requiresTech && !hasTech(p, requiresTech as TechId)) return false
  if (!hasBuilding(p, UNITS[kind].trainedAt)) return false
  return !upgradeFrom || hasUnit(p, upgradeFrom as UnitKind)
}

export function hasBuilding(p: Player, kind: BuildingKind): boolean {
  const { civ, requiresTech, upgradeFrom } = BUILDINGS[kind]
  if (!civAllows(p, civ) || civOf(p).disabledBuildings.includes(kind)) return false
  if (requiresTech && !hasTech(p, requiresTech as TechId)) return false
  return !upgradeFrom || hasBuilding(p, upgradeFrom as BuildingKind)
}

export function hasTech(p: Player, id: TechId): boolean {
  const { civ, requires, replaces, raises, building } = TECHS[id]
  if (!civAllows(p, civ) || civOf(p).disabledTechs.includes(id) || !hasBuilding(p, building)) return false
  if (id.startsWith('up:') && !hasUnit(p, replaces![1] as UnitKind)) return false
  if (raises && !raises.some(([, k]) => hasUnit(p, k as UnitKind))) return false
  if (replaces && replaces[1] in BUILDINGS && !hasBuilding(p, replaces[1] as BuildingKind)) return false
  return !requires || hasTech(p, requires as TechId)
}

/** Který stupeň linie hráč právě vyrábí. Stačí jmenovat kterýkoli z nich. */
export function currentKind<K extends EntityKind>(p: Player, kind: K): K {
  let now = baseOf(kind)
  for (const k of lineFrom(now)) if (p.techs.some((t) => raisesOf(TECHS[t]).some(([, to]) => to === k)) && (!(k in UNITS) || hasUnit(p, k as UnitKind))) now = k
  return now as K
}
