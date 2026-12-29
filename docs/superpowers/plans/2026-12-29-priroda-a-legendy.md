# Příroda a Legendy: plán práce

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Do hry přibudou volitelné přírodní události a legendy, které zabolí, ale nerozhodnou zápas.

**Architecture:** Všechno, co má vliv na hru, je nový systém `natureSystem` ve sdílené simulaci (`shared/src/sim/nature/`, `shared/src/sim/legends/`), stav drží
`state.nature` (`null` = vypnuto). Klient dostává události snapshotem přes mlhu války, kreslí je a posílá jediný nový příkaz `visit`. Výjevy jen na pohled žijí jen v klientovi.

**Tech Stack:** TypeScript, PixiJS, vitest, vlastní render grafiky (`npm run art`) a syntéza zvuku (`npm run sound`), Playwright pro E2E. Žádná nová závislost.

**Spec:** [../specs/2026-12-29-priroda-a-legendy-design.md](../specs/2026-12-29-priroda-a-legendy-design.md). Čísla událostí tu neopakuju: „podle zadání" znamená tabulky v kapitolách 1 až 6.

## Global Constraints

- S Přírodou `off` a Legendami `false` se zápas odehraje přesně jako před změnou. Výchozí je obojí vypnuté, První zápas taky.
- Town Center ani div příroda a příšery nikdy nepoškodí. Žádná vyžádaná škoda před 5:00, dobré věci nejdřív ve 3:00.
- Pravidla jen v `shared/src/sim`, čísla jen v `shared/src/data/nature.ts`. Komentáře a texty česky, stejným stylem jako okolí.
- Náhoda přírody jen přes `chance(state)` a `pick(state, …)` z `nature/luck.ts`. Nikdy `roll(state)` ani `Math.random()`.
- Klient se nesmí dozvědět tajné číslo, obsah koně ani budoucí události.
- Čas se počítá v krocích (`state.tick`, `SIM_HZ` = 20), ne v hodinách, kvůli pauze a rychlosti hry.
- Grafika a zvuk jen vlastní. Purpurová klíčová barva jen na tom, co má mít barvu hráče.
- Záblesk přes celou obrazovku nejvýš jednou za 2 s a jde vypnout.
- Krok simulace s osmi hráči zdraží nejvýš o 10 %.

## Review Focus

1. Hráč vypadne a vrátí se uprostřed události: vidí stejné počasí, meteorit i místa jako ostatní (test v úkolu 8 a 10).
2. Cíl události mezitím prohraje, vzdá se nebo změní spojence: událost doběhne nebo skončí, nic nespadne (úkol 2).
3. Dva hráči kliknou na téhož žoldáka nebo poutníky ve stejném kroku: dostane je jeden a platí jen on (úkol 11).
4. Kdo je schovaný v budově nebo na lodi, tornádo ani blesk ho nezraní (úkol 5 a 15).
5. Malá plná mapa, kam se událost nebo místo nevejde: přeskočí se, start zápasu ani krok hry se nezasekne (úkol 2 a 16).

## Než se začne

- Na `feat/formace` jsou teď rozdělané neuložené změny ve stejných souborech. Počkat, až budou v commitu, pak z ní založit větev `feat/priroda`.
- Nová pole entity ve snapshotu jsou bity masky a vejde se jich 31. Dnes jich je 25, plán přidá tři: `neutral`, `heldBy`, `hero`.
- Každý úkol končí `npm test`, `npm run check` a commitem. Milníky (konec kroku) navíc `npm run build:all` a chvíle hraní.

## Soubory

| Soubor | Odpovědnost |
|---|---|
| `shared/src/data/nature.ts` | druhy událostí a míst, všechna čísla, která událost patří do které úrovně, Rázu a mapy |
| `shared/src/data/wild.ts` | jednotky bez hráče: `kraken`, `giant`, `san`, `trojanHorse`, `merchant`, `piper` (stejně jako `animals.ts`) |
| `shared/src/sim/nature.ts` | `natureSystem`, plánovač |
| `shared/src/sim/nature/luck.ts`, `fair.ts`, `harm.ts`, `places.ts` | náhoda, výběr oběti a stropy, zásahy, hledání místa |
| `shared/src/sim/nature/<událost>.ts` | jedna událost = jeden `Rule` |
| `shared/src/sim/legends/sites.ts` a `<místo>.ts` | losování a rozmístění, chování míst |
| `shared/src/sim/visit.ts` | příkaz `visit` |
| `shared/src/sim/ai/nature.ts` | co s přírodou dělá počítač |
| `client/src/render/weather.ts`, `client/src/game/nature.ts` | počasí přes obraz; kruhy, dráhy, místa a výjevy na mapě |
| `tools/art/wild.js`, `tools/art/sites.js` | modely |

---

## Krok 1: základ, bouřka, zvířata

### Task 1: Volby v místnosti a otisk dnešního chování

**Files:**
- Create: `tools/otisky.ts`, `tests/fixtures/otisky.json`, `tests/natureOff.test.ts`
- Modify: `shared/src/match.ts`, `shared/src/lobby.ts`, `server/src/messages.ts`, `client/src/ui/lobby.ts`
- Test: `tests/lobby.test.ts`, `tests/server.test.ts`

