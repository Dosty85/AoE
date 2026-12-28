import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, MapType, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { mainTarget } from '@shared/sim/ai/army'
import { choice } from '@shared/sim/ai/choice'
import { split } from '@shared/sim/ai/economy'
import { forecast } from '@shared/sim/ai/forecast'
import { keepsWay } from '@shared/sim/ai/ground'
import { wishes } from '@shared/sim/ai/plan'
import { isFighter } from '@shared/sim/ai/roles'
import { benefit } from '@shared/sim/ai/progress'
import { temperOf } from '@shared/sim/ai/profile'
import { look } from '@shared/sim/ai/view'
import { createMatch } from '@shared/sim/setup'
import { allied, joinTeams } from '@shared/sim/diplomacy'
import { GameState, addPlayer, entityById, isWorker, spawn } from '@shared/sim/state'
import { buildingDef } from '@shared/sim/stats'
import { Command, applyCommand, step } from '@shared/sim/step'
import { authorize } from '../server/src/authorize'
import { emptyGame, putResource } from './helpers'

type Who = Difficulty | null

function setup(bots: Who[], seed = 1000, mapType: MapType = 'arabia'): MatchSettings {
  const players = bots.map((bot, i) => ({ name: `Hráč ${i + 1}`, civ: 'britons', color: i, bot }))
  return defaultSettings({ seed, mapType, players })
}

function play(state: GameState, settings: MatchSettings, minutes: number, each?: () => void): void {
  const end = state.tick + minutes * 60 * SIM_HZ
  while (!state.over && state.tick < end) {
    runBots(state, settings)
    step(state, SIM_DT)
    each?.()
  }
}

const of = (s: GameState, owner: number, kind: string) => s.entities.filter((e) => e.owner === owner && e.kind === kind)
const print = (s: GameState): string => JSON.stringify([s.tick, s.players, s.entities])

describe('počítačový soupeř', () => {
  it('za člověka nehraje', () => {
    const settings = setup([null, 'hard'])
    const s = createMatch(settings)
    play(s, settings, 1)
    expect(s.players[0]).toMatchObject({ wood: 200, food: 200 })
    expect(of(s, 1, 'villager').length).toBeGreaterThan(8)
  })

  it('stejný zápas dopadne vždy stejně, i když vedle běží jiný', () => {
    const settings = setup(['hard', 'medium'])
    const other = setup(['easy', 'hard'], 7, 'yucatan')
    const [a, b, c] = [createMatch(settings), createMatch(settings), createMatch(other)]
    play(a, settings, 2.5)
    play(b, settings, 2.5, () => {
      runBots(c, other)
      step(c, SIM_DT)
    })
    expect(print(a)).toBe(print(b))
  })

  it('posílá jen příkazy, které by server dovolil i člověku', () => {
    const settings = setup(['hard', 'medium'])
    const s = createMatch(settings)
    let sent = 0
    const refused: Command[] = []
    while (s.tick < 4 * 60 * SIM_HZ) {
      runBots(s, settings, (cmd, player) => {
        sent++
        const safe = authorize(s, cmd, player)
        if (JSON.stringify(safe) !== JSON.stringify(cmd)) refused.push(cmd)
        applyCommand(s, cmd)
      })
      step(s, SIM_DT)
    }
    expect(sent).toBeGreaterThan(100)
    expect(refused).toEqual([])
  })

  it('rozjede hospodářství a vesničané se neflákají', () => {
    const settings = setup(['medium', null])
    const s = createMatch(settings)
    let idle = 0
    let all = 0
    play(s, settings, 4, () => {
      for (const e of s.entities) {
        if (!isWorker(e) || e.owner !== 0) continue
        all++
        if (e.task === 'idle' && !e.path.length) idle++
      }
    })
    expect(of(s, 0, 'villager').length).toBeGreaterThanOrEqual(20)
    expect(s.entities.filter((e) => e.owner === 0 && isFighter(e.kind)).length).toBeGreaterThanOrEqual(5)
    expect(of(s, 0, 'house').length).toBeGreaterThan(4)
    expect(idle / all).toBeLessThan(0.05)
  })

  it('střední dojde do feudálního věku a vylepší pěchotu', () => {
    const settings = setup([null, 'medium'])
    const s = createMatch(settings)
    play(s, settings, 5)
    expect(s.players[1].age).toBe('feudal')
    expect(s.players[1].techs).toContain('up:manAtArms')
  })

  it.each<Difficulty>(['easy', 'medium', 'hard'])('%s porazí nečinného hráče do 15 minut', (bot) => {
    const settings = setup([null, bot])
    const s = createMatch(settings)
    play(s, settings, 15)
    expect(s.winners).toEqual([1])
  })

  it('střední porazí lehkého a těžký středního', () => {
    for (const [bots, winner] of [[['medium', 'easy'], 0], [['medium', 'hard'], 1]] as [Who[], number][]) {
      const settings = setup(bots, 8919, 'rivers')
      const s = createMatch(settings)
      play(s, settings, 25)
      expect(s.winners).toEqual([winner])
    }
  })

  it('ve dvou proti dvěma na spojence nikdy neútočí', () => {
    const settings = { ...setup(['medium', 'hard', 'medium', 'hard']), teams: [1, 1, 2, 2] }
    const s = createMatch(settings)
    let hits = 0
    let betrayals = 0
    play(s, settings, 6.5, () => {
      for (const e of s.entities) {
        const foe = e.target === null ? undefined : entityById(s, e.target)
        if (!foe || foe.owner === e.owner) continue
        hits++
        if (allied(s, e.owner, foe.owner)) betrayals++
      }
    })
    expect(hits).toBeGreaterThan(100)
    expect(betrayals).toBe(0)
  })

  it('na ostrovech hospodaří a vojsko mu neuvázne na břehu', () => {
    const settings = setup(['hard', 'easy'], 5, 'islands')
    const s = createMatch(settings)
    play(s, settings, 3)
    expect(of(s, 0, 'villager').length).toBeGreaterThan(12)
    play(s, settings, 5)
    expect(of(s, 0, 'transportShip').length + s.entities.filter((e) => e.owner === 0 && e.x > s.map.size / 2 && e.y > s.map.size / 2).length).toBeGreaterThan(0)
  })

  it('přemýšlení je levné', () => {
    const settings = setup(['hard', 'hard', 'hard', 'hard'])
    const s = createMatch(settings)
    let ms = 0
    while (s.tick < 4 * 60 * SIM_HZ) {
      const t = performance.now()
      runBots(s, settings)
      ms += performance.now() - t
      step(s, SIM_DT)
    }
    expect(ms / s.tick).toBeLessThan(0.9) // cíl je 0,3 ms, zbytek je rezerva na vytížený stroj
  })
})

