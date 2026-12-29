import { describe, expect, it } from 'vitest'
import { recolor } from '../client/src/render/teamColor'

const px = (...c: number[]): number[] => {
  const d = Uint8ClampedArray.from(c)
  recolor(d, 0x2255cc)
  return [...d]
}

describe('barva hráče v portrétu', () => {
  it('klíčová purpurová se změní na barvu hráče', () => {
    expect(px(0xaa, 0, 0xaa, 255)).toEqual([0x22, 0x55, 0xcc, 255])
  })
  it('kůže, dřevo, ocel a střecha zůstanou', () => {
    for (const c of [[224, 172, 130, 255], [110, 72, 40, 255], [150, 155, 160, 255], [178, 70, 45, 255]]) expect(px(...c)).toEqual(c)
  })
  it('stín na látce zůstane tmavší než světlo', () => {
    const [light, dark] = [px(0xaa, 0, 0xaa, 255), px(0x55, 0, 0x55, 255)]
    expect(dark[2]).toBeLessThan(light[2])
    expect(dark[2]).toBeGreaterThan(80)
  })
})
