import { Biome, MatchSettings } from '@shared/match'
import { createMatch } from '@shared/sim/setup'
import { MapTile } from '@shared/types'
import { cssColor } from './elements'

const GRASS: Record<Biome, [string, string]> = {
  temperate: ['#6f9c48', '#628d3f'],
  autumn: ['#a39a4a', '#968a40'],
  mediterranean: ['#a8a55c', '#9b9a50'],
  jungle: ['#4f8f45', '#43813c'],
  snow: ['#dfe6ea', '#cfd9df'],
}
const TERRAIN: Record<string, string> = { dirt: '#a5855a', sand: '#d9c58c', water: '#3b78a8' }
const RESOURCE: Record<string, string> = { wood: '#2f5a2a', gold: '#f2c928', stone: '#8d949b', food: '#c2452f' }
const EDGE = 8 // hrana desky pod mapou v px
const BASE_RADIUS = 7

function tileColor(t: MapTile, biome: Biome): string {
  if (t.resource && t.terrain !== 'water') return RESOURCE[t.resource] ?? '#444'
  if (t.terrain === 'grass' || t.terrain === 'grass_dark') return GRASS[biome][t.terrain === 'grass' ? 0 : 1]
  return TERRAIN[t.terrain] ?? '#444'
}

/** Nakreslí skutečnou mapu zápasu tak, jak je natočená ve hře. */
export function drawMapPreview(canvas: HTMLCanvasElement, settings: MatchSettings): void {
  const { map, entities } = createMatch(settings)
  const ratio = canvas.width / canvas.clientWidth || 1
  const width = canvas.width / ratio
  const height = width / 2
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height + EDGE)
  const shape = (color: string, ...points: [number, number][]) => {
    ctx.fillStyle = color
    ctx.beginPath()
    points.forEach(([x, y]) => ctx.lineTo(x, y))
    ctx.fill()
  }
  const hw = width / map.size / 2
  const hh = hw / 2
  const at = (gx: number, gy: number): [number, number] => [width / 2 + (gx - gy) * hw, (gx + gy + 1) * hh]

  const [mid, low] = [height / 2, height / 2 + EDGE]
  shape('#4b3319', [0, mid], [width / 2, 0], [width, mid], [width, low], [width / 2, height + EDGE], [0, low])
  map.tiles.forEach((t, i) => {
    const [x, y] = at(i % map.size, Math.floor(i / map.size))
    // o chlup větší, ať mezi dlaždicemi neprosvítá mřížka
    const [w, d] = [hw + 0.6, hh + 0.4]
    shape(tileColor(t, map.biome), [x, y - d], [x + w, y], [x, y + d], [x - w, y])
  })

  for (const e of entities) {
    if (e.kind !== 'townCenter') continue
    ctx.beginPath()
    ctx.arc(...at(e.x, e.y), BASE_RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = cssColor(settings.players[e.owner].color)
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#fff6dc'
    ctx.stroke()
  }
}
