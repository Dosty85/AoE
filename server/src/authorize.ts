import { allied, hostile } from '@shared/sim/diplomacy'
import { knownById } from '@shared/sim/sight'
import { entityById, GameState, isAnimal, isUnit } from '@shared/sim/state'
import { Command } from '@shared/sim/step'

/** Omezí příkaz na to, co hráči patří. Null = nemá na něj právo. */
export function authorize(state: GameState, cmd: Command, player: number): Command | null {
  const own = (id: number): boolean => entityById(state, id)?.owner === player
  const ownUnits = (ids: number[]): number[] => ids.filter((id) => own(id) && isUnit(entityById(state, id)!.kind))
  switch (cmd.type) {
    case 'build':
    case 'buildLine':
      return { ...cmd, ids: ownUnits(cmd.ids), player } // vynuť odesílatele
    case 'diplomacy':
    case 'gift':
      return cmd.to !== player && state.players[cmd.to] ? { ...cmd, player } : null
    case 'trade':
      return { ...cmd, player }
    case 'resign':
      return { type: 'resign', player }
    case 'train':
    case 'research':
    case 'cancelTrain':
    case 'rally':
      return own(cmd.buildingId) ? cmd : null
    case 'ungarrison':
    case 'demolish':
      return own(cmd.id) ? cmd : null
    default: {
      const ids = ownUnits(cmd.ids)
      if (!ids.length) return null
      // jen to, o čem hráč ví, ať se z odpovědi nepozná, co je v mlze
      const ownerOf = (id: number): number => knownById(state, player, id)?.owner ?? player
      const ownAnimal = (id: number): boolean => own(id) && isAnimal(entityById(state, id)!.kind)
      if (cmd.type === 'attack' && !hostile(state, player, ownerOf(cmd.targetId)) && !ownAnimal(cmd.targetId)) return null
      if (cmd.type === 'garrison' && !own(cmd.targetId)) return null
      if (cmd.type === 'assist' && !(knownById(state, player, cmd.buildingId) && allied(state, player, ownerOf(cmd.buildingId)))) return null
      return { ...cmd, ids }
    }
  }
}
