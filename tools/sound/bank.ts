// Složí všechny zvuky do jednoho pásu a pamatuje si, kde co leží.
import { EFFECTS, LOOPS, marker } from './effects'
import { SR, Wave, finish, rng, silence } from './synth'

export interface Clip {
  name: string
  at: number // začátek v sekundách
  len: number
  loop: boolean
  wave: Wave
}

const GAP = 0.06 // ticho mezi zvuky, MP3 je na krajích rozmazává
const MARGIN = 0.1 // smyčka přesahuje na obě strany, aby šev neležel na kraji
export const MARK_AT = 0.05

const seedOf = (name: string, i: number): number => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 17) + i * 101

export function renderClips(): Clip[] {
  const out: Clip[] = []
  let at = 0.2
  const add = (name: string, wave: Wave, loop: boolean): void => {
    if (loop) at += MARGIN
    out.push({ name, at, len: wave.length / SR, loop, wave })
    at = Math.ceil((at + wave.length / SR + GAP + (loop ? MARGIN : 0)) * 1000) / 1000
  }
  for (const [name, { n, make }] of Object.entries(EFFECTS)) for (let i = 0; i < n; i++) add(name, finish(make(rng(seedOf(name, i)), i)), false)
  for (const [name, { sec, make }] of Object.entries(LOOPS)) add(name, finish(make(rng(seedOf(name, 0)), sec), true), true)
  return out
}

export function tape(clips: Clip[]): Wave {
  const last = clips[clips.length - 1]
  const out = silence(last.at + last.len + 0.3)
  out.set(marker(), Math.round(MARK_AT * SR))
  for (const c of clips) {
    const o = Math.round(c.at * SR)
    const m = c.loop ? Math.round(MARGIN * SR) : 0
    for (let i = -m; i < c.wave.length + m; i++) out[o + i] = c.wave[(i + c.wave.length) % c.wave.length]
  }
  return out
}
