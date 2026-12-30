// Příroda a Legendy ve dvou lidech: volby, trojský kůň, bouřka s výpadkem, oběť, krysař a výjev.
// Použití: npm run build && npx tsx test_nature.mjs [složka na snímky]
// Server si pouští sám na volném portu a sahá mu do zápasu, jinak by se na bouřku čekalo pět minut a na správná místa štěstí.
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright'
import { WebSocketServer } from 'ws'
import { protocolId } from './tools/build-id.mjs'
import { createRoom } from './test_start.mjs'

const SHOTS = process.argv[2]
const started = Date.now()
globalThis.__PROTOCOL__ = protocolId() // stejná verze jako klient v dist/
if (!readdirSync('dist/assets').some((f) => f.endsWith('.js') && readFileSync(`dist/assets/${f}`, 'utf8').includes(__PROTOCOL__))) {
  console.log('V dist/ je starý klient, napřed npm run build.')
  process.exit(1)
}
const { Gateway } = await import('./server/src/gateway.ts')
const { createStaticHandler } = await import('./server/src/static.ts')
const { SIM_HZ } = await import('./shared/src/constants.ts')
const { matchSettings, randomSeed } = await import('./shared/src/lobby.ts')
const { SPEEDS } = await import('./shared/src/match.ts')
const { startEvent } = await import('./shared/src/sim/nature.ts')
const { chance } = await import('./shared/src/sim/nature/luck.ts')
const { createMatch } = await import('./shared/src/sim/setup.ts')
const { groundOf, nearestWalkable } = await import('./shared/src/sim/pathfinding.ts')
const { spawn } = await import('./shared/src/sim/state.ts')

const server = createServer(createStaticHandler('dist'))
const gateway = new Gateway()
new WebSocketServer({ server }).on('connection', (ws) => {
  gateway.connect(ws, '127.0.0.1')
  ws.on('message', (data) => gateway.receive(ws, data.toString()))
  ws.on('close', () => gateway.disconnect(ws))
})
let around = (step) => step() // co se děje kolem každého kroku serveru
for (const [speed, { rate }] of Object.entries(SPEEDS)) setInterval(() => around(() => gateway.tick(speed)), 1000 / SIM_HZ / rate)
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const URL_ = `http://127.0.0.1:${server.address().port}/`

const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
const errors = []
let failed = 0
const ok = (name, cond) => {
  console.log(cond ? '  ok ' : 'CHYBA', name)
  if (!cond) failed++
}
const player = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage()
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`))
  await p.goto(URL_)
  await p.getByLabel('Tvoje jméno').fill(name)
  return p
}
const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` })
const inGame = (p) => p.waitForFunction(() => window.__aoe?.state.entities.length > 0, null, { timeout: 20000 })
const see = (p, text, timeout = 6000) => p.getByText(text).first().waitFor({ timeout }).then(() => true, () => false)
/** Čeká, až podmínka na stránce platí. */
const comes = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout, polling: 50 }).then(() => true, () => false)
/** Totéž na serveru. */
const until = async (fn, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (fn()) return true
  return false
}

// místnost
const eva = await player('Eva')
const code = await createRoom(eva)
const petr = await player('Petr')
await petr.getByLabel('Kód místnosti').fill(code)
await petr.getByRole('button', { name: 'Připojit' }).click()
await see(petr, `Místnost ${code}`)
ok('Příroda i Legendy jsou vypnuté a druhá volba zašedlá', (await eva.getByLabel('Události přírody').inputValue()) === 'off' && !(await eva.getByLabel('Legendy', { exact: true }).isChecked()) && (await eva.getByLabel(/budou/).isDisabled()))
await eva.getByLabel('Události přírody').selectOption('high')
await eva.getByLabel(/budou/).selectOption('harsh')
await eva.getByLabel('Legendy', { exact: true }).check()
await eva.locator('.choice').getByText('Střední', { exact: true }).click()
await eva.getByLabel('Rychlost hry').selectOption('turbo')
ok('volby vidí i host', await comes(petr, () => ['high', 'harsh'].every((v) => [...document.querySelectorAll('select')].some((s) => s.value === v))) && (await petr.getByLabel('Legendy', { exact: true }).isChecked()))
ok('a nemůže je měnit', (await petr.getByLabel('Události přírody').isDisabled()) && (await petr.getByLabel(/budou/).isDisabled()) && (await petr.getByLabel('Legendy', { exact: true }).isDisabled()))
await eva.getByLabel(/budou/).selectOption('both')
ok('druhá volba jde ještě změnit', await comes(petr, () => [...document.querySelectorAll('select')].some((s) => s.value === 'both')))
await shot(petr, 'volby')
await petr.getByRole('button', { name: 'Připraveno' }).click()

