import { Sprite } from 'pixi.js'
import { Sprites } from '../render/sprites'

export function showSprite(art: Sprites, s: Sprite, name: string): void {
  const p = art.get(name)
  if (s.texture === p.texture) return
  s.texture = p.texture
  s.anchor.set(p.anchorX, p.anchorY)
  s.scale.set(p.scale)
}

export function makeSprite(art: Sprites, name: string, x = 0, y = 0): Sprite {
  const s = new Sprite()
  showSprite(art, s, name)
  s.position.set(x, y)
  return s
}
