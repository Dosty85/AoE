import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { hoverOnTile, resolveOrder } from '../client/src/input/orders'
import { routes } from '../client/src/input/route'
import { coreAtlases, Manifest } from '../client/src/render/frames'
import { animOf } from '../client/src/render/looks'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { summaryTabs } from '../client/src/ui/summaryModel'
import { emptyGame } from './helpers'

const manifest: Manifest = JSON.parse(readFileSync(resolve(__dirname, '../client/public/sprites/manifest.json'), 'utf8'))

const abbey = () => {
  const s = emptyGame(30)
  s.relics = [{ x: 8, y: 8 }]
  return { s, monk: spawn(s, 0, 'monk', 4, 4), knight: spawn(s, 0, 'knight', 5, 4), house: spawn(s, 0, 'monastery', 15, 15) }
}

describe('relikvie v ovládání', () => {
  it('pravý klik na relikvii pro ni pošle mnichy, vojáci tam jen dojdou', () => {
    const { s, monk, knight } = abbey()
    const hover = hoverOnTile(s, 0, { gx: 8, gy: 8 })
    expect(hover.relic).toEqual({ gx: 8, gy: 8 })
    expect(resolveOrder(s, [monk, knight], hover)).toEqual({ kind: 'relic', commands: [{ type: 'relic', ids: [monk.id], gx: 8, gy: 8 }] })
    expect(resolveOrder(s, [knight], hover).kind).toBe('move')
  })

  it('kdo už jednu nese, druhou nezvedne', () => {
    const { s, monk } = abbey()
    monk.relics = 1
    expect(resolveOrder(s, [monk], hoverOnTile(s, 0, { gx: 8, gy: 8 })).kind).toBe('move')
  })

  it('pravý klik na vlastní klášter tam relikvii odnese, bez ní se mnich neschovává', () => {
    const { s, monk, knight, house } = abbey()
    const hover = hoverOnTile(s, 0, { gx: 15, gy: 15 })
    expect(resolveOrder(s, [monk], hover).kind).toBe('move')
    monk.relics = 1
    expect(resolveOrder(s, [monk, knight], hover)).toEqual({ kind: 'garrison', commands: [{ type: 'garrison', ids: [monk.id], targetId: house.id }] })
    house.hp -= 50
    expect(resolveOrder(s, [monk], hover).kind).toBe('garrison')
  })

  it('cesta pro relikvii má svůj praporek', () => {
    const { s, monk } = abbey()
    monk.goal = { type: 'relic', gx: 8, gy: 8 }
    expect(routes(s, [monk]).flags).toEqual([{ x: 8, y: 8 }])
  })
})

describe('relikvie na obrazovce', () => {
  it('na zemi má vlastní obrázek a stáhne se s každým zápasem', () => {
    expect(coreAtlases(manifest, { biome: 'snow', civs: ['franks'] }).some((a) => 'relic' in a.frames)).toBe(true)
  })

  it('mnich ji nese v rukou, i když stojí', () => {
    const { monk } = abbey()
    const anims = manifest.units.monk
    monk.act = 'walk'
    expect(animOf(monk, anims)).toBe('walk')
    monk.relics = 1
    expect(animOf(monk, anims)).toBe('relic')
    monk.act = 'idle'
    expect(animOf(monk, anims)).toBe('relicIdle')
  })

  it('panel řekne, co mnich nese a co klášter vydělává', () => {
    const { s, monk, house } = abbey()
    monk.task = 'relic'
    expect(unitInfo(s, monk).notes[0]).toBe('Jde pro relikvii')
    Object.assign(monk, { task: 'idle', relics: 1 })
    expect(unitInfo(s, monk).notes[0]).toBe('Nese relikvii')
    monk.task = 'garrison'
    expect(unitInfo(s, monk).notes[0]).toBe('Nese relikvii do kláštera')
    expect(unitInfo(s, house).notes).toEqual(['Žádná relikvie'])
    house.relics = 2
    expect(unitInfo(s, house).notes).toEqual(['Relikvie: 2, zlato +1/s'])
  })

  it('souhrn po zápase ukáže relikvie i zlato z nich', () => {
    const { s } = abbey()
    const columns = summaryTabs(s).flatMap((t) => t.columns.map(([name]) => name))
    expect(columns).toEqual(expect.arrayContaining(['Relikvie', 'Zlato z relikvií']))
  })
})
