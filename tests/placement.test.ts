import { describe, expect, it } from 'vitest'
import { BUILDING_COST } from '@shared/constants'
import { setBuildingBlocked, spawn } from '@shared/sim/state'
import { Placement, canBuildAt } from '../client/src/input/placement'
import { emptyGame } from './helpers'

describe('umisťování', () => {
  it('druhý výběr nahradí první', () => {
    const p = new Placement()
    p.start('house')
    p.start('barracks')
    expect(p.kind).toBe('barracks')
    p.cancel()
    expect(p.kind).toBe(null)
  })

  it('klik pošle vybrané vesničany stavět a skončí', () => {
    const p = new Placement()
    p.start('house')
    expect(p.confirm(emptyGame(), 0, 4, 5, false, [7])).toEqual({ type: 'build', ids: [7], player: 0, kind: 'house', gx: 4, gy: 5 })
    expect(p.kind).toBe(null)
  })

  it('se Shiftem pokračuje, dokud je z čeho stavět', () => {
    const s = emptyGame()
    const p = new Placement()
    p.start('house')
    s.players[0].wood = BUILDING_COST.house.wood! * 2
    expect(p.confirm(s, 0, 4, 5, true, [7])).not.toBe(null)
    expect(p.kind).toBe('house')
    s.players[0].wood = BUILDING_COST.house.wood!
    expect(p.confirm(s, 0, 6, 5, true, [7])).not.toBe(null)
    expect(p.kind).toBe(null)
  })

  it('na obsazeném místě nic nevydá a umisťuje se dál', () => {
    const s = emptyGame()
    spawn(s, 0, 'house', 4, 5)
    const p = new Placement()
    p.start('house')
    expect(p.confirm(s, 0, 4, 5, false, [7])).toBe(null)
    expect(p.kind).toBe('house')
  })
})

describe('volné místo', () => {
  it('budova překáží i v multiplayeru, kde klient nemá zablokované dlaždice', () => {
    const s = emptyGame()
    const tc = spawn(s, 1, 'townCenter', 8, 8)
    setBuildingBlocked(s, tc, false) // tak vypadá stav složený ze snapshotu
    expect(canBuildAt(s, 'house', 9, 9)).toBe(false)
    expect(canBuildAt(s, 'house', 10, 9)).toBe(true)
  })
})
