import { PLAYER_COLORS } from '@shared/match'
import { Sprites } from './render/sprites'
import { Scene } from './render/scene'
import { GameView } from './game/view'
import { LocalDriver, NetDriver, SimDriver } from './game/driver'

const mount = document.getElementById('app')!

async function startGame(makeDriver: () => Promise<SimDriver> | SimDriver): Promise<void> {
  // spojení napřed: když selže, zůstane menu a dá se to zkusit znovu
  const driver = await makeDriver()
  const colors = driver.settings.players.map((p) => PLAYER_COLORS[p.color])
  const sprites = await Sprites.load(colors, driver.state.map.biome)
  const scene = await Scene.create(mount)
  new GameView(scene, sprites, driver)
}

function showMenu(): void {
  const menu = document.createElement('div')
  menu.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
    'gap:16px;background:radial-gradient(circle at 50% 35%,#3b4a26,#12170d 75%);color:#f0e6c8;font:16px sans-serif;z-index:100;'
  menu.innerHTML = '<h1 style="font:600 46px Georgia,serif;color:#e8cf8a;text-shadow:0 2px 6px #000;margin:0 0 12px">AoE RTS</h1>'

  const btn = (label: string, sub: string): HTMLButtonElement => {
    const b = document.createElement('button')
    b.style.cssText =
      'width:280px;padding:14px;border:1px solid #6b5a3a;border-radius:8px;background:#3a2f1c;' +
      'color:#f0e6c8;font:15px sans-serif;cursor:pointer;text-align:center;'
    b.innerHTML = `<b>${label}</b><br><span style="font-size:12px;color:#cdbf99">${sub}</span>`
    return b
  }

  const single = btn('Hra na tomto PC', '1 hráč proti jednoduchému AI')
  const multi = btn('Multiplayer', 'připojit se k serveru (ws://' + location.hostname + ':8080)')
  const status = document.createElement('div')
  status.style.cssText = 'font-size:13px;color:#cdbf99;min-height:18px'

  single.onclick = () => {
    status.textContent = 'Načítám…'
    startGame(() => new LocalDriver())
      .then(() => menu.remove())
      .catch((err) => {
        status.textContent = String(err.message ?? err)
      })
  }
  // dev: klient běží na Vite (:5180), server zvlášť na :8080
  // prod: klient i WS servíruje jeden Node proces na stejném originu (ws/wss dle protokolu)
  const wsUrl = import.meta.env.DEV
    ? `ws://${location.hostname}:8080`
    : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
  multi.onclick = () => {
    status.textContent = 'Připojuji se…'
    startGame(() => NetDriver.connect(wsUrl))
      .then(() => menu.remove())
      .catch((err) => {
        status.textContent = String(err.message ?? err)
      })
  }

  menu.append(single, multi, status)
  document.body.appendChild(menu)
}

showMenu()