**Interfaces (Produces):**
```ts
// match.ts
export const NATURES = { off: { name: 'Vůbec', hint }, low: { name: 'Málo', hint }, medium: { name: 'Středně', hint }, high: { name: 'Hodně', hint } } as const
export type NatureLevel = keyof typeof NATURES
export const MOODS = { both: { name: 'Obojí', hint }, good: { name: 'Pozitivní', hint }, harsh: { name: 'Drsné', hint }, show: { name: 'Jen na efekt', hint } } as const
export type Mood = keyof typeof MOODS
// MatchSettings: nature?: NatureLevel, legends?: boolean, mood?: Mood   (chybí = off, false, both)
// LobbyState a GameOptions: nature, legends, mood
// tools/otisky.ts
export function fingerprint(state: GameState): string // z id, owner, kind, x, y, hp entit, surovin hráčů, state.rng a tick; nová pole schválně nečte
```

- [ ] **Step 1:** Napsat `tools/otisky.ts` a ještě **před jinou změnou** uložit otisky do `tests/fixtures/otisky.json`: semínka 1–20, dva těžcí počítači, všechny mapy dokola, stav po celém zápase; a zvlášť po 3 minutách.
- [ ] **Step 2:** Test `tests/natureOff.test.ts`: „bez přírody se zápas odehraje jako dřív" pro prvních 6 semínek po 3 minutách; celých 20 ověřuje `npx tsx tools/otisky.ts --over`. Spustit, projde.
- [ ] **Step 3:** Padající testy místnosti:
```ts
it('příroda a legendy jsou vypnuté a do nastavení se nepíšou', () => {
  const s = matchSettings(newLobby('', 1))
  expect([s.nature, s.legends, s.mood]).toEqual([undefined, undefined, undefined])
})
it('Ráz se posílá, jen když má co ovlivnit', () => {
  const l = { ...newLobby('', 1), mood: 'harsh' as const }
  expect(matchSettings(l).mood).toBeUndefined()
  expect(matchSettings({ ...l, legends: true })).toMatchObject({ legends: true, mood: 'harsh' })
})
it('server pustí jen známé hodnoty', () => {
  expect(parseMessage('{"t":"map","nature":"high","legends":true,"mood":"show"}')).not.toBeNull()
  expect(parseMessage('{"t":"map","nature":"hodne"}')).toBeNull()
})
```
- [ ] **Step 4:** Doplnit volby do `match.ts`, `newLobby` (`off`, `false`, `both`), `matchSettings` a `SHAPES.map`.
- [ ] **Step 5:** V `lobby.ts` klienta přidat do `rules()` výběry „Příroda" a „Ráz" a zaškrtávátko „Legendy". Ráz je zašedlý, když je Příroda `off` a Legendy vypnuté. Mění jen zakladatel, `title` je nápověda volby.
- [ ] **Step 6:** Testy, `npm run check`, commit `feat: volby Příroda, Legendy a Ráz v místnosti`.

### Task 2: Plánovač, férovost a zásahy

**Files:**
- Create: `shared/src/data/nature.ts`, `shared/src/sim/nature.ts`, `shared/src/sim/nature/{luck,fair,harm,places}.ts`
- Modify: `shared/src/sim/state.ts` (`nature: NatureState | null`, `createState` dá `null`), `setup.ts`, `step.ts` (za `customsSystem`), `score.ts` (`countFall`), `server/src/room.ts`, `server/src/match.ts`, `client/src/game/driver.ts`
- Test: `tests/nature.test.ts`

**Interfaces (Produces):**
```ts
// data/nature.ts
export type NatureKind = 'storm' | 'fire' | 'fog' | 'pack' | 'raid' | 'tornado' | 'rainbow' | 'herd' | 'pilgrims' | 'merchant' | 'mercenary' | 'meteor' | 'wreck' | 'whale' | 'piper' | 'giant'
export const NATURE: Record<NatureKind, { harm: boolean; from: NatureLevel | null; maps: readonly MapType[] | 'all'; warn: number; lasts: number }> // from null = neplánuje se, spouští ho něco jiného
export const PACE: Record<Exclude<NatureLevel, 'off'>, number>  // 600, 300, 150 s
// sim/nature.ts
export interface NatureEvent {
  id: number; kind: NatureKind; at: Vec; radius: number
  start: number; on: number; until: number   // kroky: začátek varování, začátek účinku, konec
  targets: number[]                          // hráči, na které míří; prázdné = nikdo nebo všichni
  show: boolean                              // jen na pohled
  path?: Vec[]; marks?: { x: number; y: number; at: number }[]; ids?: number[]
  toll: Record<number, { units: number; buildings: number }>
}
export interface NatureState { level: NatureLevel; legends: boolean; mood: Mood; mapType: MapType; luck: { rng: number }; events: NatureEvent[]; nextAt: number; hits: { count: number; calmUntil: number }[]; sites: Site[] } // Site přidá úkol 16, do té doby []
export interface Rule { place(state: GameState, target: number | null): Pick<NatureEvent, 'at' | 'radius'> & Partial<NatureEvent> | null; begin?(state, ev): void; tick?(state, ev, dt): void; end?(state, ev): void }
export const RULES: Partial<Record<NatureKind, Rule>>
export function startEvent(state: GameState, kind: NatureKind, target?: number | null): NatureEvent | null // null = nenašlo se místo
export function natureSystem(state: GameState, dt: number): void
// luck.ts
export const chance: (state: GameState) => number; export const pick: <T>(state: GameState, list: readonly T[]) => T
// fair.ts
export function victim(state: GameState): number | null; export function mayHarm(state: GameState): boolean // čas ≥ 5:00 a div nemá pod 2 minuty
// harm.ts
export const BY_NATURE = -2
export function harm(state: GameState, ev: NatureEvent, e: Entity, hp: number, floor?: number): void // floor = podíl maxHp, pod který neklesne
export function toss(state: GameState, e: Entity, from: Vec, tiles: number): void // dopadne na dlaždici ze stejné oblasti
// setup.ts
export function createMatch(s: MatchSettings, secret?: number): GameState
```

