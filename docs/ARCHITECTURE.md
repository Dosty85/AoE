# Architektura

## Přehled
Webová izometrická RTS (Age of Empires II „lite") s autoritativním multiplayerem pro 2 až 8 hráčů.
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
- **`data/`** — tabulky jednotek, budov a map. Druhy (`UnitKind`, `BuildingKind`) se odvozují z nich a systémy čtou
  jen vlastnosti, nikdy se neptají na konkrétní druh. Nová jednotka = nový řádek v tabulce a grafika.
- **`state.ts`** — datový model `GameState`, `Entity`, `Player`, `Shot`. `entities` jsou vždy seřazené podle id.
- **`step.ts`** — typ `Command` a `step(state, dt)`. Příkazy provádí **`commands.ts`** (`applyCommand`, `canPlace`, `siteFree`).
- **`pathfinding.ts`** — A\*/Dijkstra na gridu (8 směrů, zákaz prořezávání rohů), oblasti dosažitelnosti.
- **`movement.ts`** — chůze, rozestupy, přesun skupiny (jedno hledání od cíle pro všechny), obcházení nových budov.
- **`water.ts`** — kdo patří na vodu (`afloat`, `groundFor`) a kde smí stát přístav. **`transport.ts`** — nakládání a vyložení.
- **`herds.ts`** — rozmístění zvířat, **`wildlife.ts`** — jejich chování, **`hunt.ts`** — lov. Zvíře je `Entity` s `isAnimal`, divoké má
  majitele -1. Zabité zůstává ve stavu s `hp` 0 a `food`, dokud ho někdo nesní nebo se nezkazí.
- **`wild.ts`** — postavy bez hráče (majitel -1). S `neutral` samy nebojují a nikdo se do nich sám nepustí, bez něj jsou
  nepřítel všech. Tabulka je v `data/wild.ts`.
- **`spots.ts`** — místa k stání po půl dlaždici. Kdo těží, staví nebo bojuje, zabere si vlastní.
- **`economy.ts`**, **`build.ts`**, **`combat.ts`** — těžba a výcvik, stavba a opravy, boj a střely.
- **`diplomacy.ts`** — vztahy po dvojicích. Kdo smí na koho, rozhoduje všude jen `hostile(state, a, b)`, nikdy porovnání
  majitelů. Pomoc a opravy řídí `allied`. Čí oči hráč používá, říká `sharesSight`.
- **`sight.ts`** — mlha války, viz níže.
- **`victory.ts`** — kdo vypadl, kdo vyhrál (`winners`), smír. **`score.ts`** — počítadla, vzorec skóre a souhrn po zápase.
- **`ai.ts`** + **`ai/`** — počítačový soupeř. Posílá stejné příkazy jako člověk a o cizích ví jen to, co `knownTo`.
  Voda je v `sea.ts` (ostrovy, místo k vylodění, tabulka podle obtížnosti), `harbor.ts` (přístav, ryby, stavba lodí),
  `fleet.ts` (průzkum a hlídky) a `landing.ts` (plavba s vojskem i s mnichy), mniši a věže v `support.ts`, lov v `hunting.ts`.
  Přírodu má na starosti `ai/nature.ts` (uhýbání, hašení, krysař), `gifts.ts` (dary) a `legends.ts` (obětiště a saň). Koho cvičit, vybírá `choice.ts`, co zkoumat, `progress.ts`. Výzkum, který jen odemkne jednotku, cení `opens` podle její síly.
  Kanony a beranidla (`BREAKERS` v `roles.ts`) se cvičí zvlášť a jdou na budovy.
- **`botDiplomacy.ts`** — jak počítač odpovídá na nabídky spojenectví a kdy je sám nabízí (`proposeTreaty`). Sílu ostatních odhaduje z toho, co viděl.
- **`mapgen.ts`** + **`rng.ts`** — mapa ze seedu. Běží na serveru i v prohlížeči, proto jen základní aritmetika a `sqrt`.
- **`setup.ts`** — `createMatch` (celý začátek) a `matchMap` (jen krajina, budovy dostane klient ze snapshotu).
- **`bell.ts`** — zvon v Town Center. Co kdo dělal, si pamatuje `Entity.duty`, zvon zvoní, dokud ho aspoň jeden vesničan má.
- **`relics.ts`** — kde která relikvie je: na zemi ve `state.relics`, u mnicha a v klášteře v `Entity.relics`. Co o nich hráč ví, vrací
  `knownRelics`. **`relicSpots.ts`** je rozloží na začátku z vlastních náhodných čísel. Počítač je sbírá v `ai/relics.ts`.
- **`nature.ts`** + **`nature/`** — Příroda, `state.nature` drží jen server. `natureSystem` plánuje, co přijde a na koho, a vede běžící události. Každá má
  pravidla `Rule` (`place`, `warn`, `begin`, `tick`, `end`) ve vlastním souboru, zapíše je `all.ts` do `RULES`, čísla jsou v **`data/nature.ts`**.
  Nová událost = řádek v `NATURE`, soubor a řádek v `all.ts`. Kdo co smí, je ve `fair.ts` (střídání, klid) a `harm.ts` (strop škod, Town Center a div), místa hledá `places.ts`,
  kdo o události co ví, říká `eventsFor` v `events.ts`. Chobotnice (`kraken.ts`), nájezdníci (`band.ts`, `raid.ts`) a obr (`giant.ts`, `stride.ts`) mají vlastní krok.
- **`legends/`** — Legendy: `sites.ts` rozmístí legendární místa a `sitesFor` vrací, co o nich hráč ví, `altar.ts`, `horse.ts`, `sword.ts`, `henge.ts` a `lair.ts` jsou
  jednotlivá místa, `piper.ts` a `led.ts` krysař a ti, kdo šli za ním.
- **`visit.ts`** — příkaz `visit`: oběť, najmutí, okradení, zahnání krysaře i pokus o meč. `visitBlock` řekne, proč to nejde, a čte jen to, co hráč ví, takže se ptá
  server, klient i počítač. Co se na místě stane, je ve `VISITS`.
- **Tajné číslo.** Klient zná seed mapy a mohl by si budoucnost spočítat. `Room` proto při startu přidá do `createMatch` číslo, které klientům neposílá.
  Příroda má vlastní generátor `nature.luck` a čte ho jen přes `chance` a `pick` (`luck.ts`). Na `state.rng` nesahá, takže s vypnutými volbami vyjde zápas do puntíku stejně
  (hlídá `tools/otisky.ts`).
- **`plan.ts`** — rozkazy zadané se Shiftem (`queue: true` v příkazu). Každá jednotka má svou frontu `plan`, kroky jsou totéž co příkazy,
  jen bez `ids`. `planSystem` (v `commands.ts`) dá volné jednotce další krok, nejvýš třiceti jednotkám hráče za krok hry. `mayOrder` rozhoduje, jestli
  hráč takový rozkaz smí dát: ptá se server při zadání i fronta ve chvíli, kdy na krok dojde. `clearOrders` ruší jen to, co jednotka dělá, frontu maže příkaz bez `queue`.

- **`formation.ts`** — formace. `formUp` rozdá skupině dlaždice podle tvaru a směru pochodu, `settleIn` přesune ty, kterým něco překáží. Volá je
  `groupMove`, rozkazům ve frontě rozdá místa předem `spotsInFormation`, protože je každý plní sám. Bez formace se hledání míst nemění.
- **`bombard.ts`** — útok na zem (úkol `bombard`, místo je v `dest`). Střela nemá cíl, poškození spočítá až dopad.
- **`stance.ts`** — postoje. `takes` rozhoduje, jestli se jednotka smí do nepřítele pustit sama, `leashOf` jak daleko za ním smí. Boj, který určil hráč
  (`home` je `null`), se jich neptá. Obranný si své místo pamatuje v `post`. **`guard.ts`** — doprovod, do boje ho volá `alarm` v `combat.ts`.

`task` je trvalý úkol jednotky, `target` boj, který ho jen přeruší. Nečinná jednotka má `task` i `act` rovné `idle`.

Pořadí v `step`: diplomacie → pohyb a rozestupy → těžba → stavba → výcvik → posádka, relikvie, lodě → návštěvy → zvyklosti národů → příroda a legendy → zvířata → další rozkaz z fronty → boj a střely → útok za pochodu → doprovod → `removeDead` →
činnost pro animace → skóre → `checkVictory` → výhled.

### Mlha války (`sight.ts`)
`state.fog` drží na dlaždici bity hráčů: kdo ji vidí (`seen`) a kdo ji zná (`explored`). Výhled se přepočítá každý pátý krok,
změna spojenectví, prohra a konec zápasu platí hned. V mlze od přírody ho všem zkrátí `sightFactor` (`nature/fog.ts`). `fog: null` znamená, že každý vidí všechno, tak začínají testy bez nastavení zápasu.

- Dotazy: `canSee(state, hráč, entita)`, `seesTile`, `isExplored`, `knownTo` (vše, o čem hráč ví), `knownById`, `knownCleared`,
  `exploredPercent`. Majitel -1 (příroda) vidí všechno.
- Cizí budova, která zmizí z dohledu, zůstane v `memory` tak, jak vypadala, dokud hráč její místo zase neuvidí. Jednotky ani
  zvířata se nepamatují. Paměť je ve stavu hry, takže přežije výpadek hráče a stejnou má hra bez serveru.
- Počítačoví hráči mají stejnou mlhu jako člověk.

## Multiplayer model
**Autoritativní server s pevným tickem** (ne deterministický lockstep — vyhýbáme se peklu determinismu floatů).
- Klient posílá **příkazy** (`{t:'cmd', cmd}`), ne stav.
- Server drží pro každý zápas jeden `GameState` (`server/src/match.ts`), tickuje na `SIM_HZ` (20 Hz), ověřuje
  vlastnictví entit (`authorize.ts`) a posílá **snapshot** všem v místnosti.
- Klient (`NetDriver`) nahradí stav ze snapshotu a renderuje; pozice sprite **lerpuje** pro plynulost mezi snapshoty.

### Protokol (`shared/src/protocol.ts`)
Klient se první zprávou představí (`hello` s otiskem složky `shared` a případně tajným klíčem). Jiný otisk =
server odpoví `version` a hráč obnoví stránku. Otisky vkládá build (`tools/build-id.mjs`), při vývoji je to `dev`.

- **C→S** `ClientMsg`: `create`, `join`, `leave`, `start`, `pause`, `chat`, `rooms`, změny v místnosti (`LobbyAction`:
  `me`, `map`, `slot`) a `cmd` s příkazem do hry. Tvar každé zprávy ověřuje `server/src/messages.ts`.
- **S→C** `ServerMsg`: `joined` (tajný klíč a dosavadní rozhovor), `room` (celý stav místnosti), `chat`, `rooms`, `error`,
  `gone` (místnost už není), `replaced` (hráč pokračuje v jiné záložce), `init` (nastavení zápasu, z něj si klient
  postaví stejnou mapu) a `snap`.
- **`snap`** nese 20× za sekundu změny od minulé zprávy (`shared/src/snapshot.ts`). Server má pro každého klienta `SnapshotEncoder`,
  klient `SnapshotDecoder`. Po návratu hráče začíná nový. První zpráva má `full` a nese všechno. Entita se posílá jako id, maska polí a jen změněné
  hodnoty. Frontu budovy, shromaždiště, úkol, rozkazy ve frontě (`plan`), právě plněný rozkaz (`goal`), postoj (`stance`) a zásoby dostane jen majitel, rozpis skóre majitel a spojenci (součet všichni),
  nabídku spojenectví jen ti dva, počet relikvií v klášteře jen majitel (u mnicha ho vidí každý). `bell` říká, jestli zvoní můj zvon, `relics` jsou známé relikvie na zemi. Posílá se jen to, co vrátí `knownTo`: co je v mlze, k hráči vůbec nedorazí. Totéž platí pro
  věci na zemi, vytěžené zdroje, zbytky v načatých ložiskách (`amounts`, po desítkách, viz `amounts.ts`), místa ve zprávách a střely (`shotView.ts` nechá jen viditelný kus letu a zamlčí střelce).
  Příroda posílá `events` (běžící události), `sites` (známá legendární místa) a `bubbles` (místa s chobotnicí), vždy celé, když se něco změní. Místo, dráhu a blesky nese
  událost jen pro toho, kdo je smí znát. Klient je má v `state.seenEvents`, `state.seenSites` a `state.bubbles`, `state.nature` u něj není.
  `del` jsou padlí, `hid` ti, kdo jen zmizeli z dohledu nebo se schovali. Podle toho klient pozná, kde má nechat mrtvolu. Čísla všech hráčů přijdou až s koncem zápasu (`over.summary`). 200 jednotek, z nichž 50 jde, je asi 0,13 Mb/s.

Co mlha neskryje: seed mapy klient mít musí, takže upravený klient zná terén a výchozí suroviny. Z čísel id jde odhadnout, kolik věcí
už ve hře vzniklo.

### Rozhovor
`chat` nese kanál `all`, `allies` nebo `foes`. Příjemce určuje server podle vztahů ve chvíli, kdy zprávu dostane, a pamatuje
si je i pro historii po návratu. Ztlumení hráče je jen v prohlížeči.

### Místnost a výpadky
- Pravidla místnosti (kdo smí co měnit, kdy jde začít) jsou v `shared/src/lobby.ts`. Hra proti počítači je tatáž
  místnost bez serveru.
- Klíč k místu je v `sessionStorage`. Po výpadku se `Connection` připojuje znovu a server hráče vrátí na jeho místo.
  Místo drží 2 minuty, místnost bez lidí minutu. Zápas mezitím běží dál, stojí jen když v něm není nikdo.
- Po zápase se místnost hned vrátí do stavu před hrou, výsledek zůstává jen na obrazovkách hráčů.
- Limity (spojení, místnosti a začátky zápasů na adresu, zprávy a příkazy za sekundu) jsou v `server/src/gateway.ts`.
- Kolik jednotek smí hráč v jednom kroku rozhýbat, hlídá `match.ts`: velké rozkazy nad limit počkají ve frontě na další kroky.
- Klientovi, který nestíhá číst, se snapshoty vynechají a pošlou sloučené. Kdo nečte vůbec, toho server odpojí (`room.ts`).

### Driver abstrakce (`client/src/game/driver.ts`)
`SimDriver { state, me, command(c), tick(dt) }`:
- **`LocalDriver`** — single‑player: celou hru drží ve `world` a `state` pro rozhraní z ní skládá stejným
  `SnapshotEncoder` a `SnapshotDecoder` jako server, takže i tady jde vidět jen to, co hráč zná.
- **`NetDriver`** — `command` pošle na server, `tick` nic nedělá (stav řídí snapshoty).

`GameView` je na driveru nezávislý — stejný render/vstup pro obě varianty.

## Server (`server/src`)
Jeden Node proces:
- **`index.ts`** — `http.createServer` se statickým handlerem (`static.ts`) **+** `WebSocketServer({ server })`
  na stejném portu. `PORT`/`STATIC_DIR` z env.
- **`gateway.ts`** — kdo je připojený, seznam místností, limity a rozdělení zpráv.
- **`room.ts`** — jedna místnost: hráči, rozhovor, výpadky a návraty, začátek, pauza a konec zápasu. Pauzu drží místnost, ne simulace: zápas
  se jen přestane posouvat, příkazy počkají ve frontě a každou sekundu odejde `paused`, aby klient nepovažoval ticho za výpadek.
- **`match.ts`** — jeden zápas: fronta příkazů, krok simulace. O spojeních nic neví.
- Každá rychlost hry (`SPEEDS`) má na serveru vlastní hodiny, simulace dělá pořád stejné kroky, jen častěji. Klient
  násobí čas v `LocalDriver` a u animací.
- **`static.ts`** — soubory z `dist/`. Co má otisk v adrese (`/assets/*`, `?v=`), smí prohlížeč držet napořád, zbytek
  ověří podle ETag. Texty posílá zabalené (br, gzip).

## Mapa souborů
```
shared/src/
  constants.ts        # rozměry, dosahy, společné konstanty (viz docs/GAMEPLAY.md)
  types.ts            # GameMap, MapTile, ResourceKind
  protocol.ts         # síťové zprávy
  snapshot.ts         # změnové snapshoty, filtr podle mlhy
  shotView.ts         # střela očima hráče
  amounts.ts          # kolik zbývá v ložiskách, na která hráč vidí
  data/{units,buildings,maps,defs,nature,wild}.ts
  sim/{rng,mapgen,setup,state,availability,activity,pathfinding,spots,movement,economy,build,combat,commands,plan,stance,guard,step,water,transport,herds,wildlife,hunt,sight,nature,visit,wild}.ts
  sim/nature/, sim/legends/, sim/ai/   # události přírody, legendy, počítačový soupeř
  match.ts, lobby.ts, civs.ts   # nastavení zápasu, pravidla místnosti, národy
client/
  index.html
  src/{main,app,player}.ts    # start, střídání obrazovek, zapamatované jméno a klíč
  src/net/connection.ts       # WebSocket s automatickým návratem
  src/render/{iso,sprites,sheets,looks,smoke,ground,groundMap,fog,fogLevels,scatter,motion,scene,camera,orderMarks,cover,outlineMesh}.ts
  src/settings.ts             # nastavení hráče v localStorage, subscribe pro změny
  src/input/{picking,inspect,orders,placement,selection,groups,hotkeys,commandCard,route}.ts   # rozhodování o vstupu, bez PixiJS a testované
  src/game/{view,driver,session}.ts   # view jen skládá vrstvy a řídí smyčku
  src/game/{entities,decor,overlays,outline,ghost,spriteKit}.ts   # kreslení
  src/game/{nature,tornado,giant,kraken,gifts,sites,countdown}.ts     # vrstvy přírody a legendárních míst
  src/render/{weather,haze,tornado,funnel,tremor,gifts}.ts            # jejich výpočty a shadery
  src/game/{sights,sightLayer}.ts   # výjevy, jen u klienta, simulace o nich neví
  src/input/{natureOrders,siteOrders,strangerOrders,offering}.ts      # co udělá pravý klik na zvíře, místo a pocestného, kdo nese oběť
  src/game/{controls,commander,picker,alerts,cleanup}.ts  # události, příkazy, upozornění, úklid
  src/guide/{goals,pointer,guide,tips,firstMatch}.ts  # průvodce prvním zápasem: cíle, kam ukázat, rady, bez DOM
  src/game/coach.ts, ui/guidePanel.ts, ui/guide.css   # průvodce ve hře a jeho panel
  src/ui/{hud,cardPanel,selectionPanel,menu,minimap}.ts, hud.css   # panely (DOM)
  src/ui/{names,players,selectionInfo,minimapView,cursor,blockText}.ts  # texty a výpočty bez DOM
  src/ui/settingsPanel.ts, settings.css  # nastavení, stejné v menu, v místnosti i ve hře
  src/ui/{helpPanel,helpText,natureText}.ts, help.css, help.webp  # nápověda (menu, místnost, F1) a věta o přírodě v místnosti
  src/ui/overview.ts, overview.css, pictures.ts  # přehled národů (DOM)
  src/ui/{civTree,civDiff,effectText,nearest}.ts  # strom, rozdíly a popisy z tabulek přes stats.ts, bez DOM
  src/palette.ts, input/pan.ts # barvy hráčů i pro barvoslepé, rychlost kamery
  src/ui/{mainMenu,lobby,mapPreview,chat,notices,elements}.ts, style.css   # menu, místnost, rozhovor
  src/audio/                  # zvuk: události z rozdílu stavů, rytmus práce, hlasy, krajina, hudba (API v audio.ts)
  public/sprites/             # 3D-renderované PNG + manifest.json (commitnuté)
server/src/{index,gateway,room,match,messages,validate,authorize,limit,static}.ts
tools/art/   # vlastní 3D modely → sprity (npm run art)
tools/sound/ # vlastní syntéza zvuků → osm MP3 pásů a client/src/audio/bank.ts (npm run sound)
deploy/{aoe.service, deploy.sh, activate.sh, test-deploy.sh}
vite.config.ts, tsconfig.json, package.json           # v rootu
```

Viz též [GAMEPLAY.md](GAMEPLAY.md), [GRAPHICS.md](GRAPHICS.md), [DEVELOPMENT.md](DEVELOPMENT.md),
[DEPLOYMENT.md](DEPLOYMENT.md).

## Zvuk

- **Kategorie, ne jednotky.** `audio/kinds.ts` odvodí z tabulek (třídy, druh střely, cena), jak druh zní. Nová jednotka nebo budova se ozve sama, jmenovitě jsou tam jen žerty a řemesla budov.
- **Události z rozdílu stavů.** `events.ts` porovná dva otisky stavu, takže zvuk funguje stejně místně i po síti. `rhythm.ts` přidává údery, kroky a práci v rytmu animací.
- **Zprávy a diplomacie.** Co přijde do `state.news`, ozve se podle tabulky `NEWS` v `news.ts`: druh zprávy → zvuk a kdo ho slyší (`all`, `mine` = `player`, `other` = druhý z dvojice). Nová zpráva potřebuje jen řádek tam. Z `game/view.ts` se ke zprávám nic nepřehrává, znělo by to dvakrát. Nový věk hlásí `players[].age`.
- **Pásy.** `zaklad` se stáhne hned, `boj`, `krajina`, `zver` a `rozkazy` se začátkem zápasu, `vzacne` až při prvním použití. `priroda` (počasí, příšery, legendy) jen v zápase se zapnutou Přírodou nebo Legendami. Dohromady musí mít pod 3 MB (hlídá test).
- **Zvířata a rybolov.** `CRIES` v `kinds.ts` říká, čím se které zvíře ozve. Ránu, smrt a varování před útokem (vlk nebo kanec se z klidu rozběhne a do 7 dlaždic je člověk) pozná `events.ts`, `wildlife.ts` občas ozve jedno ze zvířat na obrazovce. Lodě i rybáři na břehu mají `fish_cast` a `fish_haul` v rytmu animace.
- **Zvuky rozkazů.** Pás `rozkazy` má `town_bell` a `town_bell_clear` (zprávy `alarm` a `calm`), `relic_placed` (zpráva `relic`), `relic_pickup` (mnich zvedl relikvii na dohled) a `order_stance`.
- **Směs.** `mix.ts` drží hlasitost, přednost, strop a odstup každého zvuku, `voices.ts` rozhodne, co zazní (28 hlasů, strop na skupinu, opakování slábne). `mixer.ts` má sběrnice podle nastavení, pod poplachem ztlumí hudbu a na konci drží strop.
- **Hudba.** Nahrané skladby v `client/public/music`, seznam a střídání v `playlist.ts`, přehrávání v `jukebox.ts`. Po spuštění hry hraje vždy `pochod-straze-1`, pak náhodně. Začne prvním kliknutím v menu a pokračuje do zápasu. Soubory jsou srovnané na -16 LUFS, server je posílá po částech. Dřívější skládaná hudba (`compose.ts`, `mood.ts`, `music.ts`, pás `hudba`) zůstala v kódu, hra ji nepoužívá.
