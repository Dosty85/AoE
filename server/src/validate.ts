import type { BuildingKind, UnitKind } from '@shared/sim/state'
import type { Command } from '@shared/sim/step'

// Vše od klienta je nedůvěryhodné: typy v TypeScriptu tady nic nezaručují.
const MAX_IDS = 400
const MAX_COORD = 1000
const UNITS: readonly UnitKind[] = ['villager', 'soldier']
const BUILDINGS: readonly BuildingKind[] = ['townCenter', 'house', 'barracks']

type Raw = Record<string, unknown>

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null
const isId = (v: unknown): v is number => Number.isSafeInteger(v)
const isCoord = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= MAX_COORD
const isIds = (v: unknown): v is number[] => Array.isArray(v) && v.length <= MAX_IDS && v.every(isId)
const oneOf = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T)

/** Příkaz složený jen ze známých a ověřených polí, nebo null. */
export function parseCommand(c: unknown): Command | null {
  if (!isRaw(c)) return null
  switch (c.type) {
    case 'move':
      return isIds(c.ids) && isCoord(c.tx) && isCoord(c.ty) ? { type: 'move', ids: c.ids, tx: c.tx, ty: c.ty } : null
    case 'gather':
      return isIds(c.ids) && isCoord(c.gx) && isCoord(c.gy) ? { type: 'gather', ids: c.ids, gx: c.gx, gy: c.gy } : null
    case 'attack':
      return isIds(c.ids) && isId(c.targetId) ? { type: 'attack', ids: c.ids, targetId: c.targetId } : null
    case 'train':
      return isId(c.buildingId) && oneOf(UNITS, c.unit) ? { type: 'train', buildingId: c.buildingId, unit: c.unit } : null
    case 'build':
      // hráče doplní místnost podle spojení
      return oneOf(BUILDINGS, c.kind) && isCoord(c.gx) && isCoord(c.gy)
        ? { type: 'build', player: -1, kind: c.kind, gx: c.gx, gy: c.gy }
        : null
    default:
      return null
  }
}

/** Text zprávy od klienta -> příkaz, nebo null když nedává smysl. */
export function parseMessage(text: string): Command | null {
  try {
    const msg: unknown = JSON.parse(text)
    return isRaw(msg) && msg.t === 'cmd' ? parseCommand(msg.cmd) : null
  } catch {
    return null
  }
}
