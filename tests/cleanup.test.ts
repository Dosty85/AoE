import { describe, expect, it } from 'vitest'
import { Cleanup } from '../client/src/game/cleanup'

describe('úklid po hře', () => {
  it('odhlásí posluchače a druhé zavolání už nic nedělá', () => {
    const target = new EventTarget() as unknown as Window
    const c = new Cleanup()
    let heard = 0
    let jobs = 0
    c.listen(target, 'blur', () => heard++)
    c.add(() => jobs++)
    target.dispatchEvent(new Event('blur'))
    c.run()
    c.run()
    target.dispatchEvent(new Event('blur'))
    expect([heard, jobs]).toEqual([1, 1])
  })
})
