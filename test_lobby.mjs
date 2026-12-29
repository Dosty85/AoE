import { chromium } from 'playwright'
import { createRoom } from './test_start.mjs'
// Celá cesta dvou hráčů: založit, přijít odkazem, psát si, vybrat, hrát, vypadnout, vrátit se, odveta.
// Použití: node test_lobby.mjs [adresa] [složka na snímky]
const URL_ = process.argv[2] || 'http://localhost:8080/'
const SHOTS = process.argv[3]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
const errors = []
let failed = 0
const ok = (name, cond) => {
  console.log(cond ? '  ok ' : 'CHYBA', name)
  if (!cond) failed++
}
const player = async (width, height) => {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  // ať jde spojení přetrhnout zvenku
  await p.addInitScript(() => {
    const Real = WebSocket
    window.WebSocket = class extends Real {
      constructor(url) {
        super(url)
        window.__ws = this
      }
    }
  })
  return p
}
const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` })
const inGame = (p) => p.waitForFunction(() => window.__aoe?.state.entities.length > 0, null, { timeout: 15000 })
const see = (p, text) => p.getByText(text).first().waitFor({ timeout: 6000 }).then(() => true, () => false)

const eva = await player(1280, 720)
await eva.goto(URL_)
await eva.getByLabel('Tvoje jméno').fill('Eva <b>x</b>')
const code = await createRoom(eva)
ok('místnost má kód v adrese', /^[A-Z2-9]{5}$/.test(code))

const petr = await player(1440, 900)
await petr.goto(URL_)
ok('veřejná místnost je v seznamu', await see(petr, 'Eva <b>x</b>'))
await shot(petr, 'menu')
await petr.goto(`${URL_}?hra=${code}`)
ok('odkaz vede rovnou do místnosti', await see(petr, `Místnost ${code}`))

// první řádek patří zakladateli, druhý hostovi
const petrName = petr.getByRole('textbox', { name: 'Tvoje jméno' })
await petrName.fill('Petr')
await petrName.press('Enter')
await petr.getByRole('combobox', { name: 'Národ' }).nth(1).selectOption('prazaci')
await petr.getByRole('button', { name: /^Barva/ }).nth(1).click()
await eva.getByRole('combobox', { name: 'Národ' }).first().selectOption('brnane')
ok('jméno hosta vidí i zakladatel', await see(eva, 'Petr'))
await petr.getByLabel('Zpráva ostatním').fill('<img src=x onerror=alert(1)> ahoj')
await petr.getByLabel('Zpráva ostatním').press('Enter')
ok('zpráva dorazí a zůstane textem', await see(eva, '<img src=x onerror=alert(1)> ahoj'))
await eva.getByText('Yucatán').click()
await eva.locator('.choice').getByText('Střední', { exact: true }).click()
ok('typ mapy vidí i host', await see(petr, 'Džungle, laguny a hodně jídla.'))
ok('host mapu měnit nemůže', await petr.locator('input[name=map-types]').first().isDisabled())
ok('bez připraveného hosta nejde začít', await eva.getByRole('button', { name: 'Začít hru' }).isDisabled())
await petr.getByRole('button', { name: 'Připraveno' }).click()
await see(eva, 'Připraveno')
await eva.waitForTimeout(200)
await shot(eva, 'mistnost-1280')
await shot(petr, 'mistnost-host')
await eva.getByRole('button', { name: 'Začít hru' }).click()
await Promise.all([inGame(eva), inGame(petr)])
const facts = (p) => p.evaluate(() => ({ me: __aoe.me, size: __aoe.state.map.size, sum: JSON.stringify(__aoe.state.map.tiles).length }))
const [a, b] = [await facts(eva), await facts(petr)]
ok('oba mají stejnou mapu a jiné místo', a.me === 0 && b.me === 1 && a.size === 72 && a.sum === b.sum)
ok('derby', await see(petr, 'Derby. Hosté ať parkují na okraji.'))

await petr.keyboard.press('Enter')
await petr.keyboard.type('was tu') // písmena nesmí hýbat kamerou
await shot(petr, 'rozhovor-ve-hre')
await petr.keyboard.press('Enter')
ok('psaní jde i ve hře', await see(eva, 'was tu'))

// krátký výpadek: hra se neobnovuje, jen pokračuje
await petr.evaluate(() => {
  window.__before = __aoe
  __ws.close()
})
ok('hráč vidí vlastní výpadek', await see(petr, 'Spojení se přerušilo'))
const tick = await petr.evaluate(() => __aoe.state.tick)
await petr.waitForFunction((t) => __aoe.state.tick > t + 20, tick, { timeout: 10000 })
ok('po výpadku běží tatáž hra dál', await petr.evaluate(() => __before === __aoe))
ok('pruh o výpadku zmizel', await petr.locator('.banner').isHidden())

// delší výpadek: zavřená stránka a návrat po obnovení
await petr.goto('about:blank')
ok('zakladatel vidí výpadek', await see(eva, 'Petr: výpadek spojení, může se vrátit'))
await shot(eva, 'vypadek')
await petr.goto(`${URL_}?hra=${code}`)
await inGame(petr)
ok('host se vrátil na stejné místo', (await facts(petr)).me === 1)
ok('zakladatel vidí návrat', await see(eva, 'Petr je zpátky.'))

const resign = async () => {
  await petr.evaluate(() => __aoe.cmd({ type: 'resign', player: __aoe.me }))
  await Promise.all([eva, petr].map((p) => p.waitForFunction(() => __aoe.state.over, null, { timeout: 10000 })))
}
await resign()
ok('výsledek', (await see(eva, 'Vítězství')) && (await see(petr, 'Porážka')))
await shot(petr, 'vysledek')
for (let round = 1; round <= 2; round++) {
  await petr.getByRole('button', { name: 'Odveta' }).click()
  await see(eva, 'Vítězství')
  await eva.getByRole('button', { name: 'Odveta' }).click()
  await eva.waitForFunction(() => window.__aoe && !__aoe.state.over && __aoe.state.entities.length > 0, null, { timeout: 15000 })
  await inGame(petr)
  ok(`odveta ${round} běží, plátno je jedno`, (await petr.locator('canvas').count()) === (await eva.locator('canvas').count()))
  await petr.waitForTimeout(800)
  await shot(petr, `odveta-${round}`)
  if (round < 2) await resign()
}
ok('bez chyb na stránce', errors.length === 0)
if (errors.length) console.log(errors.slice(0, 5))
console.log(failed ? 'FAIL' : 'PASS')
await browser.close()
process.exit(failed ? 1 : 0)
