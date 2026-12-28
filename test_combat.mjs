import { chromium } from 'playwright'
import { startSingle } from './test_start.mjs'
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
page.on('console', (m) => { if (m.type() === 'error') console.log('[err]', m.text()) })
await page.goto('http://localhost:5180/?t=' + Math.floor(Math.random() * 1e9), { waitUntil: 'networkidle' })
await startSingle(page, 'revealed')
await page.waitForTimeout(800)

const snap = () => page.evaluate(() => {
  const s = window.__aoe.state
  const mine = s.entities.filter((e) => e.owner === 0)
  const foe = s.entities.filter((e) => e.owner === 1)
  const tc = mine.find((e) => e.kind === 'townCenter')
  return {
    total: s.entities.length,
    mySold: mine.filter((e) => e.kind === 'soldier').length,
    foeSold: foe.filter((e) => e.kind === 'soldier').length,
    tcHp: tc ? Math.round(tc.hp) : -1,
    hpSum: Math.round(s.entities.reduce((a, e) => a + e.hp, 0)),
  }
})

const a = await snap()
console.log('start:', JSON.stringify(a))
// vesničané proti Town Center: věž střílí, šípy letí a zraňují
await page.evaluate(() => {
  const { entities } = window.__aoe.world
  const tc = entities.find((e) => e.owner === 1 && e.kind === 'townCenter')
  const mine = entities.filter((e) => e.owner === 0 && e.kind === 'villager')
  mine.forEach((e, i) => { e.x = tc.x + 3; e.y = tc.y + i - 1; e.path = [] })
  window.__aoe.cmd({ type: 'attack', ids: mine.map((e) => e.id), targetId: tc.id })
})
await page.evaluate(() => window.__aoe.centerOn(...((e) => [e.x, e.y])(window.__aoe.state.entities.find((e) => e.owner === 1 && e.kind === 'townCenter'))))
await page.waitForFunction(() => window.__aoe.state.shots.length > 0, null, { timeout: 5000 })
await page.screenshot({ path: 'shot_arrow.png' })
await page.waitForTimeout(7000)
const b = await snap()
console.log('po 16s:', JSON.stringify(b))

const tookDamage = b.hpSum < a.hpSum
const someoneDied = b.total < a.total
const tcAttacked = b.tcHp < a.tcHp
console.log('proběhlo poškození:', tookDamage, '| úmrtí:', someoneDied, '| TC napaden:', tcAttacked)
console.log(tookDamage ? 'PASS' : 'FAIL')
await page.screenshot({ path: 'shot_combat.png' })
await browser.close()
