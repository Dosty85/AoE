import { describe, expect, it } from 'vitest'
import { KeyPress, cameraKey, keyAction, keyLabel, slotKey } from '../client/src/input/hotkeys'

const press = (code: string, mods: Partial<KeyPress> = {}): KeyPress => ({ code, ctrl: false, alt: false, shift: false, meta: false, ...mods })
const act = (code: string, mods: Partial<KeyPress> = {}, wasd = false) => keyAction(press(code, mods), wasd)

describe('zkratky', () => {
  it.each([
    ['KeyH', { type: 'townCenter' }],
    ['Period', { type: 'idle', who: 'villager' }],
    ['Comma', { type: 'idle', who: 'military' }],
    ['Space', { type: 'lastEvent' }],
    ['Escape', { type: 'cancel' }],
    ['Delete', { type: 'demolish' }],
    ['KeyP', { type: 'pause' }],
    ['F1', { type: 'help' }],
    ['F2', { type: 'civs' }],
    ['F4', { type: 'diplomacy' }],
    ['F10', { type: 'menu' }],
    ['KeyQ', { type: 'slot', index: 0, many: false }],
    ['KeyG', { type: 'slot', index: 9, many: false }],
    ['KeyB', null], // vedle V, překlep by rozpustil vesničana
    ['KeyJ', null],
  ])('%s', (code, action) => {
    expect(act(code)).toEqual(action)
  })

  it('Shift u pole panelu znamená pětkrát', () => {
    expect(act('KeyQ', { shift: true })).toEqual({ type: 'slot', index: 0, many: true })
  })

  it('skupiny: Ctrl nebo Alt uloží, Shift přidá, samotná číslice vyvolá', () => {
    expect(act('Digit3', { ctrl: true })).toEqual({ type: 'group', op: 'set', n: 3 })
    expect(act('Digit3', { alt: true })).toEqual({ type: 'group', op: 'set', n: 3 })
    expect(act('Digit3', { shift: true })).toEqual({ type: 'group', op: 'add', n: 3 })
    expect(act('Digit3')).toEqual({ type: 'group', op: 'recall', n: 3 })
    expect(act('Digit0')).toBe(null)
  })

  it('zkratky prohlížeče nechá být', () => {
    expect(act('KeyR', { ctrl: true })).toBe(null)
    expect(act('KeyQ', { meta: true })).toBe(null)
    expect(act('Digit1', { meta: true })).toBe(null)
  })

  it('s kamerou na WASD tahle písmena příkazy nespouštějí', () => {
    expect(act('KeyW', {}, true)).toBe(null)
    expect(act('KeyQ', {}, true)).toMatchObject({ type: 'slot' })
    expect(slotKey(1, true)).toBe(null)
    expect(slotKey(1, false)).toBe('KeyW')
  })

  it('rozpuštění a zboření má jen Delete', () => {
    expect(slotKey(14, false)).toBe('Delete')
    expect(slotKey(14, true)).toBe('Delete')
    expect(keyLabel('Delete', null)).toBe('DEL')
  })

  it('kameru vedou šipky vždy, WASD jen podle nastavení', () => {
    expect(cameraKey('ArrowLeft', false)).toBe('left')
    expect(cameraKey('KeyA', false)).toBe(null)
    expect(cameraKey('KeyA', true)).toBe('left')
    expect(cameraKey('KeyS', true)).toBe('down')
  })

  it('popisek ukazuje písmeno podle skutečné klávesnice', () => {
    expect(keyLabel('KeyZ', null)).toBe('Z')
    expect(keyLabel('KeyZ', new Map([['KeyZ', 'y']]))).toBe('Y')
  })
})
