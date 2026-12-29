# Vyvážení jednotek a národů

Co se změnilo, proč a co z toho vyšlo. Nahrazuje naměřenou tabulku z [13](13-DIPLOMACIE-SKORE-PREHLED.md#7-vyvážení-jednotek).
Původní čísla v [09](09-NARODY-A-JEDNOTKY.md), [11](11-BRNANE.md) a [12](12-PRAZACI.md) zůstávají jako předloha,
odchylky od nich jsou jen tady.

## Jak se měří

- **Bitvy za stejnou cenu:** `npx tsx tools/boj.ts`. Obě strany mají za 700 nebo 2100 surovin, stejný věk, strany se střídají,
  semínko mění vzdálenost i tvar řady. Nikdo je neřídí, bojují samy. `FROM=1000` posune semínka, `SMITH=1` přidá kovárnu.
- **Liga národů:** `OUT=liga.jsonl npx tsx tools/zapasy.ts civs 2 1/60` a pak `npx tsx tools/zapasy.ts souhrn liga.jsonl`.
  Těžký proti těžkému, každý národ s každým. `SEED=2000` posune semínka map.
- Simulace je skoro bez náhody, takže stejná dvojice dopadá pořád stejně a výhry bývají kolem 0 nebo 100 %.
  Jak jasná výhra je, říká hlavně to, **kolik zdraví vítězi zbylo**. Cílem je vyhrát a něco přitom ztratit.

Ladilo se na jiných semínkách, než na kterých vznikly výsledky „po“.

## Příčiny

| Co bylo vidět | Příčina | Kde se opravilo |
|---|---|---|
| Pěchota s mečem porazila i lučištníky a rytíře | střelci stáli na místě, dokud je pěšák nedoběhl | chování v boji |
| Šípy míjely i toho, kdo běžel přímo proti nim | jednotky mají rychlost × 2.5, střely zůstaly na původní | rychlost střel |
| Pěšák bil z větší dálky, než odpovídá dosahu lučištníků | dosah zblízka 1.3 | dosah úderu |
| Meče byly výhodné skoro na všechno | nízká cena, rychlost a brnění proti střelám | čísla |
| Počítač cvičil z 93 % domobranu | druhý druh si vybral v temném věku a už ho neměnil, ležící zlato nevyužil | volba počítače |
| Počítač čekal na jednotku z hradu, který ještě nestál | volba ji brala, jako by hrad byl za chvíli | volba počítače |

## Změny

### Boj

| | Bylo | Je |
|---|---|---|
| Střelec (třída lučištník) a nepřítel zblízka | stojí | mezi výstřely ustupuje, když je blíž než 3 dlaždice, nejvýš 8 dlaždic od začátku boje |
| Rychlost šípu / šipky / sekery / koule | 9 / 11 / 8 / 14 | 18 / 22 / 16 / 28 |
| Dosah zblízka na jednotku | 1.3 | 1 |

Na rozkaz hráče střelec necouvá. Dosah na budovy a dosah lodí zůstal 1.3, jinak by se kolem Town Center vešlo míň útočníků.

### Jednotky

| | Bylo | Je |
|---|---|---|
| Celá linie domobrany, cena | 50 jídla, 20 zlata | 60 jídla, 20 zlata |
| Zbrojnoš až šampion, rychlost | 0.96 | 0.9 |
| Celá linie domobrany, brnění proti střelám | 1 | 0 |
| Mečíř, HP | 60 | 55 |
| Obouručník, HP / útok | 65 / 12 | 60 / 11 |
| Šampion, útok | 14 | 13 |
| Berserk i elitní, cena | 65 jídla, 20 zlata | 65 jídla, 30 zlata |
| Berserk / elitní, útok | 12 / 14 | 11 / 13 |
| Berserk i elitní, brnění proti střelám | 1 | 0 |
| Vrhač seker / elitní, dosah | 5 / 6 | 4 / 5 |
| Husitský vůz i elitní, cena | 110 dřeva, 80 zlata | 90 dřeva, 60 zlata |
| Husitský vůz i elitní, střela | zasáhne jednoho | projde řadou jako u škorpionu |

Berserk a vrhač seker porazili za stejnou cenu všechny běžné jednotky hradního věku. Teď na berserka stačí kušníci a na vrhače
mečíři a rytíři. Husitský vůz prohrával skoro se vším, teď poráží pěší a prohrává s jízdou a katapulty.

### Národy

| | Bylo | Je |
|---|---|---|
| Vikingové, HP pěchoty | +20 % od feudálního věku | +10 / 15 / 20 % podle věku |
| Vikingové, trakař a vozík | zdarma | za polovinu |
| Britoni, ovce | +25 % | +15 % |
| Pražáci, cena domu | +40 % | +20 % |

### Volba počítače (`ai/choice.ts`)

- Druhý druh vojáků přehodnocuje stejně často jako první. Cílový podíl druhého druhu 0.35 → 0.4.
- Ví, že couvající střelec dostane jen část ran, a že kámen a střela skrz řadu zasáhnou víc cílů.
- Surovina, které má přes 400, je pro něj levnější.
- Ke každé jednotce si připočte místo v domě a čas budovy, takže laciné jednotky nepřeceňuje.
- Budova, která ještě nestojí, se rozpočítá na 20 jednotek místo 12. S jednotkou z hradu počítá, až hrad stojí.

## Výsledky

### Bitvy

Kolik procent zdraví zbylo vítězi, 700 / 2100 surovin. „Před“ je 6 běhů, „po“ 10 běhů na nových semínkách, bez kovárny.

| Má vyhrát | nad | Před | Po |
|---|---|---|---|
| Lučištník | zbrojnoš | prohra | 36 / 55, výhry 95 / 95 % |
| Kušník | mečíř | prohra | 42 / 45, výhry 80 / 90 % |
| Arbalestník | šampion | prohra | 33 / 41, výhry 85 / 70 % |
| Kopiník | zvěd na koni | 90 | 90 / 91 |
| Pikenýr | rytíř | 83 / 80 | 83 / 78 |
| Velbloud | rytíř | 54 / 49 | 53 / 48 |
| Harcovník | lučištník | 86 | 88 / 86 |
| Průzkumník | lučištník | 67 / 61 | 48 / 39 |
| Průzkumník | harcovník | 83 | 75 / 73 |
| Rytíř | kušník | 74 | 66 / 65 |
| Zbrojnoš | kopiník | 64 / 68 | 54 / 52 |
| Zbrojnoš | harcovník | 92 | 49 / 46 |
| Katapult | kušník | 64 / 81 | 63 / 77 |

Kde výhry nejsou uvedené, vyhrál vždy stejný. Celý seznam 30 dvojic je v `tests/counters.ts` a hlídá ho `tests/counters.test.ts`.
S kovárnou (`SMITH=1`) vychází totéž, jen arbalestník se šampionem je zhruba nerozhodně (40 a 55 % výher).

### Těžký proti těžkému

Před: 90 zápasů na semínkách pro ladění. Po: 180 zápasů na nových, 36 na národ, už s počítačem na moři a mnichy.

| | Před | Po |
|---|---|---|
| Domobrana a její vylepšení | 93 % | 27 % |
| Lučištníci | 0.3 % | 29 % |
| Harcovníci / kopiníci / rytíři | 0 / 4 / 1 % | 11 / 10 / 8 % |
| Medián délky, 10 % a 90 % | 11.5 (9.1 a 15.9) min | 16.0 (12.8 a 25.0) min |
| Do hradního věku došel aspoň jeden / oba | 43 / 13 % | 96 / 83 % |
| Do imperiálního aspoň jeden | 11 % | 65 % |

| Národ | Před (± 22) | Po (± 16) | Vlastní jednotku měl, když byl v hradním věku aspoň 4 minuty |
|---|---|---|---|
| Britoni | 67 % | 64 % | 7 z 28 |
| Frankové | 44 % | 61 % | 24 z 32 |
| Vikingové | 67 % | 58 % | 10 z 27 |
| Pražáci | 44 % | 56 % | 10 z 30 |
| Čechové | 56 % | 50 % | 14 z 31 |
| Saracéni | 28 % | 47 % | 6 z 30 |
| Byzantinci | 39 % | 44 % | 23 z 35 |
| Mongolové | 39 % | 39 % | 16 z 32 |
| Mayové | 56 % | 39 % | 15 z 29 |
| Brňané | 61 % | 39 % | 9 z 26 |

± je 95% nejistota v procentních bodech. Naměřené hodnoty jsou všechny mezi 35 a 65 %, u krajních národů ale skutečná
úspěšnost může ležet i mimo.

### Obtížnosti

Nová semínka: těžký porazil středního 46 ze 48, střední lehkého 46 ze 48. Na Ostrovech 12 z 12 v obou případech.

## Co zůstalo nejisté

- **Smíšené vojsko.** Mečíři s kušníky za stejnou cenu prohrávají se samotnými mečíři (20 až 25 % výher). Střelci neumějí zůstat za řadou
  a couvají každý sám.
- **Meče proti jízdě.** Malá skupina rytířů prohraje s mečíři, velká je zhruba nerozhodně. U paladina a šampiona
  rozhoduje velikost skupiny: malá prohraje, velká vyhraje.
- **Vlastní jednotky** se objeví v 45 % případů, kdy má národ na hradní věk dost času. Hrad stojí 650 kamene a počítač pro něj
  někdy nenajde místo do 14 dlaždic od základny, i když kámen má (`ai/plan.ts`, `ai/ground.ts`).
- **Ručničkáře, kanon, draka a golema** počítač v lize nepostavil ani jednou. Mamlúk a dlouholučištník jsou vzácní.
- **Jízdní lučištníci** jsou za stejnou cenu slabí, i mangudaj. Bez ručního ovládání neumějí využít rychlost.
- **Odhad střetu počítače** (`ai/forecast.ts`) o couvání neví a střelce podceňuje.
- **Pat na hodinu:** dřív hlavně na Ostrovech, viz níž.
- Měří se hra počítačů. Živý hráč umí couvat i obcházet líp, hlavně s jízdními lučištníky.

## Paty na Ostrovech

Zápas dvou těžkých se zasekl, když oběma došlo dřevo a zlato. Příčiny podle paměti počítačů v zaseknutých zápasech:

| Co bylo vidět | Příčina | Kde se opravilo |
|---|---|---|
| Poslední útok nikdy nezačal | sedlák na prázdném poli má pořád úkol těžit, takže se zdálo, že se pracuje | `stalled` v `ai/sources.ts`: za minutu nepřibylo ani 100 surovin |
| Ve skladu zbývalo na pár vojáků, nikdo se necvičil | budova čekala na druh, na který chybělo dřevo nebo zlato | `spareFighter` v `ai/choice.ts` |
| 42 tisíc jídla a 117 zlata leželo | přebytek se prodával, až když zlata bylo pod 100 | `barter` v `ai/production.ts` |
| 150 vojáků stálo doma | po zboření Town Center nevěděl, kam plout, i když znal desítky budov | `bases` v `ai/sea.ts` |
| Čekal s lodí, která se nepočítala | loď pod třetinou zdraví nevyplouvala, ani když jinou už nešlo postavit | `embark` v `ai/landing.ts` |

| Těžký proti těžkému | Paty před | Paty po | Průměrná délka před | po |
|---|---|---|---|---|
| Ostrovy, `SEED=94000`, 32 zápasů | 7 | 0 | 29.6 min | 22.5 min |
| Ostrovy, `SEED=95000`, 32 zápasů (na zápasu 23 se ladilo) | 2 | 0 | 25.8 min | 22.0 min |
| Ostrovy, `SEED=98000`, 32 zápasů, na ničem z nich se neladilo | neměřeno | 0 | neměřeno | 25.5 min |
| Arábie, `SEED=96000`, 16 zápasů | 0 | 0 | 17.1 min | 16.1 min |
| Yucatán, `SEED=96000`, 16 zápasů | 0 | 0 | 16.3 min | 16.1 min |

Těžký porazil středního 62krát ze 64 (Ostrovy a Arábie, `SEED=97000` a `98000`), střední lehkého 32krát ze 32.