- [ ] **Step 1:** Padající testy:
  - `vypnuto obojí: state.nature je null a systém nic nedělá; jen Legendy: stav existuje s level 'off' a neplánuje se nic z Přírody`
  - `rozestup je na Málo 600, Středně 300, Hodně 150 s ± 30 %` (průměr z 200 plánů do 5 % od hodnoty)
  - `do 5:00 žádná škodlivá, do 3:00 žádná vůbec`
  - `v Rázu good se plánují dobré a k nim storm a fog se show: true, v harsh jen škodlivé, v both půl na půl (40–60 % z 500), v show má každá událost show: true a jen storm, fog a rainbow`
  - `události vybírá podle úrovně a mapy` (na Ostrovech nikdy `pack`, `raid`, `herd`, `merchant`, `mercenary`, `meteor`)
  - `oběť je ten s nejmíň zásahy, má pak 4 minuty klid, na Hodně 3, kdo má 5 a méně vesničanů, vybraný není`
  - `pro pět a víc hráčů míří škodlivá událost na dva`
  - `harm: Town Center ani div neztratí nic; čtvrtá jednotka a druhá budova téhož hráče zůstane na 1 HP`
  - `co zničila příroda, nezmění skóre nikomu`
  - `cíl, který mezitím prohrál, událost nezastaví ani neshodí`
  - `událost bez volného místa se přeskočí a plánuje se další`
  - `stejné semínko a jiné tajné číslo dají jiné události; MatchSettings v init tajné číslo neobsahují`
- [ ] **Step 2:** Spustit `npx vitest run tests/nature.test.ts`, padá. Tabulka map tam, kde ji zadání nepíše číslem: `wreck` coast, rivers, islands; `whale` coast, islands;
  `fire`, `rainbow`, `giant` a `piper` mají `from: null`, spouští je bouřka, obětiště a Legendy.
- [ ] **Step 3:** Implementovat. `luck.rng` začíná na `s.seed ^ secret ^ 0x4a7e`, `chance` volá existující `roll(state.nature.luck)`. Server a `LocalDriver` dávají `randomSeed()`, jinde chybí = 0. Zásah nastaví `hurtBy = BY_NATURE`,
  `hurt` v `combat.ts` totéž, když je útočník -1; `countFall` při něm hned skončí.
- [ ] **Step 4:** Testy i `tests/natureOff.test.ts` projdou. Commit `feat: plánovač přírodních událostí a pravidla férovosti`.

### Task 3: Jednotky, které nepatří hráči

**Files:** Create `shared/src/data/wild.ts`, `shared/src/sim/wild.ts`. Modify `data/units.ts` (`UNITS` je sloučí jako `ANIMAL_UNITS`), `state.ts` (`Entity.neutral: boolean`), `combat.ts`, `shots.ts`, `plan.ts`, `snapshot.ts` (`KINDS`, pole `neutral`), `server/src/authorize.ts`. Test `tests/wild.test.ts`.

**Interfaces (Produces):**
```ts
export type WildKind = 'kraken' | 'giant' | 'san' | 'trojanHorse' | 'merchant' | 'piper'
export const isWild: (k: EntityKind) => k is WildKind
export const leaveAlone: (e: Entity) => boolean // zvíře nebo neutral: nikdo se do něj nepustí sám
export const mayStrike: (e: Entity) => boolean  // neutrál, na kterého hráč smí zaútočit rozkazem: trojanHorse, san
```

- [ ] **Step 1:** Testy: `voják bez majitele napadne vesničana a hráčovi vojáci se mu brání`; `věž ani voják si nevybere neutrála, plošný kámen ho nezraní`; `rozkaz útok jde na koně a saň, na kupce a poutníky ne (i přes authorize)`; `neutrál projde snapshotem jako neutrál`; `střelec, loď i stroj bez majitele se pohnou a střílí bez výjimky`.
- [ ] **Step 2:** Spustit, padá. Implementovat: ve čtyřech místech, kde dnes automatický výběr vyřazuje `isAnimal` (`enemyInSight`, `nearestAround`, `foesOf`, `hurtsOwnMore`), použít `leaveAlone`; zvířata se v `foesOf` chovají dál jako dnes.
- [ ] **Step 3:** Testy, `natureOff`, commit `feat: neutrální postavy a nepřátelé bez hráče`.

### Task 4: Události u klienta: zprávy, minimapa, zvuk

