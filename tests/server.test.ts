import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer, request, Server } from 'node:http'
import { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { CIVS } from '@shared/civs'
import { MAX_SEED } from '@shared/lobby'
import { ClientMsg, PROTOCOL, ServerMsg } from '@shared/protocol'
import { matchMap } from '@shared/sim/setup'
import { knownTo, seesTile } from '@shared/sim/sight'
import { GameState, createState, spawn } from '@shared/sim/state'
import { SnapshotDecoder } from '@shared/snapshot'
import { Gateway, LIMITS } from '../server/src/gateway'
import { parseMessage } from '../server/src/messages'
import { createStaticHandler } from '../server/src/static'
import { parseCommand } from '../server/src/validate'

type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

/** Hráč s náhradou WebSocketu. Mluví s bránou stejně jako prohlížeč. */
class Player {
  readyState = 1
  bufferedAmount = 0 // kolik bajtů si klient ještě nevyzvedl
  sent: ServerMsg[] = []
  readonly accepted: boolean

  constructor(
    private gate: Gateway,
    ip = '1.1.1.1',
  ) {
    this.accepted = gate.connect(this, ip)
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  close(): void {
    if (this.readyState !== 1) return
    this.readyState = 3
    this.gate.disconnect(this)
  }
  say(msg: ClientMsg): this {
    this.gate.receive(this, JSON.stringify(msg))
    return this
  }
  hello(token?: string): this {
    return this.say({ t: 'hello', v: PROTOCOL, token })
  }
  all<T extends ServerMsg['t']>(t: T): Of<T>[] {
    return this.sent.filter((m): m is Of<T> => m.t === t)
  }
  last<T extends ServerMsg['t']>(t: T): Of<T> {
    return this.all(t).at(-1)!
  }
  get room() {
    return this.last('room').room
  }
  /** Stav, který si klient složil ze všech zpráv zápasu. */
  get view(): GameState {
    const state = createState(matchMap(this.last('init').settings))
    const decoder = new SnapshotDecoder(this.last('init').you)
    for (const m of this.all('snap')) decoder.apply(state, m)
    return state
  }
  get texts(): string[] {
    return this.all('chat').map((m) => m.line.text)
  }
}

interface Inside {
  rooms: Map<string, { room: { match: { state: GameState; queue: unknown[] } } }>
}

let time = 0
let gate: Gateway
let ips = 0
beforeEach(() => {
  time = 0
  gate = new Gateway(() => time)
})

const player = (ip = `10.0.0.${ips++}`): Player => new Player(gate, ip).hello()
const seconds = (n: number): void => {
  for (let i = 0; i < n * 20; i++) {
    time += 50
    gate.tick()
  }
}
const host = (name = 'Eva', ip?: string): Player => player(ip).say({ t: 'create', name })
const guest = (h: Player, name = 'Petr'): Player => player().say({ t: 'join', code: h.room.code, name })
const running = (): [Player, Player] => {
  const h = host().say({ t: 'map', seed: 1 }) // pevná mapa, ať test nezávisí na náhodě
  const g = guest(h).say({ t: 'me', ready: true })
  h.say({ t: 'start' })
  return [h, g]
}
const matchOf = (p: Player) => (gate as unknown as Inside).rooms.get(p.room.code)!.room.match
const stateOf = (p: Player): GameState => matchOf(p).state

describe('spojení', () => {
  it('stará verze klienta se dozví, že má obnovit stránku', () => {
    const p = new Player(gate).say({ t: 'hello', v: 'jiná' })
    expect(p.sent).toEqual([{ t: 'version' }])
    expect(p.readyState).toBe(3)
  })

  it('bez představení se nic nestane a po chvíli spojení skončí', () => {
    const p = new Player(gate).say({ t: 'create', name: 'Eva' })
    expect(p.sent).toEqual([])
    seconds(11)
    expect(p.readyState).toBe(3)
  })

  it('z jedné adresy se nepřipojí neomezeně hráčů', () => {
    const all = Array.from({ length: LIMITS.connectionsPerIp + 1 }, () => new Player(gate, '2.2.2.2'))
    expect(all.map((p) => p.accepted).filter(Boolean)).toHaveLength(LIMITS.connectionsPerIp)
    expect(new Player(gate, '3.3.3.3').accepted).toBe(true)
  })

  it('kdo zahltí server zprávami, toho odpojí', () => {
    const p = player()
    for (let i = 0; i < 500; i++) p.say({ t: 'rooms' })
    expect(p.readyState).toBe(3)
    expect(p.all('rooms').length).toBeLessThan(100)
  })
})

describe('místnosti', () => {
  it('dva hráči se sejdou podle kódu a vidí totéž', () => {
    const h = host()
    const g = player().say({ t: 'join', code: ` ${h.room.code.toLowerCase()} `, name: 'Petr' })
    expect(h.room).toEqual(g.room)
    expect([h.last('room').you, g.last('room').you]).toEqual([0, 1])
    expect(g.room.slots.slice(0, 2).map((s) => s.name)).toEqual(['Eva', 'Petr'])
  })

  it('víc zápasů běží vedle sebe a neovlivní se', () => {
    const [a] = running()
    const [b] = running()
    expect(a.room.code).not.toBe(b.room.code)
    stateOf(a).players[0].wood = 777
    gate.tick()
    expect(a.view.players[0].wood).toBe(777)
    expect(b.view.players[0].wood).not.toBe(777)
  })

  it('v seznamu jsou jen veřejné místnosti, kam se dá přijít', () => {
    const h = host()
    host('Jan').say({ t: 'map', listed: false })
    running()
    const p = player().say({ t: 'rooms' })
    expect(p.last('rooms').rooms).toMatchObject([{ code: h.room.code, host: 'Eva', players: 1, max: 8 }])
  })

  it('do neznámé, plné ani rozehrané místnosti se nepřijde', () => {
    const [h] = running()
    expect(player().say({ t: 'join', code: 'XXXXX', name: 'a' }).last('error').text).toContain('není')
    expect(guest(h).last('error').text).toContain('hraje')
    const full = host()
    for (const name of 'bcdefgh') guest(full, name)
    expect(guest(full).last('error').text).toContain('plná')
  })

  it('z jedné adresy nejde založit neomezeně místností', () => {
    for (let i = 0; i < LIMITS.roomsPerIp; i++) host('a', '5.5.5.5')
    expect(host('a', '5.5.5.5').last('error').text).toContain('moc místností')
    expect(host('a', '6.6.6.6').all('room')).toHaveLength(1)
  })

  it('opuštěná místnost zmizí a hráč může založit další', () => {
    const h = host().say({ t: 'leave' })
    gate.tick()
    expect(gate.list()).toEqual([])
    expect(h.say({ t: 'create', name: 'Eva' }).all('joined')).toHaveLength(2)
  })
})

describe('rozhovor', () => {
  it('zprávu dostanou všichni a kdo přijde později, dočte se ji', () => {
    const h = host().say({ t: 'chat', text: '  ahoj\n<b>lidi</b> ' })
    const g = guest(h)
    expect(g.last('joined').chat).toContainEqual({ from: { name: 'Eva', color: 0 }, text: 'ahoj <b>lidi</b>' })
    g.say({ t: 'chat', text: 'x'.repeat(900) })
    expect(h.texts.at(-1)).toHaveLength(200)
  })

  it('prázdnou zprávu zahodí a rychlé psaní zastaví', () => {
    const h = host()
    const before = h.texts.length
    h.say({ t: 'chat', text: ' \u200b ' })
    expect(h.texts).toHaveLength(before)
    for (let i = 0; i < 20; i++) h.say({ t: 'chat', text: 'spam' })
    expect(h.texts.filter((t) => t === 'spam').length).toBeLessThan(6)
    expect(h.last('error').text).toContain('rychle')
  })
})

describe('začátek zápasu', () => {
  it('všichni dostanou stejné nastavení a každý své místo', () => {
    const h = host()
    const jan = guest(h, 'Jan')
    const g = guest(h).say({ t: 'me', ready: true, civ: 'mayans' })
    h.say({ t: 'slot', index: 3, type: 'bot', level: 'hard' })
    h.say({ t: 'start' })
    expect(h.all('init')).toHaveLength(0) // Jan ještě není připravený
    jan.close()
    h.say({ t: 'slot', index: 1, type: 'closed' })
    h.say({ t: 'start' })
    expect(h.last('init').settings).toEqual(g.last('init').settings)
    expect(h.last('init').settings.players).toMatchObject([
      { name: 'Eva', bot: null },
      { name: 'Petr', civ: 'mayans', bot: null },
      { name: 'Počítač 4', bot: 'hard' },
    ])
    expect([h.last('init').you, g.last('init').you]).toEqual([0, 1])
  })

  it('Brňané proti Pražákům je derby', () => {
    const derby = 'Derby. Hosté ať parkují na okraji.'
    const h = host().say({ t: 'me', civ: 'brnane' })
    const g = guest(h).say({ t: 'me', ready: true, civ: 'prazaci' })
    h.say({ t: 'start' })
    expect(g.texts.at(-1)).toBe(derby)
    expect(running()[0].texts).not.toContain(derby)
  })

  it('kdo místnost nezaložil, zápas nespustí', () => {
    const h = host()
    const g = guest(h).say({ t: 'me', ready: true })
    g.say({ t: 'start' })
    expect(g.all('init')).toHaveLength(0)
  })
})

describe('zápas', () => {
  it('hráč pohne svou jednotkou, cizí ne', () => {
    const [h] = running()
    gate.tick()
    const start = h.view.entities
    const mine = start.find((e) => e.owner === 0 && e.kind === 'villager')!
    const foreign = stateOf(h).entities.find((e) => e.owner === 1 && e.kind === 'villager')!
    const { x, y } = foreign
    h.say({ t: 'cmd', cmd: { type: 'move', ids: [mine.id, foreign.id], tx: 24, ty: 24 } })
    seconds(1)
    const now = (id: number) => h.view.entities.find((e) => e.id === id)!
    expect([now(mine.id).x, now(mine.id).y]).not.toEqual([mine.x, mine.y])
    expect([foreign.x, foreign.y]).toEqual([x, y])
    expect([start.some((e) => e.owner === 1), now(foreign.id)]).toEqual([false, undefined]) // soupeř je v mlze
  })

  it('nejde útočit na vlastní jednotky', () => {
    const [h] = running()
    gate.tick()
    const [v, w] = h.view.entities.filter((e) => e.owner === 0 && e.kind === 'villager')
    h.say({ t: 'cmd', cmd: { type: 'attack', ids: [v.id], targetId: w.id } })
    seconds(5)
    expect(h.view.entities.find((e) => e.id === w.id)!.hp).toBe(w.maxHp)
  })

  it('příkazy nad limit se zahodí', () => {
    const [h] = running()
    const id = stateOf(h).entities.find((e) => e.owner === 0 && e.kind === 'villager')!.id
    for (let i = 0; i < 70; i++) h.say({ t: 'cmd', cmd: { type: 'move', ids: [id], tx: 5, ty: 5 } })
    expect(matchOf(h).queue).toHaveLength(40)
  })

  it('když se někdo vzdá, ostatní se to dozví', () => {
    const [h, g] = running()
    g.say({ t: 'cmd', cmd: { type: 'resign', player: 0 } })
    expect(h.texts.at(-1)).toBe('Petr se vzdává.')
  })

  it('chyba v jednom zápase nechá ostatní běžet', () => {
    const [a] = running()
    const [b] = running()
    stateOf(a).entities = null as never
    gate.tick()
    expect(a.last('gone')).toBeTruthy()
    expect(b.all('snap')).toHaveLength(1)
  })
})

describe('výpadek a návrat', () => {
  it('hráč se vrátí na své místo a dozví se o vytěžených zdrojích', () => {
    const [h, g] = running()
    const s = stateOf(h)
    // jeden strom vytěžený na očích, druhý v mlze
    const woods = s.map.tiles.flatMap((t, i) => (t.resource === 'wood' ? [i] : []))
    const seen = (i: number): boolean => seesTile(s, 1, i % s.map.size, Math.floor(i / s.map.size))
    const [near, far] = [woods.find(seen)!, woods.find((i) => !seen(i))!]
    for (const i of [near, far]) Object.assign(s.map.tiles[i], { resource: null, amount: 0 })
    seconds(1)
    g.close()
    expect(h.texts.at(-1)).toBe('Petr vypadl, čeká se')
    expect(h.room.slots[1].online).toBe(false)
    seconds(100)
    const back = new Player(gate).hello(g.last('joined').token)
    expect(back.last('init')).toMatchObject({ you: 1, depleted: [near] })
    expect(h.room.slots[1].online).toBe(true)
    expect(h.texts.at(-1)).toBe('Petr je zpátky.')
    seconds(1)
    // po návratu vidí totéž co předtím, soupeře dál ne
    expect(back.view.entities.map((e) => e.id)).toEqual(knownTo(s, 1).map((e) => e.id))
    expect(back.view.entities.every((e) => e.owner !== 0)).toBe(true)
    expect(back.view.map.tiles[far].resource).toBe('wood')
    expect(back.view.fog!.explored).toEqual(s.fog!.explored.map((bits) => bits & 2))
    expect(back.view.players[1].wood).toBe(Math.floor(stateOf(h).players[1].wood))
  })

  it('po dvou minutách se místo uvolní', () => {
    const [h, g] = running()
    g.close()
    seconds(121)
    expect(h.room.slots[1].type).toBe('open')
    expect(new Player(gate).hello(g.last('joined').token).sent.at(-1)).toEqual({ t: 'gone' })
  })

  it('zápas bez lidí minutu stojí a pak zmizí', () => {
    const [h, g] = running()
    seconds(1)
    const { token } = h.last('joined')
    h.close()
    g.close()
    const { tick } = stateOf(h)
    seconds(50)
    expect(stateOf(h).tick).toBe(tick)
    const back = new Player(gate).hello(token)
    expect(back.last('init').you).toBe(0)
    back.close()
    seconds(61)
    expect(new Player(gate).hello(token).sent.at(-1)).toEqual({ t: 'gone' })
  })

  it('stejný klíč z druhé záložky převezme místo té první', () => {
    const h = host()
    const second = new Player(gate).hello(h.last('joined').token)
    expect(h.sent.at(-1)).toEqual({ t: 'replaced' })
    expect(h.readyState).toBe(3)
    expect(second.room.slots[0].online).toBe(true)
    second.say({ t: 'chat', text: 'tady' })
    expect(second.texts.at(-1)).toBe('tady')
  })

  it('zakladatel má chvíli na obnovení stránky, pak práva přejdou', () => {
    const h = host()
    const g = guest(h)
    h.close()
    seconds(5)
    expect(g.room.host).toBe(0)
    seconds(6)
    expect(g.room.host).toBe(1)
  })
})

describe('spojenci a rozhovor', () => {
  /** Zápas čtyř hráčů v daném režimu. */
  const four = (mode: 'two' | 'ffa', lock = true): Player[] => {
    const h = host('Eva').say({ t: 'map', seed: 1, size: 72, lock })
    const rest = ['Petr', 'Jana', 'Ota'].map((n) => guest(h, n))
    h.say({ t: 'map', mode })
    rest.forEach((p) => p.say({ t: 'me', ready: true }))
    h.say({ t: 'start' })
    seconds(0.1)
    expect(h.all('init')).toHaveLength(1)
    return [h, ...rest]
  }
  const got = (all: Player[], text: string): number[] => all.flatMap((p, i) => (p.texts.includes(text) ? [i] : []))

  it('zprávu spojencům dostane jen druhý z týmu, soupeřům jen soupeři', () => {
    const all = four('two')
    all[0].say({ t: 'chat', text: 'kudy', channel: 'allies' })
    all[0].say({ t: 'chat', text: 'vzdejte se', channel: 'foes' })
    all[0].say({ t: 'chat', text: 'ahoj' })
    expect(got(all, 'kudy')).toEqual([0, 1])
    expect(got(all, 'vzdejte se')).toEqual([0, 2, 3])
    expect(got(all, 'ahoj')).toEqual([0, 1, 2, 3])
    expect(all[1].all('chat').find((m) => m.line.text === 'kudy')!.line).toEqual({ from: { name: 'Eva', color: all[0].room.slots[0].color }, text: 'kudy', channel: 'allies' })
  })

  it('kdo spojence nemá, zprávu neodešle a dozví se proč', () => {
    const all = four('ffa')
    all[0].say({ t: 'chat', text: 'tajné', channel: 'allies' })
    expect(got(all, 'tajné')).toEqual([])
    expect(all[0].last('error').text).toBe('Mezi spojenci není nikdo, kdo by si zprávu přečetl.')
  })

  it('vypovězený ani padlý spojenec už kanál nečte', () => {
    const all = four('ffa', false)
    const deal = (from: number, to: number, act: 'offer' | 'accept' | 'cancel') => {
      all[from].say({ t: 'cmd', cmd: { type: 'diplomacy', player: 0, to, act } })
      seconds(0.1)
    }
    deal(0, 1, 'offer')
    deal(1, 0, 'accept')
    deal(0, 2, 'offer')
    deal(2, 0, 'accept')
    all[0].say({ t: 'chat', text: 'jedna', channel: 'allies' })
    expect(got(all, 'jedna')).toEqual([0, 1, 2])
    deal(1, 0, 'cancel')
    all[0].say({ t: 'chat', text: 'dva', channel: 'allies' })
    expect(got(all, 'dva')).toEqual([0, 2])
    all[2].say({ t: 'cmd', cmd: { type: 'resign', player: 2 } })
    seconds(0.1)
    all[0].say({ t: 'chat', text: 'tři', channel: 'allies' })
    all[2].say({ t: 'chat', text: 'vidím je', channel: 'allies' })
    expect([got(all, 'tři'), got(all, 'vidím je')]).toEqual([[], []])
  })

  it('po návratu dostane jen to, co směl vidět', () => {
    const all = four('two')
    all[0].say({ t: 'chat', text: 'tajné', channel: 'allies' })
    all[0].say({ t: 'chat', text: 'veřejné' })
    const back = (p: Player): string[] => {
      const { token } = p.last('joined')
      p.close()
      return new Player(gate, `10.1.0.${ips++}`).hello(token).last('joined').chat.map((l) => l.text)
    }
    expect(back(all[2])).toEqual(expect.arrayContaining(['veřejné']))
    expect(back(all[3])).not.toContain('tajné')
    expect(back(all[1])).toContain('tajné')
  })

  it('za jiného se jednat nedá a spojencův dům nejde napadnout ani rozkazem', () => {
    const all = four('ffa', false)
    all[2].say({ t: 'cmd', cmd: { type: 'diplomacy', player: 0, to: 1, act: 'offer' } })
    seconds(0.1)
    expect(stateOf(all[0]).offers.map((o) => [o.from, o.to])).toEqual([[2, 1]])
    for (const cmd of [
      { type: 'diplomacy', to: 1, act: 'bribe' },
      { type: 'diplomacy', to: '1', act: 'offer' },
      { type: 'gift', to: 1, goods: 'wood', amount: 1e6 },
      { type: 'gift', to: 1, goods: 'iron', amount: 100 },
    ]) expect(parseCommand(cmd)).toBe(null)
  })

  it('tým vyhraje společně a místnost vypíše oba', () => {
    const all = four('two')
    for (const p of [all[2], all[3]]) p.say({ t: 'cmd', cmd: { type: 'resign', player: 0 } })
    seconds(0.1)
    expect(all[1].view).toMatchObject({ over: true, winners: [0, 1] })
    expect(all[3].view.summary!.players).toHaveLength(4)
    expect(all[0].texts.at(-1)).toBe('Zápas skončil, vítězové: Eva, Petr.')
  })
})

describe('po zápase', () => {
  it('stejní lidé jsou zpátky v místnosti a můžou hrát odvetu', () => {
    const [h, g] = running()
    const { seed } = h.room
    gate.tick()
    stateOf(h).entities = stateOf(h).entities.filter((e) => e.owner === 0)
    gate.tick()
    expect(h.view).toMatchObject({ over: true, winners: [0] })
    expect(h.texts.at(-1)).toBe('Zápas skončil, vítěz: Eva.')
    expect(h.room.phase).toBe('lobby')
    expect(h.room.seed).not.toBe(seed)
    g.say({ t: 'me', ready: true })
    h.say({ t: 'start' })
    gate.tick()
    expect(g.all('init')).toHaveLength(2)
    expect(g.last('snap')).toMatchObject({ full: true })
    expect(g.last('snap').over).toBe(undefined)
  })
})

describe('rozbitý nebo zlomyslný klient', () => {
  it('chyba při zpracování zprávy nechá server i ostatní zápasy běžet', () => {
    const [a] = running()
    const [b] = running()
    stateOf(a).entities = null as never
    a.say({ t: 'cmd', cmd: { type: 'stop', ids: [1] } })
    expect(a.last('gone')).toBeTruthy()
    gate.tick()
    expect(b.all('snap')).toHaveLength(1)
  })

  it('vzdát se jde jednou, další pokusy nezahltí rozhovor', () => {
    const h = host().say({ t: 'map', seed: 1 })
    const rest = [guest(h, 'Petr'), guest(h, 'Jana')]
    for (const p of rest) p.say({ t: 'me', ready: true })
    h.say({ t: 'start' })
    for (let i = 0; i < 10; i++) rest[0].say({ t: 'cmd', cmd: { type: 'resign', player: 0 } })
    seconds(1)
    rest[0].say({ t: 'cmd', cmd: { type: 'resign', player: 0 } })
    expect(h.texts.filter((t) => t === 'Petr se vzdává.')).toHaveLength(1)
    expect(stateOf(h).players.map((p) => p.out)).toEqual([false, true, false])
  })

  it('pomalému klientovi se změny sloučí, nakonec vidí totéž', () => {
    const [h] = running()
    seconds(1)
    const before = h.all('snap').length
    const id = stateOf(h).entities.find((e) => e.owner === 0 && e.kind === 'villager')!.id
    h.say({ t: 'cmd', cmd: { type: 'move', ids: [id], tx: 24, ty: 24 } })
    h.bufferedAmount = 200_000
    seconds(3)
    expect(h.all('snap')).toHaveLength(before)
    h.bufferedAmount = 0
    gate.tick()
    expect(h.all('snap')).toHaveLength(before + 1)
    const real = stateOf(h).entities.find((e) => e.id === id)!
    expect(h.view.entities.find((e) => e.id === id)!.x).toBeCloseTo(real.x, 1)
  })

  it('výsledek zápasu dostane i pomalý klient', () => {
    const [h, g] = running()
    seconds(1)
    h.bufferedAmount = 200_000
    g.say({ t: 'cmd', cmd: { type: 'resign', player: 1 } })
    seconds(1)
    expect(h.last('snap').over).toBeTruthy()
  })

  it('kdo nic nečte, toho odpojí, ať zprávy nerostou v paměti', () => {
    const p = player()
    p.bufferedAmount = 50_000_000
    p.say({ t: 'rooms' })
    expect([p.readyState, p.all('rooms')]).toEqual([3, []])
  })

  it('zápasy nejde zakládat pořád dokola ani po novém připojení', () => {
    let started = 0
    for (let i = 0; i < 20; i++) {
      const h = host('Eva', '7.7.7.7').say({ t: 'slot', index: 1, type: 'bot' }).say({ t: 'start' })
      started += h.all('init').length
      h.say({ t: 'leave' }).close()
      gate.tick()
    }
    expect(started).toBeGreaterThan(3)
    expect(started).toBeLessThan(10)
    seconds(30)
    expect(host('Eva', '7.7.7.7').say({ t: 'slot', index: 1, type: 'bot' }).say({ t: 'start' }).all('init')).toHaveLength(1)
  })

  it('velké rozkazy se rozloží do kroků, provedou se ale všechny a popořadě', () => {
    const [h] = running()
    const s = stateOf(h)
    const { x, y } = s.map.starts[0]
    const ids = Array.from({ length: 200 }, () => spawn(s, 0, 'soldier', x + 3, y + 3).id)
    for (let i = 0; i < 30; i++) h.say({ t: 'cmd', cmd: { type: 'move', ids, tx: 10 + i, ty: 24 } })
    gate.tick()
    const waiting = matchOf(h).queue.length
    expect(waiting).toBeGreaterThan(10)
    expect(waiting).toBeLessThan(30)
    seconds(20)
    expect(matchOf(h).queue).toHaveLength(0)
    const ends = ids.map((id) => s.entities.find((e) => e.id === id)!).map((e) => e.path.at(-1) ?? e)
    expect(ends.reduce((sum, p) => sum + p.x, 0) / ends.length).toBeGreaterThan(33)
  })

  it('rozkaz, který počkal, už neplatí pro jednotku, která mezitím přešla jinam', () => {
    const [h] = running()
    const s = stateOf(h)
    const man = s.entities.find((e) => e.owner === 0 && e.kind === 'villager')!
    h.say({ t: 'cmd', cmd: { type: 'move', ids: [man.id], tx: 24, ty: 24 } })
    man.owner = 1
    gate.tick()
    expect(man.path).toEqual([])
  })
})

describe('zakladatel', () => {
  it('když odejde, zatímco je druhý bez spojení, převezme místnost ten, kdo se vrátí', () => {
    const h = host()
    const g = guest(h)
    const { token } = g.last('joined')
    g.close()
    h.say({ t: 'leave' })
    const back = new Player(gate).hello(token)
    seconds(1)
    expect(back.room.host).toBe(1)
  })

  it('když se nevrací, převezme místnost i ten, kdo se připojil až po jeho lhůtě', () => {
    const h = host()
    const g = guest(h)
    const { token } = g.last('joined')
    h.close()
    g.close()
    seconds(15)
    const back = new Player(gate).hello(token)
    seconds(1)
    expect(back.room.host).toBe(1)
  })
})

describe('vadné zprávy', () => {
  it.each([
    null,
    'move',
    {},
    { type: 'nuke' },
    { type: 'move', ids: null, tx: 1, ty: 1 },
    { type: 'move', ids: ['1'], tx: 1, ty: 1 },
    { type: 'move', ids: [1], tx: null, ty: 1 },
    { type: 'move', ids: [1], tx: 1e9, ty: 1 },
    { type: 'move', ids: Array(1000).fill(1), tx: 1, ty: 1 },
    { type: 'build', kind: 'xxx', gx: 5, gy: 5 },
    { type: 'build', kind: 'constructor', gx: 5, gy: 5 },
    { type: 'build', kind: 'house', gx: 5.5, gy: 5 },
    { type: 'train', buildingId: 1, unit: 'dragon' },
    { type: 'attack', ids: [1] },
  ])('příkaz %j zahodí', (raw) => {
    expect(parseCommand(raw)).toBe(null)
  })

  it('platný příkaz propustí', () => {
    const cmd = { type: 'gather', ids: [4, 5], gx: 3, gy: 7 }
    expect(parseCommand(cmd)).toEqual(cmd)
  })

  it.each([
    'null',
    '{',
    '5',
    '{"t":"cmd"}',
    '{"t":"toString"}',
    '{"t":"hello","v":1}',
    '{"t":"create"}',
    '{"t":"create","name":"a","civ":"atlantis"}',
    '{"t":"create","name":"a","civ":"constructor"}',
    '{"t":"create","name":"a","color":8}',
    '{"t":"join","code":5,"name":"a"}',
    '{"t":"me","ready":"ano"}',
    '{"t":"me","civ":null}',
    '{"t":"map","mapType":"moon"}',
    '{"t":"map","size":50}',
    '{"t":"map","size":"48"}',
    `{"t":"map","seed":${MAX_SEED + 1}}`,
    '{"t":"slot","index":8,"type":"bot"}',
    '{"t":"slot","index":1,"type":"human"}',
    '{"t":"slot","index":1,"type":"bot","level":"god"}',
    '{"t":"chat","text":["a"]}',
    '{"t":"chat","text":"a","channel":"spies"}',
    '{"t":"map","mode":"chaos"}',
    '{"t":"me","team":5}',
  ])('text %s nevyhodí výjimku', (text) => {
    expect(parseMessage(text)).toBe(null)
  })

  it('z platné zprávy zbudou jen známá pole', () => {
    expect(parseMessage('{"t":"me","name":"Eva","host":true,"color":2}')).toEqual({ t: 'me', name: 'Eva', color: 2 })
  })
})

describe('soubory', () => {
  let server: Server
  let port = 0
  const js = 'console.log(1)\n'.repeat(200)

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aoe-'))
    mkdirSync(join(dir, 'assets'))
    mkdirSync(join(dir, 'sprites'))
    writeFileSync(join(dir, 'index.html'), '<h1>hra</h1>')
    writeFileSync(join(dir, 'assets/index-abc.js'), js)
    writeFileSync(join(dir, 'sprites/world.webp'), 'obrázek')
    mkdirSync(join(dir, 'music'))
    writeFileSync(join(dir, 'music/pochod.mp3'), '0123456789')
    server = createServer(createStaticHandler(dir))
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    port = (server.address() as AddressInfo).port
  })
  afterAll(() => void server.close())

  // fetch by sám rozbaloval a upravoval adresu
  const get = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; headers: Record<string, unknown>; body: Buffer }>((done, fail) => {
      request({ port, host: '127.0.0.1', path, headers }, (res) => {
        const parts: Buffer[] = []
        res.on('data', (d) => parts.push(d))
        res.on('end', () => done({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts) }))
      })
        .on('error', fail)
        .end()
    })

  it('soubory s otiskem si prohlížeč nechá napořád, index vždy ověří', async () => {
    expect((await get('/assets/index-abc.js')).headers['cache-control']).toContain('immutable')
    expect((await get('/sprites/world.webp?v=1a2b')).headers['cache-control']).toContain('immutable')
    expect((await get('/sprites/world.webp')).headers['cache-control']).toBe('no-cache')
    expect((await get('/?hra=ABCDE&v=1')).headers['cache-control']).toBe('no-cache')
  })

  it('nezměněný soubor se neposílá znovu', async () => {
    const { headers } = await get('/sprites/world.webp')
    const again = await get('/sprites/world.webp', { 'If-None-Match': String(headers.etag) })
    expect([again.status, again.body.length]).toEqual([304, 0])
  })

  it('skripty posílá zabalené, obrázky ne', async () => {
    const packed = await get('/assets/index-abc.js', { 'Accept-Encoding': 'gzip, br' })
    expect(packed.headers['content-encoding']).toBe('br')
    expect(brotliDecompressSync(packed.body).toString()).toBe(js)
    expect((await get('/sprites/world.webp', { 'Accept-Encoding': 'br' })).headers['content-encoding']).toBe(undefined)
  })

  it('hudbu posílá i po částech, Safari ji jinak nepřehraje', async () => {
    const part = async (range: string) => {
      const { status, headers, body } = await get('/music/pochod.mp3?v=1', { Range: range })
      return [status, headers['content-range'], body.toString()]
    }
    expect(await part('bytes=0-1')).toEqual([206, 'bytes 0-1/10', '01'])
    expect(await part('bytes=7-')).toEqual([206, 'bytes 7-9/10', '789'])
    expect(await part('bytes=-3')).toEqual([206, 'bytes 7-9/10', '789'])
    expect(await part('bytes=8-99')).toEqual([206, 'bytes 8-9/10', '89'])
    expect(await part('bytes=10-')).toEqual([416, 'bytes */10', ''])
    const whole = await get('/music/pochod.mp3?v=1')
    expect([whole.status, whole.body.toString(), whole.headers['content-type']]).toEqual([200, '0123456789', 'audio/mpeg'])
    expect(whole.headers['cache-control']).toContain('immutable')
    expect((await get('/music/pochod.mp3', { 'If-None-Match': String(whole.headers.etag) })).status).toBe(304)
    expect((await get('/music/jiny.mp3')).status).toBe(404)
  })

  it('chybějící soubor je 404, vadná adresa 400 a ven ze složky se nedostane', async () => {
    expect((await get('/assets/stary.js')).status).toBe(404)
    expect((await get('/%')).status).toBe(400)
    expect((await get('/a%00.js')).status).toBe(400)
    expect((await get('/..%2f..%2fetc/passwd')).status).toBe(403)
  })
})

