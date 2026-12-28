import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { capture, soundEvents } from '../client/src/audio/events'
import { Rhythm } from '../client/src/audio/rhythm'
import { hear, waterNear } from '../client/src/audio/spatial'
import { MAX_VOICES, Voices } from '../client/src/audio/voices'
import { orderSound, selectSound } from '../client/src/audio/orders'
import { compose } from '../client/src/audio/music'
import { tapeShift } from '../client/src/audio/tape'
import { emptyGame, putResource } from './helpers'

const { units } = JSON.parse(readFileSync(resolve(__dirname, '../client/public/sprites/manifest.json'), 'utf8'))

/** Co je slyšet, když se se stavem stane `change`. */
function heard(s: GameState, change: () => void, me = 0) {
  const before = capture(s)
  change()
  return soundEvents(before, capture(s), me)
}
const names = (s: GameState, change: () => void, me = 0) => heard(s, change, me).map((e) => e.name)
const vanish = (s: GameState, e: Entity) => (s.entities = s.entities.filter((x) => x !== e))
const kill = (s: GameState, e: Entity) => {
  e.hp = 0
  vanish(s, e)
}

describe('zvuky z rozdílu dvou stavů', () => {
  it('když se nic nestane, je ticho', () => {
    const s = emptyGame()
    spawn(s, 0, 'villager', 3, 3)
    expect(names(s, () => (s.tick += 1))).toEqual([])
  })

  it('výcvik, položení stavby a dokončení slyší jen její majitel', () => {
    const s = emptyGame()
    let site!: Entity
    expect(heard(s, () => spawn(s, 0, 'soldier', 4, 5))).toEqual([{ name: 'trained_soldier', x: 4, y: 5 }])
    expect(names(s, () => spawn(s, 0, 'villager', 4, 5))).toEqual(['trained_villager'])
    expect(names(s, () => spawn(s, 1, 'villager', 9, 9))).toEqual([])
    expect(names(s, () => (site = spawn(s, 0, 'house', 8, 8, 5)))).toEqual(['place'])
    expect(names(s, () => (site.buildLeft = 0))).toEqual(['built'])
  })

  it('padlá jednotka a zbořená budova', () => {
    const s = emptyGame()
    const foe = spawn(s, 1, 'soldier', 3, 3)
    const home = spawn(s, 0, 'house', 8, 8)
    foe.hp = 5
    expect(names(s, () => kill(s, foe))).toEqual(['death'])
    expect(names(s, () => kill(s, home))).toEqual(['collapse'])
  })

  it('nepřítel, který jen zmizel z dohledu, neumírá, ani když byl zraněný', () => {
    const s = emptyGame()
    const foe = spawn(s, 1, 'soldier', 3, 3)
    foe.hp = 5
    expect(names(s, () => vanish(s, foe))).toEqual([])
  })

  it('odevzdaný náklad se ozve u vesničana u Town Center, vrácené peníze ne', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5)
    const v = spawn(s, 0, 'villager', 12, 12)
    expect(names(s, () => (s.players[0].food += 50))).toEqual([])
    Object.assign(v, { x: 7, y: 5 })
    expect(heard(s, () => (s.players[0].wood += 10))).toEqual([{ name: 'deliver', x: 7, y: 5 }])
    expect(names(s, () => (s.players[0].wood -= 30))).toEqual([])
  })

  it('vytěžený strom spadne, vytěžené zlato ne', () => {
    const s = emptyGame()
    putResource(s.map, 6, 7, 'wood')
    putResource(s.map, 9, 9, 'gold')
    expect(heard(s, () => (s.map.tiles[7 * 20 + 6].resource = null))).toEqual([{ name: 'tree_fall', x: 6, y: 7 }])
    expect(names(s, () => (s.map.tiles[9 * 20 + 9].resource = null))).toEqual([])
  })

  it('útok na vesničana nebo budovu zatroubí, rána vojákovi a cizím ne', () => {
    const s = emptyGame()
    const near = (e: Entity) => Object.assign(spawn(s, 1 - e.owner, 'soldier', e.x + 1, e.y), { act: 'fight' })
    const [v, sol, foe] = [spawn(s, 0, 'villager', 3, 3), spawn(s, 0, 'soldier', 8, 3), spawn(s, 1, 'villager', 3, 12)]
    ;[v, sol, foe].forEach(near)
    expect(heard(s, () => (v.hp -= 11))).toEqual([{ name: 'horn' }])
    expect(names(s, () => (sol.hp -= 11))).toEqual([])
    expect(names(s, () => (foe.hp -= 11))).toEqual([])
  })

  it('šíp sviští u střelce a zapíchne se u cíle', () => {
    const s = emptyGame()
    spawn(s, 1, 'townCenter', 10, 10)
    const target = spawn(s, 0, 'soldier', 5, 10)
    const shot = { id: 9, kind: 'arrow' as const, from: { x: 10, y: 10 }, to: { x: 5, y: 10 }, target: target.id, start: 0, land: 4, damage: 5, by: 1, owner: 0, unit: 'townCenter' as const }
    const quiet = capture(s)
    s.shots = [shot]
    const flying = capture(s)
    s.shots = []
    expect(soundEvents(quiet, flying, 0)).toEqual([{ name: 'arrow_shot', x: 10, y: 10 }])
    expect(soundEvents(flying, flying, 0)).toEqual([])
    expect(soundEvents(flying, capture(s), 0)).toEqual([{ name: 'arrow_hit', x: 5, y: 10 }])
  })

  it('konec zápasu: vítězství nebo porážka, jen jednou', () => {
    const s = emptyGame()
    const end = () => Object.assign(s, { over: true, winners: [0] })
    expect(names(s, end)).toEqual(['victory'])
    expect(names(s, end)).toEqual([])
    s.over = false
    expect(names(s, end, 1)).toEqual(['defeat'])
  })
})

