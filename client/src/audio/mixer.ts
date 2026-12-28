import { volumes, Settings } from '../settings'

export type Bus = 'effects' | 'alert' | 'ambient' | 'music'

const LEVEL = 2.5 // nahrávky mají rezervu pro souběh, tady se dorovná celková hlasitost
const KNEE = 0.8 // odtud výš se špička zaobluje, nad 1 se nikdy nedostane
const DUCK = 0.45 // na kolik ustoupí hudba a krajina, když zní poplach

/** Křivka na konci řetězu: do kolena beze změny, pak měkký strop. Rozsah vstupu je -2 až 2. */
export function ceiling(size = 4097): Float32Array<ArrayBuffer> {
  return new Float32Array(size).map((_, i) => {
    const x = (i / (size - 1)) * 4 - 2
    const a = Math.abs(x)
    return Math.sign(x) * (a < KNEE ? a : KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)) * 0.98)
  })
}

/** Sběrnice hlasitostí → kompresor → strop. Umí i OfflineAudioContext, aby se dala změřit. */
export class Mixer {
  readonly buses: Record<Bus, GainNode>
  private ducks: GainNode[] = []

  constructor(private ctx: BaseAudioContext) {
    const press = ctx.createDynamicsCompressor()
    press.threshold.value = -12
    press.ratio.value = 8
    press.attack.value = 0.003
    press.release.value = 0.2
    // křivka bere vstup jen od -1 do 1, proto se před ní signál půlí
    const half = ctx.createGain()
    half.gain.value = 0.5
    const top = ctx.createWaveShaper()
    top.curve = ceiling()
    press.connect(half).connect(top).connect(ctx.destination)
    const bus = (yields: boolean): GainNode => {
      const g = ctx.createGain()
      g.gain.value = 0
      if (!yields) g.connect(press)
      else {
        const duck = ctx.createGain()
        this.ducks.push(duck)
        g.connect(duck).connect(press)
      }
      return g
    }
    this.buses = { effects: bus(false), alert: bus(false), ambient: bus(true), music: bus(true) }
  }

  apply(s: Readonly<Settings>): void {
    const now = volumes(s)
    const master = LEVEL * now.master ** 2 // ucho slyší hlasitost zhruba kvadraticky
    for (const k of Object.keys(this.buses) as Bus[]) this.buses[k].gain.setTargetAtTime(master * now[k] ** 2, this.ctx.currentTime, 0.03)
  }

  /** Na `sec` sekund uhne hudbou a krajinou, ať je zpráva slyšet. */
  duck(sec: number): void {
    const t = this.ctx.currentTime
    for (const { gain } of this.ducks) {
      gain.cancelScheduledValues(t)
      gain.setTargetAtTime(DUCK, t, 0.08)
      gain.setTargetAtTime(1, t + sec, 0.5)
    }
  }
}
