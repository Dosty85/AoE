import { BUILDINGS } from '@shared/data/buildings'
import { Entity, buildProgress, defOf, isUnit } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'
import { KIND_TEXT } from './names'

export interface UnitInfo {
  name: string
  hp: number
  maxHp: number
  stats: { label: string; value: string }[]
  load: { kind: ResourceKind; amount: number } | null
  note: string
}

const number = (n: number): string => n.toLocaleString('cs')

/** Co ukázat o jedné vybrané jednotce nebo budově. */
export function unitInfo(e: Entity): UnitInfo {
  const stats: UnitInfo['stats'] = []
  const { attack } = defOf(e.kind)
  if (attack) stats.push({ label: 'Útok', value: number(attack.damage) }, { label: 'Dosah', value: number(attack.range) })
  const pop = isUnit(e.kind) ? 0 : BUILDINGS[e.kind].pop
  const amount = Math.floor(e.carry)
  return {
    name: KIND_TEXT[e.kind].name,
    hp: Math.ceil(e.hp),
    maxHp: e.maxHp,
    stats,
    load: amount > 0 && e.carryKind ? { kind: e.carryKind, amount } : null,
    note: e.buildLeft > 0 ? `Staví se: ${Math.floor(buildProgress(e) * 100)} %` : pop ? `Populace +${pop}` : '',
  }
}
