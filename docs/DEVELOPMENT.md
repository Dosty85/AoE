# Vývoj

## Předpoklady
- **Node.js 18+** a npm.
- (volitelně) Chromium pro Playwright, jen pro nový render grafiky a E2E: `npx playwright install chromium`.

## Instalace
```bash
npm install
```

## Spuštění (dev)
Dev běží ve **dvou procesech** (klient přes Vite, server zvlášť):
```bash
npm run dev      # klient na http://localhost:5180 (HMR)
npm run server   # herní WebSocket server na :8080 (tsx watch)
```
V dev režimu se klient připojuje na `ws://<host>:8080` (viz `import.meta.env.DEV` v `client/src/main.ts`).
Pro hru proti počítači server netřeba.

> Pozn.: dev port je **5180** (5173 bývá obsazený jiným projektem) — `vite.config.ts` má `strictPort`.

## Produkční běh (jeden proces)
Jak to běží na serveru — klient i WS z jednoho Node procesu:
```bash
npm run build:all                                  # → dist/ + dist-server/server.cjs
PORT=8080 STATIC_DIR=dist node dist-server/server.cjs
# http://localhost:8080  (statika + same-origin WebSocket)
```

## npm skripty
| Skript | Co dělá |
|--------|---------|
| `dev` | Vite dev server (klient) |
| `server` | herní server (tsx watch) |
| `build` | `tsc --noEmit` + `vite build` → `dist/` |
| `build:server` | esbuild balík serveru (`tools/build-server.mjs`) → `dist-server/server.cjs` (vč. `ws`) |
| `build:all` | `build` + `build:server` |
| `check` | typecheck (`tsc --noEmit`) |
| `test` | vitest (jednotkové testy sim), po nich samostatně `test:perf` |
| `test:perf` | jen testy rychlosti (`perf`, `navalperf`), po jednom, aby je nezdržoval souběh |
| `art` | nový render grafiky (viz [GRAPHICS.md](GRAPHICS.md)) |
| `sound` | nová syntéza zvuků do `client/public/sounds`, potřebuje ffmpeg. `npm run sound -- --report složka` je změří a nakreslí spektrogramy. Ukázku na poslech vyrobí `npx tsx tools/sound/demo.ts ukazka.mp3` |

## Testy
- **Vyvážení:** `npx tsx tools/boj.ts` (bitvy za stejnou cenu) a `npx tsx tools/zapasy.ts civs 2` (liga národů), viz [plan/14](plan/14-VYVAZENI.md).
  Přírodu zapne `PRIRODA=high LEGENDY=1 RAZ=both npx tsx tools/zapasy.ts hard hard 20`. Vypíše i první škodlivou událost a její cíl, návštěvu obra, ztracené vesničany
  a zápasy, které neskončily. Práci rozdělí `1/10` až `10/10` do víc procesů, `OUT=soubor` výsledky uloží a `souhrn soubor` je sečte, `SEED=` posune semínka
  a `STEJNY=1` dá oběma stejný národ.
- **Beze změny s vypnutými volbami:** `npx tsx tools/otisky.ts --over` zahraje 20 zápasů a porovná je s uloženými otisky.
- **Legendární místa:** `npx tsx tools/mista.ts` ověří jejich rozmístění na všech mapách.
- **Jednotkové:** `npm test` (vitest) — testy v `tests/` ověřují simulaci, server a vstup bez prohlížeče.
  Známé chyby jsou v `tests/known-bugs.test.ts` jako `it.fails`; po opravě se přepnou na `it`.
- **CI:** každý pull request projde `npm test`, `npm run build:all` a nasazením nanečisto (`.github/workflows/ci.yml`).
- **Interakční/E2E (Playwright):** skripty `test_*.mjs` v rootu ovládají hru přes headless Chromium
  a ověřují chování (pohyb, ekonomika, boj, vítězství, server, multiplayer, produkční běh, live server).
  Vyžadují běžící klient/server podle testu. Playwright je instalovaný mimo `package.json`
  (`npm i --no-save playwright && npx playwright install chromium`).

  | Skript | Ověřuje |
  |--------|---------|
  | `test_move` | výběr + A\* pohyb |
  | `test_econ` | těžba, výcvik, stavba |
  | `test_combat` | boj, poškození, úmrtí |
  | `test_lobby` | celá cesta dvou hráčů: místnost, chat, výpadek, návrat, odveta (`node test_lobby.mjs <adresa>`) |
  | `test_options` | volby před startem, osm hráčů, skóre všech a pauza ve dvou lidech (`node test_options.mjs <adresa>`) |
  | `test_formation` | formace a útok na zem proti počítači (`node test_formation.mjs <adresa>`) |
  | `test_sea` | převoz vojska po moři mezi dvěma hráči: přístav, loď, nalodění, vylodění (`node test_sea.mjs <adresa>`) |
  | `test_nature` | příroda a legendy ve dvou lidech: volby v místnosti, trojský kůň, bouřka s výpadkem a návratem, oběť, krysař a výjev. Server si pouští sám (`npm run build && npx tsx test_nature.mjs`) |
  | `test_win` | vítězná podmínka |
  | `test_server` / `test_mp` | autoritativní server / multiplayer (2 klienti) |
  | `test_prod` / `test_remote` | produkční jeden‑proces / živý server |

## Debug API
V běžící hře je na `window.__aoe`:
```js
window.__aoe.state          // GameState (entities, players, map, …)
window.__aoe.me             // index mého hráče
window.__aoe.player()       // můj Player (suroviny)
window.__aoe.selectedCount()
window.__aoe.sights()       // které výjevy z legend jsou zrovna nakreslené
window.__aoe.cmd(cmd)       // poslat příkaz (move/gather/train/build/attack)
```
Hodí se pro rychlé pokusy v konzoli i pro Playwright testy.

## Konvence
- **Veškerá herní logika patří do `shared/src/sim`** (čistá, bez IO/renderu) — testovatelná a sdílená
  klientem i serverem. Render/síť/vstup ji jen volají.
- Balanc a rozměry jsou na jednom místě: `shared/src/constants.ts`.
- Importy uvnitř `@shared/*` jsou bezextenzové (funguje pro Vite, tsx i esbuild s `paths`).
