import { describe, expect, it } from 'vitest'
import { matchSettings } from '@shared/lobby'
import { siteFree } from '@shared/sim/step'
import { Entity, entityById, popCap, popUsed } from '@shared/sim/state'
import { LocalDriver } from '../client/src/game/driver'
import { Commander } from '../client/src/game/commander'
import { firstMatch } from '../client/src/guide/firstMatch'
import { GOALS, GoalId } from '../client/src/guide/goals'
import { Guide, GuideView } from '../client/src/guide/guide'
import { hoverOnTile } from '../client/src/input/orders'
import { crewOf, idleIds, isFighter } from '../client/src/input/selection'
import { nearResource } from '../client/src/guide/pointer'
import { abandoned } from '../client/src/guide/tips'

const MINUTES = 20

/**
 * Nováček, který dělá jen to, na co průvodce zrovna ukazuje: vybere označeného, zmáčkne označené tlačítko a klikne na
 * označené místo. K tomu má trochu zdravého rozumu: nenechá nikoho stát, staví domy a v útoku cvičí dál.
 */
class Newbie {
  readonly driver: LocalDriver
  readonly guide = new Guide()
  readonly seen: GoalId[] = []
  private commander: Commander
  private time = 0

  constructor(seed: number) {
    this.driver = new LocalDriver(matchSettings(firstMatch({ name: 'Eva' }, seed)))
    this.commander = new Commander(this.driver, { refuse: () => {}, confirm: () => {}, centerOn: () => {} })
  }

  get state() {
    return this.driver.state
  }

  look(): GuideView | null {
    const { commander, state } = this
    commander.prune()
    const active = commander.aim ?? (commander.placement.kind && `build:${commander.placement.kind}`)
    return this.guide.update({ state, me: 0, selection: commander.selection(), card: commander.card(), active }, () => 'Q', this.time)
  }

