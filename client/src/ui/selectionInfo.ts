import { UNITS } from '@shared/data/units'
import { needsWork } from '@shared/sim/build'
import { isMonk } from '@shared/sim/monk'
import { Entity, GameState, Mode, buildProgress, defOf, entityById, isUnit, isWorker } from '@shared/sim/state'
import { buildingDef, defFor, economyOf } from '@shared/sim/stats'
import { ResourceKind } from '@shared/types'
import { number } from './facts'
import { KIND_TEXT } from './names'
import { says } from './newsText'

export interface UnitInfo {
  name: string
  hp: number
  maxHp: number
  stats: { label: string; value: string }[] // „4+1“ = základ a co přidal národ a výzkum
  load: { kind: ResourceKind; amount: number; max: number } | null
  notes: string[]
}

const MODE_TEXT: Record<Mode, string> = {
  packed: 'Složený, může jet',
  unpacking: 'Rozkládá se',
  unpacked: 'Rozložený, může střílet',
  packing: 'Skládá se',
}

const plus = (base: number, now: number): string => {
  const extra = Math.round((now - base) * 10) / 10
  return number(base) + (extra ? (extra > 0 ? '+' : '−') + number(Math.abs(extra)) : '')
}

function statsOf(state: GameState, e: Entity): UnitInfo['stats'] {
  const base = defOf(e.kind)
  const now = defFor(state, e)
  const stats: UnitInfo['stats'] = []
  if (base.attack && now.attack) stats.push({ label: 'Útok', value: plus(base.attack.damage, now.attack.damage) })
  stats.push({
    label: 'Brnění',
    value: `${plus(base.armour.melee, now.armour.melee)} / ${plus(base.armour.pierce, now.armour.pierce)}`,
  })
  if (base.attack && now.attack && base.attack.range >= 2) stats.push({ label: 'Dosah', value: plus(base.attack.range, now.attack.range) })
  return stats
}

/** Co jednotka zrovna dělá. Vychází jen z toho, co klient ví i po síti. */
function doing(state: GameState, e: Entity): string {
  if (e.stun > 0) return `Stojí jako socha: ${Math.ceil(e.stun)} s`
  if (e.task === 'garrison') return 'Jde se schovat'
  if (isUnit(e.kind) && UNITS[e.kind].unpacked && e.act !== 'fight') return MODE_TEXT[e.mode]
  if (e.act === 'fight') {
    if (!isMonk(e)) return 'Bojuje'
    const to = e.target === null ? undefined : entityById(state, e.target)
    if (!to) return 'Káže'
    return to.owner === e.owner ? 'Léčí' : 'Přemlouvá'
  }
  if (e.task === 'attackMove') return 'Útočí za pochodu'
  if (e.task === 'patrol') return 'Hlídkuje'
  if (e.task === 'build') return e.act === 'chop' ? 'Staví' : 'Jde stavět'
  if (e.act === 'chop') return 'Kácí strom'
  if (e.act === 'mine') return e.carryKind === 'stone' ? 'Těží kámen' : 'Těží zlato'
  if (e.act === 'forage') return 'Sklízí jídlo'
  if (e.act === 'walk') return 'Jde'
  return e.task === 'gather' ? 'Čeká na práci' : isWorker(e) ? 'Nemá co dělat' : 'Stojí'
}

function notesOf(state: GameState, e: Entity): string[] {
  if (isUnit(e.kind)) {
    const words = says(e.kind)
    return words ? [doing(state, e), words] : [doing(state, e)]
  }
  if (e.buildLeft > 0) return [`Staví se: ${Math.floor(buildProgress(e) * 100)} %`]
  const p = state.players[e.owner]
  const { pop, farm, arrows, maxArrows } = buildingDef(p, e.kind)
  const notes: string[] = []
  if (pop) notes.push(`Populace +${pop}`)
  if (farm) notes.push(`Zbývá jídla: ${Math.ceil(e.food)} z ${economyOf(p).farmFood}`)
  if (arrows && maxArrows > 1) notes.push(`Šípů najednou: ${Math.min(maxArrows, arrows + e.garrison.length)}`)
  if (needsWork(e)) notes.push('Poškozená, vesničan ji opraví')
  return notes
}

/** Co ukázat o jedné vybrané jednotce nebo budově. */
export function unitInfo(state: GameState, e: Entity): UnitInfo {
  const amount = Math.floor(e.carry)
  return {
    name: KIND_TEXT[e.kind].name,
    hp: Math.ceil(e.hp),
    maxHp: e.maxHp,
    stats: statsOf(state, e),
    load: amount > 0 && e.carryKind ? { kind: e.carryKind, amount, max: economyOf(state.players[e.owner]).carry } : null,
    notes: notesOf(state, e),
  }
}
