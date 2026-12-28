import { isExplored, seesTile } from '@shared/sim/sight'
import { Entity, GameState } from '@shared/sim/state'

const FADE = 0.35 // s, za jak dlouho se prolne nový výhled

/** Odstín věcí v mlze. Stejný jas jako ztlumená zem, trochu do modra. */
export const DIM = 0x8a8e99

/** Násobek dvou odstínů. */
export function multiply(a: number, b: number): number {
  const part = (shift: number): number => Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255) << shift
  return part(16) | part(8) | part(0)
}

/** Odstín podle světla 0–1. */
export function tintOf(light: number): number {
  const part = (shift: number): number => {
    const low = (DIM >> shift) & 255
    return Math.round(low + (255 - low) * light) << shift
  }
  return part(16) | part(8) | part(0)
}

/** Co z mapy je hráči vidět, s plynulým prolnutím. Z těchhle čísel kreslí mlhu povrch, předměty i minimapa. */
export class FogLevels {
  /** 4 bajty na dlaždici: dřív viditelná, dřív prozkoumaná, teď viditelná, teď prozkoumaná. */
  readonly data: Uint8Array
  readonly size: number
  /** Jak daleko je prolnutí z dřívějšího výhledu do nového, 0–1. */
  mix = 1
  /** Číslo výhledu, ze kterého jsou data. */
  rev = -1

  constructor(
    private state: GameState,
    private me: number,
  ) {
    this.size = state.map.size
    this.data = new Uint8Array(this.size * this.size * 4).fill(255)
    if (!this.on) return
    this.take()
    this.mix = 1
  }

  /** Hraje se s mlhou? */
  get on(): boolean {
    return this.state.fog !== null
  }

  /** Posune prolnutí a převezme nový výhled. False = nic se nezměnilo. */
  update(dt: number): boolean {
    const fresh = this.on && this.state.fog!.rev !== this.rev
    if (fresh) this.take()
    if (this.mix >= 1) return fresh
    this.mix = Math.min(1, this.mix + dt / FADE)
    return true
  }

  private take(): void {
    const { data, size, state, me } = this
    for (let i = 0; i < size * size; i++) {
      const [gx, gy] = [i % size, Math.floor(i / size)]
      data[i * 4] = Math.round(255 * this.at(i, 0))
      data[i * 4 + 1] = Math.round(255 * this.at(i, 1))
      data[i * 4 + 2] = seesTile(state, me, gx, gy) ? 255 : 0
      data[i * 4 + 3] = isExplored(state, me, gx, gy) ? 255 : 0
    }
    this.mix = 0
    this.rev = state.fog!.rev
  }

  private at(i: number, channel: 0 | 1): number {
    const { data, mix } = this
    return (data[i * 4 + channel] * (1 - mix) + data[i * 4 + 2 + channel] * mix) / 255
  }

  private index(gx: number, gy: number): number {
    const clamp = (v: number): number => Math.max(0, Math.min(this.size - 1, Math.round(v)))
    return clamp(gy) * this.size + clamp(gx)
  }

  /** Jak moc je dlaždice prozkoumaná. */
  known(gx: number, gy: number): number {
    return this.at(this.index(gx, gy), 1)
  }

  /** Jak moc je na dlaždici právě vidět. */
  light(gx: number, gy: number): number {
    return this.at(this.index(gx, gy), 0)
  }

  /** Světlo na budově: stačí, když je vidět její kus. */
  lightOn(e: Entity): number {
    if (e.owner === this.me) return 1
    let best = 0
    for (let y = e.y - e.radius; y <= e.y + e.radius; y++) for (let x = e.x - e.radius; x <= e.x + e.radius; x++) best = Math.max(best, this.light(x, y))
    return best
  }
}
