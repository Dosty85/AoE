# Grafika

![Náhled](nahled.jpg)

Budovy, jednotky, stromy i povrchy jsou vlastní 3D modely popsané kódem v `tools/art/`. Render z nich
vyrobí obrázky, hra jen skládá hotové sprity. Nic není stažené, takže se neřeší licence.

## Výroba

```bash
npm run art
```

Přepíše `client/public/sprites/` (1 až 2 minuty, potřebuje Chromium: `npx playwright install chromium`).
Výsledek se commituje, pro hraní ani build se nic nerenderuje.

```bash
npm run art -- nature            # jen jedna část: nations, units, nature, grounds, life, icons
npm run art -- villager icons    # nebo vyjmenované atlasy, třeba nature_snow, grounds_jungle
npm run art -- --preview nahled.png
```

Zbytek sady zůstane, jak byl. Naráz běží dva prohlížeče, `ART_JOBS=6` jich pustí víc (každý chce paměť).
`--preview` vyfotí jen pár modelů vedle sebe, hodí se při ladění.

| Soubor | Co dělá |
|---|---|
| `studio.js` | kamera, světla, ořez, skládání atlasů |
| `kit.js` | stavebnice: zdi z kamenů, hrázdění, tašky, došky, dveře, prapory |
| `buildings/` | budovy ve stylech národů, staveniště, trosky |
| `icons.js` | předměty na ikony v panelu |
| `nature.js` | krajiny (`LANDS`): stromy, zlato, kámen, keře, podrost |
| `life.js` | ptáci, ryby, motýli, listí a vločky, plameny a kouř |
| `relic.js` | relikvie na zemi, atlas `relic` |
| `gifts.js` | vrak na břehu, meteorit a kráter po něm, atlas `sites`, stahuje se jen se zapnutou Přírodou |
| `altars.js`, `sites.js` | legendární místa: obětiště čtyř bohů (atlas `altar`), meč v kameni, Stonehenge a dračí jeskyně (`sword`, `henge`, `lair`) |
| `units/` | jednotky, zvířata, lodě a střely, seznam je v `units/index.js`. Postavy bez hráče jsou ve `wild.js`, `giants.js`, `san.js` a `piper.js`, výjevy v `sights.js` |
| `ground.js` | navazující povrchy každé krajiny: tráva, louka, les, hlína, písek |
| `render.mjs` | spustí všechno a zapíše sadu |

Každý snímek je průměr desítek průchodů, pokaždé s jiným směrem světla. Odtud jsou měkké stíny
a zastínění ve spárách.

## Pravidla

- Dlaždice 128×64 px, kamera 30°, slunce zleva shora, stín padá doprava. Platí pro všechno.
- Barva hráče (`team`) se renderuje jednou, klíčovou purpurovou (`KEY` ve `studio.js`). Hra ji vymění za barvu
  hráče až při kreslení (`render/teamBatcher.ts`), takže počet barev nic nestojí.
- Nic jiného na jednotkách a budovách nesmí být růžové ani fialové. Červená musí mít modré složky nejvýš tolik co
  zelené (`0xc8301a` ano, `0xc4202c` ne), jinak se přebarví taky. Proužky tenčí než 2 px v barvě hráče nedělat,
  komprese je rozpije do okolí.
- Směr 0 = dolů po obrazovce, dál po směru hodin. Stejně ho počítá `facing()` v simulaci.
- Měřítka, úplnost sady a velikost ke stažení hlídá `tests/sprites.test.ts`.

## Budovy

Seznam všech budov je `BUILDINGS` v `buildings/index.js`, vzhled národů je `STYLES` v `buildings/styles.js`. Budova si
barvy, střechu, zdivo i tvar věže bere ze stylu, takže jeden model stačí pro všech deset národů.

| Soubor | Co v něm je |
|---|---|
| `styles.js` | rodiny stylů (`FAMILIES`) a národy, které se od nich liší |
| `builder.js` | stavebnice nad `Kit`: síň, věž, střechy, kopule, jurta, cimbuří podle stylu |
| `props.js` | vozy, koně, terče a další drobnosti |
| `town.js`, `economy.js`, `military.js`, `fortress.js`, `landmarks.js`, `sites.js` | modely |
| `pieces.js` | z kterých dílků se skládá zeď |
| `sheet.mjs` | kontaktní arch |

```bash
node tools/art/buildings/sheet.mjs arch.png house,castle britons,mayans            # řádky budovy, sloupce národy
node tools/art/buildings/sheet.mjs arch.png mill vikings --zoom 0.5 --fires        # oddálené, i s místy ohňů
npm run art -- nation_franks                                                       # atlas jednoho národa
npm run art -- nations                                                             # všechny a společný
```

**Ikona a nápověda.** `node tools/art/ui.mjs` udělá z hotových spritů obrázky do nápovědy (`client/src/ui/help.webp`)
a z `client/public/favicon.svg` ikony v PNG. Pustit po změně spritů, které v nápovědě jsou, nebo ikony.

