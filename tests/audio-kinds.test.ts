import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNITS, UNIT_KINDS, UnitKind } from '@shared/data/units'
import type { NewsKind } from '@shared/sim/state'
import { capture, soundEvents } from '../client/src/audio/events'
import { FALLEN, blowSound, buildingSound, collapseSound, impactSound, launchSound, matterOf, stepsOf, voiceOf } from '../client/src/audio/kinds'
import { isAlert } from '../client/src/audio/mix'
import { newsSound } from '../client/src/audio/news'
import { NATURE, NatureKind } from '@shared/data/nature'
import { emptyGame } from './helpers'

describe('jak který druh zní', () => {
  it('hlas jednotky plyne z jejích tříd, žerty mají vlastní', () => {
    const voices = Object.fromEntries((['villager', 'soldier', 'archer', 'knight', 'camelRider', 'batteringRam', 'handCannoneer', 'monk', 'cavalryArcher', 'salina', 'brnoDragon', 'golem', 'san', 'fishingShip', 'wolf'] as const).map((k) => [k, voiceOf(k)]))
    expect(voices).toEqual({
      villager: 'villager', soldier: 'soldier', archer: 'archer', knight: 'horse', camelRider: 'camel', batteringRam: 'siege',
      handCannoneer: 'gun', monk: 'monk', cavalryArcher: 'horse', salina: 'tram', brnoDragon: 'dragon', golem: 'golem', san: 'dragon',
      fishingShip: 'ship', wolf: 'beast',
    })
  })

  it('vylepšená jednotka zní jako její základ', () => {
    for (const k of UNIT_KINDS) {
      const from = UNITS[k].upgradeFrom
      if (from) expect(voiceOf(k), k).toBe(voiceOf(from as UnitKind))
    }
  })

  it('zbraň zní podle toho, do čeho uhodí', () => {
    expect(blowSound('soldier', 'villager', 0)).toBe('sword_flesh')
    expect([0, 1, 2].map((i) => blowSound('soldier', 'knight', i))).toEqual(['sword', 'sword', 'sword_shield'])
    expect(blowSound('soldier', 'house', 0)).toBe('hit_wood')
    expect(blowSound('soldier', 'castle', 0)).toBe('hit_stone')
    expect(blowSound('villager', 'soldier', 0)).toBe('punch')
    expect(blowSound('batteringRam', 'gate', 0)).toBe('ram_gate')
    expect(blowSound('batteringRam', 'castle', 0)).toBe('ram_stone')
    expect(blowSound('salina', 'soldier', 0)).toBe('tram_hit')
    expect(blowSound('fireShip', 'galley', 0)).toBe('fire')
    expect(blowSound('soldier', 'boar', 0)).toBe('sword_flesh')
    expect(launchSound('ball', 'cannonGalleon')).toBe('cannon')
  })

  it('střely mají vlastní výstřel i dopad', () => {
    expect(launchSound('arrow', 'archer')).toBe('arrow_shot')
    expect(launchSound('arrow', 'crossbowman')).toBe('crossbow')
    expect(launchSound('arrow', 'skirmisher')).toBe('javelin')
    expect(launchSound('stone', 'mangonel')).toBe('mangonel')
    expect(launchSound('stone', 'trebuchet')).toBe('trebuchet')
    expect(launchSound('ball', 'handCannoneer')).toBe('gun')
    expect(launchSound('ball', 'bombardCannon')).toBe('cannon')
    expect([launchSound('fire', 'san'), impactSound('fire', 'san', 'knight'), impactSound('fire', 'san', null)]).toEqual(['fire', 'fire', 'fire'])
    expect(impactSound('arrow', 'archer', 'castle')).toBe('arrow_stone')
    expect(impactSound('arrow', 'archer', null)).toBe('arrow_ground')
    expect(impactSound('stone', 'trebuchet', 'castle')).toBe('boulder_hit')
    expect(impactSound('stone', 'mangonel', null, true)).toBe('splash')
  })

  it('hradby jsou z kamene, dům ze dřeva, větší budova padá hlasitěji', () => {
    expect([matterOf('stoneWall'), matterOf('castle'), matterOf('house')]).toEqual(['stone', 'stone', 'wood'])
    expect(collapseSound('castle')).toBe('collapse_big')
    expect(collapseSound('stoneWall')).toBe('collapse_stone')
    expect(collapseSound('palisadeWall')).toBe('collapse_small')
  })

  it('každá budova s výcvikem má svůj zvuk, ne obyčejné dveře', () => {
    for (const k of new Set(UNIT_KINDS.map((u) => UNITS[u].trainedAt))) expect(buildingSound(k), k).not.toBe('door')
  })
})

