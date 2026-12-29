import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Alerts } from '../client/src/game/alerts'
import { attackText } from '../client/src/ui/newsText'
import { emptyGame } from './helpers'

describe('upozornění', () => {
  it('útok ohlásí jednou s místem, další až po chvíli nebo jinde', () => {
    const s = emptyGame(40)
    const v = spawn(s, 0, 'villager', 3, 4)
    const far = spawn(s, 0, 'villager', 30, 30)
    const a = new Alerts(0)
    expect(a.observe(s, 0)).toEqual([])
    v.hp -= 5
    expect(a.observe(s, 1)).toEqual([{ kind: 'attack', x: 3, y: 4, target: 'villager', beast: false }])
    v.hp -= 5
    expect(a.observe(s, 2)).toEqual([])
    far.hp -= 5
    expect(a.observe(s, 3)).toEqual([{ kind: 'attack', x: 30, y: 30, target: 'villager', beast: false }])
    v.hp -= 5
    expect(a.observe(s, 20)).toHaveLength(1)
  })

  it('pozná zvíře od vojska', () => {
    const s = emptyGame(40)
    const v = spawn(s, 0, 'villager', 3, 4)
    spawn(s, -1, 'boar', 4, 4)
    const a = new Alerts(0)
    a.observe(s, 0)
    v.hp -= 5
    expect(a.observe(s, 1)).toMatchObject([{ target: 'villager', beast: true }])
    spawn(s, 1, 'archer', 7, 4)
    v.hp -= 5
    expect(a.observe(s, 30)).toMatchObject([{ beast: false }])
  })

  it('útok vojáka se ohlásí i hned po zvířeti, zvíře po vojákovi ne', () => {
    const s = emptyGame(40)
    const v = spawn(s, 0, 'villager', 3, 4)
    spawn(s, -1, 'wolf', 4, 4)
    const a = new Alerts(0)
    a.observe(s, 0)
    v.hp -= 5
    expect(a.observe(s, 1)).toMatchObject([{ beast: true }])
    v.hp -= 5
    expect(a.observe(s, 2)).toEqual([])
    const foe = spawn(s, 1, 'archer', 7, 4)
    v.hp -= 5
    expect(a.observe(s, 3)).toMatchObject([{ beast: false }])
    v.hp -= 5
    expect(a.observe(s, 4)).toEqual([])
    foe.hp = 0
    s.entities = s.entities.filter((e) => e !== foe)
    v.hp -= 5
    expect(a.observe(s, 5)).toEqual([])
  })

  it('nájezdníky pojmenuje, vojáka hráče blíž u rány ne', () => {
    const s = emptyGame(40)
    const v = spawn(s, 0, 'villager', 3, 4)
    spawn(s, -1, 'soldier', 7, 4).raider = true
    const a = new Alerts(0)
    a.observe(s, 0)
    v.hp -= 5
    const [raid] = a.observe(s, 1)
    expect(raid).toMatchObject({ kind: 'attack', beast: false, raid: true })
    spawn(s, 1, 'soldier', 4, 4)
    v.hp -= 5
    expect(a.observe(s, 30)).toEqual([{ kind: 'attack', x: 3, y: 4, target: 'villager', beast: false }])
    expect(attackText('villager', false, true)).toBe('Útočí nájezdníci! Cíl: Vesničan. Mezerník tě tam přenese.')
    expect(attackText('villager', false)).toBe('Útočí na tebe! Cíl: Vesničan. Mezerník tě tam přenese.')
  })

  it('rány soupeře a opravy nehlásí', () => {
    const s = emptyGame()
    const foe = spawn(s, 1, 'villager', 3, 4)
    const mine = spawn(s, 0, 'villager', 5, 4)
    mine.hp = 10
    const a = new Alerts(0)
    a.observe(s, 0)
    foe.hp -= 5
    mine.hp += 5
    expect(a.observe(s, 1)).toEqual([])
  })

  it('dokončenou budovu ohlásí jednou', () => {
    const s = emptyGame()
    const h = spawn(s, 0, 'house', 5, 5, 3)
    const a = new Alerts(0)
    a.observe(s, 0)
    h.buildLeft = 0
    expect(a.observe(s, 1)).toEqual([{ kind: 'built', x: 5, y: 5, building: 'house' }])
    expect(a.observe(s, 2)).toEqual([])
  })

  it('plnou populaci ohlásí ve chvíli, kdy se naplní', () => {
    const s = emptyGame()
    for (let i = 0; i < 4; i++) spawn(s, 0, 'villager', i, 0)
    const a = new Alerts(0)
    a.observe(s, 0)
    const last = spawn(s, 0, 'villager', 6, 0)
    expect(a.observe(s, 1)).toEqual([{ kind: 'popFull' }])
    expect(a.observe(s, 2)).toEqual([])
    s.entities = s.entities.filter((e) => e !== last)
    a.observe(s, 3)
    s.entities.push(last)
    expect(a.observe(s, 40)).toEqual([{ kind: 'popFull' }])
  })

  it('pamatuje si poslední místo, kam skočí mezerník', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 3, 4)
    const a = new Alerts(0)
    expect(a.last).toBe(null)
    a.observe(s, 0)
    v.hp--
    a.observe(s, 1)
    expect(a.last).toEqual({ x: 3, y: 4 })
  })
})
