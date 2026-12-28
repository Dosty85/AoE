import { SoundName, TAPES, TapeName } from './bank'
import { tapeShift } from './tapeShift'

// Zvuky leží na několika pásech (npm run sound). Pás se stáhne, až je potřeba, a zvuky se z něj vyřezávají.

export interface PlayOpts {
  when?: number
  gain?: number
  rate?: number
  pan?: number
  len?: number // zkrátit a na konci ztišit
  dull?: number // 0–1, jak moc zvuk z dálky ztratí výšky
}

export interface Playing {
  source: AudioBufferSourceNode
  gain: GainNode
}

type Clip = readonly number[]
const HOME = new Map<SoundName, { tape: TapeName; clips: readonly Clip[] }>()
for (const tape of Object.keys(TAPES) as TapeName[]) {
  for (const [name, clips] of Object.entries(TAPES[tape].clips)) HOME.set(name as SoundName, { tape, clips: clips as Clip[] })
}

export const tapeOf = (name: SoundName): TapeName => HOME.get(name)!.tape
export const lengthOf = (name: SoundName): number => HOME.get(name)!.clips[0][1]

const RETRY = 10e3 // ms, jak brzy zkusit stáhnout pás znovu
const DULL = [14000, 900] // Hz, kam sahají výšky zblízka a z dálky

export class Library {
  private tapes = new Map<TapeName, { buffer: AudioBuffer; shift: number }>()
  private loading = new Map<TapeName, Promise<void>>()
  private last = new Map<SoundName, number[]>()

  has = (name: SoundName): boolean => this.tapes.has(tapeOf(name))

  /** Stáhne pás, podruhé vrátí totéž. Dekóduje se mimo zvukový výstup, takže to jde i před prvním kliknutím. */
  load(tape: TapeName): Promise<void> {
    let p = this.loading.get(tape)
    if (!p) {
      this.loading.set(tape, (p = this.fetch(tape)))
      p.catch((e) => {
        console.warn('Hra poběží bez části zvuků:', e)
        setTimeout(() => this.loading.delete(tape), RETRY)
      })
    }
    return p
  }

  private async fetch(tape: TapeName): Promise<void> {
    const { file } = TAPES[tape]
    const res = await fetch(`sounds/${file}`)
    if (!res.ok) throw new Error(`Chybí zvuky ${file}`)
    const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await res.arrayBuffer())
    this.tapes.set(tape, { buffer, shift: tapeShift(buffer.getChannelData(0), buffer.sampleRate) })
  }

  /** Náhodná varianta, ale žádná z těch, co zněly před chvílí. */
  private pick(name: SoundName): Clip {
    const { clips } = HOME.get(name)!
    const recent = this.last.get(name) ?? []
    const fresh = clips.map((_, i) => i).filter((i) => !recent.includes(i))
    const i = fresh[Math.floor(Math.random() * fresh.length)] ?? 0
    this.last.set(name, [i, ...recent].slice(0, Math.floor(clips.length / 2)))
    return clips[i]
  }

  play(name: SoundName, out: AudioNode, o: PlayOpts = {}): Playing {
    const { ctx, source, gain, shift } = this.nodes(name, out, o)
    const [at, full] = this.pick(name)
    const [when, rate] = [o.when ?? ctx.currentTime, o.rate ?? 1]
    const len = Math.min(full / rate, o.len ?? Infinity)
    source.playbackRate.value = rate
    source.start(when, at + shift, len * rate)
    if (o.len) {
      gain.gain.setValueAtTime(o.gain ?? 1, when + len * 0.7)
      gain.gain.linearRampToValueAtTime(0, when + len)
    }
    return { source, gain }
  }

  loop(name: SoundName, out: AudioNode, level: number): Playing {
    const { source, gain, shift } = this.nodes(name, out, { gain: level })
    const [at, len] = this.pick(name)
    source.loop = true
    source.loopStart = at + shift
    source.loopEnd = at + shift + len
    source.start(0, source.loopStart + Math.random() * len)
    return { source, gain }
  }

  private nodes(name: SoundName, out: AudioNode, o: PlayOpts): Playing & { ctx: BaseAudioContext; shift: number } {
    const { buffer, shift } = this.tapes.get(tapeOf(name))!
    const ctx = out.context
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = o.gain ?? 1
    let last: AudioNode = source.connect(gain)
    if (o.dull) {
      const far = ctx.createBiquadFilter()
      far.type = 'lowpass'
      far.frequency.value = DULL[0] * (DULL[1] / DULL[0]) ** o.dull
      last = last.connect(far)
    }
    if (o.pan) {
      const side = ctx.createStereoPanner()
      side.pan.value = o.pan
      last = last.connect(side)
    }
    last.connect(out)
    return { ctx, source, gain, shift }
  }
}
