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
- **Drak a golem** se v lize neobjevili ani jednou. Počítač je umí, ale potřebují hrad, imperiální věk a k tomu výzkum za
  700 jídla a 500 zlata, a zápas dvou těžkých bývá rozhodnutý dřív. Kanon, mamlúk a dlouholučištník jsou vzácní ze stejného důvodu.
- **Jízdní lučištníci** jsou za stejnou cenu slabí, i mangudaj. Bez ručního ovládání neumějí využít rychlost.
- **Odhad střetu počítače** (`ai/forecast.ts`) o couvání neví a střelce podceňuje.
- **Pat na hodinu** je vzácný, viz níž a třetí kolo.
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

## Třetí kolo: počítač využívá, co má

Napřed se opravoval počítač, čísla národů až potom.

### Příčiny

| Co bylo vidět | Příčina | Kde se opravilo |
|---|---|---|
| Kámen na hrad ležel, hrad nestál | místo se hledalo jen do 14 dlaždic a každé, co zužovalo průchod, se zahodilo | `castle` v `ai/plan.ts`, `passable` v `ai/ground.ts` |
| Nikdy ručničkář, drak ani golem | výzkum se cenil jen podle toho, co zlepší, ne podle toho, co odemkne | `opens` v `ai/progress.ts` |
| Nikdy kanon | beranidla a kanony čekaly na prázdnou frontu dílny, kterou plnily katapulty | `trainBreakers` v `ai/production.ts` |
| Nikdy univerzita | nebyla v plánu staveb | `extras` v `ai/plan.ts` |
| Málo jízdních lučištníků a mangudajů | odhad nevěděl, že je pomalejší soupeř nedohoní | `caught` v `ai/choice.ts` |
| Mniši zůstávali na břehu | do výsadku se nepočítali | `ai/landing.ts`, `ai/support.ts` |
| Mongolům byl bonus k lovu k ničemu | počítač nelovil, jedl jen ovce | `ai/hunting.ts` |
| Pat, i když obě hospodářství stála | pár sedláků na posledních polích vypadalo jako práce, strom na druhém konci mapy jako zásoba dřeva | `stalled` v `ai/sources.ts`, `barter` v `ai/production.ts` |

### Co se vyzkoušelo a nechalo být

Nový počítač s úpravou proti témuž bez ní, těžký proti těžkému, všechny národy.

| Úprava | Výhry | Zápasů | Závěr |
|---|---|---|---|
| Hotová palisáda s branami kolem základny od 3:20, **zadarmo** | 53 ± 8 % | 160 | Ani v nejlepším případě se nepozná, a stála by průměrně 51 dílků a práci. Počítač hradby nestaví. |
| Zvon místo vlastního schovávání vesničanů | 47 ± 7 % | 200 | zůstalo schovávání, které nechá pracovat ty, komu nic nehrozí |
| Obranný postoj vojáků doma | 49 ± 7 % | 200 | zůstal útočný |
| Lov srn a kanců | **60 ± 6 %** | 240 | přidáno |

Tempo nejpomalejšího platí ve vlnách samo, protože jdou útokem za pochodu.

### Čísla národů

| | Bylo | Je |
|---|---|---|
| Frankové, bobule | +15 % | +5 % |
| Frankové, zdraví jízdy | +20 % od feudálního věku | +10 / 15 / 20 % podle věku |
| Saracéni, těžba zlata | nic | +20 % |
| Saracéni, tržiště | 175 dřeva | 75 dřeva |
| Mayové, pěší lučištníci v hradním a imperiálním věku | −20 / −30 % | −15 / −25 % |
| Pražáci, cena domu | +20 % | +10 % |

Frankům nejvíc pomáhaly bobule: se 72 zápasy na variantu vyhrávali 74 %, bez bobulí 58 % a bez levnějšího hradu 67 %.
Saracéni jako jediní neměli na souši bonus, který by platil dřív než s velbloudy. Kupci se zlatem k nim sedí, levnější tržiště mají i v AoE2.
Jejich jízdní lučištníci za to nemohli: s vyšším i nižším oceněním vyhrávali stejně (51 ± 8 %, 144 zápasů).

### Výsledky

Liga těžkých, každý s každým na všech mapách. „Po“ je na semínkách, na kterých se nic neladilo (`SEED=600000`).

