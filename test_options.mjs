import { chromium } from 'playwright'
import { createRoom } from './test_start.mjs'
// Volby před startem, osm hráčů, skóre všech a pauza ve dvou lidech.
// Použití: node test_options.mjs [adresa] [složka na snímky]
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
  await p.goto(URL_)
  return p
}
const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` })
const inGame = (p) => p.waitForFunction(() => window.__aoe?.state.entities.length > 0, null, { timeout: 20000 })
const see = (p, text) => p.getByText(text).first().waitFor({ timeout: 6000 }).then(() => true, () => false)
const tick = (p) => p.evaluate(() => __aoe.state.tick)

const eva = await player(1280, 720)
await eva.getByLabel('Tvoje jméno').fill('Eva')
const code = await createRoom(eva)
const petr = await player(1440, 900)
await petr.getByLabel('Tvoje jméno').fill('Petr')
await petr.getByLabel('Kód místnosti').fill(code)
await petr.getByRole('button', { name: 'Připojit' }).click()
await see(petr, `Místnost ${code}`)
await petr.getByRole('combobox', { name: 'Národ' }).nth(1).selectOption('random')
for (let i = 3; i <= 8; i++) await eva.getByLabel(`Kdo hraje na místě ${i}`).selectOption('bot-easy')
await eva.getByLabel('Kdo hraje s kým').selectOption('teams')
ok('bez připraveného hosta nejde začít', await see(eva, 'Čeká se na: Petr'))
await eva.getByText('Obrovská', { exact: true }).click()
await eva.getByLabel('Doba').selectOption('feudal')
await eva.getByLabel('Suroviny').selectOption('high')
await eva.getByLabel('Populace').selectOption('300')
await eva.getByLabel('Všechny technologie').check()
ok('volby vidí i host', await see(petr, 'Do začátku 1000 jídla'))
ok('a nemůže je měnit', (await petr.getByLabel('Doba').isDisabled()) && (await petr.getByLabel('Zamčené týmy').isDisabled()))
await petr.getByRole('button', { name: 'Připraveno' }).click()
await see(eva, 'Připraveno')
await eva.waitForTimeout(700)
await shot(eva, 'volby-1280')
await shot(petr, 'volby-host')
await eva.getByRole('button', { name: 'Začít hru' }).click()
await Promise.all([inGame(eva), inGame(petr)])
const facts = await petr.evaluate(() => ({ n: __aoe.state.players.length, age: __aoe.player().age, food: __aoe.player().food, pop: __aoe.state.maxPop, civ: __aoe.player().civ }))
ok('hra má osm hráčů a zvolené volby', facts.n === 8 && facts.age === 'feudal' && facts.food >= 1000 && facts.pop === 300 && facts.civ !== 'random')

await eva.getByTitle('Skóre všech hráčů').click()
ok('skóre ukazuje všech osm', (await eva.locator('.dip-scores tr').count()) === 8)
await petr.keyboard.press('p')
ok('oba vidí, kdo hru zastavil', (await see(eva, 'Hru pozastavil hráč Petr')) && (await see(petr, 'Hru pozastavil hráč Petr')))
const before = await tick(eva)
await eva.waitForTimeout(7000) // déle než hranice, po které klient považuje ticho za výpadek
ok('čas stojí a spojení drží', (await tick(eva)) === before && (await eva.locator('.banner').isHidden()))
await shot(eva, 'pauza')
await petr.reload()
await inGame(petr)
ok('kdo se vrátí do pauzy, vidí hru i pauzu', await see(petr, 'Hru pozastavil hráč Petr'))
await eva.keyboard.press('p')
await petr.waitForFunction((t) => __aoe.state.tick > t + 20, before, { timeout: 6000 })
ok('pustit ji může i ten druhý', await eva.locator('.paused').isHidden())
await petr.waitForTimeout(500)
await shot(petr, 'skore')

const solo = await player(1440, 900)
await solo.getByRole('button', { name: 'Hrát proti počítači' }).click()
await shot(solo, 'sam')
await solo.getByLabel('Doba').selectOption('postImperial')
await solo.getByRole('button', { name: 'Začít hru' }).click()
await inGame(solo)
await solo.keyboard.press('p')
ok('pauza proti počítači', await see(solo, 'Pozastaveno'))
await shot(solo, 'sam-pauza')
ok('bez chyb na stránce', errors.length === 0)
if (errors.length) console.log(errors.slice(0, 5))
console.log(failed ? 'FAIL' : 'PASS')
await browser.close()
process.exit(failed ? 1 : 0)
