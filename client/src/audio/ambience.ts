import type { Biome } from '@shared/match'
import type { SoundName } from './bank'
import type { Tape } from './tape'

interface Air {
  loops: Partial<Record<SoundName, number>>
  bird: 'bird' | 'jungle_bird' | null
  every: number // průměrná pauza mezi ptáky v sekundách
}

const AIR: Record<Biome, Air> = {
  temperate: { loops: { wind: 0.6 }, bird: 'bird', every: 6 },
  autumn: { loops: { wind: 0.9 }, bird: 'bird', every: 15 },
  mediterranean: { loops: { wind: 0.45, crickets: 0.35 }, bird: 'bird', every: 11 },
  jungle: { loops: { jungle: 0.8 }, bird: 'jungle_bird', every: 7 },
  snow: { loops: { wind: 1.1 }, bird: null, every: 0 },
}

/** Zvuk krajiny: smyčky podle biomu, moře podle vody u kamery, ptáci náhodně. */
export class Ambience {
  private sources: AudioBufferSourceNode[] = []
  private sea: GainNode
  private birdAt: number
  private air: Air

  constructor(
    tape: Tape,
    private out: AudioNode,
    biome: Biome,
  ) {
    this.air = AIR[biome]
    for (const [name, level] of Object.entries(this.air.loops)) this.sources.push(tape.loop(name as SoundName, out, level).source)
    const sea = tape.loop('waves', out, 0)
    this.sources.push(sea.source)
    this.sea = sea.gain
    this.birdAt = out.context.currentTime + 2
  }

  /** Vrátí ptáka, který se má právě ozvat. */
  update(water: number): SoundName | null {
    const now = this.out.context.currentTime
    this.sea.gain.setTargetAtTime(water * 1.1, now, 0.8)
    if (!this.air.bird || now < this.birdAt) return null
    this.birdAt = now + this.air.every * (0.4 + Math.random() * 1.2)
    return this.air.bird
  }

  stop(): void {
    for (const s of this.sources) s.stop()
  }
}
