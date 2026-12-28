# Grafika

![Náhled](nahled.jpg)

Budovy, jednotky, stromy i povrchy jsou vlastní 3D modely popsané kódem v `tools/art/`. Render z nich
vyrobí obrázky, hra jen skládá hotové sprity. Nic není stažené, takže se neřeší licence.

## Výroba

```bash
npm run art
```

Přepíše `client/public/sprites/` (asi 20 s, potřebuje Chromium: `npx playwright install chromium`).
Výsledek se commituje, pro hraní ani build se nic nerenderuje.

```bash
npm run art -- --preview nahled.png
```

Vyfotí jen pár modelů vedle sebe, hodí se při ladění.

| Soubor | Co dělá |
|---|---|
| `studio.js` | kamera, světla, ořez, skládání atlasů |
| `kit.js` | stavebnice: zdi z kamenů, hrázdění, tašky, došky, dveře, prapory |
| `buildings.js` | budovy, staveniště, trosky, předměty na ikony |
| `nature.js` | stromy, zlato, keře, květiny, kamínky |
| `units.js` | postavy, kostra a pózy animací |
| `ground.js` | navazující povrchy: tráva, louka, les, hlína, písek |
| `render.mjs` | spustí všechno a zapíše sadu |

Každý snímek je průměr desítek průchodů, pokaždé s jiným směrem světla. Odtud jsou měkké stíny
a zastínění ve spárách.

## Pravidla

- Dlaždice 128×64 px, kamera 30°, slunce zleva shora, stín padá doprava. Platí pro všechno.
- Barva hráče je součást modelu (`team`). Každá budova a jednotka se renderuje modře a červeně.
- Směr 0 = dolů po obrazovce, dál po směru hodin. Stejně ho počítá `facing()` v simulaci.
- Měřítka, úplnost sady a velikost ke stažení hlídá `tests/sprites.test.ts`.

## Ve hře

- **Povrch** (`render/ground.ts`) je jedna plocha se shaderem: přechody, břehy, voda v pohybu,
  vyšlapaná hlína kolem budov. Okraje dlaždic nejsou vidět.
- **Animace** řídí činnost ze simulace (`sim/activity.ts`): `idle`, `walk`, `chop`, `mine`, `forage`,
  `fight`. Server ji posílá ve snapshotu spolu se směrem.
- **Pohyb** mezi kroky simulace dopočítá `render/motion.ts`, stejně rychle při jakémkoli FPS.

## Nová jednotka nebo budova

1. Přidat model do `units.js` nebo `buildings.js`, animace do `ANIMS`.
2. Zapsat ji do `renderWorld` nebo do seznamu `kinds` v `render.mjs`.
3. `npm run art`, `npm test`.