| Národ | Starý počítač, 72 zápasů (± 12) | Nový počítač bez lovu, stará čísla, 144 (± 8) | Po, 144 (± 8) |
|---|---|---|---|
| Čechové | 51 % | 55 % | 58 % |
| Mayové | 50 % | 60 % | 57 % |
| Frankové | 67 % | 67 % | 55 % |
| Pražáci | 43 % | 41 % | 52 % |
| Byzantinci | 42 % | 50 % | 51 % |
| Brňané | 54 % | 54 % | 51 % |
| Britoni | 47 % | 49 % | 47 % |
| Vikingové | 60 % | 54 % | 47 % |
| Saracéni | 44 % | 31 % | 42 % |
| Mongolové | 40 % | 39 % | 40 % |

Všechny naměřené hodnoty jsou mezi 40 a 58 %. S nejistotou ± 8 to u krajních národů neznamená, že tam leží i skutečná úspěšnost.
Mongolové jsou i po přidání lovu nejslabší, za tři ligy od té doby mají 43 ± 6 % z 288 zápasů. Dál se neladili, ať se nepřizpůsobí
zrovna ověřovacím semínkům.

| Těžký proti těžkému | Starý počítač, 360 zápasů | Po, 720 |
|---|---|---|
| Jízdní lučištníci a mangudajové | 1.2 % | 3.9 % |
| Ručničkáři | 0 | 0.8 % |
| Dlouholučištníci | 0.3 % | 0.5 % |
| Kanony | 0 | 0.1 % |
| Drak, golem | 0 | 0 |
| Medián délky, 10 % a 90 % | 16.6 (12.7 a 24.5) min | 16.3 (12.3 a 23.9) min |
| Paty | 1 | 0 |

| Kdo proti komu, nová semínka | Výsledek |
|---|---|
| Těžký × střední | 46 : 2 |
| Střední × lehký | 48 : 0 |
| Těžký × těžký na Ostrovech | 48 zápasů, 0 patů, nejdelší 46.6 min |
| Nový těžký × starý těžký, stejná čísla národů | 56 ± 8 %, 160 zápasů, 1 pat |
| Nový střední × starý střední | 48 ± 13 %, 60 zápasů |
| Nový lehký × starý lehký | 49 ± 10 %, 96 zápasů |

Dva lehcí se do hodiny neporazí v 7 z 96 zápasů, starým se to stalo v 6 z 96. Dva soupeři pro začátečníky skoro nikdy, na to jsou moc slabí.
Přemýšlení těžkého zdražilo v průměru asi o 7 % (0.34 → 0.37 ms na krok, stejné čtyři mapy), nejdražší kroky zůstaly.

## Příroda a Legendy

Příroda na Hodně, Legendy zapnuté, Ráz Obojí, když není napsáno jinak. Těžký proti těžkému má na obou stranách stejný národ.
**Žádné číslo se neměnilo.** Nesplnil se jeden cíl: na Ostrovech se pár zápasů zaseklo.

### Jak se měřilo

- `SEED=300000 PRIRODA=high LEGENDY=1 RAZ=both STEJNY=1 npx tsx tools/zapasy.ts hard hard 300`, totéž bez přírody pro srovnání.
  Další semínka jsou u tabulek. Opakování dvou národů: `NAROD=mayans,brnane SEED=360000`, jinak stejně jako liga.
- Dvě řady pouštěl jednorázový skript a z `zapasy.ts` vyjdou jiné zápasy: Ostrovy na `SEED=340000` (ostrovní zápasy vybrané z větší řady)
  a těžký × střední na `SEED=310000` (národy jsou v každém druhém zápase prohozené).
- **Zápas bez události:** stejný zápas znovu, jen se vybraná událost v okamžiku ohlášení zruší. Do té chvíle je stejný krok za krokem,
  takže se nesrovnává silný se slabým. Na to byl jednorázový skript, v repozitáři není.
- I nepatrná změna zamíchá zbytkem zápasu. Proto se vítěz občas obrátí oběma směry a záleží na tom, o kolik častěji proti oběti.
- ± a rozmezí v závorce jsou 95% nejistota.

### Výsledky

| Cíl | Naměřeno | |
|---|---|---|
| Nikdo se nezasekne | 3 z prvních 200 zápasů, všechny na Ostrovech | **ne**, viz Paty s přírodou |
| Cíl první škodlivé události vyhraje aspoň 43 % | 49 % (45–53) ze všech 505 zápasů, první sada 200 zápasů 56 % (49–63), druhá sada 42 % (35–48) | ano, druhá sada sama těsně ne |
| Těžký porazí středního aspoň v 80 % | 90 % (83–95) ze 100, vypnuto 95 % (89–98), `SEED=310000` | ano |
| Medián délky do 15 % od vypnutého, těžký × těžký | 16.8 proti 16.2 min, +3.5 % (−1 až +8), 300 dvojic | ano |
| Totéž, těžký × střední | 13.0 proti 13.4 min, −3.2 % (−8 až +2), 100 dvojic | ano |
| Národ se neposune o víc než 5 bodů nad chybu měření | nejvíc −15 ± 14 a +14 ± 13, na nových semínkách −1 ± 16 a −4 ± 12 | ano, ale měření je hrubé |

