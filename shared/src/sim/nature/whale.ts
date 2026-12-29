import { WHALE } from '../../data/nature'
import type { Rule } from '../nature'
import { spawn } from '../state'
import { ashore, spotsOf } from './places'

/** Moře vyplaví mrtvou velrybu. Dál je to zvěř jako každá jiná: vesničan ji zpracuje a co zbude, zkazí se. */
export const whale: Rule = {
  place(state) {
    const spot = ashore(state)
    return spot && { ...spot, radius: 1.5 }
  },
  begin(state, ev) {
    for (const { x, y } of spotsOf(ev)) spawn(state, -1, 'whale', x, y).face = WHALE.face
  },
}