**Files:** Modify `shared/src/snapshot.ts`, `state.ts` (`NewsKind`: `omen`, `harmless`, `prize`, `lost`; `News.nature?: NatureKind`), `client/src/ui/newsText.ts`, `client/src/audio/news.ts`, `client/src/ui/minimap.ts`, `client/src/game/view.ts`. Test `tests/natureView.test.ts`, `tests/news.test.ts`.

**Interfaces (Produces):**
```ts
export interface SeenEvent { id: number; kind: NatureKind; start: number; on: number; until: number; show: boolean; at?: Vec; radius?: number; path?: Vec[]; marks?: NatureEvent['marks'] }
export function eventsFor(state: GameState, me: number): SeenEvent[] // místo jen pro cíl, jeho spojence a toho, kdo tam vidí; meteor, fog a rainbow všem
// SnapMsg.events?: SeenEvent[]; GameState.seenEvents: SeenEvent[] (zná jen klient)
```

- [ ] **Step 1:** Testy: `cizí bouřka přijde bez místa, moje, spojencova a ta na očích s místem`; `konec události zmizí i u klienta`; `ve snapshotu nejsou nextAt, luck ani budoucí marks` (blesk se posílá 3 s předem); `každý NatureKind má text varování` (cyklus přes `NATURE`).
- [ ] **Step 2:** Padá, implementovat. Varování zapíše `startEvent` jako `omen` s místem a `to` = kdo ho smí znát; ostatním druhá zpráva bez místa. Minimapa kreslí značku po celou dobu varování i události, dráhu jako čáru.
- [ ] **Step 3:** Testy, commit `feat: varování před přírodou ve zprávách a na minimapě`.

### Task 5: Bouřka, požár lesa, duha

**Files:** Create `shared/src/sim/nature/{storm,fire,rainbow}.ts`. Modify `economy.ts` (rychlost pole), `build.ts` (oprava zhasne oheň), `state.ts` (`Entity.burnUntil: number`). Test `tests/storm.test.ts`.

**Interfaces:** Consumes `Rule`, `harm`, `toss`. Produces `fieldBoost(state: GameState): number` (1, nebo 1.25).

- [ ] **Step 1:** Testy s čísly ze zadání: `čtyři blesky za 45 s, každý ohlášený 3 s předem`; `zásah 40, do 1,5 dlaždice 10 a odhození`; `kdo z kruhu odejde, nic neztratí`; `schovaný v budově nic neztratí`; `budova 20 % a pak 15 % za 30 s, pod 10 % neklesne; první úder opravy zhasne oheň`; `zasažený strom: 3–6 stromů shoří za 40 s, dlaždice jsou průchozí a vytěžené, ne do 12 dlaždic od Town Center ani v prstenci Arény`; `duha po bouřce v polovině případů, pole 90 s o 25 % rychleji všem`; `show: nic se nestane nikomu`.
- [ ] **Step 2:** Padá, implementovat, testy projdou, commit `feat: bouřka s blesky, požár lesa a duha`.

### Task 6: Smečka a tah zvěře

**Files:** Create `shared/src/sim/nature/{pack,herd}.ts`. Modify `wildlife.ts` (vlk s cestou jde dál a loví, koho potká). Test `tests/pack.test.ts`.

- [ ] **Step 1:** Testy: `4 vlci, na Hodně 6, projdou do 20 dlaždic od základny a po 90 s se usadí aspoň 14 dlaždic od každého Town Center`; `napadnou vesničana v cestě`; `na Ostrovech se nespustí`; `8 srn přejde mapu přes střed, vesničan je loví jako ostatní, na konci mapy zmizí`.
- [ ] **Step 2:** Padá, implementovat (vlky i srny přidá `spawn(state, -1, …)`, místa z `places.ts`), commit `feat: putující smečka a tah zvěře`.

### Task 7: Počasí na obrazovce

**Files:** Create `client/src/render/weather.ts`, `client/src/game/nature.ts`. Modify `view.ts`, `client/src/settings.ts` (`flashes: boolean`, výchozí `true`), `settingsPanel.ts`, `client/src/audio/ambience.ts`, `tools/sound/*`. Test `tests/weather.test.ts`.

**Interfaces (Produces):** `weatherOf(events: SeenEvent[], tick: number): { dark: number; rain: number; fog: number; sand: number; rainbow: number }` (0–1, čistá funkce); `class NatureLayer { update(state, dt, view): void }`.

- [ ] **Step 1:** Testy `weatherOf`: náběh za 15 s varování, doznění za 5 s, víc událostí se nesčítá přes 1; `záblesk nejvýš jednou za 2 s a při flashes: false vůbec`; `calm()` vypne déšť v pohybu jako ostatní efekty.
- [ ] **Step 2:** Implementovat déšť, ztmavení, blesk s kruhem na zemi, duhu, hořící stromy (stávající plameny ze `smoke.ts`). Zvuky: `thunder`, `rain` (smyčka), `howl`, `omen`.
- [ ] **Step 3:** V prohlížeči přes `__aoe.world` spustit bouřku nad základnou, vyfotit varování, blesk a duhu, prohlédnout. Commit `feat: bouřka je vidět a slyšet`.

### Task 8: Počítač a návrat do hry, konec kroku 1

**Files:** Create `shared/src/sim/ai/nature.ts`. Modify `ai.ts` (`dodge(v)` před `shelter`), `ai/view.ts` (`wild: Entity[]` = vidění nepřátelé bez hráče), `ai/army.ts` (`threats` přidá `v.wild`). Test `tests/ainature.test.ts`, `tests/snapshot.test.ts`.

