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

// vesničané proti Town Center: věž střílí, šípy letí a zraňují
// soupeř mezitím staví a cvičí, proto se počítají jen životy útočníků
const men = await page.evaluate(() => {
  const { entities } = window.__aoe.world
  const tc = entities.find((e) => e.owner === 1 && e.kind === 'townCenter')
  const mine = entities.filter((e) => e.owner === 0 && e.kind === 'villager')
  mine.forEach((e, i) => { e.x = tc.x + 3; e.y = tc.y + i - 1; e.path = [] })
  window.__aoe.cmd({ type: 'attack', ids: mine.map((e) => e.id), targetId: tc.id })
  return mine.map((e) => ({ id: e.id, hp: e.hp }))
})
await page.evaluate(() => window.__aoe.centerOn(...((e) => [e.x, e.y])(window.__aoe.state.entities.find((e) => e.owner === 1 && e.kind === 'townCenter'))))
await page.waitForFunction(() => window.__aoe.state.shots.length > 0, null, { timeout: 5000 })
await page.screenshot({ path: 'shot_arrow.png' })
await page.waitForTimeout(7000)
const after = await page.evaluate((ids) => ids.map((id) => window.__aoe.world.entities.find((e) => e.id === id)?.hp ?? 0), men.map((m) => m.id))
const hurt = men.filter((m, i) => after[i] < m.hp).length
console.log('životy útočníků:', men.map((m) => m.hp).join(' '), '→', after.join(' '))
console.log(men.length > 0 && hurt > 0 ? 'PASS' : 'FAIL')
await page.screenshot({ path: 'shot_combat.png' })
await browser.close()
