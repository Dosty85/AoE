import type { SoundName } from './bank'

// Skladatel: takt po taktu vymýšlí hudbu na 6/8. Nálada jen přidává a ubírá vrstvy, tempo a harmonie běží dál,
// takže přechod mezi klidem a bitvou není slyšet jako střih.

export type Mood = 'calm' | 'tension' | 'battle'

export interface Note {
  at: number // od začátku taktu v sekundách
  name: SoundName
  midi: number | null // null = bicí, hrají se tak, jak jsou
  len: number
  vel: number
  part: 'pad' | 'bass' | 'pluck' | 'lead' | 'drum'
}

/** Barva národa: stupnice, čím se hraje melodie a jak rychle. */
export interface Style {
  scale: readonly number[]
  lead: 'flute' | 'fiddle' | 'shawm' | 'lute'
  beat: number // délka osminy
  shaker?: boolean
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10]
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10]
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10]
const HIJAZ = [0, 1, 4, 5, 7, 8, 10]

/** Podle stavebního slohu národa, neznámý hraje jako západní. */
const STYLES: Record<string, Style> = {
  westernEuropean: { scale: DORIAN, lead: 'flute', beat: 0.27 },
  northernEuropean: { scale: AEOLIAN, lead: 'fiddle', beat: 0.29 },
  mediterranean: { scale: MIXOLYDIAN, lead: 'lute', beat: 0.26 },
  middleEastern: { scale: HIJAZ, lead: 'shawm', beat: 0.27, shaker: true },
  eastAsian: { scale: AEOLIAN, lead: 'fiddle', beat: 0.25, shaker: true },
  mesoamerican: { scale: DORIAN, lead: 'flute', beat: 0.26, shaker: true },
  easternEuropean: { scale: AEOLIAN, lead: 'fiddle', beat: 0.27 },
  centralEuropean: { scale: MIXOLYDIAN, lead: 'fiddle', beat: 0.25 },
}
export const styleOf = (architecture: string): Style => STYLES[architecture] ?? STYLES.westernEuropean

export const ROOT = 50 // D
const SIX = 6 // osmin v taktu
const FORM = 8 // taktů v periodě
/** Stupně akordů po taktech, vždy se vrací domů. */
const CHORDS = [
  [0, 0, 6, 6, 3, 3, 0, 0],
  [0, 0, 3, 3, 6, 6, 0, 0],
  [0, 0, 5, 5, 6, 6, 0, 0],
  [0, 0, 3, 6, 0, 3, 6, 0],
]
/** Kde v taktu začíná tón melodie, v osminách. */
const FIGURES = [[0, 3], [0, 2, 3], [0, 3, 5], [0, 3, 4, 5], [0]]

const wrap = (d: number): number => ((d % 7) + 7) % 7

type Voice = [name: SoundName, midi: number]
/** Na jaké výšce jsou nahrané tóny nástrojů. */
export const TUNED = {
  lute: [['lute_bass', 41], ['lute_low', 50], ['lute_mid', 59], ['lute_high', 68]],
  flute: [['flute_low', 67], ['flute_high', 74]],
  fiddle: [['fiddle_low', 64], ['fiddle_high', 73]],
  shawm: [['shawm_low', 64], ['shawm_high', 72]],
  strings: [['strings_low', 45], ['strings_mid', 57], ['strings_high', 69]],
  brass: [['brass', 53]],
} satisfies Record<string, Voice[]>
type Instrument = keyof typeof TUNED

const nearest = (instrument: Instrument, midi: number): SoundName =>
  (TUNED[instrument] as Voice[]).reduce((a, b) => (Math.abs(b[1] - midi) < Math.abs(a[1] - midi) ? b : a))[0]

export class Composer {
  private bar = 0
  private songs: (readonly number[])[]
  private chords: readonly number[] = CHORDS[0]
  /** Myšlenka, která se vrací: rytmus a kroky pro dva takty. */
  private theme: { at: readonly number[]; steps: number[] }[] = []
  private deg = 9
  private sings = false
  private rest = 1 // kolik period ještě melodie mlčí
  private played = 0 // kolik period už hudba nepřetržitě zní
  private silent = false

  constructor(
    private style: Style,
    private random: () => number,
  ) {
    // akord bez čisté kvinty by v téhle stupnici skřípal
    this.songs = CHORDS.filter((song) => song.every((d) => this.pitch(d + 4) - this.pitch(d) === 7))
    this.newTheme()
  }

  get barSec(): number {
    return this.style.beat * SIX
  }

  next(mood: Mood): Note[] {
    const at = this.bar % FORM
    if (at === 0) this.newPeriod(mood)
    const chord = this.chords[at]
    const out: Note[] = []
    if (mood !== 'calm') this.silent = false // napětí začne hned, nečeká na konec pauzy
    if (this.silent) {
      this.bar++
      return out
    }
    this.pad(out, chord, mood, at)
    this.plucks(out, chord, mood)
    if (mood !== 'calm') this.drums(out, mood, at)
    if (mood === 'battle') this.brass(out, chord, at)
    if (this.sings) this.lead(out, chord, mood, at)
    this.bar++
    return out.sort((a, b) => a.at - b.at)
  }

  private pick = <T>(list: readonly T[]): T => list[Math.floor(this.random() * list.length)]

  private newTheme(): void {
    this.theme = [0, 1].map(() => {
      const at = this.pick(FIGURES)
      return { at, steps: at.map(() => this.pick([-2, -1, -1, 1, 1, 2])) }
    })
  }