describe('pauza ve více lidech', () => {
  const two = (): [Player, Player] => {
    const h = host('Eva')
    const g = guest(h, 'Petr').say({ t: 'me', ready: true })
    h.say({ t: 'start' })
    seconds(0.2)
    return [h, g]
  }

  it('zastaví ji kdokoli, všichni vidí kdo, a pustit ji může i ten druhý', () => {
    const [h, g] = two()
    const { tick } = stateOf(h)
    g.say({ t: 'pause', on: true })
    expect([h.last('paused').by, g.last('paused').by]).toEqual(['Petr', 'Petr'])
    expect(h.texts.at(-1)).toBe('Petr hru pozastavuje.')
    seconds(3)
    expect(stateOf(h).tick).toBe(tick)
    h.say({ t: 'pause', on: false })
    expect(g.last('paused').by).toBe(null)
    seconds(1)
    expect(stateOf(h).tick).toBe(tick + 20)
  })

  it('v pauze chodí připomínka, ať klient nemá spojení za ztracené, a jde psát', () => {
    const [h, g] = two()
    h.say({ t: 'pause', on: true })
    const before = g.sent.length
    seconds(4)
    expect(g.sent.length - before).toBe(4)
    g.say({ t: 'chat', text: 'kafe?' })
    expect(h.texts.at(-1)).toBe('kafe?')
  })

  it('příkaz zadaný v pauze se provede až po ní', () => {
    const [h] = two()
    h.say({ t: 'pause', on: true })
    h.say({ t: 'cmd', cmd: { type: 'resign', player: 0 } })
    seconds(2)
    expect(stateOf(h).players[0].out).toBeFalsy()
    h.say({ t: 'pause', on: false })
    seconds(0.1)
    expect(h.view.over).toBe(true)
  })

  it('kdo se vrátí do pozastavené hry, vidí mapu i kdo ji zastavil', () => {
    const [h, g] = two()
    h.say({ t: 'pause', on: true })
    const { token } = g.last('joined')
    g.close()
    seconds(200) // na vypadlého se čeká, dokud pauza trvá
    const back = new Player(gate, '10.9.0.1').hello(token)
    expect(back.last('paused').by).toBe('Eva')
    expect(back.view.entities.some((e) => e.owner === 1 && e.kind === 'townCenter')).toBe(true)
    back.say({ t: 'pause', on: false })
    seconds(0.2)
    expect(back.last('paused').by).toBe(null)
  })

  it('padlý pauzu nedá a po odchodu posledního hrajícího se hra rozběhne', () => {
    const all = ['Petr', 'Jana'].reduce((l, n) => [...l, guest(l[0], n)], [host('Eva')])
    all.slice(1).forEach((p) => p.say({ t: 'me', ready: true }))
    all[0].say({ t: 'map', size: 72 })
    all.slice(1).forEach((p) => p.say({ t: 'me', ready: true }))
    all[0].say({ t: 'start' })
    seconds(0.1)
    all[2].say({ t: 'cmd', cmd: { type: 'resign', player: 2 } })
    seconds(0.1)
    all[2].say({ t: 'pause', on: true })
    expect(all[0].all('paused')).toEqual([])
    all[0].say({ t: 'pause', on: true })
    all[0].close()
    all[1].close()
    seconds(0.1)
    expect(all[2].last('paused').by).toBe(null)
  })

  it('zastavovat dokola nejde', () => {
    const [h] = two()
    for (let i = 0; i < 6; i++) h.say({ t: 'pause', on: true }).say({ t: 'pause', on: false })
    expect(h.last('error').text).toContain('Moc pauz')
    expect(h.last('paused').by).toBe(null)
  })
})

