import { BUILDING_KINDS } from '@shared/data/buildings'
import { Source, baseOf } from '@shared/data/effects'
import { TECHS, TECH_IDS } from '@shared/data/techs'
import { UNIT_KINDS } from '@shared/data/units'
import { economyOf } from '@shared/sim/stats'
import { ItemId, Node, costOf, has, measures, nodeOf, playerOf, typeOf } from './civTree'
import { costText, num, percent } from './effectText'
import { itemName } from './names'

// Rozdíly dvou národů, spočítané ze stejných hodnot jako strom.

export interface Difference {
  names: string[] // věci, u kterých je rozdíl stejný
  label: string
  a: string
  b: string
}

export interface Comparison {
  onlyA: Node[]
  onlyB: Node[]
  early: Difference[] // jakmile je věc dostupná
  late: Difference[] // po všem výzkumu
  economy: Difference[]
}

const ALL: readonly ItemId[] = [...UNIT_KINDS, ...BUILDING_KINDS, ...TECH_IDS.filter((t) => !t.startsWith('up:'))]

/** Povýšení už ukazuje jednotka nebo budova sama, technologii k němu není potřeba jmenovat znovu. */
const missing = (from: string, other: string): Node[] =>
  ALL.filter((id) => has(from, id) && !has(other, id) && !(typeOf(id) === 'tech' && TECHS[id as keyof typeof TECHS].replaces)).map((id) => nodeOf(from, id))

interface Found extends Difference {
  key: string // stejný klíč = stejná změna
  gain: [string, string]
}

function differences(a: string, b: string, id: ItemId, full: boolean): Found[] {
  const out: Found[] = []
  const names = [itemName(id)]
  const [ma, mb] = [measures(a, id, full), measures(b, id, full)]
  for (const label of new Set([...ma, ...mb].map((m) => m.label))) {
    const [x, y] = [ma, mb].map((list) => list.find((m) => m.label === label) ?? { value: 1, text: '1×' })
    if (x.value === y.value) continue
    // zdraví rostou násobkem, ostatní čísla přírůstkem
    const byRatio = label === 'Zdraví'
    const change = byRatio ? percent(Math.max(x.value, y.value) / Math.min(x.value, y.value)) : `+${num(Math.abs(x.value - y.value))}`
    const gain: [string, string] = x.value > y.value ? [change, ''] : ['', change]
    out.push({ names, label, a: x.text, b: y.text, gain, key: `${label}|${gain.join('|')}` })
  }
  const [ca, cb] = [a, b].map((c) => costText(costOf(c, id, full)))
  if (ca !== cb) out.push({ names, label: 'Cena', a: ca, b: cb, gain: [ca, cb], key: `Cena|${ca}|${cb}` })
  return out
}

/** Z každé linie jen jeden stupeň: na začátku první, na kterém je rozdíl, na konci nejvyšší. */
function changes(a: string, b: string, full: boolean): Difference[] {
  const lines = new Map<string, Found[]>()
  for (const id of ALL) {
    if (!has(a, id) || !has(b, id)) continue
    const line = typeOf(id) === 'tech' ? id : baseOf(id as Parameters<typeof baseOf>[0])
    if (!full && lines.get(line)?.length) continue
    lines.set(line, differences(a, b, id, full))
  }
  const groups = new Map<string, Found>()
  for (const d of [...lines.values()].flat()) {
    const same = groups.get(d.key)
    if (same) same.names.push(...d.names)
    else groups.set(d.key, { ...d, names: [...d.names] })
  }
  return [...groups.values()].map(({ names, label, a: x, b: y, gain }) =>
    names.length > 1 && label !== 'Cena' ? { names, label, a: gain[0], b: gain[1] } : { names, label, a: x, b: y },
  )
}

const GATHER: Record<Source, string> = { wood: 'Dřevo', gold: 'Zlato', stone: 'Kámen', berries: 'Bobule', farm: 'Farma', sheep: 'Ovce', hunt: 'Zvěř', shoreFish: 'Ryby u břehu', shipFish: 'Rybářská loď' }

function economy(a: string, b: string): Difference[] {
  const [x, y] = [a, b].map((c) => economyOf(playerOf(c, 'full')))
  const out: Difference[] = []
  const add = (name: string, label: string, p: number, q: number, unit = ''): void => {
    if (p !== q) out.push({ names: [name], label, a: num(p) + unit, b: num(q) + unit })
  }
  for (const r of Object.keys(GATHER) as Source[]) add(GATHER[r], 'Těžba za sekundu', x.gather[r], y.gather[r])
  add('Vesničan', 'Unese', x.carry, y.carry)
  add('Farma', 'Jídla na poli', x.farmFood, y.farmFood)
  add('Suroviny na mapě', 'Vydrží', x.amount * 100, y.amount * 100, ' %')
  add('Začátek', 'Vesničané navíc', x.villagers, y.villagers)
  add('Začátek', 'Jídlo navíc', x.food, y.food)
  return out
}

export const compareCivs = (a: string, b: string): Comparison => ({
  onlyA: missing(a, b),
  onlyB: missing(b, a),
  early: changes(a, b, false),
  late: changes(a, b, true),
  economy: economy(a, b),
})
