import { MAX_PLAYERS } from '@shared/match'
import { LobbyState, Newcomer, applyAction, newLobby, seat } from '@shared/lobby'

/** Místnost pro první zápas: malá Arábie proti jednomu počítači pro začátečníky. */
export function firstMatch(who: Newcomer, seed: number): LobbyState {
  const room = newLobby('', seed)
  const me = seat(room, who)!
  applyAction(room, me, { t: 'map', mapType: 'arabia', size: 48, mode: 'ffa', fog: 'hidden' })
  applyAction(room, me, { t: 'slot', index: 1, type: 'bot', level: 'beginner' })
  for (let index = 2; index < MAX_PLAYERS; index++) applyAction(room, me, { t: 'slot', index, type: 'closed' })
  return room
}
