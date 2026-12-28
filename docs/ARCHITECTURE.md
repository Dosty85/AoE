# Architektura

## Přehled
Webová izometrická RTS (Age of Empires II „lite") s autoritativním multiplayerem pro 2 až 4 hráče.
Stack: **TypeScript** napříč, **Vite** (build/dev), **PixiJS v8** (WebGL render), **Node + `ws`** (server).

Klíčová myšlenka: **herní simulace je čistá a sdílená**. Stejný kód běží na klientu (single‑player)
i na serveru (autoritativní multiplayer). Render, síť a vstup jsou oddělené vrstvy nad ní.

```
            ┌──────────────────────────── shared/sim (čistá logika) ───────────────────────────┐
            │  step(state, dt): pohyb → těžba → výcvik → stavba → boj → úmrtí → vítězná podmínka │
            └───────────────────────────────────────────────────────────────────────────────────┘
                          ▲                                                  ▲
          single‑player   │ pouští lokálně                 multiplayer       │ autorita
          ┌───────────────┴───────────────┐                 ┌────────────────┴───────────────────┐
          │ LocalDriver (client)          │                 │ Room (server) ── ws ── NetDriver    │
          │  + jednoduché AI              │                 │  snapshoty 20 Hz, příkazy od klientů │
          └───────────────────────────────┘                 └─────────────────────────────────────┘
                          ▲                                                  ▲
                          └──────────────── GameView (render + vstup, PixiJS) ┘
```

## Vrstvy
| Vrstva | Kde | Odpovědnost |
|--------|-----|-------------|
| **Simulace** | `shared/src/sim/` | Veškerá herní logika. Žádné IO/render. Pevný krok `step(state, dt)`. |
| **Protokol** | `shared/src/protocol.ts` | Zprávy klient↔server, kompaktní snapshot entit. |
| **Render** | `client/src/render/` | PixiJS scéna, izo projekce, grafika (art). |
| **Hra/vstup** | `client/src/game/` | `GameView` (sprity, výběr, příkazy, kamera) + `SimDriver` (lokální/síťový). |
| **UI** | `client/src/ui/` | HUD, minimapa (mimo Pixi, DOM/canvas). |
| **Místnost** | `shared/src/lobby.ts`, `client/src/app.ts` | Pravidla před zápasem a střídání obrazovek menu → místnost → hra. |
| **Server** | `server/src/` | HTTP statika + WebSocket, víc místností (`Gateway`, `Room`, `Match`). |

## Sdílená simulace (`shared/src/sim`)
- **`state.ts`** — datový model: `GameState { map, entities[], players[], over, winner, tick }`,
  `Entity`, `Player`. Pomocné: `spawn`, `popUsed/popCap`, `checkVictory`, `createState`.
- **`step.ts`** — `step(state, dt)` (orchestruje systémy) a `applyCommand(state, cmd)`. `Command` =
  `move | gather | train | build | attack`. Také `formationTargets`, `canPlace`, `canAfford`.
- **`pathfinding.ts`** — A\* na gridu (8 směrů, zákaz prořezávání rohů), `nearestWalkable`.
- **`economy.ts`** — stavový automat těžby (vesničan → zdroj → návrat do dropoffu), výcvik z fronty, výstavba.
- **`combat.ts`** — auto‑zaměřování, útok/cooldown, smrt, odstranění mrtvých.
- **`mapgen.ts`** + **`rng.ts`** — deterministická generace mapy (mulberry32; stejný seed = stejná mapa).
- **`setup.ts`** — `initMatch` / `clearBaseAreas` — deterministické rozmístění základen (běží na serveru
  i klientu, aby seděl terén).

Pořadí v `step`: pohyb → `gatherSystem` → `trainSystem` → `constructionSystem` → `combatSystem` →
`removeDead` → `checkVictory`.

## Multiplayer model
**Autoritativní server s pevným tickem** (ne deterministický lockstep — vyhýbáme se peklu determinismu floatů).
- Klient posílá **příkazy** (`{t:'cmd', cmd}`), ne stav.
- Server drží pro každý zápas jeden `GameState` (`server/src/match.ts`), tickuje na `SIM_HZ` (20 Hz), ověřuje
  vlastnictví entit (`authorize.ts`) a posílá **snapshot** všem v místnosti.
- Klient (`NetDriver`) nahradí stav ze snapshotu a renderuje; pozice sprite **lerpuje** pro plynulost mezi snapshoty.

### Protokol (`shared/src/protocol.ts`)
Klient se první zprávou představí (`hello` s otiskem složky `shared` a případně tajným klíčem). Jiný otisk =
server odpoví `version` a hráč obnoví stránku. Otisky vkládá build (`tools/build-id.mjs`), při vývoji je to `dev`.

- **C→S** `ClientMsg`: `create`, `join`, `leave`, `start`, `chat`, `rooms`, změny v místnosti (`LobbyAction`:
  `me`, `map`, `slot`) a `cmd` s příkazem do hry. Tvar každé zprávy ověřuje `server/src/messages.ts`.
- **S→C** `ServerMsg`: `joined` (tajný klíč a dosavadní rozhovor), `room` (celý stav místnosti), `chat`, `rooms`, `error`,
  `gone` (místnost už není), `replaced` (hráč pokračuje v jiné záložce), `init` (nastavení zápasu, z něj si klient
  postaví stejnou mapu) a `snap` (stav hry 20× za sekundu, `depleted` jsou indexy vytěžených dlaždic).

### Místnost a výpadky
- Pravidla místnosti (kdo smí co měnit, kdy jde začít) jsou v `shared/src/lobby.ts`. Hra proti počítači je tatáž
  místnost bez serveru.
- Klíč k místu je v `sessionStorage`. Po výpadku se `Connection` připojuje znovu a server hráče vrátí na jeho místo.
  Místo drží 2 minuty, místnost bez lidí minutu. Zápas mezitím běží dál, stojí jen když v něm není nikdo.
- Po zápase se místnost hned vrátí do stavu před hrou, výsledek zůstává jen na obrazovkách hráčů.
- Limity (spojení a místnosti na adresu, zprávy a příkazy za sekundu) jsou v `server/src/gateway.ts`.

### Driver abstrakce (`client/src/game/driver.ts`)
`SimDriver { state, me, command(c), tick(dt) }`:
- **`LocalDriver`** — single‑player: drží stav, `command` aplikuje lokálně, `tick` volá `step`; obsahuje
  jednoduché AI (nepřátelští vojáci míří na můj Town Center).
- **`NetDriver`** — `command` pošle na server, `tick` nic nedělá (stav řídí snapshoty).

`GameView` je na driveru nezávislý — stejný render/vstup pro obě varianty.

## Server (`server/src`)
Jeden Node proces:
- **`index.ts`** — `http.createServer` se statickým handlerem (`static.ts`) **+** `WebSocketServer({ server })`
  na stejném portu. `PORT`/`STATIC_DIR` z env.
- **`gateway.ts`** — kdo je připojený, seznam místností, limity a rozdělení zpráv.
- **`room.ts`** — jedna místnost: hráči, rozhovor, výpadky a návraty, začátek a konec zápasu.
- **`match.ts`** — jeden zápas: fronta příkazů, krok simulace, vytěžené dlaždice. O spojeních nic neví.
- **`static.ts`** — soubory z `dist/`. Co má otisk v adrese (`/assets/*`, `?v=`), smí prohlížeč držet napořád, zbytek
  ověří podle ETag. Texty posílá zabalené (br, gzip).

## Mapa souborů
```
shared/src/
  constants.ts        # rozměry, ceny, staty, balanc (viz docs/GAMEPLAY.md)
  types.ts            # GameMap, MapTile, ResourceKind
  protocol.ts         # síťové zprávy
  match.ts, lobby.ts, civs.ts   # nastavení zápasu, pravidla místnosti, národy
  sim/{rng,mapgen,setup,state,availability,activity,pathfinding,economy,combat,step}.ts
client/
  index.html
  src/{main,app,player}.ts    # start, střídání obrazovek, zapamatované jméno a klíč
  src/net/connection.ts       # WebSocket s automatickým návratem
  src/render/{iso,sprites,ground,groundMap,scatter,motion,scene,camera,orderMarks}.ts
  src/input/{picking,orders,placement}.ts   # rozhodování o vstupu, bez PixiJS a testované
  src/game/{view,driver,session}.ts
  src/ui/{hud,minimap,cursor,blockText,mainMenu,lobby,mapPreview,chat,notices,elements}.ts, style.css
  public/sprites/             # 3D-renderované PNG + manifest.json (commitnuté)
server/src/{index,gateway,room,match,messages,validate,authorize,limit,static}.ts
tools/art/   # vlastní 3D modely → sprity (npm run art)
deploy/{aoe.service, deploy.sh, activate.sh, test-deploy.sh}
vite.config.ts, tsconfig.json, package.json           # v rootu
```

Viz též [GAMEPLAY.md](GAMEPLAY.md), [GRAPHICS.md](GRAPHICS.md), [DEVELOPMENT.md](DEVELOPMENT.md),
[DEPLOYMENT.md](DEPLOYMENT.md).