describe('rytmus práce', () => {
  const work = (act: string, seconds: number, setup?: (s: GameState) => void) => {
    const s = emptyGame()
    const e = Object.assign(spawn(s, 0, 'villager', 5, 5), { act: 'idle' })
    setup?.(s)
    const r = new Rhythm(units)
    r.advance(s, 1 / 60)
    Object.assign(e, { act })
    const out: [number, string][] = []
    for (let i = 1; i <= seconds * 60; i++) for (const h of r.advance(s, 1 / 60)) out.push([i / 60, h.name])
    return out
  }

  it('sekera dopadne v okamžiku dopadu animace, jednou za cyklus', () => {
    const hits = work('chop', 3.3)
    expect(hits.map((h) => h[1])).toEqual(['chop', 'chop', 'chop'])
    // 6. z 8 snímků cyklu 1,1 s je první, na kterém je sekera v kmeni
    expect(hits[0][0]).toBeGreaterThan(0.65)
    expect(hits[0][0]).toBeLessThan(0.73)
    expect(hits[1][0] - hits[0][0]).toBeCloseTo(1.1, 1)
  })

  it('krumpáč zní podle toho, do čeho buší', () => {
    expect(work('mine', 1.2, (s) => putResource(s.map, 6, 5, 'gold'))[0][1]).toBe('mine_gold')
    expect(work('mine', 1.2, (s) => putResource(s.map, 6, 5, 'stone'))[0][1]).toBe('mine_stone')
  })

  it('kdo jde nebo stojí, je potichu', () => {
    expect(work('walk', 3)).toEqual([])
    expect(work('idle', 3)).toEqual([])
  })

  it('na rostoucí stavbě se buší, na stojící ne', () => {
    const s = emptyGame()
    const site = spawn(s, 0, 'house', 5, 5, 8)
    const r = new Rhythm(units)
    const run = (grow: number) => {
      let n = 0
      for (let i = 0; i < 180; i++) {
        site.buildLeft -= grow
        n += r.advance(s, 1 / 60).filter((h) => h.name === 'hammer').length
      }
      return n
    }
    expect(run(1 / 60)).toBeGreaterThanOrEqual(3)
    expect(run(0)).toBeLessThanOrEqual(1)
  })
})

describe('odkud je zvuk slyšet', () => {
  const cam = { x: 0, y: 0, halfW: 800, halfH: 450, zoom: 1 }

  it('uprostřed naplno, vlevo zleva, za okrajem slábne až do ticha', () => {
    expect(hear(cam, 0, 0)).toEqual({ gain: 1, pan: 0 })
    expect(hear(cam, -700, 0).pan).toBeLessThan(-0.4)
    expect(hear(cam, 700, 0).pan).toBeGreaterThan(0.4)
    const [edge, off, far] = [790, 1100, 1700].map((x) => hear(cam, x, 0).gain)
    expect(edge).toBeGreaterThan(off)
    expect(off).toBeGreaterThan(0)
    expect(off).toBeLessThan(0.35)
    expect(far).toBe(0)
  })

  it('z výšky je všechno tišší', () => {
    expect(hear({ ...cam, zoom: 0.4 }, 0, 0).gain).toBeLessThan(0.75)
  })

  it('voda u kamery je slyšet, daleká ne', () => {
    const s = emptyGame(40)
    s.map.tiles.forEach((t, i) => i % 40 > 30 && (t.terrain = 'water'))
    expect(waterNear(s.map, 5, 20)).toBe(0)
    expect(waterNear(s.map, 30, 20)).toBeGreaterThan(0.3)
    expect(waterNear(s.map, 36, 20)).toBe(1)
  })
})

