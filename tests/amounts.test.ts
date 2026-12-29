import { describe, expect, it } from 'vitest'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { GameState, createState, spawn } from '@shared/sim/state'
import { foggyGame, newMatch, putResource, run } from './helpers'

const N = 40
const NEAR = 34 * N + 5 // na dohled od Town Center hráče 0
const FAR = 20 * N + 20

function client(world: GameState, seen?: Map<number, number>) {
  const state = createState(structuredClone(world.map))
  const [enc, dec] = [new SnapshotEncoder(0, seen), new SnapshotDecoder(0)]
  return {
    state,
    enc,
    sync() {
      const msg = JSON.parse(JSON.stringify(enc.encode(world)))
      dec.apply(state, msg)
      return msg.amounts as number[] | undefined
    },
  }
}

function game() {
  const s = foggyGame()
  putResource(s.map, 5, 34, 'gold', 400)
  putResource(s.map, 20, 20, 'gold', 400)
  run(s, 0.3)
  return s
}

describe('zbývající zásoby na dlaždici', () => {
  it('celé ložisko se neposílá, načaté po desítkách nahoru a jen při změně', () => {
    const s = game()
    const c = client(s)
    expect(c.sync()).toBe(undefined)
    s.map.tiles[NEAR].amount = 391
    run(s, 0.3)
    expect(c.sync()).toBe(undefined) // pořád 400
    s.map.tiles[NEAR].amount = 383.2
    run(s, 0.3)
    expect(c.sync()).toEqual([NEAR, 390])
    expect(c.state.map.tiles[NEAR].amount).toBe(390)
    s.map.tiles[NEAR].amount = 381
    run(s, 0.3)
    expect(c.sync()).toBe(undefined)
  })

  it('co je v mlze, k hráči nedorazí, dokud tam zase neuvidí', () => {
    const s = game()
    const c = client(s)
    c.sync()
    s.map.tiles[FAR].amount = 50
    run(s, 0.3)
    expect(c.sync()).toBe(undefined)
    expect(c.state.map.tiles[FAR].amount).toBe(400)
    const scout = spawn(s, 0, 'villager', 20, 22)
    run(s, 0.3)
    expect(c.sync()).toEqual([FAR, 50])
    // odejde a zůstane mu poslední známé číslo
    Object.assign(scout, { x: 4, y: 30 })
    run(s, 0.3)
    s.map.tiles[FAR].amount = 20
    run(s, 0.3)
    expect(c.sync()).toBe(undefined)
    expect(c.state.map.tiles[FAR].amount).toBe(50)
  })

  it('po návratu do hry dostane, co viděl naposledy, a ne co je v mlze teď', () => {
    const s = game()
    const scout = spawn(s, 0, 'villager', 20, 22)
    s.map.tiles[FAR].amount = 50
    run(s, 0.3)
    const c = client(s)
    expect(c.sync()).toEqual([FAR, 50])
    Object.assign(scout, { x: 4, y: 30 })
    run(s, 0.3)
    // mezitím to v mlze někdo vytěžil, ani to nesmí být poznat
    Object.assign(s.map.tiles[FAR], { amount: 0, resource: null })
    run(s, 0.3)
    expect(client(s, c.enc.amounts).sync()).toEqual([FAR, 50])
    expect(client(s).sync()).toBe(undefined)
  })

  it('sto těžících vesničanů přidá jen pár bajtů za sekundu', () => {
    const s = newMatch()
    const enc = new SnapshotEncoder(0)
    const full = JSON.stringify(enc.encode(s).amounts ?? []).length
    expect(full).toBeLessThan(2000)
    const wood = s.map.tiles.flatMap((t, i) => (t.resource ? [i] : [])).slice(0, 100)
    let bytes = 0
    for (let i = 0; i < 200; i++) {
      for (const w of wood) s.map.tiles[w].amount -= 1.3 / 20
      run(s, 0.05)
      const { amounts } = enc.encode(s)
      if (amounts) bytes += JSON.stringify(amounts).length
    }
    expect(bytes).toBeGreaterThan(0)
    expect(bytes / 10).toBeLessThan(250)
  })
})
