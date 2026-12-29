import { describe, expect, it } from 'vitest'
import { HENGE } from '@shared/data/nature'
import { defaultSettings } from '@shared/match'
import { Site } from '@shared/sim/legends/sites'
import { startNature } from '@shared/sim/nature'
import { sightFactor } from '@shared/sim/nature/fog'
import { seesTile, startFog } from '@shared/sim/sight'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { NOTICE } from '@shared/sim/diplomacy'
import { befriend, freeGame, run } from './helpers'

const AT = 28

/** Mapa s mlhou, hráči v rozích a Stonehenge uprostřed. */
function withHenge(players = 3): GameState {
  const s = freeGame(players, 56)
  startNature(s, defaultSettings({ legends: true }), 1)
  const site: Site = { id: s.nextId++, kind: 'henge', x: AT, y: AT, radius: 1, readyAt: 0, tries: {} }
  s.nature!.sites = [site]
  startFog(s, 'hidden')
  return s
}
const enter = (s: GameState, owner: number, x = AT, y = AT + 1): Entity => Object.assign(spawn(s, owner, 'villager', x, y), { stance: 'passive' })
/** Kam nejdál od středu kamenů hráč vidí, po řádku k východu. */
function reach(s: GameState, me: number): number {
  run(s, 0.25)
  let d = -1
  while (seesTile(s, me, AT + d + 1, AT)) d++
  return d
}

describe('Stonehenge', () => {
  it('bez jednotky u kamenů nikdo nevidí nic', () => {
    const s = withHenge()
    expect([0, 1, 2].map((p) => reach(s, p))).toEqual([-1, -1, -1])
  })

  it('kdo je u kamenů sám, vidí 15 dlaždic od středu, a když odejde, je konec', () => {
    const s = withHenge()
    const man = enter(s, 0)
    expect(reach(s, 0)).toBe(HENGE.sight)
    expect(HENGE.sight).toBe(15)
    expect(reach(s, 1)).toBe(-1)
    Object.assign(man, { x: AT, y: AT + 1.2 }) // krok za kruh
    expect(reach(s, 0)).toBeLessThan(6)
  })

  it('schovaný ve věži se nepočítá', () => {
    const s = withHenge()
    const tower = spawn(s, 0, 'watchTower', AT + 3, AT)
    const man = enter(s, 0)
    s.entities = s.entities.filter((e) => e !== man)
    tower.garrison = [man]
    expect(reach(s, 0)).toBeLessThan(HENGE.sight)
  })

  it('zvíře ani neutrál výhled nepřidá a nezkazí', () => {
    const s = withHenge()
    enter(s, 0)
    spawn(s, -1, 'deer', AT, AT)
    spawn(s, 1, 'sheep', AT, AT)
    expect(reach(s, 0)).toBe(HENGE.sight)
  })

  it('s nepřítelem u kamenů nevidí nikdo, dokud jeden neodejde', () => {
    const s = withHenge()
    enter(s, 0)
    const foe = enter(s, 1, AT, AT - 1)
    expect(Math.max(reach(s, 0), reach(s, 1))).toBeLessThan(6)
    foe.x = 5
    expect(reach(s, 0)).toBe(HENGE.sight)
  })

  it('se spojencem vidí oba, i ten, kdo tam nikoho nemá, a nepřítel to zase všem vezme', () => {
    const s = withHenge(4)
    befriend(s, 0, 1)
    enter(s, 0)
    expect([0, 1, 2].map((p) => reach(s, p))).toEqual([HENGE.sight, HENGE.sight, -1])
    enter(s, 1, AT + 1, AT)
    expect([0, 1, 2].map((p) => reach(s, p))).toEqual([HENGE.sight, HENGE.sight, -1])
    enter(s, 2, AT - 1, AT)
    expect(Math.max(...[0, 1, 2].map((p) => reach(s, p)))).toBeLessThan(6)
  })

  it('s výpovědí spojenectví výhled skončí', () => {
    const s = withHenge(4)
    befriend(s, 0, 1)
    enter(s, 0)
    enter(s, 1, AT + 1, AT)
    expect(reach(s, 0)).toBe(HENGE.sight)
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'cancel' })
    expect(Math.max(reach(s, 0), reach(s, 1))).toBeLessThan(6)
    run(s, NOTICE)
    expect(Math.max(reach(s, 0), reach(s, 1))).toBeLessThan(6)
  })

  it('komu zbyl u kamenů jen bývalý spojenec, ten přes kameny nevidí', () => {
    const s = withHenge(4)
    befriend(s, 0, 1)
    enter(s, 0)
    expect(reach(s, 1)).toBe(HENGE.sight)
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'cancel' })
    expect([reach(s, 0), reach(s, 1)]).toEqual([HENGE.sight, -1])
  })

  it('mlha ho zkrátí jako každý jiný výhled', () => {
    const s = withHenge()
    enter(s, 0)
    s.nature!.events.push({ kind: 'fog', start: 0, on: 0, until: 1e6, at: { x: AT, y: AT }, radius: 0 } as never)
    expect(sightFactor(s)).toBeLessThan(1)
    expect(reach(s, 0)).toBe(Math.floor(HENGE.sight * sightFactor(s)))
  })
})
