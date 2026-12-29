import { UNITS } from '../data/units'
import { Entity, EntityKind, Vec, isAnimal, isUnit } from './state'

// Formace: v jakém tvaru se skupina srovná v cíli. Cestou jde pohromadě, ale tvar nedrží.
// Tvary se skládají v osách skupiny (`side` napříč, `back` dozadu) a na dlaždice se převádějí podle směru pochodu.

export const FORMATIONS = ['none', 'line', 'box', 'staggered', 'flank'] as const
export type Formation = (typeof FORMATIONS)[number]

const WIDE = 3 // kolikrát je řada širší než hlubší
const GAP = 4 // mezera mezi křídly v dlaždicích

/** Kdo se umí řadit: pozemní vojsko a mniši. Vesničané, lodě a zvířata ne. */
export function canForm(k: EntityKind): boolean {
  if (!isUnit(k) || isAnimal(k) || k === 'villager') return false
  return !UNITS[k].classes.includes('ship')
}

export const AT_SPOT = 0.75 // blíž ke svému místu už je srovnaný

/** Má formaci, ale nestojí v ní: boj ho zavedl jinam, nebo se ještě nesrovnal. Kdo má jiný úkol nebo jde na své místo, se nepočítá. */
export function isLoose(e: Entity): boolean {
  if (e.formation === 'none' || e.task !== 'idle' || e.plan.length || e.regroup || (e.path.length && e.target === null)) return false
  return !e.spot || Math.hypot(e.x - e.spot.x, e.y - e.spot.y) > AT_SPOT
}

/** V jakém tvaru půjde celá skupina: podle většiny, při shodě vyhrává tvar. */
export function formationOf(units: Entity[]): Formation {
  const able = units.filter((e) => canForm(e.kind))
  if (units.length < 2) return 'none'
  const count = (f: Formation): number => able.filter((e) => e.formation === f).length
  let best: Formation = 'none'
  for (const f of FORMATIONS) if (f !== 'none' && count(f) > 0 && count(f) >= count(best)) best = f
  return best
}

/** Vpředu bojovníci zblízka, za nimi střelci, vzadu stroje, mniši a vesničané. */
function rowOf(e: Entity): number {
  const { attack, classes } = UNITS[e.kind as keyof typeof UNITS]
  if (!attack || classes.includes('siege') || classes.includes('villager')) return 2
  return attack.shot ? 1 : 0
}

const byStrength = (a: Entity, b: Entity): number => rowOf(a) - rowOf(b) || b.maxHp - a.maxHp || a.id - b.id

/** Vektor směru 0–7, opak `facing` z activity.ts. */
const vectorOf = (face: number): Vec => ({ x: Math.sin((Math.PI / 4) * (1 - face)), y: Math.cos((Math.PI / 4) * (1 - face)) })

const faceOf = ({ x, y }: Vec): number => (Math.round((Math.PI / 4 - Math.atan2(x, y)) / (Math.PI / 4)) + 8) % 8

export const middleOf = (points: readonly Vec[]): Vec => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
})

/** Kam se bude skupina dívat: směrem pochodu, a když se jen přerovná na místě, tak kam se dívá teď. */
export function headingOf(units: Entity[], from: Vec, to: Vec): number {
  const way = { x: to.x - from.x, y: to.y - from.y }
  if (Math.hypot(way.x, way.y) >= 1.5) return faceOf(way)
  const looks = middleOf(units.map((e) => vectorOf(e.front ?? e.face)))
  return Math.hypot(looks.x, looks.y) > 0.1 ? faceOf(looks) : units[0].front ?? units[0].face
}

interface Slot {
  side: number
  back: number
}

/** Šikmo stojí sousedé v řadě o √2 dál a řady jsou o to blíž, proto se tvary počítají pro každý směr zvlášť. */
function rows(units: Entity[], spread: boolean, slanted: boolean): Map<Entity, Slot> {
  // z rozestupu je šachovnice: rovně ob dlaždici s posunem, šikmo každá druhá řada
  const loose = spread !== slanted
  const wide = Math.max(1, Math.ceil(Math.sqrt((units.length * WIDE) / (loose ? 2 : 1))))
  const step = spread && !slanted ? 2 : 1
  const deep = spread && slanted ? 2 : 1
  const out = new Map<Entity, Slot>()
  // střelci začínají vlastní řadou za bojovníky a stroje další za nimi
  const ranks = [0, 1, 2].flatMap((row) => {
    const same = units.filter((e) => rowOf(e) === row)
    return Array.from({ length: Math.ceil(same.length / wide) }, (_, i) => same.slice(i * wide, (i + 1) * wide))
  })
  ranks.forEach((row, r) => {
    const back = (r - Math.floor(ranks.length / 2)) * deep
    const first = -Math.floor(row.length / 2)
    row.forEach((e, i) => out.set(e, { side: (first + i) * step + (step === 2 ? r % 2 : 0), back }))
  })
  return out
}

