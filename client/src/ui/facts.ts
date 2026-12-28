import type { ClassTag, EntityDef } from '@shared/data/defs'
import type { UnitDef } from '@shared/data/units'
import { CLASS_TEXT } from './names'

const MOST = 3 // bonusů v popisku, zbytek je drobnost

/** Číslo tak, jak ho čte Čech: 2,4. Nejvýš jedno desetinné místo. */
export const number = (n: number): string => (Math.round(n * 10) / 10).toLocaleString('cs')

const melee = (def: EntityDef): boolean => !def.attack || def.attack.range < 2

/** Hlavní čísla jednotky nebo budovy do popisku. */
export function mainFacts(def: EntityDef): string {
  const { hp, attack, armour } = def
  const facts = [`Zdraví ${number(hp)}`]
  if (attack) facts.push(`útok ${number(attack.damage)}`)
  facts.push(`brnění ${number(armour.melee)}/${number(armour.pierce)}`)
  if (attack && !melee(def)) facts.push(`dosah ${number(attack.range)}`)
  if ('speed' in def) facts.push(`rychlost ${number((def as UnitDef).speed)}`)
  if (def.garrison) facts.push(`místa uvnitř ${def.garrison}`)
  return facts.join(', ')
}

/** Proti komu je jednotka silná, od největšího bonusu. */
export function bonusFacts(def: EntityDef): string | null {
  const all = Object.entries(def.attack?.bonus ?? {}) as [ClassTag, number][]
  const byText = new Map<string, number>()
  for (const [c, v] of all) byText.set(CLASS_TEXT[c], Math.max(v, byText.get(CLASS_TEXT[c]) ?? 0))
  const top = [...byText].filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).slice(0, MOST)
  return top.length ? `Navíc proti ${top.map(([text, v]) => `${text} +${number(v)}`).join(', ')}` : null
}
