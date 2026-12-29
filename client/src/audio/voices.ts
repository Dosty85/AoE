import type { SoundName } from './bank'
import { GROUP_MAX, MIX } from './mix'

export const MAX_VOICES = 28
const TIRE = 0.9 // o kolik ztichne každé další opakování
const TIRED = 0.5 // níž už ne
const REST = 1.5 // s, po kterých je zvuk zase svěží

interface Voice {
  id: number
  name: SoundName
  until: number
  score: number
}

/**
 * Rozhoduje, který zvuk smí zaznít. Drží počet hlasů celkem, ve skupině i u jednoho zvuku a odstupy,
 * aby velká bitva nebyla kulomet.
 */
export class Voices {
  private live: Voice[] = []
  private last = new Map<SoundName, { at: number; run: number }>()
  private nextId = 1

  /**
   * Vrátí číslo hlasu, za jak dlouho má zaznít, jak ho ztišit a případně hlas, který kvůli němu utichne.
   * Null = zvuk se vynechá.
   */
  admit(name: SoundName, gain: number, sec: number, now: number): { id: number; wait: number; soft: number; evict?: number } | null {
    const r = MIX[name]
    const before = this.last.get(name)
    const wait = Math.max(0, (before?.at ?? -Infinity) + r.gap - now)
    if (gain <= 0.01 || wait > r.late) return null
    this.prune(now)
    if (this.live.filter((v) => v.name === name).length >= r.max) return null
    const voice = { id: this.nextId++, name, until: now + wait + sec, score: r.prio + Math.min(gain, 0.99) }
    const group = this.live.filter((v) => MIX[v.name].group === r.group)
    const rivals = group.length >= GROUP_MAX[r.group] ? group : this.live.length >= MAX_VOICES ? this.live : []
    let evict: number | undefined
    if (rivals.length) {
      const weakest = rivals.reduce((a, b) => (b.score < a.score ? b : a))
      if (weakest.score >= voice.score) return null
      evict = weakest.id
      this.live = this.live.filter((v) => v !== weakest)
    }
    this.live.push(voice)
    const at = now + wait
    const run = before && at - before.at < REST ? before.run + 1 : 0
    this.last.set(name, { at, run })
    return { id: voice.id, wait, soft: Math.max(TIRED, TIRE ** run), evict }
  }

  count(now: number): number {
    this.prune(now)
    return this.live.length
  }

  private prune(now: number): void {
    this.live = this.live.filter((v) => v.until > now)
  }
}