**Interfaces (Produces):** `dodge(v: View): void`, `mend(v: View): void`; `View.wild`.

- [ ] **Step 1:** Testy: `střední odvede z kruhu vesničany, těžký všechny, lehký nikoho`; `hořící budovu začne každý počítač opravovat do 5 s`; `vojáci bez hráče u základny jsou hrozba, ale útočná vlna na ně nemíří a neutrál není ve foes ani wild`; `počítač reaguje jen na SeenEvent, ne na state.nature`; `nový SnapshotEncoder uprostřed bouřky dá klientovi stejné seenEvents, jaké má hráč, který nevypadl`.
- [ ] **Step 2:** Padá, implementovat, testy projdou.
- [ ] **Step 3:** `npx tsx tools/otisky.ts --over`, `npm run build:all`, odehrát pár minut na Hodně. Commit `feat: počítač uhýbá bleskům a hasí`.

---

## Krok 2: mlha a dárky

### Task 9: Mlha, liják a písečná bouře

**Files:** Create `nature/fog.ts`. Modify `sight.ts` (razítko výhledu), `weather.ts`. Test `tests/fogEvent.test.ts`.

**Interfaces (Produces):** `sightFactor(state: GameState): number`; `fogLook(map: MapType): 'mist' | 'sand' | 'rain'`.

- [ ] **Step 1:** Testy: `60 s vidí všichni o 40 % míň, nejmíň 3 dlaždice, i budovy; dostřel se nemění`; `s mapou bez mlhy války se výhled nemění`; `show nic nezkrátí`; vzhled podle zadání pro všech osm map.
- [ ] **Step 2:** Padá, implementovat, prohlédnout, commit `feat: mlha, písečná bouře a liják`.

### Task 10: Meteorit, vrak, velryba

**Files:** Create `nature/{meteor,wreck,whale}.ts`. Modify `sight.ts` (`Fog.grown: { tile: number; kind: ResourceKind; knows: number }[]`), `snapshot.ts` (`grown?: [tile, ResourceKind, amount][]`), `state.ts` (`Item.kind: 'marble' | 'gold'`), `customs.ts` (`pickItems`), `client/src/game/decor.ts`, `minimap.ts`. Art `sites.js`: `wreck`, `whale`, `meteor`, hromádka zlata. Test `tests/gifts.test.ts`, `tests/snapshot.test.ts`.

**Interfaces (Produces):** `growResource(state: GameState, tile: number, kind: ResourceKind, amount: number): void`; `knownGrown(state: GameState, player: number): Fog['grown']`; `dropGold(state: GameState, at: Vec, piles: number, each: number): void`.

- [ ] **Step 1:** Testy: `meteorit dopadne aspoň 14 dlaždic od každého Town Center, po 12 s varování, a zůstanou 3 dlaždice po 400 zlata`; `dopad nic nezabije`; `klient ložisko zná, až když ho vidí, a minimapa se překreslí`; `kdo vypadl a vrátil se, má ho taky; vytěžené se mu nevrátí`; `vytěžené zlato z něj se počítá do skóre, sebraná hromádka ne`; `vrak: 3 hromádky po 60 na břehu, na Ostrovech u každého ostrova`; `velryba 600 jídla, zpracuje ji vesničan a kazí se jako zvíře`.
- [ ] **Step 2:** Padá, implementovat. Velryba je nový druh v `ANIMALS` (`whale`, meat 600, rot 0.4) rovnou s `hp` 0. V dekodéru přijde `grown` před `depleted`.
- [ ] **Step 3:** Render modelů, prohlédnout, commit `feat: meteorit, vrak a velryba`.

### Task 11: Příkaz visit, poutníci, žoldák, kupec

**Files:** Create `shared/src/sim/visit.ts`, `nature/{pilgrims,mercenary,merchant}.ts`. Modify `step.ts`, `commands.ts`, `plan.ts` (`mayOrder`, `goalOf`), `state.ts` (`UnitTask` + `'visit'`), `snapshot.ts` (`STEPS`), `validate.ts`. Test `tests/visit.test.ts`, `tests/serverFuzz.test.ts`.

**Interfaces (Produces):**
```ts
// Command: ({ type: 'visit'; ids: number[]; targetId: number; gift?: 'food' | 'wood' | 'gold' } & Queued)
export function visitBlock(state: GameState, player: number, targetId: number, gift?: Gift): 'gone' | 'poor' | 'wrongUnit' | 'waiting' | null
export function visitSystem(state: GameState, dt: number): void // dojde do 1,5 dlaždice a zavolá obsluhu
export const VISITS: { mercenary; merchant; altar; sword } // obsluha: (state, visitor, target, gift) => void; altar a sword doplní úkoly 18 a 20
```

- [ ] **Step 1:** Testy: `poutníci se přidají sami k první jednotce do 2 dlaždic, i nad strop populace`; `žoldák stojí 80 zlata a čeká, bez zlata se nic nestane`; `dva hráči ve stejném kroku: dostane ho nižší id návštěvníka, druhý neplatí`; `kupec jde 3 minuty, voják do 6 dlaždic dává 1 zlato za sekundu jednomu hráči, nejbližšímu`; `okradení dá 150 hned, kupec uteče a zloděj je příští cíl nájezdníků`; `visit jde do fronty a server odmítne cizí jednotky, neznámé id i cíl v mlze`.
- [ ] **Step 2:** Padá, implementovat (zloděj se zapíše do `NatureState.wanted: number | null`, výchozí `null`), commit `feat: poutníci, žoldák a kupec`.

