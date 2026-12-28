# Hratelnost a balanc

Zjednodušená obdoba AoE2. Cíl: **zničit nepřátelský Town Center**. Ztráta vlastního = porážka
(`checkVictory` v `shared/src/sim/state.ts`).

## Suroviny
Čtyři: **dřevo**, **jídlo**, **zlato** a **kámen**. Začíná se s 200 / 200 / 100 / 200.

| Zdroj | Na dlaždici |
|---|---|
| strom | 100 dřeva |
| keř | 125 jídla |
| zlato | 400 |
| kámen | 250 |

Vesničan těží do plného nákladu a nosí ho do nejbližšího skladu, který tu surovinu bere. Pak se vrací.
Když zdroj dojde nebo je kolem něj plno, vezme si nejbližší stejného druhu.

| Konstanta | Hodnota | Význam |
|-----------|---------|--------|
| `CARRY_CAP` | 10 | kolik vesničan unese |
| `GATHER_RATE` | 1.3 / s | rychlost těžby |
| `GATHER_RANGE` | 1.6 | dosah k těžbě |
| `DROP_RANGE` | 1.8 | dosah k odložení do budovy |

## Jednotky
| | Cena | Čas | HP | Rychlost | Útok | Dosah | Úder za | Brnění (zblízka / střely) | Dohled |
|--|--|--|--|--|--|--|--|--|--|
| Vesničan | 50 jídla | 6 s | 40 | 2.6 | 3 | 1.2 | 1.3 s | 0 / 0 | 4 |
| Voják | 60 jídla, 20 zlata | 8 s | 70 | 2.2 | 11 | 1.3 | 1 s | 0 / 1 | 7 |

## Budovy
Čas platí pro jednoho stavitele. Půdorys je vždy lichý čtverec.

| | Cena | Čas | HP | Brnění | Půdorys | K čemu |
|--|--|--|--|--|--|--|
| Town Center | 275 dřeva, 100 kamene | 60 s | 2400 | 8 / 10 | 3×3 | cvičí vesničany, sklad na všechno, střílí |
| Dům | 30 dřeva | 8 s | 400 | 5 / 8 | 1×1 | +5 populace |
| Kasárna | 150 dřeva | 20 s | 1000 | 6 / 9 | 3×3 | cvičí vojáky |
| Sklad dřeva | 100 dřeva | 12 s | 500 | 5 / 8 | 1×1 | dřevo |
| Důl | 100 dřeva | 12 s | 500 | 5 / 8 | 1×1 | zlato a kámen |
| Mlýn | 100 dřeva | 12 s | 500 | 5 / 8 | 1×1 | jídlo |

Sklady, důl a mlýn zatím nejsou v rozhraní, chybí jim grafika.

### Stavění a opravy
- Staví vesničani, bez nich stavba stojí. Každý další stavitel přidá třetinu rychlosti.
- Přerušené staveniště počká. Zbourání rozestavěné budovy vrátí cenu za to, co ještě nestojí.
- Příkaz bez stavitelů vezme až tři nečinné vesničany do 10 dlaždic, jinak nejbližšího. Ten se pak vrátí k práci.
- Po dokončení jde vesničan na další vlastní staveniště do 12 dlaždic, od nového skladu rovnou těžit, jinak je volný.
- Oprava trvá čtyřikrát déle než stavba a z nuly stojí polovinu ceny. Když dojdou suroviny, zastaví se.
- Na cizí jednotku se stavět nedá, vlastní uhnou. Komu vede cesta přes novou budovu, ten ji obejde.

## Populace
5 základ + 5 za každý hotový dům, strop `MAX_POP = 200`. Počítají se i jednotky ve frontě.
Zrušení výcviku vrátí celou cenu.

## Boj
`poškození = max(1, max(0, útok − brnění proti danému typu) + bonusy proti třídám)`

- Nečinný voják napadne nepřítele v dohledu, jednotky mají přednost před budovami. Dál než 12 dlaždic sám nepronásleduje.
- Napadený se brání. Vesničan se od práce vzdálí nejvýš 4 dlaždice a pak se k ní vrátí. Nečinní vojáci do 9 dlaždic přijdou na pomoc.
- Kdo jde na rozkaz, útoku si nevšímá. Útok za pochodu cestou bojuje a pak pokračuje.
- Každý bojující má u cíle vlastní místo. Na koho nezbylo, čeká opodál.
- **Town Center střílí**: 12 poškození za sekundu na 6 dlaždic. Poškození dopadne až se šípem.
- Pět úvodních jednotek ho nezboří. Osmnáct vojáků, které slušný hráč nacvičí kolem 5. minuty, už ano.

## Konec hry
Kdo přijde o poslední hotové Town Center nebo se vzdá, prohrál a jeho jednotky zmizí. Ostatní hrají dál, poslední vyhrává.

## Mapy
Osm typů (`MAPS` v `shared/src/match.ts`), velikosti 48, 72 a 96, dva až čtyři hráči. Recepty jsou v `shared/src/data/maps.ts`.

- Každá základna má kolem sebe totéž, jen pootočené: dva lesy, keře, zlato, kámen a pár osamocených stromů do 10 dlaždic.
- Zlato, kámen a keře mimo základny leží souměrně, část přímo uprostřed.
- Na souši vede cesta mezi všemi základnami i ke každému ložisku. Kde by nebyla, generátor ji prošlápne nebo udělá brod.
- Brod (`shallow`) jde přejít, stavět se na něm nedá.
- Ostrovy nejsou propojené, bez lodí se na nich nedá vyhrát.
- Temný les pro víc než dva hráče chce aspoň mapu 72 (`minSize`).

## Ovládání
| Akce | Ovládání |
|------|----------|
| Výběr | levý klik na jednotku nebo budovu / tažení rámečkem (jen vlastní jednotky), Shift přidá nebo ubere. Dvojklik nebo Ctrl + klik vezme všechny stejné na obrazovce, rámeček dá přednost vojsku |
| Skupiny | Ctrl nebo Alt + 1–9 uloží, Shift + číslo přidá, číslo vybere, dvakrát rychle přesune kameru |
| Zkratky | `H` Town Center, `.` nečinný vesničan, `,` nečinný voják, `Q W E R T / A S D F G / Z X C V B` pole panelu, `Delete` smazat, mezerník poslední událost, `P` pauza (jen proti počítači), `F10` nabídka, `Esc` zrušit |
| Pohyb | pravý klik na zem |
| Těžba | pravý klik na zdroj (vesničan) |
| Útok | pravý klik na nepřítele |
| Výcvik / stavba | panel vlevo dole (dle vybrané budovy/vesničana), Shift + klik staví další, `Esc` nebo pravý klik zruší stavbu |
| Kamera | šipky (WASD jde zapnout v nastavení) / okraje obrazovky / prostřední tlačítko |
| Zoom | kolečko |
| Kurzor | ukazuje, co udělá pravý klik (jít, těžit, útočit, nelze) |
| Minimapa | klik nebo tažení = přesun kamery, pravý klik = rozkaz |
| Útok za pochodu, stop | `Z` a klik na cíl, `X` |
| Shromaždiště | pravý klik s vybranou budovou, která cvičí |
| Pomoc se stavbou, oprava | pravý klik vesničanem na vlastní rozestavěnou nebo poškozenou budovu |
| Fronta výcviku | Shift = pět najednou, klik na obrázek ve frontě výcvik zruší |

Jednotky a budovy jsou v tabulkách `shared/src/data/units.ts` a `buildings.ts`, ostatní čísla v `shared/src/constants.ts`.
