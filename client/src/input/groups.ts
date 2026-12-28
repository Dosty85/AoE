const DOUBLE_PRESS = 400 // ms

/** Skupiny jednotek 1–9. */
export class ControlGroups {
  private groups = new Map<number, number[]>()
  private last = { n: 0, time: -Infinity }

  set(n: number, ids: number[]): void {
    this.groups.set(n, [...ids])
  }

  add(n: number, ids: number[]): void {
    this.groups.set(n, [...new Set([...(this.groups.get(n) ?? []), ...ids])])
  }

  /** Živí členové skupiny. Druhý rychlý stisk navíc posune kameru. */
  recall(n: number, time: number, alive: (id: number) => boolean): { ids: number[]; center: boolean } {
    const center = this.last.n === n && time - this.last.time <= DOUBLE_PRESS
    this.last = { n, time }
    const ids = (this.groups.get(n) ?? []).filter(alive)
    this.groups.set(n, ids)
    return { ids, center }
  }
}
