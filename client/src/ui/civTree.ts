import { AGES, AGE_NAME, Age } from '@shared/data/ages'
import { BUILDINGS, BUILDING_KINDS, BuildingDef, BuildingKind } from '@shared/data/buildings'
import { CIV_DEFS } from '@shared/data/civs'
import { ClassTag, Cost, EntityDef } from '@shared/data/defs'
import { Effect, Kind, lineFrom, targetsOf } from '@shared/data/effects'
import { TECHS, TECH_IDS, TechDef, TechId, raisesOf } from '@shared/data/techs'
import { UNITS, UNIT_KINDS, UnitDef, UnitKind } from '@shared/data/units'
import { Player, addPlayer, createState } from '@shared/sim/state'
import { buildingDef, hasBuilding, hasTech, hasUnit, techDef, unitDef } from '@shared/sim/stats'
import { CLASS_TEXT, costText, effectLines, fields, num, signed, techLines, traitLines } from './effectText'
import { itemName } from './names'

// Strom národa pro obrazovku přehledu. Čísla počítá stats.ts, tedy totéž, co používá simulace.

export type ItemId = Kind | TechId
export type ItemType = 'unit' | 'building' | 'tech'

export interface Node {
  id: ItemId
  type: ItemType
  name: string
  age: Age
  has: boolean
  unique: boolean // má ji jen tenhle národ
  next: boolean // navazuje na předchozí v řádku
}

/** Řádek stromu: co je v kterém věku. */
export type Row = Record<Age, Node[]>

export interface Branch {
  building: Node | null // null = stavby, které nic necvičí ani nezkoumají
  rows: Row[]
}

export const typeOf = (id: ItemId): ItemType => (id in UNITS ? 'unit' : id in BUILDINGS ? 'building' : 'tech')
const isUpgrade = (id: ItemId): boolean => id.startsWith('up:')

const players = new Map<string, Player>()

/** Hráč národa v daném věku bez výzkumu, nebo na konci hry se vším, co národ umí. */
export function playerOf(civ: string, at: Age | 'full'): Player {
  const key = `${civ}|${at}`
  let p = players.get(key)
  if (!p) {
    p = addPlayer(createState({ size: 0, biome: 'temperate', tiles: [], starts: [] }), civ)
    p.age = at === 'full' ? 'imperial' : at
    if (at === 'full') for (const t of TECH_IDS) if (hasTech(p, t)) p.techs.push(t)
    players.set(key, p)
  }
  return p
}

export function has(civ: string, id: ItemId): boolean {
  const p = playerOf(civ, 'dark')
  if (id in UNITS) return hasUnit(p, id as UnitKind)
  return id in BUILDINGS ? hasBuilding(p, id as BuildingKind) : hasTech(p, id as TechId)
}

const defAt = (p: Player, id: ItemId): EntityDef | TechDef =>
  id in UNITS ? unitDef(p, id as UnitKind) : id in BUILDINGS ? buildingDef(p, id as BuildingKind) : techDef(p, id as TechId)

/** Od kterého věku věc je, i s výjimkou národa. */
const ageOf = (civ: string, id: ItemId): Age => defAt(playerOf(civ, 'dark'), id).age

const baseDef = (id: ItemId): EntityDef | TechDef => (id in UNITS ? UNITS[id as UnitKind] : id in BUILDINGS ? BUILDINGS[id as BuildingKind] : TECHS[id as TechId])

export function nodeOf(civ: string, id: ItemId): Node {
  const def = baseDef(id)
  return { id, type: typeOf(id), name: itemName(id), age: ageOf(civ, id), has: has(civ, id), unique: def.civ === civ, next: false }
}

/** Cizí zvláštnosti do stromu nepatří. */
const belongs = (civ: string, id: ItemId): boolean => {
  const own = baseDef(id).civ
  return !own || own === civ
}

/** Co na co navazuje ve stejné budově: povýšení jednotky, další stupeň technologie. */
function chains(ids: readonly ItemId[], before: (id: ItemId) => ItemId | undefined): ItemId[][] {
  const out: ItemId[][] = []
  for (const id of ids) {
    const prev = before(id)
    const line = prev && out.find((l) => l[l.length - 1] === prev)
    if (line) line.push(id)
    else out.push([id])
  }
  return out
}

const emptyRow = (): Row => ({ dark: [], feudal: [], castle: [], imperial: [] })

/** Řetěz má vlastní řádek, osamocené věci se skládají vedle sebe. */
function rowsOf(civ: string, lines: ItemId[][]): Row[] {
  const rows: Row[] = []
  const loose: Row[] = []
  for (const line of lines) {
    const nodes = line.map((id, i) => ({ ...nodeOf(civ, id), next: i > 0 }))
    let row = line.length > 1 ? undefined : loose.find((r) => !r[nodes[0].age].length)
    if (!row) {
      row = emptyRow()
      if (line.length > 1) rows.push(row)
      else loose.push(row)
    }
    for (const n of nodes) row[n.age].push(n)
  }
  return [...rows, ...loose]
}