describe('zprávy ze hry', () => {
  const hear = (me: number, n: object) => newsSound({ id: 1, kind: '', player: 0, ...n }, me)

  it('událost světa slyší všichni, odměnu jen ten, komu patří', () => {
    expect([0, 1].map((me) => hear(me, { kind: 'apostles' }))).toEqual(['orloj', 'orloj'])
    expect([0, 1].map((me) => hear(me, { kind: 'bounty' }))).toEqual(['bounty', null])
  })

  it('před škodou zazní výstraha, před smečkou vytí, před krysařem píšťala, dobrá událost se ohlásí klidněji', () => {
    const special: Partial<Record<NatureKind, string>> = { pack: 'howl', piper: 'pipe' }
    const own = (nature: NatureKind): string => special[nature] ?? (NATURE[nature].harm ? 'omen' : 'marble')
    for (const nature of Object.keys(NATURE) as NatureKind[]) expect(hear(0, { kind: 'omen', nature }), nature).toBe(own(nature))
    expect(hear(0, { kind: 'harmless', nature: 'storm' })).toBe('marble')
    expect(hear(0, { kind: 'omen', nature: 'raid' })).not.toBe(hear(0, { kind: 'war', other: 1 })) // nájezd není vyhlášení války
  })

  it('nabídku spojenectví slyší oslovený, válku všichni', () => {
    const offer = { kind: 'offer', player: 0, other: 1, to: [0, 1] }
    expect([0, 1, 2].map((me) => hear(me, offer))).toEqual([null, 'ally_offer', null])
    expect([0, 1, 2].map((me) => hear(me, { kind: 'ally', other: 1 }))).toEqual(['ally', 'ally', 'ally'])
    expect([0, 1, 2].map((me) => hear(me, { kind: 'war', other: 1 }))).toEqual(['war', 'war', 'war'])
  })

  it('každý druh zprávy se svému hráči ozve právě jednou, věk hlásí stav hráčů', () => {
    const KINDS: Record<NewsKind, number> = {
      relic: 0, relicLost: 0, alarm: 0, calm: 0, bells: 0, apostles: 0, marble: 0, marbleTaken: 0, bounty: 0, migrants: 0, derby: 0, age: 0, wonder: 0, wonderLost: 0,
      omen: 0, harmless: 0, prize: 0, lost: 0, knock: 0,
      offer: 1, declined: 1, expired: 1, ally: 1, ending: 1, dissolved: 1, war: 1, out: 1, resigned: 1, gift: 1,
    }
    for (const [kind, me] of Object.entries(KINDS)) {
      const s = emptyGame()
      const before = capture(s)
      if (kind === 'age') s.players[0].age = 'feudal'
      s.news.push({ id: 5, tick: 1, kind: kind as NewsKind, player: 0, other: 1 })
      expect(soundEvents(before, capture(s), me).length, kind).toBe(1)
    }
  })

  it('obr dupe jako kámen, na každý krok jednou', () => {
    expect([voiceOf('giant'), matterOf('giant'), FALLEN[voiceOf('giant') as 'golem']]).toEqual(['golem', 'stone', 'collapse_stone'])
    expect(blowSound('giant', 'house', 0)).toBe('golem_hit')
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../client/public/sprites/manifest.json'), 'utf8'))
    expect(stepsOf('giant')).toEqual({ name: 'golem_step', every: manifest.units.giantPerun.walk.time / 2 })
    expect(stepsOf('golem')).toEqual({ name: 'golem_step', every: 0.67 })
    expect(stepsOf('soldier')).toBeUndefined()
  })

  it('trojský kůň ťuká každému, komu zpráva přišla, a rozbíjí se jako dřevo', () => {
    expect([0, 1].map((me) => hear(me, { kind: 'knock', player: -1, legend: 'horse' }))).toEqual(['knock', 'knock'])
    expect([matterOf('kraken'), FALLEN[voiceOf('kraken') as 'dragon']]).toEqual(['flesh', 'dragon_roar'])
    expect([matterOf('trojanHorse'), FALLEN[voiceOf('trojanHorse') as 'siege']]).toEqual(['wood', 'death_siege'])
  })

  it('zpráva pro někoho jiného a neznámý druh mlčí', () => {
    expect(hear(2, { kind: 'war', to: [0, 1] })).toBeNull()
    expect(hear(0, { kind: 'cosi' })).toBeNull()
    expect(hear(0, { kind: 'age' })).toBeNull() // věk se pozná ze stavu hráčů
  })

  it('poplach a zprávy jdou na svůj posuvník, konec zápasu a rány ne', () => {
    expect((['horn', 'chat', 'war', 'ally_offer', 'bells_brno'] as const).map(isAlert)).toEqual([true, true, true, true, true])
    expect((['victory', 'age_castle', 'sword', 'click'] as const).map(isAlert)).toEqual([false, false, false, false])
  })
})