describe('rozhodnutí v konkrétní situaci', () => {
  const settings = setup(['hard', null])
  const think = (s: GameState, secs: number): void => {
    for (let i = 0; i < secs * SIM_HZ; i++) {
      runBots(s, settings)
      step(s, SIM_DT)
    }
  }

  /** Základna počítače vlevo nahoře a cizí Town Center v protějším rohu. */
  function base(): GameState {
    const s = emptyGame(48)
    spawn(s, 0, 'townCenter', 8, 8)
    spawn(s, 1, 'townCenter', 42, 42)
    for (let y = 4; y < 12; y++) putResource(s.map, 3, y, 'wood', 1000)
    for (let x = 4; x < 12; x++) putResource(s.map, x, 13, 'food', 1000)
    return s
  }

  it('vesničané před přesilou utečou a po boji se vrátí k práci', () => {
    const s = base()
    putResource(s.map, 20, 30, 'food', 1000)
    const crew = [0, 1].map((i) => spawn(s, 0, 'villager', 20 + i, 28))
    const raid = [0, 1, 2, 3].map((i) => spawn(s, 1, 'soldier', 24 + (i % 2), 28 + i))
    think(s, 1)
    for (const w of crew) {
      const end = w.path[w.path.length - 1]
      expect(Math.hypot(end.x - 24, end.y - 28)).toBeGreaterThan(8)
    }
    for (const r of raid) r.hp = 0
    think(s, 20)
    expect(crew.every((w) => w.task === 'gather' || w.task === 'build')).toBe(true)
  })

  it('na osamělého vojáka se vesničané sejdou', () => {
    const s = base()
    for (let i = 0; i < 10; i++) spawn(s, 0, 'villager', 20 + (i % 5), 24 + Math.floor(i / 5))
    const lone = spawn(s, 1, 'soldier', 24, 28)
    think(s, 1)
    expect(s.entities.filter((e) => e.owner === 0 && e.target === lone.id).length).toBeGreaterThanOrEqual(8)
  })

  it('vojsko běží bránit základnu', () => {
    const s = base()
    const men = [0, 1, 2, 3, 4, 5].map((i) => spawn(s, 0, 'soldier', 14 + i, 16))
    spawn(s, 1, 'soldier', 5, 5)
    think(s, 1)
    expect(men.every((m) => m.task === 'attackMove' || m.target !== null)).toBe(true)
  })

  it('jde napřed po Town Center, pak po zbytku až do poslední budovy', () => {
    const s = base()
    const hidden = spawn(s, 1, 'house', 2, 45)
    const view = () => look(s, 0, 'hard', () => {})
    const [center] = of(s, 1, 'townCenter')
    expect(mainTarget(view(), 1)).toBe(center)
    center.hp = 0
    expect(mainTarget(view(), 1)).toBe(hidden)
    hidden.hp = 0
    expect(mainTarget(view(), 1)).toBeNull()
  })

  it('napadenému spojenci pošle část vojska', () => {
    const s = emptyGame(48)
    addPlayer(s)
    const teams = { ...setup(['hard', null, null]), teams: [1, 1, 2] }
    s.teams = teams.teams
    joinTeams(s)
    spawn(s, 0, 'townCenter', 8, 8)
    spawn(s, 1, 'townCenter', 40, 8)
    spawn(s, 2, 'townCenter', 40, 42)
    const men = Array.from({ length: 10 }, (_, i) => spawn(s, 0, 'soldier', 12 + (i % 5), 12 + (i >> 2)))
    spawn(s, 2, 'soldier', 38, 12)
    for (let i = 0; i < SIM_HZ; i++) {
      runBots(s, teams)
      step(s, SIM_DT)
    }
    const sent = men.filter((m) => m.dest && m.dest.x > 30)
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.length).toBeLessThanOrEqual(5)
  })

  it('osamělý otrava u základny útok nezdrží', () => {
    const s = base()
    for (let i = 0; i < 40; i++) spawn(s, 0, 'soldier', 14 + (i % 8), 16 + Math.floor(i / 8))
    spawn(s, 1, 'soldier', 6, 5).hp = 500
    s.tick = 6 * 60 * SIM_HZ
    think(s, 3)
    expect(look(s, 0, 'hard', () => {}).mem.waves.length).toBe(1)
  })

  it('za nepřítelem, ke kterému se nedá dojít, neposílá nikoho', () => {
    const s = base()
    for (let i = 0; i < 48; i++) s.map.tiles[30 * 48 + i].blocked = true
    for (let i = 0; i < 40; i++) spawn(s, 0, 'soldier', 14 + (i % 8), 16 + Math.floor(i / 8))
    s.tick = 6 * 60 * SIM_HZ
    think(s, 3)
    expect(look(s, 0, 'hard', () => {}).mem.waves).toEqual([])
  })

  it('v aréně vyjde branou a soupeři prorazí hradbu', () => {
    const settings = setup([null, 'medium'], 3, 'arena')
    const s = createMatch(settings)
    const walls = s.entities.filter((e) => e.owner === 0 && ['stoneWall', 'gate'].includes(e.kind)).length
    expect(walls).toBeGreaterThan(0)
    play(s, settings, 12)
    expect(s.winners).toEqual([1])
  })

  it('divočina není nepřítel a ovce není vojsko', () => {
    const s = base()
    spawn(s, -1, 'boar', 12, 8)
    spawn(s, 1, 'sheep', 12, 9)
    spawn(s, 0, 'sheep', 12, 10)
    const v = look(s, 0, 'hard', () => {})
    expect(v.foes.map((f) => f.kind)).toEqual(['townCenter'])
    expect(v.army).toEqual([])
  })

  it('ovce u Town Center vesničané snědí', () => {
    const s = base()
    s.players[0].wood = 0
    const flock = [0, 1].map((i) => spawn(s, 0, 'sheep', 12, 7 + i))
    for (let i = 0; i < 4; i++) spawn(s, 0, 'villager', 11, 5 + i)
    think(s, 25)
    expect(flock.some((f) => f.hp <= 0)).toBe(true)
  })

  it('za zavřenou hradbou jde napřed po zdi', () => {
    const s = base()
    for (let i = 36; i < 48; i++) {
      spawn(s, 1, 'stoneWall', i, 36)
      if (i > 36) spawn(s, 1, 'stoneWall', 36, i)
    }
    expect(mainTarget(look(s, 0, 'hard', () => {}), 1)?.kind).toBe('stoneWall')
  })

  it('beranidla buší do Town Center, i když se kolem bojuje', () => {
    const s = base()
    const [center] = of(s, 1, 'townCenter')
    const ram = spawn(s, 0, 'batteringRam', 38, 40)
    const men = Array.from({ length: 8 }, (_, i) => spawn(s, 0, 'soldier', 36 + (i % 4), 38 + (i >> 2)))
    look(s, 0, 'hard', () => {}).mem.waves.push({ ids: [ram, ...men].map((m) => m.id), foe: 1, phase: 'assault', stage: { x: 36, y: 38 }, since: 0 })
    spawn(s, 1, 'soldier', 38, 43)
    think(s, 1)
    expect(ram.target).toBe(center.id)
    expect(men.some((m) => m.target === center.id)).toBe(false)
  })

  it('když dojde divoké jídlo, založí pole a pracuje na nich', () => {
    const s = base()
    for (let x = 4; x < 12; x++) Object.assign(s.map.tiles[13 * 48 + x], { resource: null, amount: 0, blocked: false })
    for (let i = 0; i < 8; i++) spawn(s, 0, 'villager', 10, 4 + i)
    think(s, 60)
    const farms = of(s, 0, 'farm')
    expect(farms.length).toBeGreaterThanOrEqual(2)
    expect(s.entities.filter((e) => e.owner === 0 && e.gather?.farm !== undefined).length).toBeGreaterThanOrEqual(2)
  })

  it('proti jízdě vsadí na kopiníky', () => {
    const s = base()
    spawn(s, 0, 'barracks', 14, 8)
    s.players[0].age = 'castle'
    for (let i = 0; i < 12; i++) spawn(s, 1, 'knight', 30 + (i % 4), 40 + (i >> 2))
    const plan = choice(look(s, 0, 'hard', () => {}))
    expect(plan?.main).toBe('spearman')
    expect(plan?.second).not.toBe('spearman')
  })

  it('proti mečům vsadí na lučištníky, i když na začátku uměl jen domobranu', () => {
    const s = base()
    for (let x = 4; x < 12; x++) putResource(s.map, x, 2, 'gold', 1000)
    spawn(s, 0, 'barracks', 14, 8)
    for (let i = 0; i < 12; i++) spawn(s, 1, 'manAtArms', 12 + (i % 4), 14 + (i >> 2))
    expect(choice(look(s, 0, 'hard', () => {}))).toMatchObject({ main: 'soldier', second: null })
    s.players[0].age = 'feudal'
    s.tick += 60 * SIM_HZ
    const plan = choice(look(s, 0, 'hard', () => {}))
    expect(plan?.main).toBe('archer')
    expect(plan?.second).toBeTruthy()
  })

  /** Základna na mapě, kde už neroste žádný strom. */
  function bare(): GameState {
    const s = base()
    for (const t of s.map.tiles) if (t.resource === 'wood' || t.resource === 'food') Object.assign(t, { resource: null, amount: 0, blocked: false })
    spawn(s, 0, 'barracks', 14, 8)
    s.players[0].age = 'feudal'
    return s
  }

  it('když na lepšího vojáka už nikdy nebude, vezme toho, na kterého zbylo', () => {
    const s = bare()
    Object.assign(s.players[0], { food: 40, wood: 40, gold: 3000 })
    expect(choice(look(s, 0, 'hard', () => {}))?.main).toBe('spearman')
    s.players[0].food = 5
    expect(choice(look(s, 0, 'hard', () => {}))).toBeNull()
  })

  it('než dojde dřevo, postaví tržiště', () => {
    const s = bare()
    Object.assign(s.players[0], { wood: 300, gold: 3000 })
    for (let i = 0; i < 8; i++) spawn(s, 0, 'soldier', 14 + i, 16)
    expect(wishes(look(s, 0, 'hard', () => {})).some((w) => w.cost.wood === buildingDef(s.players[0], 'market').cost.wood)).toBe(true)
  })

  it('vylepšuje jen to, co má vojsko k užitku', () => {
    const s = base()
    spawn(s, 0, 'barracks', 14, 8)
    s.players[0].age = 'feudal'
    for (let i = 0; i < 10; i++) spawn(s, 0, 'soldier', 14 + i, 16)
    const v = look(s, 0, 'hard', () => {})
    expect(benefit(v, 'up:manAtArms')).toBeGreaterThan(140)
    expect(benefit(v, 'forging')).toBeGreaterThan(0)
    expect(benefit(v, 'horseCollar')).toBe(0)
    expect(benefit(v, 'stoneMining')).toBe(0)
  })

  it('při velkém útoku těžký schová vesničany v Town Center a pak je pustí', () => {
    const s = base()
    const [center] = of(s, 0, 'townCenter')
    for (let i = 0; i < 12; i++) spawn(s, 0, 'villager', 11, 3 + i)
    const raid = Array.from({ length: 12 }, (_, i) => spawn(s, 1, 'soldier', 16 + (i % 3), 5 + (i >> 2)))
    think(s, 5)
    expect(center.garrison.length).toBeGreaterThanOrEqual(6)
    for (const r of raid) r.hp = 0
    think(s, 5)
    expect(center.garrison.length).toBe(0)
  })

  it('prohrávající vlnu těžký stáhne', () => {
    const s = base()
    const men = Array.from({ length: 6 }, (_, i) => spawn(s, 0, 'soldier', 30 + i, 38))
    const v = look(s, 0, 'hard', () => {})
    v.mem.waves.push({ ids: men.map((m) => m.id), foe: 1, phase: 'assault', stage: { x: 32, y: 38 }, since: 0 })
    for (let i = 0; i < 20; i++) spawn(s, 1, 'soldier', 34 + (i % 5), 42 + (i % 3))
    think(s, 1)
    const alive = men.filter((m) => m.hp > 0)
    expect(alive.every((m) => m.task === 'idle' && m.path.length > 0)).toBe(true)
    expect(v.mem.waves[0].phase).toBe('retreat')
  })
})