// semínko mapy, na které je obětiště i kůň s vojáky, s pevným tajným číslem
const { room } = gateway.rooms.get(code)
const real = Math.random
Math.random = () => 0.5
for (room.lobby.seed = 1; ; room.lobby.seed++) {
  const { sites } = createMatch(matchSettings(room.lobby), randomSeed()).nature
  if (sites.some((s) => s.kind === 'altar') && sites.some((s) => s.kind === 'horse')) break
}
await eva.getByRole('button', { name: 'Začít hru' }).click()
await until(() => room.match)
Math.random = real
const { state } = room.match
const { nature } = state
state.tick = 6 * 60 * SIM_HZ // škodit se smí od páté minuty
nature.nextAt = Infinity // náhodné události by se pletly mezi ty zkoušené
await Promise.all([inGame(eva), inGame(petr)])
await eva.waitForTimeout(1000) // hra si napřed sama najede na základnu
const [EVA, PETR] = [0, 1]
const site = (kind) => nature.sites.find((s) => s.kind === kind)
const hall = (who) => state.entities.find((e) => e.owner === who && e.kind === 'townCenter')
/** Postaví někoho na nejbližší volnou dlaždici. Zvěd jen kouká, do ničeho se neplete. */
const put = (owner, kind, x, y) => {
  const spot = nearestWalkable(groundOf(state.map, owner), Math.round(x), Math.round(y))
  return Object.assign(spawn(state, owner, kind, spot.x, spot.y), kind === 'scoutCavalry' && { stance: 'passive' })
}
const look = async (p, { x, y }) => {
  await p.evaluate(({ x, y }) => __aoe.centerOn(x, y), { x, y })
  await p.waitForTimeout(400)
}
const middle = { x: 640, y: 360 }
/** Rámeček kolem středu obrazovky. */
const drag = async (p) => {
  await p.mouse.move(middle.x - 330, middle.y - 230)
  await p.mouse.down()
  await p.mouse.move(middle.x + 330, middle.y + 170, { steps: 5 })
  await p.mouse.up()
}

// trojský kůň
const horse = site('horse')
horse.inside = 'soldiers'
horse.knockAt = state.tick + 20
for (let i = 0; i < 6; i++) put(EVA, 'champion', horse.x - 2 + (i % 3), horse.y + 2 + Math.floor(i / 3))
put(PETR, 'scoutCavalry', horse.x + 5, horse.y - 5)
await Promise.all([look(eva, horse), look(petr, horse)])
ok('koně vidí oba', (await Promise.all([eva, petr].map((p) => comes(p, () => __aoe.state.entities.some((e) => e.kind === 'trojanHorse'))))).every(Boolean))
ok('kdo stojí blízko, slyší ťukání', await see(eva, 'Z trojského koně se ozývá ťukání.'))
ok('kdo je dál, neslyší nic', !(await petr.getByText('ozývá ťukání').count()))
/** Je někde v celém stavu na stránce taková hodnota nebo jméno pole? */
const holds = (p, what) =>
  p.evaluate((what) => {
    const been = new Set()
    const todo = [__aoe.state]
    while (todo.length) {
      const o = todo.pop()
      if (o === what) return true
      if (typeof o !== 'object' || o === null || been.has(o) || ArrayBuffer.isView(o)) continue
      been.add(o)
      if (o instanceof Map) todo.push(...o.keys(), ...o.values())
      else if (o instanceof Set) todo.push(...o)
      else for (const [k, v] of Object.entries(o)) todo.push(...(Array.isArray(o) ? [v] : [k, v]))
    }
    return false
  }, what)
ok('co je uvnitř, se klient nedozví', (await holds(eva, 'trojanHorse')) && !(await holds(eva, 'inside')) && !(await holds(eva, 'soldiers')) && !(await holds(eva, 'knockAt')))
await drag(eva)
ok('rámeček vybral vojáky', (await eva.evaluate(() => __aoe.selectedCount())) === 6)
await shot(eva, 'kun')
await eva.mouse.click(middle.x, middle.y - 20, { button: 'right' })
ok('kůň se pravým klikem rozbije', await until(() => !site('horse'), 20000))
ok('vyskočili z něj vojáci a oba je vidí', (await Promise.all([eva, petr].map((p) => comes(p, () => __aoe.state.entities.filter((e) => e.owner === -1 && e.kind === 'soldier').length > 0)))).every(Boolean))
ok('kdo ho rozbil, dostane zprávu', await see(eva, 'V koni byli vojáci!'))
await shot(petr, 'kun-vojaci')
ok('šampioni je pobijí a zůstane zlato', await until(() => !state.entities.some((e) => e.owner === -1 && e.kind === 'soldier' && e.hp > 0), 20000) && state.items.some((i) => i.kind === 'gold'))