### Task 12: Ovládání a podoba neutrálů, konec kroku 2

**Files:** Modify `client/src/input/{orders,inspect,picking}.ts`, `ui/{cursor,selectionInfo,names,icons}.ts`, `ai/nature.ts`. Create `tools/art/wild.js` (kupec s vozem). Test `tests/orders.test.ts`, `tests/cursor.test.ts`, `tests/ainature.test.ts`, `tests/names.test.ts`.

- [ ] **Step 1:** Testy: `pravý klik vojákem na žoldáka = visit, kurzor visit, popis „Najmout za 80 zlata"`; `na kupce pravý klik vojákem = doprovod chůzí, s Alt = okrást`; `bez zlata kurzor forbidden a důvod`; `každý WildKind má jméno a popis`; počítač podle tabulky v kapitole 6: meteorit, vrak, velryba, poutníci, žoldák, kupec.
- [ ] **Step 2:** Padá, implementovat, render, prohlédnout v prohlížeči.
- [ ] **Step 3:** Milník: `--over`, `build:all`, commit `feat: neutrálové se dají ovládat a počítač je využije`.

---

## Krok 3: nájezdníci, chobotnice, tornádo

### Task 13: Nájezdníci

**Files:** Create `nature/raid.ts`. Modify `client/src/palette.ts` (`WILD_COLOR` tmavě hnědá pro obě palety), `render/frames.ts`, `render/sprites.ts`, `game/overlays.ts` (značka nad hlavou). Test `tests/raid.test.ts`, `tests/palette.test.ts`.

- [ ] **Step 1:** Testy: `3, 4, 6 a 8 podle nejvyššího věku na mapě, složení podle krajiny jen z existujících UNIT_KINDS`; `jdou na vesničany a krajní budovy, na Town Center nikdy`; `po 90 s odejdou a na kraji mapy zmizí`; `15 zlata za každého tomu, kdo ho zabil, 60 za posledního`; `wanted má přednost a pak se smaže`; `hnědá se od každé barvy obou palet liší aspoň tolik jako dvě nejbližší barvy hráčů`.
- [ ] **Step 2:** Padá, implementovat, prohlédnout, commit `feat: nájezdníci`.

### Task 14: Chobotnice

**Files:** Create `nature/kraken.ts`. Modify `state.ts` (`Entity.heldBy: number | null`), `movement.ts`, `snapshot.ts`, art `wild.js` (`kraken`: klid pod hladinou, držení, zásah, smrt). Test `tests/kraken.test.ts`.

**Interfaces (Produces):** `krakenSystem(state: GameState): void`, volá ho `natureSystem`; není to `NatureEvent`, plánovač o něm neví.

- [ ] **Step 1:** Testy: `od Středně na Pobřeží a Ostrovech od 5:00, jedna, od mapy 96 dvě, na hlubokém hejnu, nejvzdálenější hráč to má nejvýš o 25 % dál`; `loď do 4 dlaždic přes 8 s chytí, chycená se nehne`; `ubrání 100 HP do 20 s loď pustí`; `jinak se po 20 s potopí, ztrátu skóre nepočítá`; `naložený transport nechá být, prázdný ne`; `naráz drží jednu`; `za zabití 200 zlata, nová za 4 minuty`; `v good a show není`.
- [ ] **Step 2:** Padá, implementovat. Hráči s chycenou lodí přijde zpráva s místem a odpočet je vidět nad lodí.
- [ ] **Step 3:** Render, prohlédnout, commit `feat: chobotnice stahuje lodě`.

### Task 15: Tornádo, konec kroku 3

**Files:** Create `nature/tornado.ts`. Modify `client/src/game/nature.ts`, `ai/nature.ts`. Test `tests/tornado.test.ts`.

- [ ] **Step 1:** Testy: `jen na Hodně`; `dráha je celá známá 12 s předem a nikde není blíž než 6 dlaždic k Town Center`; `40 s rychlostí vesničana`; `15 HP jednou, odhození 3–5 dlaždic, stun 2 s, vždy do stejné dosažitelné oblasti`; `budova 30 % jednou, loď 25 %`; `schovaný nic`; `počítač uhne podle tabulky`.
- [ ] **Step 2:** Padá, implementovat, prohlédnout, milník (`--over`, `build:all`), commit `feat: tornádo`.

---

## Krok 4: menší legendy

### Task 16: Místa na mapě

**Files:** Create `shared/src/sim/legends/sites.ts`. Modify `setup.ts` (po `placeRelics`), `snapshot.ts` (`sites`), `commands.ts` (`canPlace` na místě nestaví), `client/src/game/nature.ts`, `input/{picking,inspect}.ts`, `minimap.ts`. Test `tests/sites.test.ts`.

