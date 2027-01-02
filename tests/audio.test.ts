import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { UNITS, UNIT_KINDS } from '@shared/data/units'
import type { SeenEvent } from '@shared/sim/nature'
import { openGates, pactOf } from '@shared/sim/diplomacy'
import { Entity, GameState, spawn } from '@shared/sim/state'
import type { SoundName } from '../client/src/audio/bank'
import { capture, soundEvents } from '../client/src/audio/events'
import { Rhythm } from '../client/src/audio/rhythm'
import { hear, waterNear } from '../client/src/audio/spatial'
import { Wildlife } from '../client/src/audio/wildlife'
import { MAX_VOICES, Voices } from '../client/src/audio/voices'
import { orderSound, selectSound } from '../client/src/audio/orders'
import { GROUP_MAX, MIX } from '../client/src/audio/mix'
import { tapeShift } from '../client/src/audio/tapeShift'
import { befriend, emptyGame, flood, freeGame, putResource } from './helpers'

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

  it('než přijde obr, duní zem každému, i kdo neví kde', () => {
    const s = emptyGame()
    const on = 30 * SIM_HZ
    const giant: SeenEvent = { id: 1, kind: 'giant', start: 0, on, until: on + 90 * SIM_HZ, show: false }
    for (const event of [giant, { ...giant, at: { x: 9, y: 9 }, radius: 3 }]) {
      s.seenEvents = [event]
      s.tick = 0
      const at = Array.from({ length: on + 100 }, (_, i) => i + 1).filter(() => names(s, () => s.tick++).includes('rumble')).map((t) => t / SIM_HZ)
      expect(at).toEqual([4, 9, 14, 19, 24, 29])
    }
  })

  it('blesk zahřmí v místě a v okamžiku úderu, během varování hřmí z dálky', () => {
    const s = emptyGame()
    const on = 15 * SIM_HZ
    const storm: SeenEvent = { id: 1, kind: 'storm', start: 0, on, until: on + 45 * SIM_HZ, show: false, at: { x: 9, y: 9 }, radius: 10, marks: [{ x: 7, y: 8, at: on + 60 }] }
    s.seenEvents = [storm]
    s.tick = on + 57
    expect(names(s, () => (s.tick += 2))).toEqual([])
    expect(heard(s, () => (s.tick += 2))).toEqual([{ name: 'thunder', x: 7, y: 8 }])
    expect(names(s, () => (s.tick += 2))).toEqual([])
    const rolls = (event: SeenEvent): number[] => {
      s.seenEvents = [event]
      s.tick = 0
      return Array.from({ length: on }, (_, i) => i + 1).filter(() => names(s, () => s.tick++).includes('rumble')).map((t) => t / SIM_HZ)
    }
    expect(rolls(storm)).toEqual([4, 9, 14])
    expect(rolls({ ...storm, at: undefined })).toEqual([]) // cizí bouřka
    expect(rolls({ ...storm, kind: 'pack' })).toEqual([])
  })

  it('vyplavená velryba je mrtvá, neozve se, ani když zmizí', () => {
    const s = emptyGame()
    const whale = spawn(s, -1, 'whale', 5, 5)
    spawn(s, 0, 'villager', 6, 5)
    expect(names(s, () => s.tick++)).toEqual([])
    expect(names(s, () => (whale.food = 10))).toEqual([])
    expect(names(s, () => (s.entities = s.entities.filter((e) => e !== whale)))).toEqual([])
  })

  it('dopad meteoritu je slyšet jednou a na svém místě', () => {
    const s = emptyGame(40)
    const on = s.tick + 12 * SIM_HZ
    const meteor: SeenEvent = { id: 1, kind: 'meteor', start: s.tick, on, until: on + 60 * SIM_HZ, show: false, at: { x: 9.5, y: 9.5 }, radius: 1.5 }
    s.seenEvents = [meteor]
    s.tick = on - 1
    expect(heard(s, () => (s.tick += 1))).toEqual([{ name: 'thunder', x: 9.5, y: 9.5 }])
    expect(heard(s, () => (s.tick += 1))).toEqual([])
  })

  it('padlá jednotka a zbořená budova', () => {
    const s = emptyGame()
    const foe = spawn(s, 1, 'soldier', 3, 3)
    const home = spawn(s, 0, 'house', 8, 8)
    foe.hp = 5
    expect(names(s, () => kill(s, foe))).toEqual(['death'])
    expect(names(s, () => kill(s, home))).toEqual(['collapse_small'])
    const big = spawn(s, 0, 'barracks', 12, 12)
    expect(names(s, () => kill(s, big))).toEqual(['collapse'])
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
    expect(soundEvents(flying, capture(s), 0)).toEqual([{ name: 'arrow_flesh', x: 5, y: 10 }])
  })

  it('co vešlo do budovy, neumřelo, a co vyšlo, se nenarodilo', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    const v = spawn(s, 0, 'villager', 5, 8)
    v.hp = 3
    expect(names(s, () => (vanish(s, v), tc.garrison.push(v)))).toEqual([])
    expect(names(s, () => (tc.garrison.pop(), s.entities.push(v)))).toEqual([])
  })

  it('mnich spojence léčí taky, nepřítelův ne', () => {
    const s = emptyGame()
    spawn(s, 1, 'monk', 5, 5)
    const hurt = spawn(s, 0, 'soldier', 6, 5)
    hurt.hp = 10
    expect(names(s, () => hurt.hp++)).toEqual([])
    pactOf(s, 0, 1)!.state = 'ally'
    expect(names(s, () => hurt.hp++)).toEqual(['chant_heal'])
  })

  it('zvířata se necvičí ani nepřetahují a mršina už nenaříká', () => {
    const s = emptyGame()
    let sheep!: Entity
    expect(names(s, () => (sheep = spawn(s, 0, 'sheep', 5, 5)))).toEqual([])
    expect(names(s, () => (sheep.owner = 1))).toEqual([])
    sheep.hp = 0
    expect(names(s, () => kill(s, sheep))).toEqual([])
  })

  it('zasažené zvíře se ozve, zabité jinak, a zůstane ležet nebo zmizí', () => {
    const s = emptyGame()
    const [boar, wolf] = [spawn(s, -1, 'boar', 5, 5), spawn(s, -1, 'wolf', 9, 5)]
    expect(heard(s, () => (boar.hp -= 5))).toEqual([{ name: 'boar_hurt', x: 5, y: 5 }])
    expect(names(s, () => (boar.hp = 0))).toEqual(['boar_die'])
    expect(names(s, () => vanish(s, boar))).toEqual([])
    expect(names(s, () => kill(s, wolf))).toEqual(['wolf_die'])
  })

  it('zvíře, které jen zmizelo z dohledu, neumírá', () => {
    const s = emptyGame()
    const deer = spawn(s, -1, 'deer', 5, 5)
    deer.hp = 2
    expect(names(s, () => vanish(s, deer))).toEqual([])
    expect(names(s, () => s.entities.push(deer))).toEqual([])
  })

  it('vlk a kanec varují, když se rozběhnou na člověka, při návratu domů ne', () => {
    for (const kind of ['wolf', 'boar'] as const) {
      const s = emptyGame()
      const beast = Object.assign(spawn(s, -1, kind, 5, 5), { act: 'idle' })
      expect(names(s, () => (beast.act = 'walk')), kind).toEqual([])
      const v = spawn(s, 0, 'villager', 9, 5)
      beast.act = 'idle'
      expect(heard(s, () => (beast.act = 'walk')), kind).toEqual([{ name: `${kind}_attack`, x: 5, y: 5 }])
      expect(names(s, () => (beast.act = 'fight')), kind).toEqual([])
      expect(names(s, () => (beast.act = 'walk')), kind).toEqual([])
      beast.act = 'idle'
      v.x = 19
      expect(names(s, () => (beast.act = 'walk')), kind).toEqual([])
    }
  })

  it('zápalná loď vybuchne, i když byla celá, jiná loď se jen potopí', () => {
    const s = emptyGame()
    const raft = Object.assign(spawn(s, 1, 'demolitionRaft', 5, 5), { act: 'fight' })
    expect(names(s, () => kill(s, raft))).toEqual(['cannon_hit', 'ship_sink'])
    const boat = spawn(s, 0, 'fishingShip', 5, 5)
    expect(names(s, () => kill(s, boat))).toEqual(['ship_sink'])
  })

  it('brána vrzne, když se k ní přiblíží vlastní, a zavře se za ním', () => {
    const s = emptyGame()
    spawn(s, 0, 'gate', 8, 8)
    const [v, foe] = [spawn(s, 0, 'villager', 3, 8), spawn(s, 1, 'villager', 3, 3)]
    expect(names(s, () => Object.assign(foe, { x: 8, y: 9 }))).toEqual([])
    expect(names(s, () => (v.x = 7))).toEqual(['gate_open'])
    expect(names(s, () => (v.x = 3))).toEqual(['gate_close'])
    const gate = s.entities.find((e) => e.kind === 'gate')!
    expect(names(s, () => (gate.locked = true))).toEqual(['gate_close'])
    expect(names(s, () => (v.x = 7))).toEqual([])
    expect(names(s, () => (gate.locked = false))).toEqual(['gate_open'])
  })

  it('moje brána vrzne i spojenci, po zrušení spojenectví už ne', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    spawn(s, 0, 'gate', 20, 20)
    const [ally, foe] = [spawn(s, 1, 'villager', 20, 10), spawn(s, 2, 'villager', 24, 10)]
    expect(names(s, () => Object.assign(foe, { x: 20, y: 21 }))).toEqual([])
    expect(names(s, () => (ally.y = 19))).toEqual(['gate_open'])
    expect(names(s, () => (ally.y = 10))).toEqual(['gate_close'])
    s.pacts[0].state = 'war'
    openGates(s)
    expect(names(s, () => (ally.y = 19))).toEqual([])
  })

  it('mnich zpívá při léčení i přetahování, přetažený změní pána', () => {
    const s = emptyGame()
    const [monk, hurt, foe] = [spawn(s, 0, 'monk', 5, 5), spawn(s, 0, 'soldier', 6, 5), spawn(s, 1, 'soldier', 9, 5)]
    hurt.hp = 10
    expect(names(s, () => hurt.hp++)).toEqual(['chant_heal'])
    expect(names(s, () => (monk.chant = 0.5))).toEqual(['chant_convert'])
    monk.chant = 0
    expect(names(s, () => (foe.owner = 0))).toEqual(['converted'])
    expect(names(s, () => (foe.owner = 1))).toEqual(['converted_lost'])
  })

  it('výzkum, vlastní věk a cizí věk', () => {
    const s = emptyGame()
    expect(names(s, () => s.players[0].techs.push('loom'))).toEqual(['research'])
    expect(names(s, () => s.players[1].techs.push('loom'))).toEqual([])
    expect(names(s, () => (s.players[0].age = 'castle'))).toEqual(['age_castle'])
    expect(names(s, () => (s.players[1].age = 'castle'))).toEqual(['age_foe'])
  })

  it('zpráva ze hry zazní jednou, stará se po novém připojení neopakuje', () => {
    const s = emptyGame()
    const news = (...ids: number[]) => (s.news = ids.map((id) => ({ id, kind: 'bells', player: 1 }) as never))
    expect(names(s, () => news(4))).toEqual(['bells_brno'])
    expect(names(s, () => news(1, 2, 3, 4))).toEqual([])
    expect(names(s, () => news(4, 5))).toEqual(['bells_brno'])
  })

  it('konec zápasu: vítězství nebo porážka, jen jednou', () => {
    const s = emptyGame()
    const end = () => Object.assign(s, { over: true, winners: [0] })
    expect(names(s, end)).toEqual(['victory'])
    expect(names(s, end)).toEqual([])
    s.over = false
    expect(names(s, end, 1)).toEqual(['defeat'])
    s.over = false
    expect(names(s, () => Object.assign(s, { over: true, winners: [], truce: true }))).toEqual(['ally'])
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

  it('jezdec dusá, pěšák jde potichu', () => {
    const s = emptyGame()
    for (const k of ['knight', 'soldier'] as const) Object.assign(spawn(s, 0, k, 5, 5), { act: 'walk' })
    const r = new Rhythm(units)
    const out = Array.from({ length: 180 }, () => r.advance(s, 1 / 60)).flat()
    expect(new Set(out.map((h) => h.name))).toEqual(new Set(['hooves']))
    expect(out.length).toBeGreaterThanOrEqual(4)
  })

  it('každý bojovník zblízka je v boji slyšet, střelce ohlásí až střela', () => {
    for (const kind of UNIT_KINDS) {
      const s = emptyGame()
      spawn(s, 1, 'house', 7, 5)
      Object.assign(spawn(s, 0, kind, 5.4, 5), { act: 'fight' })
      const r = new Rhythm(units)
      const n = Array.from({ length: 300 }, () => r.advance(s, 1 / 60)).flat().length
      const melee = !!UNITS[kind].attack && !UNITS[kind].attack.shot
      expect(n > 0, kind).toBe(melee)
    }
  })

  it('opravuje se jinak než staví a na poli se nesbírají bobule', () => {
    const wounded = (s: GameState) => {
      spawn(s, 0, 'house', 6, 5).hp = 10
      s.entities[0].task = 'build'
    }
    expect(work('chop', 1.2, wounded)[0][1]).toBe('repair')
    expect(work('forage', 2)[0][1]).toBe('berries')
    expect(work('forage', 2, (s) => (s.map.tiles[5 * 20 + 5].farm = true))[0][1]).toBe('farm')
  })

  it('rybářská loď spouští a vytahuje síť podle animace: dole šplouchne, nahoru ji táhne', () => {
    const s = emptyGame()
    flood(s.map, 0, 0, 19, 19)
    Object.assign(spawn(s, 0, 'fishingShip', 5, 5), { act: 'forage' })
    const r = new Rhythm(units)
    const out: [number, string][] = []
    for (let i = 1; i <= 8 * 60; i++) for (const h of r.advance(s, 1 / 60)) out.push([i / 60, h.name])
    const [casts, hauls] = ['fish_cast', 'fish_haul'].map((n) => out.filter((h) => h[1] === n).map((h) => h[0]))
    expect(casts.length).toBe(4)
    expect(hauls.length).toBe(4)
    expect(casts[1] - casts[0]).toBeCloseTo(units.fishingShip.fish.time, 1)
    const phase = (t: number) => (t / units.fishingShip.fish.time + ((s.entities[0].id * 0.37) % 1) / units.fishingShip.fish.time) % 1
    // síť je v obrázcích nejvýš ve čtvrtině cyklu a nejníž ve třech čtvrtinách
    expect(phase(casts[0])).toBeGreaterThan(0.25)
    expect(phase(casts[0])).toBeLessThan(0.75)
    expect(phase(hauls[0])).toBeGreaterThan(0.75)
  })

  it('vesničan u ryb na břehu loví, u keře vedle vody sbírá', () => {
    const shore = (s: GameState) => {
      flood(s.map, 6, 0, 19, 19)
      Object.assign(s.map.tiles[5 * 20 + 6], { resource: 'food', amount: 100 })
    }
    expect(new Set(work('forage', 5, shore).map((h) => h[1]))).toEqual(new Set(['fish_cast', 'fish_haul']))
    expect(new Set(work('forage', 5, (s) => (shore(s), putResource(s.map, 5, 5, 'food'))).map((h) => h[1]))).toEqual(new Set(['berries']))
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

describe('hlasy zvířat', () => {
  /** Co se ozve za `sec` sekund. */
  const calls = (s: GameState, sec: number, seen: (e: Entity) => boolean = () => true) => {
    const herd = new Wildlife(() => 0.5)
    return Array.from({ length: sec * 60 }, () => herd.advance(s, 1 / 60, seen)).flatMap((h) => (h ? [h] : []))
  }

  it('zvíře na obrazovce se ozve jen občas, i když je jich celé stádo', () => {
    const s = emptyGame()
    for (let i = 0; i < 8; i++) spawn(s, 0, 'sheep', i, 5)
    const out = calls(s, 120)
    expect(new Set(out.map((h) => h.name))).toEqual(new Set(['sheep']))
    expect(out.length).toBeGreaterThanOrEqual(4)
    expect(out.length).toBeLessThanOrEqual(12)
  })

  it('spící saň na obrazovce chrápe pravidelně, vzbuzená ne', () => {
    const s = emptyGame()
    const san = spawn(s, -1, 'san', 8, 5)
    expect(calls(s, 60)).toEqual([])
    san.neutral = true
    const out = calls(s, 60)
    expect(out[0]).toEqual({ name: 'snore', x: 8, y: 5 })
    expect(out.length).toBeGreaterThanOrEqual(10)
    expect(calls(s, 60, () => false)).toEqual([])
  })

  it('výdech sani je slyšet, jen když na ni hráč vidí', () => {
    const s = emptyGame()
    const breath = (by: number) => names(s, () => s.shots.push({ id: s.nextId++, kind: 'fire', from: { x: 5, y: 5 }, to: { x: 8, y: 5 }, target: 0, start: s.tick, land: s.tick + 9, damage: 30, by, owner: -1, unit: by ? 'san' : 'villager' }))
    expect(breath(7)).toEqual(['fire'])
    expect(breath(0)).toEqual([])
  })

  it('mimo obrazovku, mrtvá a útočící zvířata mlčí, lidé taky', () => {
    const s = emptyGame()
    spawn(s, 0, 'villager', 3, 3)
    spawn(s, -1, 'sheep', 5, 5).hp = 0
    Object.assign(spawn(s, -1, 'wolf', 6, 5), { act: 'fight' })
    expect(calls(s, 60)).toEqual([])
    const deer = spawn(s, -1, 'deer', 8, 5)
    expect(calls(s, 60, (e) => e !== deer)).toEqual([])
    expect(calls(s, 60)[0]).toEqual({ name: 'deer', x: 8, y: 5 })
  })
})

describe('odkud je zvuk slyšet', () => {
  const cam = { x: 0, y: 0, halfW: 800, halfH: 450, zoom: 1 }

  it('uprostřed naplno, vlevo zleva, za okrajem slábne až do ticha', () => {
    expect(hear(cam, 0, 0)).toEqual({ gain: 1, pan: 0, dull: 0 })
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

  it('nikdy nehraje víc hlasů, než je dovoleno, ani v jedné skupině', () => {
    const v = new Voices()
    const all = (Object.keys(MIX) as SoundName[]).filter((n) => MIX[n].max < 9)
    const live = new Map<number, SoundName>()
    for (let t = 0; t < 60; t++) {
      for (const n of all) {
        const got = v.admit(n, 0.5, 100, t * 0.3)
        if (got?.evict !== undefined) live.delete(got.evict)
        if (got) live.set(got.id, n)
      }
      expect(v.count(t * 0.3)).toBeLessThanOrEqual(MAX_VOICES)
      expect(live.size).toBe(v.count(t * 0.3))
    }
    for (const [g, max] of Object.entries(GROUP_MAX)) expect([...live.values()].filter((n) => MIX[n].group === g).length, g).toBeLessThanOrEqual(max)
  })

  it('bližší rána vytlačí vzdálenou, slabší už se nevejde', () => {
    const v = new Voices()
    const blows = ['sword', 'spear', 'punch', 'hit_wood'] as const
    for (let t = 0; t < 10; t++) for (const b of blows) v.admit(b, 0.3, 100, t * 0.2)
    expect(v.admit('sword_flesh', 0.2, 1, 5)).toBeNull()
    expect(v.admit('sword_flesh', 0.9, 1, 5)?.evict).toBeDefined()
  })

  it('opakovaný zvuk se unaví a po chvíli ticha zase osvěží', () => {
    const v = new Voices()
    const soft = Array.from({ length: 12 }, (_, i) => v.admit('chop', 1, 0.1, i * 0.3)!.soft)
    expect(soft[0]).toBe(1)
    for (let i = 1; i < soft.length; i++) expect(soft[i]).toBeLessThanOrEqual(soft[i - 1])
    expect(soft.at(-1)).toBeGreaterThanOrEqual(0.5)
    expect(v.admit('chop', 1, 0.1, 10)!.soft).toBe(1)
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

describe('relikvie', () => {
  it('zvednutí je slyšet, nošení a odložení v klášteře ne (o tom je zpráva)', () => {
    const s = emptyGame()
    const monk = spawn(s, 1, 'monk', 5, 5)
    expect(names(s, () => (monk.relics = 1))).toEqual(['relic_pickup'])
    expect(names(s, () => (monk.x = 6))).toEqual([])
    expect(names(s, () => (monk.relics = 0))).toEqual([])
  })
})

describe('výběr a rozkazy', () => {
  it('výběr zní podle toho, kdo je vybraný', () => {
    const s = emptyGame()
    const [v, sol, tc] = [spawn(s, 0, 'villager', 1, 1), spawn(s, 0, 'soldier', 2, 1), spawn(s, 0, 'townCenter', 8, 8)]
    expect(selectSound([v])).toBe('select_villager')
    expect(selectSound([v, sol])).toBe('select_soldier')
    expect(selectSound([tc])).toBe('select_hall')
    const riders = [spawn(s, 0, 'knight', 1, 2), spawn(s, 0, 'knight', 1, 3)]
    expect(selectSound([v, sol, ...riders])).toBe('select_horse')
    expect(selectSound([spawn(s, 0, 'house', 12, 12, 5)])).toBe('click')
    expect(selectSound([])).toBeNull()
  })

  it('vlastní ovce při výběru zabečí, divoké a mrtvé zvíře jen cvakne, lidé mají přednost', () => {
    const s = emptyGame()
    const [sheep, turkey, wild, wolf, v] = [spawn(s, 0, 'sheep', 1, 1), spawn(s, 0, 'turkey', 2, 1), spawn(s, -1, 'sheep', 3, 1), spawn(s, -1, 'wolf', 4, 1), spawn(s, 0, 'villager', 5, 1)]
    expect([sheep, turkey, wild, wolf].map((e) => selectSound([e]))).toEqual(['select_sheep', 'select_turkey', 'click', 'click'])
    expect(selectSound([sheep, turkey, v])).toBe('select_villager')
    sheep.hp = 0
    expect(selectSound([sheep])).toBe('click')
  })

  it('rozkaz zní podle příkazu a podle toho, kdo ho dostal', () => {
    const s = emptyGame()
    const [v, rider, monk] = (['villager', 'knight', 'monk'] as const).map((k, i) => spawn(s, 0, k, i, 1).id)
    const said = (c: Parameters<typeof orderSound>[0]) => orderSound(c, s.entities)
    expect(said({ type: 'move', ids: [v], tx: 1, ty: 1 })).toBe('order_move')
    expect(said({ type: 'move', ids: [rider], tx: 1, ty: 1 })).toBe('order_ride')
    expect(said({ type: 'gather', ids: [v], gx: 1, gy: 1 })).toBe('order_gather')
    expect(said({ type: 'attack', ids: [rider], targetId: 2 })).toBe('order_attack')
    expect(said({ type: 'attack', ids: [monk], targetId: 2 })).toBe('order_monk')
    expect(said({ type: 'stance', ids: [rider], stance: 'stand' })).toBe('order_stance')
    expect(said({ type: 'guard', ids: [rider], targetId: v })).toBe('order_ride')
    expect(said({ type: 'resign', player: 0 })).toBeNull()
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