**Atlasy.** `nation_<národ>` má `civ` v manifestu, `nation_shared` ho nemá a patří do každého zápasu (pole, palisáda,
staveniště, trosky).

**Jména snímků.** V atlasu `house_franks`, `stoneWall_ne_franks`, ve hře s číslem hráče hned za budovou:
`house_2_franks`, `stoneWall_2_ne_franks`. Společné jsou bez národa: `farm_2_ripe`, `site_1_0`, `rubble_1`.

| Budova | Podoby |
|---|---|
| `house` | základní a `turned`, ať ulice nevypadá stejně |
| `farm` | `plowed`, `sprout`, `green`, `ripe`, `spent` (vyčerpané) |
| `dock` | `s`, `e`, `n`, `w`: kam míří molo |
| `mill` + `mill_sails` | lopatky `0` až `7` se kreslí přes mlýn se stejnou kotvou, po osmém snímku zase první |
| `palisadeWall`, `stoneWall`, `fortifiedWall` | `post` a ramena `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw` |
| `palisadeGate`, `stoneGate` | `x_closed`, `x_open`, `y_closed`, `y_open`: podél gx nebo gy, 3×1 |
| `site_<poloměr>` | `0` základy, `1` lešení, `2` krov |

**Zdi.** Směry jsou v mřížce hry (`e` = gx + 1, `s` = gy + 1). Které dílky dlaždice potřebuje, řekne
`wallPieces(joins)` z `pieces.js`, vrátí je v pořadí kreslení. Stín má každý dílek zvlášť (`stoneWall_shade_ne_franks`)
a hra ho kreslí pod celou řadu, jinak by padal na sousední dílky.

**Oheň a kouř.** Atlas má `fires` a `smoke`: jméno snímku → místa `[x, y]` v px při zoomu 1 vůči kotvě. Pořadí ohňů
je pořadí, v jakém mají při poškození přibývat.

### Nová budova

1. Funkce `(team, styl, opts)` v souboru podle druhu, vrací `k.build()`. Počátek je uprostřed půdorysu, +x vpravo dolů,
   +z vlevo dolů, 1 = dlaždice. Vesničan má výšku 0,76, okap dej nad něj. Vidět je jen strana `front` a `right`.
2. Řádek v tabulce `TABLE` v `index.js`: poloměr, podoby, ohně.
3. Podívat se na arch ve všech stylech, i na `--zoom 0.5`.
4. Doplnit do seznamu v `tests/buildings-art.test.ts`. Test hlídá půdorys, barvy i ohně.

### Nový národ

Položka v `STYLES`: vyjít z rodiny a změnit, čím se liší. Atlas `nation_<národ>` vznikne sám. Div se vybírá podle
`wonder`, nový tvar patří do `landmarks.js`.

## Krajiny

Mapa má krajinu (`map.biome`): `temperate`, `autumn`, `mediterranean`, `jungle`, `snow`. Každá má vlastní atlas
`nature_*` a vlastní povrchy, stáhne se jen ta, ve které se hraje. Zdroje a pařezy jsou v každé, ať na nich v zimě
leží sníh.

- **Co kde roste** je v `render/scatter.ts` (`LANDS`): kraj a vnitřek lesa, podrost, louka, kamení, pláň, břeh, voda.
  Číslo je počet variant a váha. Nový druh přidat tam i do `LANDS` v `tools/art/nature.js`, shodu hlídá test.
- **Okrasa** neblokuje cestu, je nižší než člověk a kreslí se pod jednotkami (`render/undergrowth.ts`).
- **Voda** má hloubku podle vzdálenosti od břehu, brod (`shallow`) je mělký a je na něm vidět dno.
- **Ptáci, ryby, motýli, listí, sníh** (`render/fauna.ts`, kreslí `life.ts`) jsou jen na okrasu. Kdo má v systému
  omezené animace, je nevidí.

## Ve hře

- **Stahování** (`render/sprites.ts`, `sheets.ts`): zápas začne s krajinou, národy ve hře, společným atlasem, střelami,
  portréty a vesničanem. Hned potom se stahují `NEXT_UNITS`, další jednotky až přes `art.need([druh])`: když je někdo
  začne cvičit nebo se poprvé objeví. Do té doby se kreslí příbuzná jednotka, která už stažená je, jinak stín.
  Nepovedené stahování se opakuje po 2 s, 4 s, nejvýš 30 s. Odveta nic nestahuje znovu.
- **Jména obrázků** skládá jen `render/looks.ts`. Neznámý druh nic neshodí, nakreslí se náhrada.
- **Oheň a kouř** (`render/smoke.ts`, `game/fires.ts`): od tří čtvrtin zdraví dolů přibývají ohně, z komínů se kouří.
  Budova zapálená bleskem, kterou hráč vidí, a stromy v požáru hoří hned. Hradba a staveniště jedním plamenem u paty.
  Při omezených animacích plamen stojí a kouř není.
