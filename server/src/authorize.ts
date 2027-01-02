import { mayOrder } from '@shared/sim/plan'
import { entityById, GameState, isUnit } from '@shared/sim/state'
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
    case 'bell':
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
    case 'lock':
      return own(cmd.id) ? cmd : null
    default: {
      const ids = ownUnits(cmd.ids)
      if (!ids.length) return null
      if (cmd.type !== 'stop' && cmd.type !== 'stance' && cmd.type !== 'formation' && !mayOrder(state, player, cmd)) return null
      return { ...cmd, ids }
    }
  }
}