Všech 505 zápasů je `SEED=300000` (300 zápasů) a `350000` (240 zápasů), bez zápasů, kde škodlivá událost nepřišla nebo nikdo nevyhrál.
Obě sady se liší víc, než bývá náhodou (55 % proti 42 %), a proč, se neví. Skutečná nejistota je proto větší než 45–53.

| První událost | Cíl vyhrál |
|---|---|
| Bouřka | 65 ze 120, 54 % (45–63) |
| Smečka | 48 z 86, 56 % (45–66) |
| Nájezdníci | 46 ze 101, 46 % (36–55) |
| Tornádo | 52 ze 115, 45 % (36–54) |
| Krysař | 23 z 53, 43 % (31–57) |
| Obr | 13 z 30, 43 % (27–61) |

**Hotová verze:** po měření se ještě změnilo, jak se počítač brání nájezdníkům a obrovi, a saň. Proto 198 nových zápasů (`SEED=400000`):
cíl první škodlivé události vyhrál 97 ze 187, 52 % (45–59), nikdo se nezasekl, medián délky 17.1 min. Po nájezdu vyhrál cíl jen 11 z 32,
se staršími zápasy dohromady 57 ze 133, 43 % (35–51). Nájezdy jsou tedy na hranici.

### Rozhodne jedna událost?

| Událost | Oběť vyhrála s ní | bez ní | Rozdíl | Obráceno proti oběti a pro ni |
|---|---|---|---|---|
| Obr, 86 zápasů | 48 | 48 | 0 ± 5 bodů | 2 a 2 |
| První nájezd, 195 zápasů | 97 | 111 | −7 ± 6 bodů | 24 a 10 |
| Drsné, první škodlivá událost, 100 zápasů (`SEED=330000`) | 55 | 46 | +9 ± 10 bodů | 8 a 17 |

**Obr** nerozhoduje. Ze 169 obrů jich 83 nikoho nezabilo, průměrně vzali 0.3 vesničana a 1.6 vojáka, nejvíc 8 lidí, víc strop nedovolí.
Oběť vyhrála 48 z 86 zápasů. Kdo má silné vojsko, obra skolí, a skoro vždycky to udělá oběť sama. Kdo ho neskolil, prohrával častěji, jenže byl slabší už předtím.

**Nájezdníci** bolí nejvíc ze všeho: průměrně 3.3 vesničana, polovina nájezdů nejvýš 2, každý desátý aspoň 9, nejvíc 26 (253 nájezdů).
Oběti uberou 7 ± 6 bodů, z vyrovnaného zápasu tedy udělají něco mezi 49 : 51 a 37 : 63, nejspíš 43 : 57.
Hranice 43 % platí pro první škodlivou událost. Když to byl nájezd, cíl vyhrál 46 % (36–55).

| Padlo lidí | Zápasů | Oběť vyhrála s nájezdem | bez něj | Obráceno proti oběti a pro ni |
|---|---|---|---|---|
| 0–2 | 82 | 43 | 48 | 10 a 5 |
| 3–4 | 35 | 21 | 22 | 4 a 3 |
| 5–6 | 33 | 12 | 15 | 4 a 1 |
| 7–9 | 29 | 17 | 19 | 3 a 1 |
| 10 a víc | 16 | 4 | 7 | 3 a 0 |

Nájezdy s aspoň 5 mrtvými obrátily zápas 10krát proti oběti a 2krát pro ni (−10 ± 9 bodů), menší 14krát a 8krát (−5 ± 8).
Velké ztráty tedy nejspíš škodí víc. Na nových semínkách (`SEED=350000`) se to ale nepotvrdilo (1 a 0), proto velikost bandy zůstala 3 / 4 / 6 / 8.
Kdyby nájezdy vadily hráčům, první na řadě je `RAID_TROOP` v hradním a imperiálním věku.

**Drsné** (100 zápasů): cíl první škodlivé události vyhrál 55 % (45–64), oběť obra 48 % (37–59), nic se nezaseklo, medián délky +5 % (−2 až +11).
Nájezdy berou podobně jako v Obojím (3.1 vesničana). Obr bere o něco víc, 0.8 vesničana místo 0.3.

