// Společný začátek hry pro E2E skripty test_*.mjs.

const inGame = (p) => p.waitForFunction(() => window.__aoe?.state.entities.length > 0, null, { timeout: 15000 })

/** Zvolí mlhu: hidden (výchozí), explored, revealed. */
const pickFog = (page, fog) => page.getByLabel('Mapa na začátku').selectOption(fog)

/** Hra proti počítači na výchozí mapě. */
export async function startSingle(page, fog = 'hidden') {
  await page.getByRole('button', { name: 'Hrát proti počítači' }).click()
  await pickFog(page, fog)
  await page.getByRole('button', { name: 'Začít hru' }).click()
  await inGame(page)
}

/** Založí místnost, vrátí její kód. */
export async function createRoom(page) {
  await page.getByRole('button', { name: 'Založit místnost' }).click()
  await page.getByRole('heading', { name: /^Místnost/ }).waitFor()
  return new URL(page.url()).searchParams.get('hra')
}

/** Dva hráči se sejdou přes kód a začnou zápas. První je zakladatel. */
export async function startMulti(p1, p2, fog = 'hidden') {
  const code = await createRoom(p1)
  await pickFog(p1, fog)
  await p2.getByLabel('Kód místnosti').fill(code)
  await p2.getByRole('button', { name: 'Připojit' }).click()
  await p2.getByRole('button', { name: 'Připraveno' }).click()
  await p1.getByRole('button', { name: 'Začít hru' }).click()
  await Promise.all([inGame(p1), inGame(p2)])
}