const upgradeFrom = (id: ItemId): ItemId | undefined => (baseDef(id) as EntityDef).upgradeFrom as ItemId | undefined
const requires = (id: ItemId): ItemId | undefined => TECHS[id as TechId].requires as ItemId | undefined

/** Celý strom: nejdřív budovy s jednotkami a technologiemi, nakonec ostatní stavby. */
export function civTree(civ: string): Branch[] {
  const out: Branch[] = []
  const rest: BuildingKind[] = []
  for (const kind of BUILDING_KINDS) {
    if (!belongs(civ, kind)) continue
    const units = UNIT_KINDS.filter((u) => UNITS[u].trainedAt === kind && belongs(civ, u))
    const techs = TECH_IDS.filter((t) => TECHS[t].building === kind && !isUpgrade(t) && belongs(civ, t))
    if (!units.length && !techs.length) {
      rest.push(kind)
      continue
    }
    const rows = [...rowsOf(civ, chains(units, upgradeFrom)), ...rowsOf(civ, chains(techs, requires))]
    out.push({ building: nodeOf(civ, kind), rows })
  }
  return [...out, { building: null, rows: rowsOf(civ, chains(rest, upgradeFrom)) }]
}

/** Zvláštní jednotky, budovy a technologie národa. */
export const uniques = (civ: string): Node[] =>
  [...UNIT_KINDS, ...BUILDING_KINDS, ...TECH_IDS].filter((id) => !isUpgrade(id) && baseDef(id).civ === civ).map((id) => nodeOf(civ, id))

// ---- podrobnosti ----
export interface Stat {
  label: string
  now: string
  base: string | null // hodnota bez bonusů národa, když se liší
  full: string // po všem výzkumu, který národ má
}

export interface Details {
  node: Node
  where: string
  cost: Cost
  time: { label: string; seconds: number }
  stats: Stat[]
  strong: string[]
  beware: string[]
  notes: string[]
  bonuses: string[] // co na tom mění národ
  next: string | null // na co se vylepší
}

const TIME_LABEL: Record<ItemType, string> = { unit: 'Výcvik', building: 'Stavba', tech: 'Výzkum' }

type Reader = [label: string, read: (d: UnitDef & BuildingDef) => number | undefined, text?: (v: number) => string]
const isRanged = (d: EntityDef): boolean => !!d.attack?.shot
/** Vlastnosti, které se ukazují a porovnávají. */
const READERS: Reader[] = [
  ['Zdraví', (d) => d.hp],
  ['Útok zblízka', (d) => (d.attack?.type === 'melee' ? d.attack.damage : undefined)],
  ['Útok střelou', (d) => (d.attack?.type === 'pierce' ? d.attack.damage : undefined)],
  ['Dosah', (d) => (isRanged(d) ? d.attack!.range : undefined), fields],
  ['Útok každých', (d) => d.attack?.reload, (v) => `${num(v)} s`],
  ['Obrana zblízka', (d) => d.armour.melee],
  ['Obrana proti střelám', (d) => d.armour.pierce],
  ['Rychlost (pole/s)', (d) => d.speed],
  ['Dohled', (d) => d.sight, fields],
  ['Místa pro populaci', (d) => d.pop || undefined],
  ['Rychlost výcviku', (d) => (d.trainSpeed === undefined || d.trainSpeed === 1 ? undefined : d.trainSpeed), (v) => `${num(v)}×`],
]

export interface Measure {
  label: string
  value: number
  text: string
}

/** Čísla věci pro národ: hned, jak je dostupná, nebo na konci hry. */
export const measures = (civ: string, id: ItemId, full: boolean): Measure[] =>
  typeOf(id) === 'tech' ? [] : read(defAt(playerOf(civ, full ? 'full' : ageOf(civ, id)), id))

function read(def: EntityDef | TechDef): Measure[] {
  return READERS.flatMap(([label, get, text = num]) => {
    const value = get(def as UnitDef & BuildingDef)
    return value === undefined ? [] : [{ label, value, text: text(value) }]
  })
}

export const costOf = (civ: string, id: ItemId, full = false): Cost => defAt(playerOf(civ, full ? 'full' : ageOf(civ, id)), id).cost

function statsOf(civ: string, id: ItemId): Stat[] {
  const late = new Map(measures(civ, id, true).map((m) => [m.label, m.text]))
  const early = new Map(measures(civ, id, false).map((m) => [m.label, m.text]))
  const plain = new Map(read(baseDef(id)).map((m) => [m.label, m.text]))
  const row = (label: string, now: string, full: string, base: string): Stat => ({ label, now, full, base: base === now ? null : base })
  const out = [...new Set([...early.keys(), ...late.keys()])].map((label) => row(label, early.get(label) ?? '1×', late.get(label) ?? '1×', plain.get(label) ?? '1×'))
  const [cost, lateCost, baseCost] = [costOf(civ, id), costOf(civ, id, true), baseDef(id).cost].map(costText)
  return cost === lateCost && cost === baseCost ? out : [...out, row('Cena', cost, lateCost, baseCost)]
}