### Rostou s přírodou počítače víc?

Ne. Stejná semínka, stejná minuta, všichni hráči dohromady, do vojska se počítají i lodě:

| | Minuta | Vesničané | Vojsko | Budovy |
|---|---|---|---|---|
| Dva těžcí, 294 dvojic | 10 | 68.8 → 69.5 (± 1.4) | 43.5 → 44.1 (± 2.1) | 76.5 → 76.3 (± 1.0) |
| Dva těžcí, 151 dvojic | 15 | 64.1 → 62.3 (± 2.4) | 55.7 → 55.4 (± 3.7) | 96.3 → 95.0 (± 1.7) |
| Osm středních, mapa 144, 20 dvojic | 10 | 166 → 163 (± 11) | 148 → 149 (± 9) | 186 → 186 (± 11) |
| Osm středních, mapa 144, 19 dvojic | 15 | 126 → 119 (± 9) | 148 → 145 (± 14) | 185 → 180 (± 11) |

Mimo nejistotu jsou u dvou těžkých jen drobnosti: vesničané v 5. a 8. minutě (+0.8 ± 0.4 a +1.3 ± 0.9) vojsko ve 12. minutě (+3.1 ± 2.5) a budovy ve 20. minutě (+4.1 ± 4.0, jen 31 dvojic).
Dřívější měření, kde jednotek a budov bylo o 1 až 20 % víc, mělo jedno semínko na mapu.

### Paty s přírodou

| Těžký × těžký na Ostrovech | Paty zapnuto | Paty vypnuto |
|---|---|---|
| `SEED=300000` | 3 z 37 | 0 z 37 |
| `SEED=340000`, jen Ostrovy | 1 z 64 | 0 z 64 |
| `SEED=350000` | 0 z 30 | neměřeno |
| `SEED=330000`, Drsné | 0 z 12 | 1 z 12 |
| `SEED=320000`, liga | 2 z 44 | 0 z 44 |
| `SEED=360000`, liga dvou národů | 0 z 16 | 0 z 16 |
| Dohromady | 6 z 203, 3 % | 1 ze 173, 1 % |

Jinde než na Ostrovech se nezasekl žádný zápas. Se zapnutou přírodou jsou paty častější, takový rozdíl by ale i náhodou vyšel asi v jednom měření z osmi
(Fisherův test, p = 0.13), a bez přírody se to stane taky. Ve třech prohlédnutých ze šesti zápas nakonec zablokoval počítač, ne událost:

| Co bylo vidět | Příčina |
|---|---|
| 168 vojáků stálo doma | obě přepravní lodě měly pod třetinou zdraví, neopravují se a do počtu lodí se počítají, takže novou nestaví |
| 73 vojáků bez přístavu a bez lodi | přístav zbořil soupeř a dřevo už nebylo |
| Zbylo pár lidí na každé straně | suroviny došly oběma |

Zkusilo se děravé lodě do počtu nepočítat. Na `SEED=340000` byly paty 2 z 64 místo 1 a změnily se i zápasy s vypnutou přírodou, proto to v kódu není.

### Liga národů

Každý s každým, `civs 4`, `SEED=320000`: 360 zápasů s přírodou a 360 stejných bez ní, 72 na národ.

| Národ | Vypnuto (± 12) | Zapnuto (± 12) | Rozdíl v bodech |
|---|---|---|---|
| Britoni | 49 % | 49 % | 0 ± 15 |
| Frankové | 60 % | 57 % | −3 ± 13 |
| Vikingové | 51 % | 47 % | −4 ± 14 |
| Byzantinci | 51 % | 46 % | −6 ± 17 |
| Saracéni | 43 % | 39 % | −4 ± 14 |
| Mongolové | 43 % | 47 % | +4 ± 15 |
| Mayové | 46 % | 60 % | +14 ± 13 |
| Čechové | 60 % | 58 % | −1 ± 15 |
| Brňané | 54 % | 39 % | −15 ± 14 |
| Pražáci | 43 % | 56 % | +13 ± 16 |

Mayové a Brňané vyšli těsně mimo nejistotu, proto se jejich zápasy odehrály znovu na `SEED=360000`: Mayové −4 ± 12, Brňané −1 ± 16.
Za obě sady je to +5 ± 9 a −8 ± 11 bodů, takže šlo nejspíš o náhodu. Čísla národů zůstala.

**Co liga neukáže:** pozná jen posun zhruba o 15 bodů a víc. Posun o 5 bodů by chtěl řádově 500 zápasů na národ s přírodou i bez ní, tedy několik hodin počítání.