// bouřka nad Petrovou základnou
const home = hall(PETR)
const at = { x: Math.round(home.x), y: Math.round(home.y) }
while (chance({ nature: { luck: { rng: nature.luck.rng } } }) >= 0.5) nature.luck.rng++ // první blesk míří na něco, co v kruhu stojí
startEvent(state, 'storm', PETR, { at, radius: 10 })
// zdraví kolem místa těsně před prvním bleskem a hned po něm
let strike = null
around = (step) => {
  const mark = !strike && nature.events.find((e) => e.kind === 'storm')?.marks?.find((m) => m.at === state.tick + 1)
  const near = mark ? state.entities.filter((e) => e.owner === PETR && Math.hypot(e.x - mark.x, e.y - mark.y) <= 1.5 + e.radius).map((e) => ({ e, hp: e.hp })) : []
  step()
  if (mark && state.tick === mark.at) strike = near.map(({ e, hp }) => ({ id: e.id, before: hp, after: e.hp }))
}
ok('oba vědí, že jde bouřka', (await see(petr, 'Stahuje se bouřka.')) && (await see(eva, 'Někde se stahuje bouřka.')))
const storm = (p) => p.evaluate(() => __aoe.state.seenEvents.find((e) => e.kind === 'storm'))
ok('místo zná jen ten, na koho jde', !!(await storm(petr))?.at && !(await storm(eva))?.at)
const inward = at.x < state.map.size / 2 ? 9 : -9
const scout = put(EVA, 'scoutCavalry', at.x + inward, at.y + (at.y < state.map.size / 2 ? 9 : -9)) // na kraj kruhu, kam nedostřelí Town Center
ok('kdo tam přijde, uvidí ho taky', await comes(eva, () => !!__aoe.state.seenEvents.find((e) => e.kind === 'storm')?.at))
await Promise.all([look(eva, at), look(petr, at)])
const struck = () => __aoe.state.seenEvents.some((e) => e.kind === 'storm' && e.marks?.some((m) => m.at < __aoe.state.tick))
ok('blesk udeřil u obou', (await Promise.all([eva, petr].map((p) => comes(p, struck, null, 25000)))).every(Boolean))
const hurt = (strike ?? []).filter((h) => h.after < h.before)
ok('a ubral zdraví tomu, kdo stál u značky', hurt.length > 0)
ok('oběť to vidí', await comes(petr, (all) => all.every(({ id, before }) => (__aoe.state.entities.find((e) => e.id === id)?.hp ?? 0) < before), hurt))
await shot(eva, 'bourka-eva')
await shot(petr, 'bourka-petr')

// výpadek uprostřed bouřky
await petr.goto('about:blank')
ok('Eva vidí výpadek', await see(eva, 'Petr: výpadek spojení, může se vrátit'))
await petr.goto(`${URL_}?hra=${code}`)
await inGame(petr)
ok('po návratu bouřka pořád běží', await comes(petr, () => __aoe.state.seenEvents.some((e) => e.kind === 'storm' && e.until > __aoe.state.tick)))
/** Co je na stránce v kterém kroku: události a hráčovy budovy. */
const watch = (p) =>
  p.evaluate(async (who) => {
    const out = {}
    for (const end = Date.now() + 2500; Date.now() < end; await new Promise((r) => setTimeout(r, 5))) {
      const { tick, seenEvents, entities } = __aoe.state
      out[tick] = { events: JSON.stringify(seenEvents), own: JSON.stringify(entities.filter((e) => e.owner === who && e.radius >= 1).map((e) => [e.id, Math.round(e.hp), e.burnUntil])) }
    }
    return out
  }, PETR)
