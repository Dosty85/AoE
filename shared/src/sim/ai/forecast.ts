import { damageTo } from '../combat'
import { Entity, defOf, isUnit } from '../state'

interface Group {
  sample: Entity
  hp: number
  each: number // zdraví jednoho kusu
}

const STEP = 1 // s
const LIMIT = 150 // s, delší boj se bere jako nerozhodný

function groups(side: readonly Entity[]): Group[] {
  const out = new Map<string, Group>()
  for (const e of side) {
    const g = out.get(e.kind)
    if (g) g.hp += e.hp
    else out.set(e.kind, { sample: e, hp: e.hp, each: e.maxHp })
  }
  return [...out.values()]
}

const alive = (side: Group[]): Group[] => side.filter((g) => g.hp > 0)
const sum = (side: Group[]): number => side.reduce((n, g) => n + Math.max(0, g.hp), 0)

/** Poškození, které strana za krok rozdá. Napřed jdou na řadu jednotky, pak budovy. */
function deal(from: Group[], to: Group[]): number[] {
  const units = alive(to).some((g) => isUnit(g.sample.kind))
  const front = to.map((g) => (g.hp > 0 && isUnit(g.sample.kind) === units ? g.hp : 0))
  const all = front.reduce((a, b) => a + b, 0)
  return to.map((g, i) => {
    if (!front[i]) return 0
    let damage = 0
    for (const f of alive(from)) {
      const { attack } = defOf(f.sample.kind)
      // budovy střílejí jen po jednotkách
      if (!attack || (!units && !isUnit(f.sample.kind))) continue
      damage += (Math.ceil(f.hp / f.each) * damageTo(g.sample, attack) * STEP) / attack.reload
    }
    return (damage * front[i]) / all
  })
}

/**
 * Odhad, jak dopadne střet: kolik zdraví zbyde nám minus kolik jim, od -1 (prohra) do 1 (výhra beze ztrát).
 * Počítá se z tabulek, takže zohlední brnění i bonusy proti třídám.
 */
export function forecast(mine: readonly Entity[], theirs: readonly Entity[]): number {
  if (!theirs.length) return 1
  if (!mine.length) return -1
  const [a, b] = [groups(mine), groups(theirs)]
  const [sa, sb] = [sum(a), sum(b)]
  for (let t = 0; t < LIMIT && alive(a).length && alive(b).length; t += STEP) {
    const [da, db] = [deal(b, a), deal(a, b)]
    a.forEach((g, i) => (g.hp -= da[i]))
    b.forEach((g, i) => (g.hp -= db[i]))
  }
  return sum(a) / sa - sum(b) / sb
}
