import { chromium } from 'playwright'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

/** Otevře stránku se studiem, renderuje se na grafické kartě. */
export async function openStudio() {
  const out = await build({
    entryPoints: [fileURLToPath(new URL('./main.js', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
  })
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('chyba:', e.message))
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.error(m.text().slice(0, 300)))
  await page.goto('about:blank')
  await page.addScriptTag({ content: out.outputFiles[0].text })
  return { browser, page }
}

export const decode = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64')
