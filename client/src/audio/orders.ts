import type { AnimalKind } from '@shared/data/animals'
import { Entity, isUnit } from '@shared/sim/state'
import type { Command } from '@shared/sim/step'
import type { SoundName } from './bank'
import { CRIES, MOVE, SELECT, Voice, buildingSound, voiceOf } from './kinds'

/** Koho je ve skupině nejvíc. Lidé mají přednost před zvířaty a vojáci před vesničany. */
function lead(units: Entity[]): Voice {
  const count = new Map<Voice, number>()
  for (const e of units) count.set(voiceOf(e.kind), (count.get(voiceOf(e.kind)) ?? 0) + 1)
  if (count.size > 1) count.delete('beast')
  if (count.size > 1) count.delete('villager')
  return [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
}

/** Čím se ozve výběr: nejpočetnější druh jednotek, nebo řemeslo budovy. Staveniště jen cvakne. */
export function selectSound(chosen: Entity[]): SoundName | null {
  if (!chosen.length) return null
  const units = chosen.filter((e) => isUnit(e.kind))
  if (units.length) {
    const voice = lead(units)
    const own = voice === 'beast' && units.find((e) => e.owner >= 0 && e.hp > 0)
    return (own && CRIES[own.kind as AnimalKind].select) || SELECT[voice]
  }
  return chosen[0].buildLeft > 0 ? 'click' : buildingSound(chosen[0].kind)
}

/** Potvrzení rozkazu. Výcvik a stavba se ozvou tlačítkem a položením stavby. */
export function orderSound(c: Command, entities: readonly Entity[]): SoundName | null {
  const voice = (): Voice | null => {
    const ids = 'ids' in c ? new Set(c.ids) : null
    const units = ids ? entities.filter((e) => ids.has(e.id) && isUnit(e.kind)) : []
    return units.length ? lead(units) : null
  }
  switch (c.type) {
    case 'move':
    case 'stop':
    case 'garrison':
    case 'unload':
    case 'guard':
      return MOVE[voice() ?? 'soldier']
    case 'stance':
    case 'formation':
      return 'order_stance'
    case 'rally':
    case 'ungarrison':
      return 'order_move'
    case 'gather':
      return 'order_gather'
    case 'assist':
      return voice() === 'monk' ? 'order_monk' : 'order_gather'
    case 'attack':
    case 'attackMove':
    case 'patrol':
    case 'attackGround':
      return voice() === 'monk' ? 'order_monk' : 'order_attack'
    case 'trade':
      return 'coins'
    default:
      return null
  }
}