  private newPeriod(mood: Mood): void {
    this.chords = this.pick(this.songs)
    this.silent = mood === 'calm' && this.played >= 3 && this.random() < 0.6
    this.played = this.silent ? 0 : this.played + 1
    if (this.random() < 0.35) this.newTheme()
    // v klidu melodie často mlčí, ať hudba neunaví
    if (this.rest > 0) this.rest--
    this.sings = this.rest === 0
    if (this.sings && mood === 'calm' && this.random() < 0.6) this.rest = 2
  }

  private pitch = (deg: number): number => ROOT + 12 * Math.floor(deg / 7) + this.style.scale[wrap(deg)]

  private note(out: Note[], part: Note['part'], instrument: Instrument, eighth: number, midi: number, long: number, vel: number): void {
    const { beat } = this.style
    const loose = part === 'pad' ? 0 : this.random() * 0.012 // nikdo nehraje jako stroj
    out.push({ at: eighth * beat + loose, name: nearest(instrument, midi), midi, len: long * beat, vel: vel * (0.92 + 0.16 * this.random()), part })
  }

  /** Smyčce drží akord bez tercie, v bitvě s ní a hlouběji. */
  private pad(out: Note[], chord: number, mood: Mood, at: number): void {
    if (at % 2 && this.chords[at - 1] === chord) return // tón drží přes dva takty
    const long = this.chords[at + 1] === chord ? 2.15 : 1.15
    const low = chord > 3 ? chord - 7 : chord
    const vel = { calm: 0.16, tension: 0.24, battle: 0.28 }[mood]
    this.note(out, 'pad', 'strings', 0, this.pitch(low), SIX * long, vel)
    this.note(out, 'pad', 'strings', 0, this.pitch(low + 4), SIX * long, vel * 0.7)
    if (mood !== 'calm') this.note(out, 'pad', 'strings', 0, this.pitch(low) - 12, SIX * long, vel)
    if (mood === 'battle') this.note(out, 'pad', 'strings', 0, this.pitch(low + 2 + 7), SIX * long, vel * 0.5)
  }

  /** Loutna: v klidu rozložený akord, v napětí neodbytná osminová figura. */
  private plucks(out: Note[], chord: number, mood: Mood): void {
    const low = chord > 3 ? chord - 7 : chord
    if (mood === 'calm') {
      const figure = this.bar % 2 ? [low + 4, low + 7, low + 9] : [low, low + 4, low + 7]
      figure.forEach((d, i) => this.note(out, 'pluck', 'lute', i * 2, this.pitch(d), 3.5, i ? 0.24 : 0.34))
      return
    }
    const figure = mood === 'battle' ? [0, 0, 4, 0, 7, 4] : [0, 4, 0, 4, 7, 4]
    figure.forEach((d, i) => this.note(out, i ? 'pluck' : 'bass', 'lute', i, this.pitch(low + d) - (i ? 0 : 12), 1.4, i % 3 ? 0.2 : 0.34))
  }

  private drums(out: Note[], mood: Mood, at: number): void {
    const { beat, shaker } = this.style
    const hit = (name: SoundName, eighth: number, vel: number): number => out.push({ at: eighth * beat, name, midi: null, len: 1, vel, part: 'drum' })
    if (mood === 'tension') {
      hit('tabor', 0, 0.3)
      if (at % 2) hit('tabor', 4, 0.18)
    } else {
      const fill = at % 4 === 3
      for (const e of fill ? [0, 2, 3, 4, 5] : [0, 3, 5]) hit('war_drum', e, e % 3 ? 0.3 : 0.5)
      for (const e of [1, 2, 4]) hit('tabor', e, 0.13)
    }
    if (shaker) for (let e = 0; e < SIX; e++) hit('shaker', e, e % 3 ? 0.1 : 0.18)
  }

  /** Žestě drží základ a každý druhý takt zavolají na kvintě. */
  private brass(out: Note[], chord: number, at: number): void {
    const low = chord > 3 ? chord - 7 : chord
    if (at % 2) {
      this.note(out, 'bass', 'brass', 3, this.pitch(low + 4), 1, 0.26)
      this.note(out, 'bass', 'brass', 4, this.pitch(low + 4), 2, 0.28)
    } else this.note(out, 'bass', 'brass', 0, this.pitch(low), 5, 0.26)
  }

  /** Melodie chodí po krocích, na těžkou dobu dosedne na tón akordu, na konci periody se vrátí domů. */
  private lead(out: Note[], chord: number, mood: Mood, at: number): void {
    const vel = { calm: 0.3, tension: 0.3, battle: 0.4 }[mood]
    if (at === FORM - 1) {
      this.deg = this.deg > 10 ? 14 : 7
      this.note(out, 'lead', this.style.lead, 0, this.pitch(this.deg), 5, vel)
      return
    }
    const { at: figure, steps } = this.theme[at % 2]
    figure.forEach((e, i) => {
      this.deg += steps[i] + (this.deg > 13 ? -2 : this.deg < 7 ? 2 : 0)
      const way = steps[i] > 0 && this.deg < 13 ? 1 : -1 // jeden směr až na tón akordu, jinak by se točila dokola
      if (e % 3 === 0) while (![0, 2, 4].includes(wrap(this.deg - chord))) this.deg += way
      this.deg = Math.max(5, this.deg)
      this.note(out, 'lead', this.style.lead, e, this.pitch(this.deg), (figure[i + 1] ?? SIX) - e, e ? vel * 0.85 : vel)
    })
  }
}
