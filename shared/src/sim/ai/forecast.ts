import { BUILDINGS } from '../../data/buildings'
import { Attack, EntityDef } from '../../data/defs'
import { damageTo } from '../combat'
import { Entity, GameState, isUnit } from '../state'
import { statsOf } from './recall'
import { isRam } from './roles'

interface Group {
  sample: Entity
  def: EntityDef
  shots: number // kolik střel letí najednou
  hp: number
  each: number // zdraví jednoho kusu
}

const STEP = 1 // s
const LIMIT = 150 // s, delší boj se bere jako nerozhodný
// boj se saní, změřený
const FRONT = 14 // víc se jich kolem ní zblízka nevejde
const BESIDE = { close: 5, far: 2.5 } // kolik dalších s cílem popálí

function groups(state: GameState, side: readonly Entity[]): Group[] {
  const out = new Map<string, Group>()
  for (const e of side) {
    const key = `${e.owner} ${e.kind} ${e.hero}`
    const g = out.get(key)
    if (g) g.hp += e.hp
    else out.set(key, { sample: e, def: statsOf(state, e), shots: isUnit(e.kind) ? 1 : Math.min(BUILDINGS[e.kind].maxArrows, BUILDINGS[e.kind].arrows + e.garrison.length), hp: e.hp, each: e.maxHp })
  }
  return [...out.values()]
}

const alive = (side: Group[]): Group[] => side.filter((g) => g.hp > 0)
const sum = (side: Group[]): number => side.reduce((n, g) => n + Math.max(0, g.hp), 0)

/** Jaký díl střel zasáhne. */
export const hit = (a: Attack): number => a.accuracy ?? 1

const isClose = (d: EntityDef): boolean => (d.attack?.range ?? 0) < 2

/** Rána jednomu, u saně i těm, kdo stojí vedle něj. */
const blow = (a: Attack, { sample, def }: Group): number =>
  damageTo(sample, a, def) + (a.splash ? BESIDE[isClose(def) ? 'close' : 'far'] * damageTo(sample, { ...a, damage: a.splash }, def) : 0)

/** Poškození, které strana za krok rozdá. Napřed jdou na řadu jednotky, pak budovy. */
function deal(from: Group[], to: Group[]): number[] {
  const units = alive(to).some((g) => isUnit(g.sample.kind))
  const front = to.map((g) => (g.hp > 0 && isUnit(g.sample.kind) === units ? g.hp : 0))
  const all = front.reduce((a, b) => a + b, 0)
  return to.map((g, i) => {
    if (!front[i]) return 0
    let damage = 0
    for (const f of alive(from)) {
      const { attack } = f.def
      // budovy střílejí jen po jednotkách, beranidla buší jen do budov
      if (!attack || (units ? isRam(f.sample.kind) : !isUnit(f.sample.kind))) continue
      const count = Math.ceil(f.hp / f.each)
      damage += ((g.def.attack?.splash && isClose(f.def) ? Math.min(FRONT, count) : count) * f.shots * hit(attack) * blow(attack, g) * STEP) / attack.reload
    }
    return (damage * front[i]) / all
  })
}

/**
 * Odhad, jak dopadne střet: kolik zdraví zbyde nám minus kolik jim, od -1 (prohra) do 1 (výhra beze ztrát).
 * Počítá se ze skutečných hodnot, takže zohlední brnění, vylepšení i bonusy proti třídám.
 */
export function forecast(state: GameState, mine: readonly Entity[], theirs: readonly Entity[]): number {
  if (!theirs.length) return 1
  if (!mine.length) return -1
  const [a, b] = [groups(state, mine), groups(state, theirs)]
  const [sa, sb] = [sum(a), sum(b)]
  for (let t = 0; t < LIMIT && alive(a).length && alive(b).length; t += STEP) {
    const [da, db] = [deal(b, a), deal(a, b)]
    a.forEach((g, i) => (g.hp -= da[i]))
    b.forEach((g, i) => (g.hp -= db[i]))
  }
  return sum(a) / sa - sum(b) / sb
}
