import { describe, expect, it } from 'vitest'
import { UNITS, UNIT_KINDS, UnitKind } from '@shared/data/units'
import { blowSound, buildingSound, collapseSound, impactSound, launchSound, matterOf, voiceOf } from '../client/src/audio/kinds'
import { isAlert } from '../client/src/audio/mix'
import { newsSound } from '../client/src/audio/news'

describe('jak který druh zní', () => {
  it('hlas jednotky plyne z jejích tříd, žerty mají vlastní', () => {
    const voices = Object.fromEntries((['villager', 'soldier', 'archer', 'knight', 'camelRider', 'batteringRam', 'handCannoneer', 'monk', 'cavalryArcher', 'salina', 'brnoDragon', 'golem'] as const).map((k) => [k, voiceOf(k)]))
    expect(voices).toEqual({
      villager: 'villager', soldier: 'soldier', archer: 'archer', knight: 'horse', camelRider: 'camel', batteringRam: 'siege',
      handCannoneer: 'gun', monk: 'monk', cavalryArcher: 'horse', salina: 'tram', brnoDragon: 'dragon', golem: 'golem',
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
  })

  it('střely mají vlastní výstřel i dopad', () => {
    expect(launchSound('arrow', 'archer')).toBe('arrow_shot')
    expect(launchSound('arrow', 'crossbowman')).toBe('crossbow')
    expect(launchSound('arrow', 'skirmisher')).toBe('javelin')
    expect(launchSound('stone', 'mangonel')).toBe('mangonel')
    expect(launchSound('stone', 'trebuchet')).toBe('trebuchet')
    expect(launchSound('ball', 'handCannoneer')).toBe('gun')
    expect(launchSound('ball', 'bombardCannon')).toBe('cannon')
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

  it('nabídku spojenectví slyší oslovený, válku všichni', () => {
    const offer = { kind: 'offer', player: 0, other: 1, to: [0, 1] }
    expect([0, 1, 2].map((me) => hear(me, offer))).toEqual([null, 'ally_offer', null])
    expect([0, 1, 2].map((me) => hear(me, { kind: 'ally', other: 1 }))).toEqual(['ally', 'ally', 'ally'])
    expect([0, 1, 2].map((me) => hear(me, { kind: 'war', other: 1 }))).toEqual(['war', 'war', 'war'])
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
