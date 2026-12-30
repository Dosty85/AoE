import { PanKey } from '../render/camera'
import { IdleWho } from './selection'

// Klávesy se čtou podle polohy (e.code), česká klávesnice má prohozené Y a Z a číslice se Shiftem.

export interface KeyPress {
  code: string
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}

export type KeyAction =
  | { type: 'slot'; index: number; many: boolean } // pole v panelu příkazů
  | { type: 'group'; op: 'set' | 'add' | 'recall'; n: number }
  | { type: 'idle'; who: IdleWho }
  | { type: 'townCenter' | 'cancel' | 'demolish' }
  | ViewAction

/** Klávesy, které se netýkají výběru. */
export type ViewAction = { type: 'lastEvent' | 'pause' | 'menu' | 'diplomacy' | 'civs' | 'help' }
const VIEW_ACTIONS: readonly string[] = ['lastEvent', 'pause', 'menu', 'diplomacy', 'civs', 'help'] satisfies ViewAction['type'][]

export const isViewAction = (a: KeyAction): a is ViewAction => VIEW_ACTIONS.includes(a.type)

const SLOTS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV']
const REMOVE = 14 // rozpuštění a zboření: písmeno vedle ostatních by se snadno zmáčklo omylem

export const FIXED: Record<string, KeyAction> = {
  KeyH: { type: 'townCenter' },
  Period: { type: 'idle', who: 'villager' },
  Comma: { type: 'idle', who: 'military' },
  Space: { type: 'lastEvent' },
  Escape: { type: 'cancel' },
  Delete: { type: 'demolish' },
  KeyP: { type: 'pause' },
  F1: { type: 'help' },
  F2: { type: 'civs' },
  F4: { type: 'diplomacy' },
  F10: { type: 'menu' },
}

const ARROWS: Record<string, PanKey> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
const WASD: Record<string, PanKey> = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }

export const cameraKey = (code: string, wasd: boolean): PanKey | null => ARROWS[code] ?? (wasd ? WASD[code] : null) ?? null

/** Klávesa pole v panelu příkazů, null když ji zabrala kamera. */
export const slotKey = (index: number, wasd: boolean): string | null =>
  index === REMOVE ? 'Delete' : wasd && SLOTS[index] in WASD ? null : SLOTS[index]

export function keyAction(k: KeyPress, wasd: boolean): KeyAction | null {
  if (k.meta) return null
  const digit = /^Digit([1-9])$/.exec(k.code)
  if (digit) {
    // Ctrl+číslo může patřit prohlížeči nebo ploše, Alt je náhrada
    const op = k.ctrl || k.alt ? 'set' : k.shift ? 'add' : 'recall'
    return { type: 'group', op, n: Number(digit[1]) }
  }
  if (k.ctrl || k.alt) return null
  const index = SLOTS.indexOf(k.code)
  if (index >= 0) return slotKey(index, wasd) ? { type: 'slot', index, many: k.shift } : null
  return FIXED[k.code] ?? null
}

/** Rozložení klávesnice, pokud ho prohlížeč prozradí (e.code -> znak). */
export type KeyLayout = { get(code: string): string | undefined } | null

export const keyLabel = (code: string, layout: KeyLayout): string =>
  code === 'Delete' ? 'DEL' : (layout?.get(code) ?? code.replace(/^Key/, '')).toUpperCase()