describe('výpočty', () => {
  it('když nemá nikoho a nemá z čeho začít, vzdá se', () => {
    const settings = setup([null, 'easy'])
    const s = emptyGame(30)
    spawn(s, 0, 'townCenter', 5, 5)
    spawn(s, 1, 'townCenter', 24, 24)
    s.players[1].food = 0
    s.tick = 9 * 60 * SIM_HZ
    play(s, settings, 2)
    expect(s.winners).toEqual([0])
  })

  it('odhad střetu', () => {
    const s = emptyGame()
    const men = (n: number, owner: number) => Array.from({ length: n }, () => spawn(s, owner, 'soldier', 5, 5))
    const center = spawn(s, 1, 'townCenter', 12, 12)
    expect(forecast(s, men(10, 0), men(5, 1))).toBeGreaterThan(0.6)
    expect(forecast(s, men(5, 0), men(10, 1))).toBeLessThan(-0.6)
    expect(Math.abs(forecast(s, men(8, 0), men(8, 1)))).toBeLessThan(0.05)
    expect(forecast(s, men(5, 0), [center])).toBeLessThan(0)
    expect(forecast(s, men(20, 0), [center])).toBeGreaterThan(0)
  })

  it('povaha je v zápase stálá a lehký soupeř není útočník', () => {
    const seeds = Array.from({ length: 300 }, (_, i) => i * 7919)
    const drawn = seeds.map((s) => temperOf(s, 1, 'hard'))
    expect(new Set(drawn).size).toBe(3)
    expect(seeds.map((s) => temperOf(s, 1, 'hard'))).toEqual(drawn)
    expect(seeds.some((s) => temperOf(s, 1, 'easy') === 'attacker')).toBe(false)
  })

  it('rozdělení vesničanů podle potřeby', () => {
    expect(split({ food: 300, wood: 100, gold: 0, stone: 0 }, 8)).toEqual({ food: 6, wood: 2, gold: 0, stone: 0 })
    const s = split({ food: 1, wood: 1, gold: 1, stone: 0 }, 10)
    expect(s.food + s.wood + s.gold + s.stone).toBe(10)
  })

  it('budova nezahradí průchod', () => {
    const { map } = emptyGame(9)
    expect(keepsWay(map, 4, 4, 0)).toBe(true)
    for (let y = 0; y < 9; y++) if (y !== 4) putResource(map, 4, y, 'wood')
    expect(keepsWay(map, 4, 4, 0)).toBe(false) // jediná díra v lese
    expect(keepsWay(map, 3, 6, 0)).toBe(true) // u kraje lesa
  })
})
