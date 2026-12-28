# Grafika

Cíl: na první pohled poznat, co je co, čí to je a co to dělá. Teprve potom detaily.

## Cílová měřítka

Všechno vztahovat k dlaždici (128×64 px při zoomu 1). Návrh, doladit na snímku celé základny:

| Objekt | Dnes (výška) | Cíl (výška) | Půdorys |
|---|---|---|---|
| Vesničan | 193 px | 60–70 px | – |
| Voják | 220 px | 65–75 px | – |
| Strom | 161 px | 120–160 px | 1×1 |
| Dům | 164 px | 150–180 px | 2×2 |
| Kasárna | 289 px | 200–240 px | 3×3 |
| Town Center | 394 px | 320–380 px | 4×4 |

Půdorysy mění pravidla hry a sudá velikost neodpovídá dnešnímu `radius` (umí jen 1×1, 3×3, 5×5). Samotné
zmenšení jednotek na tom nezávisí a může jít hned.

## Fáze 1: rychlé opravy bez Blenderu

Stačí upravit konfiguraci a existující PNG. Největší rozdíl za nejmíň práce.

| ID | Úkol | Hotovo, když | Vel. |
|---|---|---|---|
| G-01 | Zmenšit jednotky (A27) přes `scale` v `manifest.json`, zhruba na 0,33. Upravit výšku ukazatele zdraví a kroužek výběru. | vesničan sahá nejvýš do poloviny domu | S |
| G-02 | Přebarvit stromy a keře na zelenou, na keř přidat červené bobule | les a jídlo jdou od sebe poznat i při zoomu 0,4 | S |
| G-03 | Terén bez kachliček (A31): pryč obrys dlaždice, 4–6 variant trávy vybraných podle souřadnic, jemné barevné skvrny | při oddálení není vidět mřížka | M |
| G-04 | Stíny pod jednotky, stromy a budovy | objekty nevypadají, že se vznášejí | S |
| G-05 | Prostor mimo mapu: tmavý přechod místo ostré hrany | | S |

U G-02 je barva zřejmě už v původních modelech. V další fázi se opraví v `tools/models.json`, aby ji nový
render nevrátil.

## Fáze 2: obsah z 3D modelů

Vyžaduje Blender 4.5 a modely v `art-src/` (nejsou v repu). Cesta v `package.json` je jen pro Windows,
udělat ji nastavitelnou přes proměnnou prostředí.

| ID | Úkol | Hotovo, když | Vel. |
|---|---|---|---|
| G-06 | Atlasy (A32): oříznout prázdno, složit do sprite sheetu, zachovat kotvy | paměť textur pod 25 MB, obraz beze změny | M |
| G-07 | Osm směrů (A29): vyrenderovat 5, zbytek zrcadlit. Směr počítat z pohybu, při práci a boji z cíle. | jednotka kouká, kam jde | M |
| G-08 | Barva hráče (A30): druhá textura s maskou, tónuje se jen ona | kůže zůstane kůží, modrý a červený hráč jdou poznat | M |
| G-09 | Odlišení jednotek (A28): vesničan s nástrojem v hnědé, voják s helmou, mečem a štítem | poznáš je při zoomu 0,4 bez kliknutí | M |
| G-10 | Nové budovy (A33): dům s došky, kasárna s dvorem, Town Center s otevřeným přístřeškem | každá má vlastní siluetu | L |
| G-11 | Animace (A34): sekání, kopání, sběr, nošení nákladu, útok, smrt | stav poznáš z pohybu | L |

Odhad objemu: 2 jednotky × 6 animací × 5 směrů × 10 snímků = 600 snímků. Při oříznutí na 96×96 px je to asi
22 MB v paměti, maska barvy hráče to zhruba zdvojnásobí. Proto musí být G-06 před G-07 a rozpočet hlídat.

**Vesničan s nástrojem i střelci** potřebují jiný model než současný rytíř. Kandidáti jsou v balíčcích
Quaternius. Licenci ověřit u každého balíčku zvlášť a zapsat do `docs/GRAPHICS.md`.

## Fáze 3: dojem

| ID | Úkol | Vel. |
|---|---|---|
| G-12 | Přechody terénu podle priority a masek, pobřeží, animovaná voda | L |
| G-13 | Stavba ve fázích, kouř a oheň podle poškození, trosky | M |
| G-14 | Obrys jednotky za budovou a stromem v barvě hráče | M |
| G-15 | Panel v jednotném stylu: vlastní ikony místo emoji, portrét, staty, mřížka 3×5 | L |
| G-16 | Efekty: šípy, prach, třísky, úbytek stromů a zlata | M |
| G-17 | Zvuky: výběr, příkaz, práce, boj. Jen CC0. | M |

Dnešní emoji navíc vypadají na každém systému jinak, zlato se na Macu zobrazuje jako stříbrná mince.

## Technické zásady

- **Řazení podle hloubky:** velká budova nestačí s jedním bodem. Řadit podle předního rohu půdorysu, jinak
  jednotky u rohu Town Center problikávají.
- **Statický terén** zapéct do větších kusů. Dnes je to 2 304 samostatných spritů, na větší mapě to bude znát.
- **Kreslit jen viditelné.** Objekty mimo obraz skrýt.
- **Plynulost nezávislá na FPS.** Dnešní `* 0.35` za snímek je na 144 Hz rychlejší než na 60 Hz. Použít
  `1 - exp(-k * dt)`, v multiplayeru interpolovat mezi dvěma snapshoty.
- **Animaci řídí stav, ne odhad.** Dnes se těžba pozná podle toho, že vesničan stojí u stromu. Do snapshotu
  přidat činnost (`idle`, `walk`, `gather`, `build`, `attack`) a směr.
- **Rozpočet:** 60 FPS s 200 jednotkami na běžném notebooku. Měřit před každou fází a po ní.

## Jak grafiku kontrolovat

1. Testovací scéna `?scene=gallery`: všechny budovy, jednotky, směry a barvy vedle sebe na pevném seedu.
2. Snímky při zoomu 0,4 / 1 / 2 se porovnají s uloženými. Změna vzhledu = vědomě nový referenční snímek.
3. Test manifestu: existují všechny soubory, kotvy jsou v rozsahu, výšky odpovídají tabulce měřítek.
