import { finish, H } from './rig.js'
import * as P from './poses.js'

// Zápis jednotky do registru: animace, výřez pro focení a stavba modelu.

/** Násobek rychlosti z dat na dlaždice za sekundu, viz `scale.speed` v docs/plan/09. */
const PACE = 2.5
/** Délka cyklu chůze, při které chodidla nekloužou: krok ve výškách postavy, rychlost z dat. */
export const cycle = (stride, speed) => Math.round(((stride * H) / (speed * PACE)) * 1000) / 1000

/** Výřez v px při zoomu 1 kolem středu: vlevo, vpravo, nahoru, dolů. Vpravo a nahoře je místo na stín. */
export const crop = (l, r, up, down) => ({ x0: -l, x1: r, y0: -up, y1: down })
export const BOX = {
  foot: crop(100, 125, 118, 55),
  pole: crop(125, 165, 145, 95),
  rider: crop(125, 190, 165, 85),
  long: crop(150, 225, 200, 115),
  siege: crop(165, 230, 200, 110),
  ship: crop(230, 330, 260, 150),
  small: crop(80, 110, 85, 60),
}

/** Pěší jednotka: `model(barva, { anim, t })` vrátí kostru, pózy řídí `hold`, `fight` a `opt`. */
export function foot({ model, speed, hold, fight, time = 1, hit = 0.5, opt = {}, stride = 1.7, step = {}, scale = 1, box = BOX.foot, reach = 1.5, anims = {}, poses = {} }) {
  const moves = { idle: P.idle, walk: P.walk, die: P.die, ...(fight && { fight }), ...poses }
  return {
    anims: {
      idle: { frames: 4, time: 3 },
      walk: { frames: 8, time: cycle(stride * scale, speed) },
      ...(fight && { fight: { frames: 8, time, hit } }),
      ...anims,
      die: { frames: 6, time: 0.7, once: true },
    },
    box,
    reach,
    build(team, anim, t, dir, opts = {}) {
      const b = model(team, { anim, t, ...opts })
      moves[anim](b, t, { hold, stride, ...step, ...opt })
      return finish(b.root, dir, scale)
    },
  }
}