describe('omezení hlasů', () => {
  it('sto bojujících naráz nezní jako kulomet', () => {
    const v = new Voices()
    let n = 0
    for (let ms = 0; ms < 1000; ms += 10) for (let i = 0; i < 10; i++) if (v.admit('sword', 0.5, 0.8, ms / 1000)) n++
    expect(n).toBeGreaterThan(5)
    expect(n).toBeLessThanOrEqual(14)
  })

  it('rány ve stejný okamžik se rozprostřou, místo aby zazněla jen jedna', () => {
    const v = new Voices()
    const waits = Array.from({ length: 50 }, () => v.admit('sword', 0.5, 0.8, 1)).flatMap((x) => (x ? [x.wait] : []))
    expect(waits.length).toBeGreaterThanOrEqual(3)
    expect(waits[0]).toBe(0)
    for (let i = 1; i < waits.length; i++) expect(waits[i]).toBeGreaterThan(waits[i - 1])
    expect(waits.at(-1)).toBeLessThan(0.35)
    expect([1, 2].map(() => v.admit('order_move', 1, 0.5, 1)?.wait)).toEqual([0, undefined])
  })

  it('nikdy nehraje víc hlasů, než je dovoleno, a důležitý zvuk vytlačí méně důležitý', () => {
    const v = new Voices()
    const quiet = ['chop', 'mine_stone', 'mine_gold', 'berries', 'hammer', 'sword', 'arrow_hit', 'arrow_shot', 'death'] as const
    for (let t = 0; t < 40; t++) for (const q of quiet) v.admit(q, 0.5, 100, t * 0.2)
    expect(v.count(8)).toBe(MAX_VOICES)
    const got = v.admit('horn', 1, 2, 8)
    expect(got?.evict).toBeDefined()
    expect(v.count(8)).toBe(MAX_VOICES)
    expect(v.admit('berries', 0.1, 1, 8.5)).toBeNull()
  })

  it('roh při útoku zatroubí nejvýš jednou za 20 s', () => {
    const v = new Voices()
    expect(v.admit('horn', 1, 2, 10)).not.toBeNull()
    expect(v.admit('horn', 1, 2, 25)).toBeNull()
    expect(v.admit('horn', 1, 2, 31)).not.toBeNull()
  })

  it('neslyšitelný zvuk se vůbec nepustí', () => {
    expect(new Voices().admit('chop', 0, 1, 0)).toBeNull()
  })
})

describe('výběr a rozkazy', () => {
  it('výběr zní podle toho, kdo je vybraný', () => {
    const s = emptyGame()
    const [v, sol, tc] = [spawn(s, 0, 'villager', 1, 1), spawn(s, 0, 'soldier', 2, 1), spawn(s, 0, 'townCenter', 8, 8)]
    expect(selectSound([v])).toBe('select_villager')
    expect(selectSound([v, sol])).toBe('select_soldier')
    expect(selectSound([tc])).toBe('click')
    expect(selectSound([])).toBeNull()
  })

  it('rozkaz zní podle příkazu', () => {
    expect(orderSound({ type: 'move', ids: [1], tx: 1, ty: 1 })).toBe('order_move')
    expect(orderSound({ type: 'gather', ids: [1], gx: 1, gy: 1 })).toBe('order_gather')
    expect(orderSound({ type: 'attack', ids: [1], targetId: 2 })).toBe('order_attack')
    expect(orderSound({ type: 'resign', player: 0 })).toBeNull()
  })
})

describe('hudba', () => {
  const phrase = (seed: number) => {
    let s = seed
    return compose(() => (s = (s * 16807) % 2147483647) / 2147483647)
  }

  it('drží se stupnice, noty jdou po sobě a vejdou se do fráze', () => {
    for (let seed = 1; seed < 40; seed++) {
      const p = phrase(seed)
      expect(p.notes.length).toBeGreaterThan(6)
      for (const n of p.notes) {
        expect(p.scale).toContain((n.midi - 50 + 24) % 12)
        expect(n.at).toBeGreaterThanOrEqual(0)
        expect(n.at).toBeLessThan(p.sec)
      }
    }
  })

  it('fráze se neopakují a pokaždé končí doma', () => {
    const all = Array.from({ length: 40 }, (_, i) => phrase(i + 1))
    expect(new Set(all.map((p) => JSON.stringify(p.notes))).size).toBe(40)
    for (const p of all) expect((p.notes.filter((n) => n.lead).at(-1)!.midi - 50) % 12).toBe(0)
  })
})

describe('pás se zvuky', () => {
  it('posun dekodéru se pozná podle značky', () => {
    const data = new Float32Array(44100)
    data[Math.round((0.05 + 0.025) * 44100)] = 0.6
    expect(tapeShift(data, 44100)).toBeCloseTo(0.025, 3)
    expect(tapeShift(new Float32Array(44100), 44100)).toBe(0)
  })
})