/** Čtverec od kraje dovnitř: odolní po obvodu, slabší uprostřed. */
function box(units: Entity[]): Map<Entity, Slot> {
  const k = Math.ceil(Math.sqrt(units.length))
  const half = Math.floor(k / 2)
  const slots: (Slot & { ring: number })[] = []
  for (let back = 0; back < k; back++) {
    for (let side = 0; side < k; side++) slots.push({ side: side - half, back: back - half, ring: Math.min(side, back, k - 1 - side, k - 1 - back) })
  }
  slots.sort((a, b) => a.ring - b.ring || a.back - b.back || a.side - b.side)
  return new Map(units.map((e, i) => [e, slots[i]]))
}

/** Dvě stejně silné poloviny vedle sebe, každá srovnaná do řady. */
function flanks(units: Entity[], slanted: boolean): Map<Entity, Slot> {
  const halves = [0, 1].map((h) => rows(units.filter((_, i) => i % 2 === h), false, slanted))
  const reach = Math.max(...halves.flatMap((m) => [...m.values()].map((s) => Math.abs(s.side))))
  const shift = reach + Math.round(GAP / 2 / (slanted ? Math.SQRT2 : 1))
  const out = new Map<Entity, Slot>()
  halves.forEach((m, h) => m.forEach((s, e) => out.set(e, { side: s.side + (h ? shift : -shift), back: s.back })))
  return out
}

/** Dlaždice, na které by si kdo stoupl, kdyby nic nepřekáželo. Každý má svou. */
export function formUp(units: Entity[], formation: Formation, face: number, goal: Vec): Map<Entity, Vec> {
  // čtverec se natáčí jen po čtvrtinách, kryje na všechny strany stejně
  const look = formation === 'box' && face % 2 === 0 ? (face + 1) % 8 : face
  const ahead = vectorOf(look)
  const [fx, fy] = [Math.round(ahead.x), Math.round(ahead.y)]
  const slanted = fx !== 0 && fy !== 0
  const order = [...units].sort(byStrength)
  const slots = formation === 'box' ? box(order) : formation === 'flank' ? flanks(order, slanted) : rows(order, formation === 'staggered', slanted)
  const toTile = ({ side, back }: Slot): Vec => {
    const [bx, by] = slanted ? [Math.ceil(back / 2), Math.floor(back / 2)] : [back, back]
    return { x: goal.x - fy * side - fx * bx, y: goal.y + fx * side - fy * by }
  }
  return uncross(order, new Map([...slots].map(([e, s]) => [e, toTile(s)])))
}

/** Stejně silní si místa rozdělí podle toho, kde už stojí, ať se cestou nekříží. */
function uncross(order: Entity[], spots: Map<Entity, Vec>): Map<Entity, Vec> {
  const mid = middleOf(order)
  const to = middleOf([...spots.values()])
  const out = new Map<Entity, Vec>()
  for (let i = 0; i < order.length; ) {
    let n = i + 1
    while (n < order.length && order[n].kind === order[i].kind && order[n].maxHp === order[i].maxHp) n++
    const same = order.slice(i, n)
    const free = same.map((e) => spots.get(e)!)
    for (const e of same) {
      const [x, y] = [e.x - mid.x + to.x, e.y - mid.y + to.y]
      let best = 0
      free.forEach((p, j) => {
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < (free[best].x - x) ** 2 + (free[best].y - y) ** 2) best = j
      })
      out.set(e, free.splice(best, 1)[0])
    }
    i = n
  }
  return out
}

/** Komu na jeho místě něco překáží, dostane nejbližší volné. `open` jsou dostupné dlaždice kolem cíle. */
export function settleIn(wanted: Map<Entity, Vec>, open: readonly number[], size: number): Map<Entity, number> {
  const free = new Set(open)
  const out = new Map<Entity, number>()
  const lost: Entity[] = []
  for (const [e, { x, y }] of wanted) {
    const i = y * size + x
    if (x >= 0 && x < size && free.delete(i)) out.set(e, i)
    else lost.push(e)
  }
  for (const e of lost) {
    const { x, y } = wanted.get(e)!
    let best = open[open.length - 1]
    let bd = Infinity
    for (const i of free) {
      const d = ((i % size) - x) ** 2 + (Math.floor(i / size) - y) ** 2
      if (d < bd) [best, bd] = [i, d]
    }
    free.delete(best)
    out.set(e, best)
  }
  return out
}

/** Jak daleko od cíle formace sahá. */
export const extentOf = (wanted: Map<Entity, Vec>, goal: Vec): number =>
  Math.max(...[...wanted.values()].map((p) => Math.max(Math.abs(p.x - goal.x), Math.abs(p.y - goal.y))))
