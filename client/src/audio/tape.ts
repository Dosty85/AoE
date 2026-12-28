import { BANK, FILE, MARK_AT, SoundName } from './bank'

// Všechny zvuky jsou na jednom pásu (npm run sound). Tady se z něj vyřezávají.

export interface PlayOpts {
  when?: number
  gain?: number
  rate?: number
  pan?: number
  len?: number // zkrátit a na konci ztišit
}

/** O kolik sekund dekodér pás posunul. Prohlížeče se v tom u MP3 liší, proto je na začátku značka. */
export function tapeShift(data: Float32Array, rate: number): number {
  const at = data.subarray(0, Math.round(0.19 * rate)).findIndex((v) => Math.abs(v) > 0.3)
  return at < 0 ? 0 : at / rate - MARK_AT
}

export class Tape {
  private lastPick = new Map<SoundName, number>()

  private constructor(
    private buffer: AudioBuffer,
    private shift: number,
  ) {}

  /** Dekóduje se mimo zvukový výstup, takže to jde i před prvním kliknutím. */
  static async load(): Promise<Tape> {
    const res = await fetch(`sounds/${FILE}`)
    if (!res.ok) throw new Error(`Chybí zvuky ${FILE}`)
    const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await res.arrayBuffer())
    return new Tape(buffer, tapeShift(buffer.getChannelData(0), buffer.sampleRate))
  }

  /** Náhodná varianta, ale ne ta, co zněla naposled. Vrací [začátek, délka]. */
  private pick(name: SoundName): [number, number] {
    const all: readonly (readonly [number, number] | number[])[] = BANK[name]
    let i = Math.floor(Math.random() * all.length)
    if (i === this.lastPick.get(name)) i = (i + 1) % all.length
    this.lastPick.set(name, i)
    return [all[i][0], all[i][1]]
  }

  length = (name: SoundName): number => BANK[name][0][1]

  play(name: SoundName, out: AudioNode, o: PlayOpts = {}): { source: AudioBufferSourceNode; gain: GainNode } {
    const { ctx, source, gain } = this.nodes(out, o.gain ?? 1, o.pan)
    const [at, full] = this.pick(name)
    const [when, rate] = [o.when ?? ctx.currentTime, o.rate ?? 1]
    const len = Math.min(full / rate, o.len ?? Infinity)
    source.playbackRate.value = rate
    source.start(when, at + this.shift, len * rate)
    if (o.len) {
      gain.gain.setValueAtTime(o.gain ?? 1, when + len * 0.7)
      gain.gain.linearRampToValueAtTime(0, when + len)
    }
    return { source, gain }
  }

  loop(name: SoundName, out: AudioNode, level: number): { source: AudioBufferSourceNode; gain: GainNode } {
    const { source, gain } = this.nodes(out, level)
    const [at, len] = this.pick(name)
    source.loop = true
    source.loopStart = at + this.shift
    source.loopEnd = at + this.shift + len
    source.start(0, source.loopStart + Math.random() * len)
    return { source, gain }
  }

  private nodes(out: AudioNode, level: number, pan = 0): { ctx: BaseAudioContext; source: AudioBufferSourceNode; gain: GainNode } {
    const ctx = out.context
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = this.buffer
    gain.gain.value = level
    source.connect(gain)
    if (pan) {
      const side = ctx.createStereoPanner()
      side.pan.value = pan
      gain.connect(side).connect(out)
    } else gain.connect(out)
    return { ctx, source, gain }
  }
}