/** Totéž na serveru. */
const truth = {}
const note = setInterval(() => (truth[state.tick] = JSON.stringify(state.entities.filter((e) => e.owner === PETR && e.radius >= 1).map((e) => [e.id, Math.round(e.hp), e.burnUntil]))), 5)
const [a, b] = await Promise.all([watch(eva), watch(petr)])
clearInterval(note)
const both = Object.keys(b).filter((t) => t in a && t in truth)
const odd = both.filter((t) => a[t].events !== b[t].events || b[t].own !== truth[t])
ok(`kdo se vrátil, vidí totéž co ostatní (${both.length} kroků)`, both.length > 10 && !odd.length)
if (odd.length) console.log(odd.length, a[odd[0]].events, b[odd[0]], truth[odd[0]])
await look(petr, at)
await shot(petr, 'navrat')
ok('bouřka skončí u obou', (await Promise.all([eva, petr].map((p) => comes(p, () => !__aoe.state.seenEvents.some((e) => e.kind === 'storm'), null, 40000)))).every(Boolean))

// oběť
const altar = site('altar')
put(PETR, 'villager', altar.x, altar.y + 3)
put(EVA, 'scoutCavalry', altar.x - 4, altar.y)
state.players[PETR].food = 500
await Promise.all([look(eva, altar), look(petr, altar)])
ok('obětiště vidí oba', (await Promise.all([eva, petr].map((p) => comes(p, () => __aoe.state.seenSites.some((s) => s.kind === 'altar'))))).every(Boolean))
await drag(petr)
await petr.mouse.click(middle.x, middle.y - 140, { button: 'right' })
// na střechu, spodek může zakrývat les
const offer = petr.getByRole('button', { name: /Obětovat jídlo/ })
ok('pravý klik nabídne oběti i s hněvem', (await offer.waitFor({ timeout: 6000 }).then(() => true, () => false)) && (await see(petr, 'hněv 10 %')))
await shot(petr, 'obet')
await offer.click()
ok('bůh oběť přijal a žehná', await comes(petr, () => __aoe.state.seenSites.some((s) => s.gift === 'food' && s.bless > __aoe.state.tick)))
ok('stála 200 jídla', state.players[PETR].food === 300)
ok('Eva ví jen, že žehná někomu jinému', await comes(eva, () => __aoe.state.seenSites.some((s) => s.bless > __aoe.state.tick && !s.gift)))
await shot(petr, 'pozehnani')

// krysař, před zvědem by utekl
scout.hp = 0
const side = Math.sign(inward)
const flock = [-1, 0, 1].map((i) => put(PETR, 'sheep', home.x + side * 7, home.y + i))
ok('krysař přišel', !!startEvent(state, 'piper', PETR))
ok('zprávu o něm má jen oběť s místem', (await see(petr, 'Píská krysař.')) && (await see(eva, 'Někde píská krysař.')))
const man = state.entities.find((e) => e.kind === 'piper')
Object.assign(man, nearestWalkable(groundOf(state.map, -1), at.x + side * 12, at.y), { path: [] }) // nečeká se, než dojde od kraje
ok('odvádí ovce', await until(() => flock.some((e) => e.task === 'lured'), 40000))
await look(petr, man)
ok('oběť ho vidí', await comes(petr, () => __aoe.state.entities.some((e) => e.kind === 'piper') && __aoe.state.entities.some((e) => e.task === 'lured')))
await shot(petr, 'krysar')

// výjev: Don Quijote u mlýna na volném místě, náhoda na stránce mu nebrání
const open = (x, y) => {
  for (let j = y - 3; j <= y + 5; j++) {
    for (let i = x - 1; i <= x + 8; i++) {
      const t = state.map.tiles[j * state.map.size + i]
      if (i >= state.map.size || !t || t.blocked || t.resource || t.terrain === 'water') return false
    }
  }
  return state.entities.every((e) => Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) > 9)
}
const free = Array.from({ length: state.map.size ** 2 }, (_, i) => ({ x: i % state.map.size, y: Math.floor(i / state.map.size) })).find(({ x, y }) => open(x, y))
ok('na mapě je volné místo pro mlýn', !!free)
if (free) {
  spawn(state, EVA, 'mill', free.x, free.y)
  put(EVA, 'scoutCavalry', free.x + 7, free.y + 5) // ať je tam dobře vidět
  await eva.evaluate(() => (Math.random = () => 0.1))
  await look(eva, free)
  ok('u mlýna se ukáže Don Quijote', await comes(eva, () => __aoe.sights().includes('quixote'), null, 25000))
  await shot(eva, 'vyjev')
}

ok('bez chyb na stránce i v konzoli', errors.length === 0)
if (errors.length) console.log(errors.slice(0, 5))
console.log(failed ? 'FAIL' : 'PASS', `za ${Math.round((Date.now() - started) / 1000)} s`)
await browser.close()
process.exit(failed ? 1 : 0)
