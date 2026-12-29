import { chromium } from 'playwright'
// Formace a útok na zem v prohlížeči: panel, klávesy, míření, srovnání vojska a palba na prázdné místo.
// Použití: node test_formation.mjs [adresa] [složka na snímky]
const URL_ = process.argv[2] || 'http://localhost:8080/'
const SHOTS = process.argv[3]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
const errors = []
let failed = 0
const ok = (name, cond) => {
  console.log(cond ? '  ok ' : 'CHYBA', name)
  if (!cond) failed++
}
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(URL_)
await p.getByRole('button', { name: 'Hrát proti počítači' }).click()
await p.getByRole('button', { name: 'Začít hru' }).click()
await p.waitForFunction(() => window.__aoe?.state.entities.length > 0, null, { timeout: 20000 })

// vojsko na volné ploše u základny, ať se nemusí cvičit
const field = await p.evaluate(() => {
  const w = __aoe.world
  const { map } = w
  const tc = w.entities.find((e) => e.owner === __aoe.me && e.kind === 'townCenter')
  // čtverec bez staveb nejblíž základně, stromy a kameny z něj zmizí
  const clear = (cx, cy) => w.entities.every((e) => Math.max(Math.abs(e.x - cx), Math.abs(e.y - cy)) > 8 || e.owner < 0)
  const land = (cx, cy) => {
    for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 7; x <= cx + 7; x++) if (map.tiles[y * map.size + x].terrain === 'water') return false
    return true
  }
  const spots = []
  for (let y = 9; y < map.size - 9; y++) for (let x = 9; x < map.size - 9; x++) if (clear(x, y) && land(x, y)) spots.push({ x, y, d: Math.hypot(x - tc.x, y - tc.y) })
  const at = spots.sort((a, b) => a.d - b.d)[0]
  for (const m of [map, __aoe.state.map]) for (let y = at.y - 7; y <= at.y + 7; y++) for (let x = at.x - 7; x <= at.x + 7; x++) Object.assign(m.tiles[y * m.size + x], { resource: null, amount: 0, blocked: false })
  const man = w.entities.find((e) => e.owner === __aoe.me && e.kind === 'villager')
  const ids = []
  const kinds = [...Array(10).fill('soldier'), ...Array(8).fill('archer'), 'mangonel', 'mangonel']
  kinds.forEach((kind, i) => {
    const e = { ...structuredClone(man), id: w.nextId++, kind, x: at.x - 2 + (i % 5), y: at.y - 2 + Math.floor(i / 5), hp: 40, maxHp: 40, task: 'idle', path: [], gather: null, stance: 'aggressive' }
    w.entities.push(e)
    ids.push(e.id)
  })
  return { ...at, ids }
})
await p.waitForTimeout(1200)
await p.evaluate(({ x, y }) => __aoe.centerOn(x, y), field)
await p.waitForTimeout(500)
const mine = () => p.evaluate((ids) => __aoe.state.entities.filter((e) => ids.includes(e.id)).map(({ id, kind, x, y, formation, task, act }) => ({ id, kind, x, y, formation, task, act })), field.ids)
const shot = (name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` })
const box = await p.locator('canvas').first().boundingBox()
// výběr rámečkem přes střed obrazovky
await p.mouse.move(box.width / 2 - 420, box.height / 2 - 300)
await p.mouse.down()
await p.mouse.move(box.width / 2 + 420, box.height / 2 + 190, { steps: 6 })
await p.mouse.up()
ok('rámeček vybral vojsko', (await p.evaluate(() => __aoe.selectedCount())) >= 20)
const most = (all) => Math.max(...all.map((a) => all.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) <= 1.05).length))
for (const [key, name] of [['a', 'line'], ['s', 'box'], ['d', 'staggered'], ['f', 'flank']]) {
  await p.keyboard.press(key)
  await p.waitForTimeout(300)
  await p.evaluate(() => __aoe.skip(12))
  await p.waitForTimeout(400)
  const all = await mine()
  ok(`klávesa ${key.toUpperCase()} srovná vojsko: ${name}`, all.every((e) => e.formation === name && e.act !== 'walk') && new Set(all.map((e) => `${Math.round(e.x)},${Math.round(e.y)}`)).size === all.length)
  if (name === 'staggered') ok('v rozestupu jsou mezery', most(all) === 1)
  await shot(name)
}
await p.evaluate(({ ids }) => __aoe.world.entities.filter((e) => ids.slice(0, 6).includes(e.id)).forEach((e, i) => Object.assign(e, { x: e.x + 1 + (i % 2), y: e.y + 1 })), field)
await p.waitForTimeout(400)
await p.keyboard.press('f')
await p.waitForTimeout(300)
await p.evaluate(() => __aoe.skip(12))
await p.waitForTimeout(400)
ok('rozházené vojsko stisk srovná a formaci nechá', (await mine()).every((e) => e.formation === 'flank' && e.act !== 'walk') && (await p.evaluate(({ ids }) => __aoe.state.entities.filter((e) => ids.includes(e.id)).every((e) => !e.loose), field)))
await p.keyboard.press('f')
await p.waitForTimeout(200)
ok('druhý stisk formaci zruší', (await mine()).every((e) => e.formation === 'none'))
await p.keyboard.press('g')
ok('útok na zem čeká na kliknutí', await p.getByText('Klikni na místo, na které mají střílet').first().waitFor({ timeout: 3000 }).then(() => true, () => false))
await p.mouse.click(box.width / 2, box.height / 2 - 220)
await p.waitForTimeout(200)
await p.evaluate(() => __aoe.skip(10))
await p.waitForTimeout(500)
const siege = (await mine()).filter((e) => e.kind === 'mangonel')
ok('mangonely střílí na zem', siege.length === 2 && siege.every((e) => e.task === 'bombard'))
await p.waitForFunction(() => __aoe.state.shots.some((s) => s.kind === 'stone'), null, { timeout: 9000 }).then(() => ok('kameny letí', true), () => ok('kameny letí', false))
await shot('utok-na-zem')
ok('bez chyb na stránce', errors.length === 0)
if (errors.length) console.log(errors.slice(0, 5))
console.log(failed ? 'FAIL' : 'PASS')
await browser.close()
process.exit(failed ? 1 : 0)