  wait(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.25) this.driver.tick(0.25)
    this.time += seconds
  }

  /** Udělá jeden krok podle průvodce. */
  obey(): void {
    const v = this.look()
    if (!v) return
    if (!this.seen.includes(v.id)) this.seen.push(v.id)
    if (v.done) return this.commander.select([])
    const at = v.mark && ('id' in v.mark ? entityById(this.state, v.mark.id) : v.mark)
    if (v.button) return this.commander.runSlot(this.commander.card().findIndex((i) => i?.id === v.button), ['villagers', 'workers', 'army'].includes(v.id))
    if (this.commander.placement.kind) return this.place(at ?? this.town())
    if (!this.commander.selected.size) {
      if (!v.mark || !('id' in v.mark)) return
      // do boje jde celé vojsko, na průzkum jeden
      const army = v.id === 'attack' || v.id === 'win' ? this.state.entities.filter((e) => e.owner === 0 && isFighter(e.kind)) : []
      return this.commander.select(army.length ? army.map((e) => e.id) : [v.mark.id])
    }
    // napřed obránci, pak Town Center
    if (v.id === 'win' && at && this.state.entities.some((e) => e.owner === 1 && isFighter(e.kind) && Math.hypot(e.x - at.x, e.y - at.y) < 12)) {
      this.driver.command({ type: 'attackMove', ids: [...this.commander.selected], tx: Math.round(at.x), ty: Math.round(at.y) })
      return this.commander.select([])
    }
    const far = this.state.map.size - 1 - this.town().x
    const to = at ?? (v.id === 'scout' ? { x: far, y: far } : null)
    if (to) this.click(to)
    this.commander.select([])
  }

  sense(): void {
    const { state } = this
    if (this.commander.selected.size) return
    for (const id of idleIds(state, 0, 'villager')) {
      const crew = crewOf(state, 0)
      const need = this.guideAt() < 4 || crew.food < 5 ? 'food' : this.guideAt() < 9 || crew.wood < 4 ? 'wood' : crew.gold < 5 ? 'gold' : crew.food < 10 ? 'food' : 'wood'
      const farm = need === 'food' && state.entities.find((e) => e.owner === 0 && e.kind === 'farm' && e.buildLeft <= 0 && !state.entities.some((v) => v.goal?.type === 'gather' && v.goal.gx === e.x && v.goal.gy === e.y))
      const known = { state, me: 0, selection: [], card: [], active: null }
      const at = farm || (nearResource(known, need) ?? nearResource(known, 'wood'))
      if (at && 'x' in at) this.driver.command({ type: 'gather', ids: [id], gx: at.x, gy: at.y })
    }
    const left = abandoned(state, 0)
    if (left) this.driver.command({ type: 'assist', ids: state.entities.filter((e) => e.owner === 0 && e.kind === 'villager').slice(0, 1).map((e) => e.id), buildingId: left.id })
    // druhá kasárna, jak radí text
    if (this.seen.at(-1) === 'army' && state.players[0].wood > 400 && state.entities.filter((e) => e.owner === 0 && e.kind === 'barracks').length < 2) {
      const at = this.free('barracks', this.town())
      this.driver.command({ type: 'build', player: 0, ids: [], kind: 'barracks', gx: at.x, gy: at.y })
    }
    // v útoku se cvičí dál a noví jdou za ostatními
    if (this.seen.at(-1) === 'win') {
      const home = state.entities.find((e) => e.owner === 0 && e.kind === 'barracks' && e.queue.length < 3)
      if (home) this.driver.command({ type: 'train', buildingId: home.id, unit: 'soldier' })
    }
    const site = state.entities.some((e) => e.owner === 0 && e.kind === 'house' && e.buildLeft > 0)
    if (this.guideAt() > 2 && !site && popUsed(state, 0) >= popCap(state, 0) - 1 && state.players[0].wood >= 30) {
      const at = this.free('house', this.town())
      this.driver.command({ type: 'build', player: 0, ids: [], kind: 'house', gx: at.x, gy: at.y })
    }
  }

  private guideAt = (): number => GOALS.findIndex((g) => g.id === this.seen.at(-1))
  private town = (): Entity => this.state.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!

  // mezi budovami nechává uličku, ať k žádné nezazdí cestu; když to nejde, staví natěsno
  private free(kind: NonNullable<Commander['placement']['kind']>, near: { x: number; y: number }): { x: number; y: number } {
    for (const gap of [1, 0])
      for (let r = 1; r < 15; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const [x, y] = [Math.round(near.x) + dx, Math.round(near.y) + dy]
            const around = [-gap, 0, gap].flatMap((i) => [-gap, 0, gap].map((j) => [x + i, y + j]))
            if (Math.max(Math.abs(dx), Math.abs(dy)) === r && around.every(([a, b]) => siteFree(this.state, 0, kind, a, b))) return { x, y }
          }
    throw new Error(`pro ${kind} není místo`)
  }

  private place(near: { x: number; y: number }): void {
    const { x, y } = this.free(this.commander.placement.kind!, near)
    this.commander.place(x, y, false)
    this.commander.select([])
  }

  private click({ x, y }: { x: number; y: number }): void {
    const ground = { gx: Math.round(x), gy: Math.round(y) }
    const beast = this.state.entities.find((e) => e.kind === 'sheep' && e.x === x && e.y === y) ?? null
    this.commander.issue({ ...hoverOnTile(this.state, 0, ground), ...(beast && { own: beast }) })
  }
}

describe('průvodce ve skutečném zápase', () => {
  it.each([12345, 6666])('stačí na to klidné tempo, jeden krok za tři vteřiny (mapa %i)', (seed) => {
    const eva = new Newbie(seed)
    while (!eva.state.over && eva.state.tick < 2 * MINUTES * 60 * 20) {
      eva.obey()
      eva.sense()
      eva.wait(3)
    }
    expect(eva.state.winners).toEqual([0])
  })

  it.each([12345, 77, 2024])('kdo dělá, co říká, splní všechny cíle po řadě a vyhraje (mapa %i)', (seed) => {
    const eva = new Newbie(seed)
    while (!eva.state.over && eva.state.tick < MINUTES * 60 * 20) {
      eva.obey()
      eva.sense()
      eva.wait(0.5)
    }
    eva.look()
    expect(eva.seen).toEqual(GOALS.map((g) => g.id))
    expect(eva.state.winners).toEqual([0])
    expect(eva.guide.finished).toBe(true)
  })
})
