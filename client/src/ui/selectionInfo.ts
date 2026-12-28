import { COMBAT, POP_PER_HOUSE } from '@shared/constants'
import { Entity, isUnit } from '@shared/sim/state'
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
  if (isUnit(e.kind)) {
    const c = COMBAT[e.kind]
    stats.push({ label: 'Útok', value: number(c.damage) }, { label: 'Dosah', value: number(c.range) })
  }
  const amount = Math.floor(e.carry)
  return {
    name: KIND_TEXT[e.kind].name,
    hp: Math.ceil(e.hp),
    maxHp: e.maxHp,
    stats,
    load: amount > 0 && e.carryKind ? { kind: e.carryKind, amount } : null,
    note: e.buildLeft > 0 ? 'Ve výstavbě' : e.kind === 'house' ? `Populace +${POP_PER_HOUSE}` : '',
  }
}
