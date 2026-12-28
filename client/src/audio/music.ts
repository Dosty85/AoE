import type { SoundName } from './bank'
import type { Tape } from './tape'

// Tichá hudba skládaná za běhu: loutna, flétna, bubínek a kvinta v basu, ve starých tóninách od D.

export interface Note {
  at: number
  midi: number
  len: number
  vel: number
  lead: boolean
}

export interface Phrase {
  sec: number
  scale: readonly number[]
  notes: Note[]
  flute: boolean // melodii hraje flétna, jinak loutna
  taps: number[]
}

const ROOT = 50
const MODES = [
  [0, 2, 3, 5, 7, 9, 10], // dórská
  [0, 2, 3, 5, 7, 8, 10], // aiolská
  [0, 2, 4, 5, 7, 9, 10], // mixolydická
]
const CHORDS = [
  [0, 6, 3, 0],
  [0, 3, 6, 0],
  [0, 4, 3, 0],
  [0, 2, 6, 0],
] // stupně, vždy se vrací domů
const FIGURES = [
  [0, 1, 2],
  [0, 2],
  [0, 1.5, 2],
  [0, 0.5, 1, 2],
] // kde v taktu zazní tón, v dobách

/** Jedna fráze: osm taktů na tři doby, myšlenka A, B, A, závěr. */
export function compose(random: () => number): Phrase {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  const scale = pick(MODES)
  const chords = pick(CHORDS)
  const beat = 0.5 + random() * 0.14
  const bar = beat * 3
  const pitch = (deg: number): number => ROOT + 12 * Math.floor(deg / 7) + scale[((deg % 7) + 7) % 7]
  const notes: Note[] = []

  for (let b = 0; b < 8; b++) {
    const root = chords[Math.floor(b / 2)]
    const low = root > 3 ? root - 7 : root
    const arp = b % 2 ? [low + 4, low + 7, low + 4] : [low, low + 4, low + 7]
    arp.forEach((d, i) => notes.push({ at: b * bar + i * beat + random() * 0.012, midi: pitch(d), len: beat * 2, vel: i ? 0.3 : 0.45, lead: false }))
  }

  // melodie chodí po krocích, na těžkou dobu dosedne na tón akordu
  const shape = [pick(FIGURES), pick(FIGURES)]
  const steps = shape.map((f) => f.map(() => pick([-2, -1, -1, 1, 1, 2])))
  let deg = 7 + pick([0, 2, 4])
  for (let b = 0; b < 7; b++) {
    const root = chords[Math.floor(b / 2)]
    const k = b % 2
    shape[k].forEach((at, i) => {
      deg += steps[k][i] + (deg > 13 ? -2 : deg < 7 ? 2 : 0)
      if (at === 0) while (![0, 2, 4].includes((((deg - root) % 7) + 7) % 7)) deg--
      const end = shape[k][i + 1] ?? 3
      notes.push({ at: b * bar + at * beat + random() * 0.02, midi: pitch(deg), len: (end - at) * beat, vel: at ? 0.5 : 0.65, lead: true })
    })
  }
  notes.push({ at: 7 * bar, midi: pitch(deg > 10 ? 14 : 7), len: bar, vel: 0.6, lead: true })

  const taps = random() < 0.4 ? Array.from({ length: 7 }, (_, b) => [b * bar, (b * 3 + 2) * beat]).flat() : []
  return { sec: 8 * bar, scale, notes: notes.sort((a, b) => a.at - b.at), flute: random() < 0.5, taps }
}

const LUTE: [SoundName, number][] = [['lute_low', 50], ['lute_mid', 59], ['lute_high', 68]]
const FLUTE: [SoundName, number][] = [['flute_low', 67], ['flute_high', 74]]

/** Přehrává fráze za sebou s pauzami. Když je ztlumená, nic neplánuje. */
export class Music {
  private nextAt = 0
  private drone: AudioBufferSourceNode | null = null

  constructor(
    private tape: Tape,
    private out: AudioNode,
  ) {}

  update(on: boolean): void {
    const now = this.out.context.currentTime
    if (!on) {
      this.drone?.stop()
      this.drone = null
      this.nextAt = 0
      return
    }
    this.drone ??= this.tape.loop('drone', this.out, 0.22).source
    if (now < this.nextAt) return
    const p = compose(Math.random)
    for (const n of p.notes) this.note(p, n, now + 0.2)
    for (const at of p.taps) this.tape.play('tabor', this.out, { when: now + 0.2 + at, gain: 0.16 })
    this.nextAt = now + p.sec + 4 + Math.random() * 14
  }

  private note(p: Phrase, n: Note, from: number): void {
    const set = n.lead && p.flute ? FLUTE : LUTE
    const [name, base] = set.reduce((a, b) => (Math.abs(b[1] - n.midi) < Math.abs(a[1] - n.midi) ? b : a))
    const len = set === FLUTE ? n.len * 0.95 : n.len + 0.5
    this.tape.play(name, this.out, { when: from + n.at, gain: n.vel * 0.5, rate: 2 ** ((n.midi - base) / 12), len })
  }
}