- **Počasí** (`render/weather.ts`, `game/nature.ts`): déšť, šero, blesky a duha z událostí přírody, sílí a slábnou podle toho,
  jak blízko se hráč dívá. Kreslí se ve hře, atlas nemají. Záblesk přes celou obrazovku je nejvýš jednou za 2 s a jde vypnout
  v nastavení. Při omezených animacích déšť nepadá, zbude šero.
- **Mlha, písečná bouře a liják** (`render/haze.ts`): jedna plocha se shaderem nad jednotkami a pod pruhy zdraví. Čte stejný výhled jako
  mlha války: kam hráč nevidí, je hustá, kolem jeho lidí řídká, a černá mapa zůstane černá. Podobu podle mapy určuje `fogLook`.
  Při omezených animacích stojí.
- **Tornádo, obr, chobotnice a dary** (`game/{tornado,giant,kraken,gifts}.ts`): dráha, trychtýř a stopa tornáda, třesení země, prach po ráně a odpočet
  nad chycenou lodí se kreslí ve hře, postavy a vrak mají atlasy. Časy a síla jsou v `render/{tornado,tremor,gifts}.ts` bez PixiJS a testují se zvlášť.
- **Legendární místa** (`game/sites.ts`) se kreslí podle toho, co o nich hráč ví. Fotí se jako jednotky, takže se stáhnou, až když je někdo uvidí.
- **Výjevy** (`game/sights.ts`, kreslí `sightLayer.ts`): Nessie, Ikaros, Don Quijote a Blaničtí rytíři. Hledají si místo v tom, na co se hráč dívá, a při boji zmizí.
  Kdo má omezené animace nebo hraje bez Legend, nic nestahuje.
- **Obrys zakrytých jednotek** (`game/outline.ts`, `render/cover.ts`, `render/outlineMesh.ts`): kde jednotku kryje strom nebo
  budova, nakreslí se kraj její postavy v barvě hráče. Pro každou takovou dvojici je jeden čtyřúhelník v jejich průniku a
  shader v něm čte oba obrázky, takže obrys je jen tam, kde je to vpředu opravdu neprůhledné. Zvířata bez majitele obrys nemají.
- **Povrch** (`render/ground.ts`) je jedna plocha se shaderem: přechody, břehy, voda v pohybu,
  vyšlapaná hlína kolem budov. Okraje dlaždic nejsou vidět.
- **Animace** řídí činnost ze simulace (`sim/activity.ts`): `idle`, `walk`, `chop`, `mine`, `forage`,
  `fight`. Server ji posílá ve snapshotu spolu se směrem.
- **Pohyb** mezi kroky simulace dopočítá `render/motion.ts`, stejně rychle při jakémkoli FPS.

## Jednotky

`UNITS[id]` má `anims` (počet snímků, délka cyklu, `once`, `hit` = v kolikátině cyklu dopadne úder nebo vyletí střela),
výřez `box`, dosah stínu `reach` a `build(barva, animace, čas 0–1, směr)`. Délka chůze je spočtená z rychlosti v datech
(×2,5 dlaždice za sekundu), jinak by chodidla klouzala. Úplnost proti datům a výřezy hlídá `tests/unit-models.test.ts`.

```bash
node tools/art/units/sheet.mjs arch.png --units knight,archer --anims walk,fight --dirs 7,1 --frames all
node tools/art/units/sheet.mjs --area --units knight    # odhad velikosti atlasu
```

- Trebuchet: `idle` a `walk` složený, `unpack` rozkládání (sbalení je pozpátku), `ready` a `fight` rozložený.
- Mnich: `heal`, `convert`, `relic` a `relicIdle`. Vesničan i vesničanka (`villagerWoman`) mají `carryWood` a další.
- Rozlišení: jednotky a budovy 1,5 px na px hry, vozy, stroje a lodě 1 (`NATION_RES`, `UNIT_RES`, `HUGE_RES` v `main.js`).
  Ostřejší nejsou na retině při zoomu 1 k rozeznání a nevešly by se do paměti grafické karty.
- Postavy bez hráče (`trojanHorse`, `merchant`, `kraken`, `san`, `piper`, obři `giantPerun`, `giantZeus`, `giantPoseidon`, `giantKukulkan`) barvu hráče nemají.
  Velryba je zvíře jako každé jiné. Nájezdníci mají obyčejné modely v tmavě hnědé, kterou nemá žádný hráč.
- Portréty do panelu jsou všechny v jednom atlasu `portraits`, panel kvůli nim nestahuje celou jednotku.
- Střely (`PROJECTILES`) letí na snímku doprava, hra je natáčí. V atlasu jsou jako `shot_arrow_0`.

## Nová jednotka

1. Přidat model: do souboru ve `tools/art/units/`, seznam je v `index.js`.
2. `npm run art -- jméno portraits`, `npm test`. Dokud atlas chybí, hra kreslí náhradu podle třídy jednotky.
   Když se id v pravidlech jmenuje jinak než model, patří do `ALIAS` v `render/looks.ts`.
3. Ve hře se snímek jmenuje s číslem hráče: `lucistnik_2_walk_0_1`. V atlasu je jen jednou, bez čísla.
