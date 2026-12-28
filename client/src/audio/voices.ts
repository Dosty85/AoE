import type { SoundName } from './bank'
import { MIX } from './mix'

export const MAX_VOICES = 24

interface Voice {
  id: number
  name: SoundName
  until: number
  score: number
}

/** Rozhoduje, který zvuk smí zaznít. Drží počet hlasů a odstupy, aby velká bitva nebyla kulomet. */
export class Voices {
  private live: Voice[] = []
  private last = new Map<SoundName, number>()
  private nextId = 1

  /** Vrátí číslo hlasu, za jak dlouho má zaznít a případně hlas, který kvůli němu utichne. Null = zvuk se vynechá. */
  admit(name: SoundName, gain: number, sec: number, now: number): { id: number; wait: number; evict?: number } | null {
    const r = MIX[name]
    const wait = Math.max(0, (this.last.get(name) ?? -Infinity) + r.gap - now)
    if (gain <= 0.01 || wait > r.late) return null
    this.prune(now)
    if (this.live.filter((v) => v.name === name).length >= r.max) return null
    const voice = { id: this.nextId++, name, until: now + wait + sec, score: r.prio + Math.min(gain, 0.99) }
    let evict: number | undefined
    if (this.live.length >= MAX_VOICES) {
      const weakest = this.live.reduce((a, b) => (b.score < a.score ? b : a))
      if (weakest.score >= voice.score) return null
      evict = weakest.id
      this.live = this.live.filter((v) => v !== weakest)
    }
    this.live.push(voice)
    this.last.set(name, now + wait)
    return { id: voice.id, wait, evict }
  }

  count(now: number): number {
    this.prune(now)
    return this.live.length
  }

  private prune(now: number): void {
    this.live = this.live.filter((v) => v.until > now)
  }
}
