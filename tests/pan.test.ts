import { expect, it } from 'vitest'
import { panVelocity } from '../client/src/input/pan'
import { PanKey } from '../client/src/render/camera'

const none = new Set<PanKey>()
const edgeLeft = { x: 2, y: 300 }
const s = { cameraSpeed: 2, edgeScroll: true, edgeSpeed: 0.5 }
const go = (keys: ReadonlySet<PanKey>, pointer: { x: number; y: number } | null, over = {}) => panVelocity(keys, pointer, 800, 600, false, { ...s, ...over })

it('klávesy a okraj okna mají každý svou rychlost', () => {
  expect(go(new Set<PanKey>(['right']), null)).toEqual({ x: 2, y: 0 })
  expect(go(none, edgeLeft)).toEqual({ x: -0.5, y: 0 })
})

it('vypnutý okraj okna kamerou nehýbe, klávesy ano', () => {
  expect(go(none, edgeLeft, { edgeScroll: false })).toEqual({ x: 0, y: 0 })
  expect(go(new Set<PanKey>(['up']), edgeLeft, { edgeScroll: false })).toEqual({ x: 0, y: -2 })
})

it('klávesa má přednost před myší u kraje', () => {
  expect(go(new Set<PanKey>(['right']), edgeLeft)).toEqual({ x: 2, y: 0 })
})
