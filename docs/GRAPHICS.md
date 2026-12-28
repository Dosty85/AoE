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
npm run art -- nature            # jen jedna část: buildings, units, nature, grounds, life, icons
npm run art -- villager icons    # nebo vyjmenované atlasy, třeba nature_snow, grounds_jungle
npm run art -- --preview nahled.png
```

Zbytek sady zůstane, jak byl. Naráz běží dva prohlížeče, `ART_JOBS=6` jich pustí víc (každý chce paměť).
`--preview` vyfotí jen pár modelů vedle sebe, hodí se při ladění.

| Soubor | Co dělá |
|---|---|
| `studio.js` | kamera, světla, ořez, skládání atlasů |
| `kit.js` | stavebnice: zdi z kamenů, hrázdění, tašky, došky, dveře, prapory |
| `buildings.js` | budovy, staveniště, trosky, předměty na ikony |
| `nature.js` | krajiny (`LANDS`): stromy, zlato, kámen, keře, podrost |
| `life.js` | ptáci, ryby, motýli, listí a vločky |
| `units/` | jednotky, zvířata, lodě a střely, seznam je v `units/index.js` |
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
- Střely (`PROJECTILES`) letí na snímku doprava, hra je natáčí. V atlasu jsou jako `shot_arrow_0`.

## Nová jednotka nebo budova

1. Přidat model: jednotku do souboru ve `tools/art/units/`, budovu do `buildings.js` a řádek do `BUILDINGS` v `main.js`.
2. `npm run art -- jméno` (budovy jsou v jednom atlasu `buildings`), `npm test`.
3. Ve hře se snímek jmenuje s číslem hráče: `lucistnik_2_walk_0_1`, `mlyn_0`. V atlasu je jen jednou, bez čísla.
