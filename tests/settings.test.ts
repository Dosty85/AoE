import { describe, expect, it } from 'vitest'
import { DEFAULTS, createSettings } from '../client/src/settings'

function memory(start: Record<string, string> = {}) {
  const data = { ...start }
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) }
}

describe('nastavení', () => {
  it('změna se uloží a příště načte', () => {
    const m = memory()
    createSettings(m).set('volumeMaster', 0.3)
    expect(createSettings(m).get()).toEqual({ ...DEFAULTS, volumeMaster: 0.3 })
  })

  it('hudba je na začátku vypnutá a hlasitost si pamatuje', () => {
    const m = memory()
    expect(createSettings(m).get().volumeMusic).toBe(0)
    createSettings(m).set('volumeMusic', 0.4)
    expect(createSettings(m).get().volumeMusic).toBe(0.4)
  })

  it('odběratel dostane změnu, po odhlášení už ne', () => {
    const s = createSettings(memory())
    const seen: boolean[] = []
    const off = s.subscribe((v) => seen.push(v.wasd))
    s.set('wasd', true)
    off()
    s.set('wasd', false)
    expect(seen).toEqual([true])
  })

  it('poškozený nebo cizí obsah nahradí výchozími hodnotami', () => {
    expect(createSettings(memory({ 'aoe.settings': '{nesmysl' })).get()).toEqual(DEFAULTS)
    expect(createSettings(memory({ 'aoe.settings': '{"wasd":"ano","volumeAmbient":7,"cizi":1}' })).get()).toEqual({ ...DEFAULTS, volumeAmbient: 1 })
    expect(createSettings(null).get()).toEqual(DEFAULTS)
  })
})