**Interfaces (Produces):**
```ts
export type SiteKind = 'altar' | 'horse' | 'sword' | 'henge' | 'lair'
export interface Site { id: number; kind: SiteKind; x: number; y: number; radius: number; unit?: number; readyAt: number; tries: Record<number, number>; taken?: true }
export const DRAWN: Record<MapSize, number> // 48: 2, 72: 3, 96: 4, 120: 5, 144: 5
export function allowed(mood: Mood, map: MapType): SiteKind[]
export function placeSites(state: GameState): void
export function siteById(state: GameState, id: number): Site | undefined
export function sitesFor(state: GameState, me: number): Pick<Site, 'id' | 'kind' | 'x' | 'y' | 'radius' | 'readyAt' | 'taken'>[] // jen prozkoumané
```

- [ ] **Step 1:** Testy: `počty podle velikosti a Rázu`; `v harsh je vždy obětiště a není sword ani henge`; `v good není lair`; `v show nic`; `na Ostrovech jedno, na prostředním ostrově, nikdy lair`; `každé nejméně 14 dlaždic od Town Center, nejvzdálenější hráč to má nejvýš o 25 % dál, když to nejde, o 50 %` (všechny mapy, velikosti a 2, 4 a 8 hráčů, 5 semínek); `co se nevejde, vynechá se, nejvýš 600 pokusů na místo`; `relikvie, zvířata a mapa se proti vypnutým legendám nepohnou`; `náhled mapy v místnosti je bez nich`; `neprozkoumané místo ve snapshotu není`.
- [ ] **Step 2:** Padá, implementovat. Vzdálenosti měří `explore` jako `relicSpots.ts`; na Ostrovech vzdušnou čarou.
- [ ] **Step 3:** Testy, commit `feat: rozmístění legendárních míst`.

### Task 17: Trojský kůň

**Files:** Create `legends/horse.ts`. Art `wild.js` (`trojanHorse`), zvuk `knock`. Test `tests/horse.test.ts`.

- [ ] **Step 1:** Testy: `sám nic nedělá a nikdo do něj sám neútočí`; `300 HP, pak buď 250 zlata na zemi, nebo 5 vojáků podle věku a 100 zlata`; `půl na půl (45–55 % z 1000), good vždy zlato, harsh vždy vojáci`; `ťuká jen s vojáky, v průměru po 12 s, zpráva jde jen hráči s jednotkou do 4 dlaždic`; `snapshot obsah neprozradí`.
- [ ] **Step 2:** Padá, implementovat, render, prohlédnout, commit `feat: trojský kůň`.

### Task 18: Excalibur a Stonehenge

**Files:** Create `legends/{sword,henge}.ts`. Modify `state.ts` (`Entity.hero: boolean`), `snapshot.ts`, `shots.ts` (útok), `monk.ts`, `sight.ts`, `ui/selectionInfo.ts`. Art `sites.js`. Test `tests/sword.test.ts`, `tests/henge.test.ts`.

- [ ] **Step 1:** Testy: `zkouší jen pěší voják, 5 s, 8 % (z 2000 pokusů 6–10 %)`; `každý jednou, hráč jednou za minutu`; `hrdina +50 % zdraví a útoku, mnich ho nepřetáhne, vylepšení linie mu bonus nechá`; `po jeho smrti i rozpuštění jde meč znovu vytáhnout`; `Stonehenge: sám nebo se spojenci vidí 15 dlaždic, s nepřítelem u kamenů nikdo`; `s výpovědí spojenectví výhled skončí`.
- [ ] **Step 2:** Padá, implementovat, render, commit `feat: Excalibur a Stonehenge`.

### Task 19: Krysař a výjevy, konec kroku 4

**Files:** Create `legends/piper.ts`, `client/src/game/sights.ts`. Art `wild.js` (`piper`), `life.js` (Nessie, Ikaros, Don Quijote, rytíři). Test `tests/piper.test.ts`, `tests/sights.test.ts`.

- [ ] **Step 1:** Testy: `přijde jednou mezi 6. a 15. minutou, v good a show ne`; `odvádí ovce a krocany, bez nich až 3 nečinné vesničany, pracující nechá`; `voják do 2 dlaždic ho zažene a všichni se vrátí k předchozímu, jinak sami po 60 s`; `nikdo neztratí HP ani majitele`; `výjev každý nejvýš jednou, jen v záběru, nejde vybrat, není na minimapě a běží i v show`.
- [ ] **Step 2:** Padá, implementovat, render, prohlédnout, milník, commit `feat: krysař a výjevy`.

---

## Krok 5: velké legendy

### Task 20: Obětiště a požehnání

**Files:** Create `legends/altar.ts`. Modify `economy.ts` (práce), `build.ts` (opravy), `combat.ts` (léčení), `client/src/input/commandCard.ts`, `ui/selectionInfo.ts`. Art `sites.js` (čtyři podoby). Test `tests/altar.test.ts`, `tests/commandCard.test.ts`.

**Interfaces (Produces):** `godOf(map: MapType): 'perun' | 'poseidon' | 'zeus' | 'kukulkan'`; `wrathOf(state: GameState, player: number): number`; `blessing(state: GameState, player: number): Gift | null`; `NatureState.wrath: { player: number | null; at: number } | null`.

