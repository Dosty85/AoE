import { Composer, Mood, Note, Style, TUNED } from './compose'
import type { Library } from './library'
import { hall } from './reverb'

const AHEAD = 0.5 // s, takt se plánuje kousek předem
export const LEVEL = 1
export const WET = 0.35 // kolik jde do dozvuku
export const HALL_SEC = 2
export const SIDE: Record<Note['part'], number> = { pad: 0, bass: 0, pluck: -0.3, lead: 0.25, drum: 0.1 }

const HOME = new Map<string, number>(Object.values(TUNED).flat().map(([name, midi]) => [name, midi]))

/** Jak notu zahrát z nahraného tónu: rychlost, a kdy ji utnout. Bicí doznějí samy. */
export function played({ name, midi, len, part }: Note): { rate: number; len?: number } {
  if (midi === null) return { rate: 1 }
  const rate = 2 ** ((midi - HOME.get(name)!) / 12)
  // drnknutá struna ještě doznívá, foukaný tón ne
  return { rate, len: part === 'pad' ? len : name.startsWith('lute') ? len + 0.5 : Math.max(0.14, len * 0.97) }
}

/** Hraje, co vymyslí skladatel. Když je ztlumená, nic neplánuje. */
export class Music {
  private composer: Composer
  private nextAt = 0
  private dry: GainNode
  private wet: ConvolverNode

  constructor(
    private library: Library,
    out: AudioNode,
    style: Style,
  ) {
    const ctx = out.context
    this.composer = new Composer(style, Math.random)
    this.dry = ctx.createGain()
    this.dry.gain.value = LEVEL
    this.wet = ctx.createConvolver()
    this.wet.normalize = false
    const [left, right] = hall(ctx.sampleRate, HALL_SEC, Math.random)
    const tail = ctx.createBuffer(2, left.length, ctx.sampleRate)
    tail.getChannelData(0).set(left)
    tail.getChannelData(1).set(right)
    this.wet.buffer = tail
    const send = ctx.createGain()
    send.gain.value = WET
    this.dry.connect(out)
    this.dry.connect(send).connect(this.wet).connect(out)
  }

  update(on: boolean, mood: Mood): void {
    const now = this.dry.context.currentTime
    if (!on) {
      this.nextAt = 0
      return
    }
    if (this.nextAt < now) this.nextAt = now + 0.1
    if (this.nextAt - now > AHEAD) return
    for (const n of this.composer.next(mood)) {
      this.library.play(n.name, this.dry, { when: this.nextAt + n.at, gain: n.vel, pan: SIDE[n.part], ...played(n) })
    }
    this.nextAt += this.composer.barSec
  }

  stop(): void {
    this.dry.gain.setTargetAtTime(0, this.dry.context.currentTime, 0.4)
  }
}
