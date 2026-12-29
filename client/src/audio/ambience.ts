import type { Biome } from '@shared/match'
import type { SoundName } from './bank'
import type { Library } from './library'

interface Air {
  loops: Partial<Record<SoundName, number>>
  bird: 'bird' | 'jungle_bird' | null
  every: number // průměrná pauza mezi ptáky v sekundách
}

/** Při takové vřavě ptáci i zvířata mlčí. */
export const LOUD = 0.3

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
  private din: GainNode
  private weather = new Map<SoundName, GainNode>() // začnou až s prvním deštěm nebo vichrem
  private birdAt: number
  private air: Air

  constructor(
    private library: Library,
    private out: AudioNode,
    fight: AudioNode, // vřava patří k boji, ne ke krajině
    biome: Biome,
  ) {
    this.air = AIR[biome]
    for (const [name, level] of Object.entries(this.air.loops)) this.sources.push(library.loop(name as SoundName, out, level).source)
    const sea = library.loop('waves', out, 0)
    this.sources.push(sea.source)
    this.sea = sea.gain
    const din = library.loop('din', fight, 0)
    this.sources.push(din.source)
    this.din = din.gain
    this.birdAt = out.context.currentTime + 2
  }

  /** `battle` 0–1 je podíl vřavy, `rain` a `gale` 0–1 síla deště a vichru. Vrátí ptáka, který se má právě ozvat, v bitvě a v nečase mlčí. */
  update(water: number, battle: number, rain: number, gale: number): SoundName | null {
    const now = this.out.context.currentTime
    this.sea.gain.setTargetAtTime(water * 1.1, now, 0.8)
    this.din.gain.setTargetAtTime(battle * 0.8, now, 0.6)
    this.blow('rain', rain * 0.9, now)
    this.blow('wind', gale * 1.3, now)
    if (battle > LOUD || rain > LOUD || gale > LOUD || !this.air.bird || now < this.birdAt) return null
    this.birdAt = now + this.air.every * (0.4 + Math.random() * 1.2)
    return this.air.bird
  }

  private blow(name: SoundName, level: number, now: number): void {
    let gain = this.weather.get(name)
    if (!gain) {
      if (!level || !this.library.has(name)) return
      const loop = this.library.loop(name, this.out, 0)
      this.sources.push(loop.source)
      this.weather.set(name, (gain = loop.gain))
    }
    gain.gain.setTargetAtTime(level, now, 0.8)
  }

  stop(): void {
    for (const s of this.sources) s.stop()
  }
}
