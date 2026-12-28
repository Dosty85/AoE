# Architektura

## Přehled
Webová izometrická RTS (Age of Empires II „lite") s autoritativním 1v1 multiplayerem.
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
| **Server** | `server/src/` | HTTP statika + WebSocket + autoritativní `Room`. |

## Sdílená simulace (`shared/src/sim`)
- **`data/`** — tabulky jednotek, budov a map. Druhy (`UnitKind`, `BuildingKind`) se odvozují z nich a systémy čtou
  jen vlastnosti, nikdy se neptají na konkrétní druh. Nová jednotka = nový řádek v tabulce a grafika.
- **`state.ts`** — datový model `GameState`, `Entity`, `Player`, `Shot`. `entities` jsou vždy seřazené podle id.
- **`step.ts`** — typ `Command` a `step(state, dt)`. Příkazy provádí **`commands.ts`** (`applyCommand`, `canPlace`, `siteFree`).
- **`pathfinding.ts`** — A\*/Dijkstra na gridu (8 směrů, zákaz prořezávání rohů), oblasti dosažitelnosti.
- **`movement.ts`** — chůze, rozestupy, přesun skupiny (jedno hledání od cíle pro všechny), obcházení nových budov.
- **`spots.ts`** — místa k stání po půl dlaždici. Kdo těží, staví nebo bojuje, zabere si vlastní.
- **`economy.ts`**, **`build.ts`**, **`combat.ts`** — těžba a výcvik, stavba a opravy, boj a střely.
- **`mapgen.ts`** + **`rng.ts`** — mapa ze seedu. Běží na serveru i v prohlížeči, proto jen základní aritmetika a `sqrt`.
- **`setup.ts`** — `createMatch` (celý začátek) a `matchMap` (jen krajina, budovy dostane klient ze snapshotu).

`task` je trvalý úkol jednotky, `target` boj, který ho jen přeruší. Nečinná jednotka má `task` i `act` rovné `idle`.

Pořadí v `step`: pohyb a rozestupy → těžba → stavba → výcvik → boj a střely → útok za pochodu → `removeDead` →
činnost pro animace → `checkVictory`.

## Multiplayer model
**Autoritativní server s pevným tickem** (ne deterministický lockstep — vyhýbáme se peklu determinismu floatů).
- Klient posílá **příkazy** (`{t:'cmd', cmd}`), ne stav.
- Server (`server/src/room.ts`) drží jediný `GameState`, tickuje na `SIM_HZ` (20 Hz), ověřuje vlastnictví
  entit (`sanitize`) a broadcastuje **snapshot** všem.
- Klient (`NetDriver`) nahradí stav ze snapshotu a renderuje; pozice sprite **lerpuje** pro plynulost mezi snapshoty.

### Protokol (`shared/src/protocol.ts`)
- **S→C** `ServerMsg`:
  - `init` `{ settings, you, depleted }` — při připojení; klient si z nastavení vygeneruje mapu.
  - `snap` — změny od minulé zprávy (`shared/src/snapshot.ts`). Server má pro každého klienta `SnapshotEncoder`,
    klient `SnapshotDecoder`. První zpráva má `full` a nese všechno. Entita se posílá jako id, maska polí a jen změněné
    hodnoty. Frontu, shromaždiště, úkol a zásoby dostane jen majitel. 200 jednotek, z nichž 50 jde, je asi 0,13 Mb/s.
- **C→S** `ClientMsg`: `{ t:'cmd', cmd }`.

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
- **`room.ts`** — autoritativní místnost: tick loop, fronta příkazů, validace vlastnictví, snapshoty,
  detekce vytěžených dlaždic (diff vůči referenční mapě).
- **`static.ts`** — minimální statický file server pro `dist/` (MIME + SPA fallback).

## Mapa souborů
```
shared/src/
  constants.ts        # rozměry, dosahy, společné konstanty (viz docs/GAMEPLAY.md)
  types.ts            # GameMap, MapTile, ResourceKind
  protocol.ts         # síťové zprávy
  snapshot.ts         # změnové snapshoty
  data/{units,buildings,maps,defs}.ts
  sim/{rng,mapgen,setup,state,availability,activity,pathfinding,spots,movement,economy,build,combat,commands,step}.ts
client/
  index.html
  src/main.ts                 # menu (single/multiplayer), bootstrap
  src/render/{iso,sprites,ground,groundMap,scatter,motion,scene,camera,orderMarks}.ts
  src/settings.ts             # nastavení hráče v localStorage, subscribe pro změny
  src/input/{picking,orders,placement,selection,groups,hotkeys,commandCard}.ts   # rozhodování o vstupu, bez PixiJS a testované
  src/game/{view,driver}.ts   # view jen skládá vrstvy a řídí smyčku
  src/game/{entities,decor,overlays,ghost,spriteKit}.ts   # kreslení
  src/game/{controls,commander,picker,alerts,cleanup}.ts  # události, příkazy, upozornění, úklid
  src/ui/{hud,cardPanel,selectionPanel,menu,minimap}.ts, hud.css   # panely (DOM)
  src/ui/{names,players,selectionInfo,minimapView,cursor,blockText}.ts  # texty a výpočty bez DOM
  src/audio/                  # zvuk: události z rozdílu stavů, rytmus práce, hlasy, krajina, hudba (API v audio.ts)
  public/sprites/             # 3D-renderované PNG + manifest.json (commitnuté)
server/src/{index,room,static}.ts
tools/art/   # vlastní 3D modely → sprity (npm run art)
tools/sound/ # vlastní syntéza zvuků → jeden MP3 pás a client/src/audio/bank.ts (npm run sound)
deploy/{aoe.service, deploy.sh}
vite.config.ts, tsconfig.json, package.json           # v rootu
```

Viz též [GAMEPLAY.md](GAMEPLAY.md), [GRAPHICS.md](GRAPHICS.md), [DEVELOPMENT.md](DEVELOPMENT.md),
[DEPLOYMENT.md](DEPLOYMENT.md).