type Shield = Pick<EntityDef, 'classes' | 'classArmor'>
/** Bonus útočníka proti třídám cíle, stejně jako ho sčítá souboj. */
const bonusAgainst = (by: EntityDef, target: Shield): number =>
  target.classes.reduce((sum, c) => sum + Math.max(0, (by.attack?.bonus?.[c] ?? 0) - (target.classArmor?.[c] ?? 0)), 0)

const NOTABLE = 0.5 // bonus aspoň za půlku útoku už rozhoduje

function strongAgainst(def: EntityDef): string[] {
  const { bonus = {}, versus = {} } = def.attack ?? {}
  return [
    ...(Object.entries(bonus) as [ClassTag, number][]).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${CLASS_TEXT[c]} ${signed(v)}`),
    ...(Object.entries(versus) as [ClassTag, number][]).map(([c, v]) => `${CLASS_TEXT[c]} ×${num(v)}`),
  ]
}

/** Běžné jednotky, které mají proti téhle bonus. Z každé linie první stupeň. */
function bewareOf(kind: UnitKind): string[] {
  const me = UNITS[kind]
  return UNIT_KINDS.filter((k) => !UNITS[k].civ && !UNITS[k].upgradeFrom && !UNITS[k].worker)
    .map((k) => ({ k, extra: bonusAgainst(UNITS[k], me) / (UNITS[k].attack?.damage ?? Infinity) }))
    .filter(({ extra }) => extra >= NOTABLE)
    .sort((a, b) => b.extra - a.extra)
    .slice(0, 4)
    .map(({ k }) => itemName(k))
}

const touches = (e: Effect, id: ItemId): boolean => (typeOf(id) === 'tech' ? !!e.techs?.includes(id) : targetsOf(e).has(id as Kind))

function nextStep(civ: string, id: ItemId): string | null {
  if (typeOf(id) === 'tech') return null
  const up = lineFrom(id as Kind)[1]
  if (!up) return null
  const name = itemName(up)
  if (!has(civ, up)) return `${name}: tento národ nemá`
  const tech = TECH_IDS.find((t) => raisesOf(TECHS[t]).some(([, to]) => to === up))!
  const { cost, time, age, building } = techDef(playerOf(civ, ageOf(civ, up)), tech)
  return `${name}: ${AGE_NAME[age]}, ${itemName(building)}, ${costText(cost)}, ${num(time)} s`
}

/** Komu technologie národa opravdu pomůže, z každé linie první stupeň. */
function helped(civ: string, id: TechId): string[] {
  const all = new Set<Kind>()
  for (const e of TECHS[id].effects ?? []) {
    if (e.buildings?.includes('*')) continue
    for (const k of targetsOf(e)) if (!(baseDef(k) as EntityDef).upgradeFrom && has(civ, k)) all.add(k)
  }
  return [...all].map(itemName)
}

export function details(civ: string, id: ItemId): Details {
  const node = nodeOf(civ, id)
  const def = defAt(playerOf(civ, node.age), id)
  const base = baseDef(id)
  const place = 'trainedAt' in base ? (base as UnitDef).trainedAt : 'building' in base ? (base as TechDef).building : null
  const needs = 'requiresTech' in base ? base.requiresTech : 'requires' in base ? base.requires : undefined
  const notes = node.type === 'tech' ? techLines(id as TechId) : traitLines(id as Kind)
  if (node.type === 'tech') {
    const who = helped(civ, id as TechId)
    if (who.length) notes.push(`Tento národ s tím zlepší: ${who.join(', ')}`)
  }
  if (needs) notes.push(`Napřed je potřeba: ${itemName(needs as TechId)}`)
  const effects = CIV_DEFS[civ].effects.filter((e) => touches(e, id))
  return {
    node,
    where: [{ unit: 'Jednotka', building: 'Budova', tech: 'Technologie' }[node.type], ...(place ? [itemName(place)] : []), AGE_NAME[node.age]].join(', '),
    cost: def.cost,
    time: { label: TIME_LABEL[node.type], seconds: def.time },
    stats: node.type === 'tech' ? [] : statsOf(civ, id),
    strong: node.type === 'tech' ? [] : strongAgainst(def as EntityDef),
    beware: node.type === 'unit' ? bewareOf(id as UnitKind) : [],
    notes,
    bonuses: effectLines(effects),
    next: nextStep(civ, id),
  }
}

/** Věci ve stromu v pořadí, jak jdou za sebou, pro procházení šipkami. */
export const nodesOf = (tree: readonly Branch[]): Node[] =>
  tree.flatMap(({ building, rows }) => [...(building ? [building] : []), ...rows.flatMap((r) => AGES.flatMap((a) => r[a]))])
