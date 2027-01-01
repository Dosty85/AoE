import { describe, expect, it, vi } from 'vitest'
import { DEFAULTS, createSettings, showsHealth, toggleMusic, volumes, wantsLightArt } from '../client/src/settings'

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

  it('zvuk chatu na pozadí je bez volby vypnutý a zapnutí přežije', () => {
    const m = memory({ 'aoe.settings': '{"muteAll":false}' })
    expect(createSettings(m).get().chatHidden).toBe(false)
    createSettings(m).set('chatHidden', true)
    expect(createSettings(m).get().chatHidden).toBe(true)
  })

  it('hudba hraje na začátku potichu, pod efekty, a hlasitost si pamatuje', () => {
    const m = memory()
    const { volumeMusic, volumeEffects } = createSettings(m).get()
    expect(volumeMusic).toBeGreaterThan(0)
    expect(volumeMusic).toBeLessThan(volumeEffects / 2)
    createSettings(m).set('volumeMusic', 0.4)
    expect(createSettings(m).get().volumeMusic).toBe(0.4)
  })

  it('úsporná grafika se sama zapne jen tam, kde je málo paměti', () => {
    expect([undefined, 8, 4, 2].map(wantsLightArt)).toEqual([false, false, true, true])
    const m = memory()
    createSettings(m).set('lightArt', true)
    expect(createSettings(m).get().lightArt).toBe(true)
  })

  it('záblesky jsou zapnuté, jen kdo má v systému omezené animace, začíná bez nich', async () => {
    expect(DEFAULTS.flashes).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.resetModules()
    const fresh = await import('../client/src/settings')
    vi.unstubAllGlobals()
    expect(fresh.DEFAULTS.flashes).toBe(false)
    const m = memory()
    fresh.createSettings(m).set('flashes', true)
    expect(fresh.createSettings(m).get().flashes).toBe(true)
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

  it('neznámou volbu nahradí výchozí, známou si pamatuje', () => {
    const load = (v: object) => createSettings(memory({ 'aoe.settings': JSON.stringify(v) })).get()
    expect(load({ healthBars: 'nikdy', palette: 5, edgeScroll: 'ne' })).toEqual(DEFAULTS)
    expect(load({ healthBars: 'always', palette: 'safe', edgeScroll: false })).toEqual({ ...DEFAULTS, healthBars: 'always', palette: 'safe', edgeScroll: false })
  })

  it('návrat k výchozím hodnotám se uloží a dá vědět jednou', () => {
    const m = memory()
    const s = createSettings(m)
    s.change({ uiSize: 1.3, muteAll: true, cameraSpeed: 2 })
    let calls = 0
    s.subscribe(() => calls++)
    s.change(DEFAULTS)
    expect(calls).toBe(1)
    expect(createSettings(m).get()).toEqual(DEFAULTS)
  })

  it('ztlumení utiší zvuk, ale hlasitosti nechá být', () => {
    const loud = { ...DEFAULTS, volumeMusic: 0.6 }
    expect(volumes({ ...loud, muteAll: true })).toMatchObject({ master: 0, music: 0.6 })
    expect(volumes({ ...loud, muteMusic: true })).toMatchObject({ master: loud.volumeMaster, music: 0 })
  })

  it('tlačítko hudby ji vždycky opravdu zapne', () => {
    const silent = { ...DEFAULTS, volumeMusic: 0 }
    const on = { ...silent, ...toggleMusic(silent) }
    expect(volumes(on).music).toBeGreaterThan(0)
    const off = { ...on, ...toggleMusic(on) }
    expect(volumes(off).music).toBe(0)
    expect({ ...off, ...toggleMusic(off) }).toEqual(on)
  })

  it('pruhy zdraví podle volby, vybraný ho má vždycky', () => {
    const seen = (mode: Parameters<typeof showsHealth>[0]) => [showsHealth(mode, false, false), showsHealth(mode, true, false), showsHealth(mode, false, true)]
    expect(seen('always')).toEqual([true, true, true])
    expect(seen('damaged')).toEqual([false, true, true])
    expect(seen('selected')).toEqual([false, false, true])
  })
})
