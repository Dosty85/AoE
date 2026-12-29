// Zahraje hudbu mimo hru, stejným skladatelem, jen s jednodušším dozvukem. Slouží ukázce a měření.
import { Composer, Mood, styleOf } from '../../client/src/audio/compose'
import { HALL_SEC, LEVEL, WET, played } from '../../client/src/audio/music'
import type { Clip } from './bank'
import { Rng, SR, Wave, room, silence } from './synth'

/** Přimíchá zvuk do `out` od času `at`, umí jinou rychlost a zkrácení jako hra. */
export function lay(out: Wave, clip: Wave, at: number, gain: number, rate = 1, len = Infinity): void {
  const start = Math.round(at * SR)
  const n = Math.min(Math.floor(clip.length / rate) - 1, Math.round(len * SR), out.length - start)
  for (let i = 0; i < n; i++) {
    const p = i * rate
    const k = Math.floor(p)
    const fade = Number.isFinite(len) ? Math.min(1, (len * SR - i) / (0.3 * len * SR)) : 1
    out[start + i] += gain * fade * (clip[k] + (p - k) * (clip[k + 1] - clip[k]))
  }
}

/** Hudba podle seznamu nálad po taktech. */
export function score(clips: Clip[], architecture: string, moods: readonly Mood[], random: Rng): Wave {
  const composer = new Composer(styleOf(architecture), random)
  const out = silence(moods.length * composer.barSec + 3)
  moods.forEach((mood, bar) => {
    for (const n of composer.next(mood)) {
      const takes = clips.filter((c) => c.name === n.name)
      const { rate, len } = played(n)
      lay(out, takes[Math.floor(random() * takes.length)].wave, bar * composer.barSec + n.at, LEVEL * n.vel, rate, len)
    }
  })
  return room(out, WET, HALL_SEC / 4, 7)
}
