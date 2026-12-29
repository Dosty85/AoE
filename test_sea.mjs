// Převoz vojska mezi dvěma hráči na Ostrovech: node test_sea.mjs http://localhost:8099/ <složka na snímky>
import { chromium } from 'playwright'
import { createRoom } from './test_start.mjs'
const [HOST = 'http://localhost:8099/', D = '.'] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
const errs = []
const mk = async () => { const c = await b.newContext({ viewport: { width: 1100, height: 700 } }); const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); await p.goto(HOST); return p }
try {
  const p1 = await mk(), p2 = await mk()
  const code = await createRoom(p1)
  await p1.getByText('Ostrovy', { exact: true }).click()
  await p1.getByLabel('Mapa na začátku').selectOption('revealed')
  await p2.getByLabel('Kód místnosti').fill(code); await p2.getByRole('button', { name: 'Připojit' }).click()
  await p2.getByRole('button', { name: 'Připraveno' }).click(); await p1.getByRole('button', { name: 'Začít hru' }).click()
  for (const p of [p1, p2]) await p.waitForFunction(() => window.__aoe?.state.entities.length > 0)
  const wait = async (what, fn, arg, ms = 90000) => { const t = Date.now(); await p1.waitForFunction(fn, arg, { timeout: ms, polling: 300 }); console.log('ok', what, ((Date.now() - t) / 1000).toFixed(0) + ' s') }
  const dock = await p1.evaluate(async () => {
    const a = window.__aoe, n = a.state.map.size, own = (k) => a.state.entities.filter(e => e.owner === a.me && e.kind === k)
    const tc = own('townCenter')[0], ids = own('villager').map(e => e.id), spots = []
    a.state.map.tiles.forEach((t, i) => t.terrain === 'water' && spots.push([Math.hypot(i % n - tc.x, Math.floor(i / n) - tc.y), i % n, Math.floor(i / n)]))
    spots.sort((p, q) => p[0] - q[0])
    for (const [, gx, gy] of spots.slice(0, 150)) { a.cmd({ type: 'build', player: a.me, ids, kind: 'dock', gx, gy }); await new Promise(r => setTimeout(r, 150)); if (own('dock').length) return [gx, gy] }
    return null
  })
  console.log('přístav na', dock)
  await wait('přístav stojí', () => window.__aoe.state.entities.some(e => e.owner === window.__aoe.me && e.kind === 'dock' && !(e.buildLeft > 0)))
  await p1.evaluate(() => { const a = window.__aoe, n = a.state.map.size, v = a.state.entities.filter(e => e.owner === a.me && e.kind === 'villager'), tc = a.state.entities.find(e => e.owner === a.me && e.kind === 'townCenter')
    const t = a.state.map.tiles.map((t, i) => [t, i]).filter(([t]) => t.resource === 'wood').map(([, i]) => [Math.hypot(i % n - tc.x, Math.floor(i / n) - tc.y), i]).sort((p, q) => p[0] - q[0])[0]
    if (t) a.cmd({ type: 'gather', ids: v.map(e => e.id), gx: t[1] % n, gy: Math.floor(t[1] / n) }) })
  await wait('dřevo na loď', () => window.__aoe.player().wood >= 125, null, 200000)
  await p1.evaluate(() => { const a = window.__aoe; a.cmd({ type: 'train', buildingId: a.state.entities.find(e => e.owner === a.me && e.kind === 'dock').id, unit: 'transportShip' }) })
  await wait('loď', () => window.__aoe.state.entities.some(e => e.owner === window.__aoe.me && e.kind === 'transportShip'))
  const men = await p1.evaluate(() => { const a = window.__aoe, s = a.state.entities.find(e => e.owner === a.me && e.kind === 'transportShip'), ids = a.state.entities.filter(e => e.owner === a.me && e.kind === 'villager').map(e => e.id); a.cmd({ type: 'garrison', ids, targetId: s.id }); return ids })
  await wait('nalodění ' + men.length, (n) => window.__aoe.state.entities.find(e => e.owner === window.__aoe.me && e.kind === 'transportShip')?.garrison.length === n, men.length)
  console.log('soupeř vidí uvnitř', await p2.evaluate(() => { const s = window.__aoe.state.entities.find(e => e.kind === 'transportShip'); return s ? JSON.stringify(s.garrison) : 'loď nevidí' }))
  const foe = await p1.evaluate(() => { const a = window.__aoe, s = a.state.entities.find(e => e.owner === a.me && e.kind === 'transportShip'), t = a.state.entities.find(e => e.owner !== a.me && e.owner >= 0 && e.kind === 'townCenter'); a.cmd({ type: 'unload', ids: [s.id], tx: Math.round(t.x), ty: Math.round(t.y) }); return { x: t.x, y: t.y } })
  await wait('vylodění', ({ men, foe }) => { const m = window.__aoe.state.entities.filter(e => men.includes(e.id)); return m.length === men.length && m.every(e => Math.hypot(e.x - foe.x, e.y - foe.y) < 14) }, { men, foe }, 120000)
  for (const [i, p] of [p1, p2].entries()) { await p.evaluate((id) => { const e = window.__aoe.state.entities.find(e => e.id === id); if (e) window.__aoe.centerOn(e.x, e.y) }, men[0]); await p.waitForTimeout(700); await p.screenshot({ path: `${D}/shot_sea-${i + 1}.png` }) }
  if (errs.length) throw new Error('chyby v konzoli')
  console.log('PASS')
} catch (e) { console.log('FAIL', e.message.slice(0, 400)); process.exitCode = 1; for (const [i, p] of b.contexts().flatMap(c => c.pages()).entries()) await p.screenshot({ path: `${D}/shot_sea_chyba-${i + 1}.png` }).catch(() => {}) }
console.log('chyby', errs.slice(0, 5)); await b.close()
