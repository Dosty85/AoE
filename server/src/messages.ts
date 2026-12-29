import { isCivChoice } from '@shared/civs'
import { MAX_SEED } from '@shared/lobby'
import { ERAS, FOGS, MAP_SIZES, MAPS, MAX_PLAYERS, MODES, MOODS, NATURES, PLAYER_COLORS, POP_LIMITS, SPEEDS, STOCKS, TEAMS } from '@shared/match'
import { CHANNELS, ClientMsg } from '@shared/protocol'
import { parseCommand } from './validate'

// Vše od klienta je nedůvěryhodné. Zpráva se skládá jen ze známých polí, jedno vadné ji zahodí celou.

type Check = (v: unknown) => boolean
type Shape = Record<string, Check>

const MAX_TEXT = 1000 // delší text ani nečistit, na délku ho zkrátí až cleanText
const text: Check = (v) => typeof v === 'string' && v.length <= MAX_TEXT
const whole = (max: number): Check => (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max
const flag: Check = (v) => typeof v === 'boolean'
const keyOf = (o: object): Check => (v) => typeof v === 'string' && Object.hasOwn(o, v)
const oneOf = (...list: string[]): Check => (v) => list.includes(v as string)
const maybe = (check: Check): Check => (v) => v === undefined || check(v)

const civ = maybe((v) => typeof v === 'string' && isCivChoice(v))
const color = maybe(whole(PLAYER_COLORS.length - 1))

const team = maybe((v) => v === null || TEAMS.includes(v as 1))

const SHAPES: Record<Exclude<ClientMsg['t'], 'cmd'>, Shape> = {
  hello: { v: text, token: maybe(text) },
  rooms: {},
  create: { name: text, civ, color },
  join: { code: text, name: text, civ, color },
  leave: {},
  start: {},
  pause: { on: flag },
  chat: { text, channel: maybe(oneOf(...CHANNELS)) },
  me: { name: maybe(text), civ, color, team, ready: maybe(flag) },
  map: {
    mapType: maybe(keyOf(MAPS)),
    size: maybe((v) => typeof v === 'number' && Object.hasOwn(MAP_SIZES, v)),
    seed: maybe(whole(MAX_SEED)),
    listed: maybe(flag),
    wonders: maybe(flag),
    mode: maybe(keyOf(MODES)),
    victory: maybe(oneOf('shared', 'single')),
    fog: maybe(keyOf(FOGS)),
    speed: maybe(keyOf(SPEEDS)),
    lock: maybe(flag),
    pop: maybe((v) => POP_LIMITS.includes(v as 200)),
    stock: maybe(keyOf(STOCKS)),
    era: maybe(keyOf(ERAS)),
    allTechs: maybe(flag),
    nature: maybe(keyOf(NATURES)),
    legends: maybe(flag),
    mood: maybe(keyOf(MOODS)),
  },
  slot: {
    index: whole(MAX_PLAYERS - 1),
    type: oneOf('open', 'closed', 'bot'),
    level: maybe(oneOf('beginner', 'easy', 'medium', 'hard')),
    civ,
    color,
    team,
  },
}

/** Text od klienta -> ověřená zpráva, nebo null když nedává smysl. */
export function parseMessage(raw: string): ClientMsg | null {
  let msg: Record<string, unknown>
  try {
    msg = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof msg !== 'object' || msg === null || typeof msg.t !== 'string') return null
  if (msg.t === 'cmd') {
    const cmd = parseCommand(msg.cmd)
    return cmd && { t: 'cmd', cmd }
  }
  if (!Object.hasOwn(SHAPES, msg.t)) return null
  const out: Record<string, unknown> = { t: msg.t }
  for (const [key, check] of Object.entries(SHAPES[msg.t as keyof typeof SHAPES])) {
    if (!check(msg[key])) return null
    if (msg[key] !== undefined) out[key] = msg[key]
  }
  return out as ClientMsg
}
