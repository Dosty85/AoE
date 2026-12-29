import { describe, expect, it } from 'vitest'
import { SITES, SiteKind } from '@shared/data/nature'
import type { SeenSite } from '@shared/sim/legends/sites'
import { stillThere, viewPick } from '../client/src/input/inspect'
import { PickTarget, groundTarget, maskFromAlpha } from '../client/src/input/picking'
import { siteRing, siteStones } from '../client/src/game/sites'
import { SITE_COLOR } from '../client/src/palette'
import { SITE_TEXT } from '../client/src/ui/names'
import { tileToWorld } from '../client/src/render/iso'
import { emptyGame } from './helpers'

const KINDS = Object.keys(SITES) as SiteKind[]
const site: SeenSite = { id: 9, kind: 'altar', x: 10, y: 10, radius: 1, readyAt: 0 }
const at = (x: number, y: number): [number, number, number] => [tileToWorld(x, y).x, tileToWorld(x, y).y, 10]
const figure = (id: number): PickTarget => ({ id, ...tileToWorld(10, 10), order: 1, unit: true, radius: 0, mask: maskFromAlpha(() => 255, 40, 40, 0.5, 1, 1) })

describe('legendární místo na obrazovce', () => {
  it('klik na kteroukoli jeho dlaždici ho ukáže, vedle ne', () => {
    const sites = [groundTarget(site)]
    expect(viewPick([], [], [], ...at(10, 10), sites)).toEqual({ site: 9 })
    expect(viewPick([], [], [], ...at(11, 10), sites)).toEqual({ site: 9 })
    expect(viewPick([], [], [], ...at(13, 10), sites)).toBe(null)
  })

  it('klik i obrys jsou stejný kruh, dlaždice v rohu k němu nepatří', () => {
    for (const radius of [1, 2]) {
      const target = [groundTarget({ ...site, radius })]
      for (let y = -3; y <= 3; y++) {
        for (let x = -3; x <= 3; x++) {
          expect(viewPick([], [], [], ...at(10 + x, 10 + y), target)).toEqual(Math.hypot(x, y) <= radius ? { site: 9 } : null)
        }
      }
      const { rx, ry } = siteRing(radius)
      const mid = tileToWorld(10, 10)
      for (let a = 0; a < 6; a += 0.5) {
        const edge = (k: number): [number, number, number] => [mid.x + Math.cos(a) * rx * k, mid.y + Math.sin(a) * ry * k, 10]
        expect(viewPick([], [], [], ...edge(0.99), target)).toEqual({ site: 9 })
        expect(viewPick([], [], [], ...edge(1.01), target)).toBe(null)
      }
    }
  })

  it('kdo na něm stojí, má přednost', () => {
    expect(viewPick([], [figure(4)], [], ...at(10, 10), [groundTarget(site)])).toEqual({ id: 4 })
  })

  it('prohlížet jde, dokud o něm hráč ví', () => {
    const s = emptyGame()
    s.seenSites = [site]
    expect(stillThere(s, 0, { site: 9 })).toBe(true)
    s.seenSites = []
    expect(stillThere(s, 0, { site: 9 })).toBe(false)
  })

  it('každé má jméno, popis a barvu, která není klíčová purpurová', () => {
    expect(new Set(KINDS.map((k) => SITE_TEXT[k].name)).size).toBe(KINDS.length)
    for (const k of KINDS) {
      expect(SITE_TEXT[k].hint).not.toBe('')
      const [r, g, b] = [16, 8, 0].map((n) => (SITE_COLOR[k] >> n) & 255)
      expect(g).toBeGreaterThan(Math.min(r, b) * 0.6)
    }
  })

  it('kameny stojí v kruhu na jeho dlaždicích', () => {
    for (const radius of [1, 2]) for (const { x, y } of siteStones(radius)) expect(Math.hypot(x / 128, y / 64) * Math.SQRT2).toBeLessThanOrEqual(radius + 0.5)
  })
})
