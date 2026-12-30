# Betelná řež

Zjednodušená **izometrická real‑time strategie** v duchu Age of Empires II — běží v prohlížeči,
s **multiplayerem pro 2 až 8 hráčů** přes autoritativní server.

**Stack:** TypeScript · Vite · PixiJS v8 (render) · Node + `ws` (server).
**Grafika:** vlastní 3D modely vyrenderované do spritů (`npm run art`), terén kreslí shader.
Hotové obrázky jsou v repozitáři, pro hraní ani build se nic nerenderuje.

🎮 **Živá hra:** http://37.235.109.6/ — otevři, klikni **Založit místnost** a kamarádovi pošli odkaz.

## Rychlý start (lokálně)
```bash
npm install
npm run dev      # klient → http://localhost:5180
npm run server   # herní server (:8080) — jen pro multiplayer
```
V menu zvol **Hrát proti počítači** (server netřeba) nebo **Založit místnost**.

## Ovládání
| Akce | Ovládání |
|------|----------|
| Výběr | levý klik / tažení rámečkem |
| Pohyb / těžba / útok | pravý klik (zem / zdroj / nepřítel) |
| Výcvik a stavba | panel vlevo dole; `Esc` zruší umisťování |
| Kamera | šipky (WASD jde zapnout v nastavení) / okraje obrazovky / prostřední tlačítko |
| Rozhovor | `Enter` (jen v multiplayeru) |
| Zoom | kolečko · **Minimapa** klik = přesun kamery |

Cíl: znič nepřátelský Town Center. Ztráta vlastního = porážka.

## Dokumentace
| Dokument | Obsah |
|----------|-------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Vrstvy, sdílená simulace, multiplayer model, protokol, mapa souborů |
| [docs/GAMEPLAY.md](docs/GAMEPLAY.md) | Mechaniky, ceny, staty, balanc, ovládání |
| [docs/GRAPHICS.md](docs/GRAPHICS.md) | Modely, render spritů, terén a animace |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Dev setup, npm skripty, testy, debug API |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Nasazení na VPS, redeploy, provoz, HTTPS později |
| [docs/plan/](docs/plan/README.md) | Audit, jak funguje AoE2, a plán dalšího vývoje |

## Architektura v kostce
Herní **simulace žije v `shared/src/sim`** jako čistá funkce `step(state, dt)` a běží **identicky** na
klientu (single‑player) i serveru (autoritativní multiplayer). Render (PixiJS), síť (`ws`) a vstup jsou
oddělené vrstvy nad ní. Detaily v [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
shared/src/sim/   čistá herní logika (step, pathfinding, economy, combat, setup)
client/src/       render (PixiJS), game (view + driver), ui (HUD, minimapa)
server/src/       jeden proces: statika (dist/) + WebSocket + víc místností se zápasy
tools/            vlastní 3D modely a jejich render do spritů
deploy/           systemd unit + deploy skript
```

## Licence assetů
Veškerá grafika je vlastní, vzniká z kódu v `tools/art`. Žádné originální AoE2 assety.