describe('volby před startem', () => {
  it('náhodný národ se vylosuje až při startu a místnost ho neprozradí', () => {
    const h = host('Eva').say({ t: 'me', civ: 'random' })
    h.say({ t: 'slot', index: 1, type: 'bot', civ: 'random' }).say({ t: 'start' })
    expect(h.room.slots.slice(0, 2).map((s) => s.civ)).toEqual(['random', 'random'])
    for (const p of h.last('init').settings.players) expect(Object.keys(CIVS)).toContain(p.civ)
  })

  it('osm hráčů s volbami rozehraje, nesmysl neprojde', () => {
    const h = host('Eva').say({ t: 'map', size: 96, pop: 300, stock: 'high', era: 'castle', allTechs: true, lock: false })
    for (let index = 1; index < 8; index++) h.say({ t: 'slot', index, type: 'bot' })
    h.say({ t: 'start' })
    seconds(0.1)
    expect(h.last('init').settings).toMatchObject({ pop: 300, stock: 'high', era: 'castle', allTechs: true, diplomacy: 'free' })
    expect(h.view.players).toHaveLength(8)
    for (const bad of [{ pop: 250 }, { stock: 'zlato' }, { era: 'toString' }, { lock: 1 }]) expect(parseMessage(JSON.stringify({ t: 'map', ...bad }))).toBe(null)
  })

  it('server pustí jen známé hodnoty', () => {
    expect(parseMessage('{"t":"map","nature":"high","legends":true,"mood":"show"}')).not.toBeNull()
    expect(parseMessage('{"t":"map","nature":"hodne"}')).toBeNull()
    for (const bad of [{ legends: 'ano' }, { mood: 'toString' }]) expect(parseMessage(JSON.stringify({ t: 'map', ...bad }))).toBeNull()
  })
})
