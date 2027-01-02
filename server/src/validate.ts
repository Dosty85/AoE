import { BUILDING_KINDS } from '@shared/data/buildings'
import { OFFERINGS } from '@shared/data/nature'
import { TECH_IDS } from '@shared/data/techs'
import { UNIT_KINDS } from '@shared/data/units'
import { GIFTS } from '@shared/sim/market'
import { GOODS } from '@shared/sim/state'
import { FORMATIONS } from '@shared/sim/formation'
import { STANCES } from '@shared/sim/stance'
import { Command, canQueue } from '@shared/sim/step'

// Vše od klienta je nedůvěryhodné: typy v TypeScriptu tady nic nezaručují.
const MAX_IDS = 400
const RESOURCES = ['wood', 'food', 'gold', 'stone'] as const
const ACTS = ['offer', 'accept', 'decline', 'cancel'] as const
const MAX_COORD = 1000

type Raw = Record<string, unknown>

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null
const isId = (v: unknown): v is number => Number.isSafeInteger(v)
const isCoord = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= MAX_COORD
const isIds = (v: unknown): v is number[] => Array.isArray(v) && v.length <= MAX_IDS && v.every(isId)
const oneOf = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T)

/** Příkaz složený jen ze známých a ověřených polí, nebo null. */
export function parseCommand(c: unknown): Command | null {
  const cmd = isRaw(c) ? parse(c) : null
  if (!cmd || (c as Raw).queue === undefined) return cmd
  // zařadit do fronty jde jen rozkaz jednotkám
  return (c as Raw).queue === true && canQueue(cmd) ? { ...cmd, queue: true } : null
}

function parse(c: Raw): Command | null {
  switch (c.type) {
    case 'move':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'move', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'gather':
      return isIds(c.ids) && isCoord(c.gx) && isCoord(c.gy) ? { type: 'gather', ids: c.ids, gx: c.gx, gy: c.gy } : null
    case 'relic':
      return isIds(c.ids) && isCoord(c.gx) && isCoord(c.gy) ? { type: 'relic', ids: c.ids, gx: c.gx, gy: c.gy } : null
    case 'attack':
      return isIds(c.ids) && isId(c.targetId) ? { type: 'attack', ids: c.ids, targetId: c.targetId } : null
    case 'train':
      return isId(c.buildingId) && oneOf(UNIT_KINDS, c.unit) ? { type: 'train', buildingId: c.buildingId, unit: c.unit } : null
    case 'build':
      // hráče doplní místnost podle spojení
      return isIds(c.ids) && oneOf(BUILDING_KINDS, c.kind) && isCoord(c.gx) && isCoord(c.gy)
        ? { type: 'build', player: -1, ids: c.ids, kind: c.kind, gx: c.gx, gy: c.gy }
        : null
    case 'buildLine':
      return isIds(c.ids) && oneOf(BUILDING_KINDS, c.kind) && isCoord(c.gx) && isCoord(c.gy) && isCoord(c.tx) && isCoord(c.ty)
        ? { type: 'buildLine', player: -1, ids: c.ids, kind: c.kind, gx: c.gx, gy: c.gy, tx: c.tx, ty: c.ty }
        : null
    case 'garrison':
      return isIds(c.ids) && isId(c.targetId) ? { type: 'garrison', ids: c.ids, targetId: c.targetId } : null
    case 'visit':
      if (!isIds(c.ids) || !isId(c.targetId) || (c.gift !== undefined && !oneOf(OFFERINGS, c.gift))) return null
      return { type: 'visit', ids: c.ids, targetId: c.targetId, ...(c.gift && { gift: c.gift }) }
    case 'ungarrison':
      if (!isId(c.id) || (c.who !== undefined && !isIds(c.who))) return null
      return { type: 'ungarrison', id: c.id, ...(c.who && { who: c.who }) }
    case 'bell':
      return typeof c.on === 'boolean' ? { type: 'bell', player: -1, on: c.on } : null
    case 'unload':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'unload', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'trade':
      return oneOf(GOODS, c.goods) && typeof c.buy === 'boolean' ? { type: 'trade', player: -1, goods: c.goods, buy: c.buy } : null
    case 'attackMove':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'attackMove', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'patrol':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'patrol', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'attackGround':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'attackGround', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'guard':
      return isIds(c.ids) && isId(c.targetId) ? { type: 'guard', ids: c.ids, targetId: c.targetId } : null
    case 'stance':
      return isIds(c.ids) && oneOf(STANCES, c.stance) ? { type: 'stance', ids: c.ids, stance: c.stance } : null
    case 'formation':
      return isIds(c.ids) && oneOf(FORMATIONS, c.formation) ? { type: 'formation', ids: c.ids, formation: c.formation } : null
    case 'stop':
      return isIds(c.ids) ? { type: 'stop', ids: c.ids } : null
    case 'assist':
      return isIds(c.ids) && isId(c.buildingId) ? { type: 'assist', ids: c.ids, buildingId: c.buildingId } : null
    case 'research':
      return isId(c.buildingId) && oneOf(TECH_IDS, c.tech) ? { type: 'research', buildingId: c.buildingId, tech: c.tech } : null
    case 'cancelTrain':
      return isId(c.buildingId) && isId(c.index) ? { type: 'cancelTrain', buildingId: c.buildingId, index: c.index } : null
    case 'rally':
      return isId(c.buildingId) && isCoord(c.gx) && isCoord(c.gy)
        ? { type: 'rally', buildingId: c.buildingId, gx: c.gx, gy: c.gy }
        : null
    case 'lock':
      return isId(c.id) && typeof c.on === 'boolean' ? { type: 'lock', id: c.id, on: c.on } : null
    case 'demolish':
      return isId(c.id) ? { type: 'demolish', id: c.id } : null
    case 'diplomacy':
      return isId(c.to) && oneOf(ACTS, c.act) ? { type: 'diplomacy', player: -1, to: c.to, act: c.act } : null
    case 'gift':
      return isId(c.to) && oneOf(RESOURCES, c.goods) && oneOf(GIFTS, c.amount) ? { type: 'gift', player: -1, to: c.to, goods: c.goods, amount: c.amount } : null
    case 'resign':
      return { type: 'resign', player: -1 }
    default:
      return null
  }
}