- [ ] **Step 1:** Testy: `200 jídla = práce × 1,15, 200 dřeva = budovy 1 % za 2 s, 100 zlata = 1 HP/s, vždy 90 s`; `platí se, až když nosič dojde, a bez surovin nic`; `další oběť od kohokoli za 2 minuty`; `šance hněvu 10, 30, 50 %, každému zvlášť, v good vždy 0`; `v harsh oběť nepřijme`; `po obrovi už hněv 0`; `staveniště se samo neopravuje`.
- [ ] **Step 2:** Testy panelu: `vybrané obětiště má tři tlačítka s cenou, účinkem a šancí hněvu`. Tlačítko pošle vybraného nosiče, jinak nejbližšího nečinného vesničana nebo mnicha, jinak nejbližšího vesničana. Pravý klik vesničanem nebo mnichem na obětiště otevře jeho panel a nosiče si pamatuje.
- [ ] **Step 3:** Padá, implementovat, render, commit `feat: obětiště a požehnání`.

### Task 21: Obr

**Files:** Create `nature/giant.ts`. Art `wild.js` (`giant` ve čtyřech podobách). Test `tests/giant.test.ts`.

**Interfaces:** Consumes `NatureState.wrath`, `harm`. Produces `NatureState.damage: Record<number, Record<number, number>>` (id příšery → hráč → ubrané HP), `payShares(state: GameState, id: number, gold: number): void`.

- [ ] **Step 1:** Testy: `nejvýš jednou za zápas, nikdy před 8:00, uražený bůh do té doby počká`; `bez oběti ve 14:00 přijde sám podle střídání, bez obětiště vůbec, v harsh vždy, v good a show nikdy`; `30 s varování`; `900 HP, 25 na okruh 1`; `jde rovně přes zdi, les i moře a od Town Center drží 5 dlaždic`; `po 8 jednotkách, 2 budovách nebo 90 s odejde`; `500 zlata podle podílu na zranění, zaokrouhlené dohromady přesně 500`; `nenarazí na vzbuzenou saň, počká`.
- [ ] **Step 2:** Padá, implementovat. Obr nehledá cestu, posouvá ho pravidlo přímo. Render, prohlédnout, commit `feat: rozzlobený bůh pošle obra`.

### Task 22: Saň

**Files:** Create `legends/lair.ts`. Modify `data/defs.ts` (`ShotKind` + `'fire'`), `shots.ts` (`SPEED.fire = 10`), `client/src/game/shots.ts`, `audio/kinds.ts`. Art `wild.js` (`san`: spánek, chůze, oheň, smrt), `sites.js` (jeskyně). Test `tests/lair.test.ts`.

- [ ] **Step 1:** Testy: `spí a nikdo do ní sám neútočí`; `vzbudí ji zásah, nebo kdo je 3 s do 2 dlaždic`; `1200 HP, 30 cíli a 15 okolí 1 dlaždice na 4 dlaždice`; `honí 12 dlaždic, vrátí se, za minutu má plné zdraví a spí`; `po smrti 4 hromádky po 200, sebere je kterýkoli vesničan, nevrátí se`; `v good a na Ostrovech není`; `s brněnským drakem ve hře mají různá jména`.
- [ ] **Step 2:** Padá, implementovat, render, commit `feat: saň v jeskyni`.

### Task 23: Počítač a legendy, konec kroku 5

**Files:** Modify `ai/nature.ts`. Test `tests/ainature.test.ts`.

- [ ] **Step 1:** Testy: `těžký obětuje nejvýš dvakrát, jen když je klid a má na to dvojnásobek surovin`; `na saň jde těžký s 25 a víc vojáky a bez hrozby, ostatní nikdy`; `koně a meč nechají všichni být`; `obrovi se brání jako útoku a vojsko od Town Center neodejde dál než 20 dlaždic`; `jde jen k místům, která prozkoumal`.
- [ ] **Step 2:** Padá, implementovat, milník, commit `feat: počítač zná legendy`.

---

## Krok 6: měření a dokumentace

### Task 24: E2E, vyvážení, dokumenty

**Files:** Create `test_nature.mjs`. Modify `tools/zapasy.ts` (`PRIRODA=high LEGENDY=1 RAZ=both`, výpis první škodlivé události a jejího cíle), `tests/perf.test.ts`, `docs/{GAMEPLAY,ARCHITECTURE,DEVELOPMENT,GRAPHICS}.md`, `docs/plan/14-VYVAZENI.md`.

- [ ] **Step 1:** `test_nature.mjs` se dvěma hráči přes server: volby v místnosti, bouřka u obou, oběť, trojský kůň, výpadek a návrat uprostřed bouřky.
- [ ] **Step 2:** Kroky simulace: osm hráčů na mapě 144, `high` s Legendami proti vypnutému, nejvýš o 10 % dražší.
- [ ] **Step 3:** 200 zápasů těžký × těžký se stejným národem na `high` s Legendami: žádný se nezasekne a kdo dostal první škodlivou událost, vyhraje aspoň ve 43 %.
- [ ] **Step 4:** Těžký × střední 100 zápasů: aspoň 80 %. Medián délky do 15 % od vypnutého. Liga národů: nikdo se neposune o víc než 5 bodů nad chybu měření.
- [ ] **Step 5:** Co nevyjde, doladit jen v `data/nature.ts` a změřit znovu na jiných semínkách (`SEED=`). Nová čísla zapsat i do zadání.
- [ ] **Step 6:** `npx tsx tools/otisky.ts --over`, `npm test`, `npm run build:all`, dokumentace, commit `docs: příroda a legendy`.
