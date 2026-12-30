import { WHALE } from '../../data/nature'
import type { Rule } from '../nature'
import { spawn } from '../state'
import { ashore } from './places'

/** Moře vyplaví mrtvou velrybu. Dál je to zvěř jako každá jiná: vesničan ji zpracuje a co zbude, zkazí se. */
export const whale: Rule = {
  place: (state) => ashore(state, 1.5),
  begin(state, { at }) {
    spawn(state, -1, 'whale', at.x, at.y).face = WHALE.face
  },
}
