# Jak funguje Age of Empires II

Podklad pro návrh, ne zadání k doslovnému kopírování.

**Spolehlivost údajů:** ✅ = dohledané ve zdroji na konci. 🟡 = ze znalosti hry, zdroj se mi nepodařilo
otevřít (wiki a Liquipedia automatické čtení odmítly). Čísla 🟡 před zápisem do `constants.ts` ověřte ve hře.
Hodnoty se navíc mezi verzemi a patchi mění.

## 1. Proč se AoE2 dobře ovládá

- **Jeden pravý klik podle kontextu.** Strom = těž, nepřítel = útoč, staveniště = stav, budova = opravuj
  nebo se schovej, zem = jdi. Hráč nevybírá režim.
- **Vždy je vidět, co se stane.** Mění se kurzor, cíl problikne, na zemi se objeví značka, jednotka odpoví.
- **Nic není daleko.** Nečinný vesničan, Town Center i skupina jsou na jednu klávesu.
- **Práce dopředu.** Fronta výcviku, rally point, řetězení příkazů se Shiftem.
- **Čitelnost.** Siluety, barva hráče a stejný úhel pohledu. Jednotku poznáš bez kliknutí.

## 2. Ovládání

| Akce | AoE2 | Zdroj |
|---|---|---|
| Výběr | klik, rámeček | 🟡 |
| Všechny jednotky typu na obrazovce | dvojklik, Ctrl+klik | Ctrl+klik ✅, dvojklik 🟡 |
| Uložit / vyvolat skupinu | Ctrl+1–9 / 1–9 | ✅ |
| Přidat výběr do skupiny | Shift+1–9 | ✅ |
| Skok na skupinu | dvakrát číslo | ✅ |
| Další nečinný vesničan | `.` | ✅ |
| Všichni nečinní vesničané | Ctrl+`.` | ✅ |
| Další nečinná vojenská jednotka | `,` | ✅ |
| Skok na Town Center | H | ✅ |
| Pět jednotek naráz | Shift + výcvik | ✅ |
| Stop, attack-move, hlídka | zdroje si odporují (A/Z i R/Q) | viz R1 |
| Rally point | pravý klik s vybranou budovou | 🟡 |
| Řetězení příkazů | Shift + pravý klik | 🟡 |
| Poslední událost | jedna klávesa | ✅ |

**Rozložení mřížky:** panel příkazů má 3×5 polí a zkratky odpovídají klávesám `QWERT / ASDFG / ZXCVB`.
Stačí se podívat, kde ikona leží. 🟡

**Postoje vojska:** agresivní, defenzivní, držet pozici, neútočit. 🟡
**Formace:** řada, rozestup, dvě křídla. Skupina jde rychlostí nejpomalejšího. 🟡

## 3. Obraz

- **Projekce:** izometrie 2:1. Původní dlaždice je 97×49 px. ✅ Naše 128×64 mají stejný poměr.
- **Sprity z 3D modelů:** původní hra má předrenderované snímky. Naše pipeline dělá totéž.
- **Směry:** 8 směrů, uložených je 5, zbylé 3 vzniknou zrcadlením. ✅ Ušetří to 3/8 snímků.
- **Barva hráče:** ve spritu jsou vyhrazené pixely, které se obarví. Zbytek zůstává. ✅
- **Stíny:** samostatná vrstva, ne součást postavy. ✅
- **Obrys za překážkou:** jednotka za budovou nebo stromem má viditelný obrys v barvě hráče. ✅
- **Přechody terénu:** soused s vyšší prioritou se přes průhlednou masku překreslí přes nižší. Bere se 8 sousedů. ✅
- **Budovy:** mění vzhled podle věku, rozestavěnost má fáze, poškozené hoří. 🟡
- **Poměry:** postava je výrazně nižší než dům, Town Center dominuje základně. 🟡

**Rozhraní:** nahoře suroviny s počtem vesničanů na každé, populace a věk. Dole vlevo příkazy, uprostřed
detail výběru, vpravo minimapa otočená do kosočtverce. 🟡

## 4. Ekonomika

Rychlost sběru za sekundu, bez vylepšení:

| Práce | Rychlost | Zdroj |
|---|---|---|
| Lov | 0,41 | ✅ |
| Dřevo | 0,39 | ✅ |
| Zlato | 0,38 | 🟡 dohledáno jen u nejednoznačné verze |
| Kámen | 0,36 | 🟡 dtto |
| Ovce | 0,33 | ✅ |
| Farma | 0,32 | ✅ s výhradou, závisí na chůzi po poli |
| Bobule | 0,31 | ✅ |

U nás je `GATHER_RATE` 1,3, tedy zhruba trojnásobek. Na krátké zápasy v prohlížeči to dává smysl. Není
potřeba kopírovat čísla, důležité jsou **poměry**.

| Prvek | AoE2 | U nás |
|---|---|---|
| Vesničan | 50 jídla ✅, asi 25 s ✅ | 50 jídla, 6 s |
| Náklad | 10 🟡 | 10 |
| Strop populace | 200 ✅ | bez stropu (A18) |
| Dům | 25 dřeva, +5, 2×2 🟡 | 30 dřeva, +5, 1×1 |
| Town Center | 275 dřeva a 100 kamene, 4×4, střílí, dá se v něm schovat 🟡 | 350 dřeva, 3×3 |
| Kasárna | 175 dřeva, 3×3 🟡 | 150 dřeva, 1×1 |
| Sklad dřeva, důl, mlýn | 100 dřeva, 2×2 🟡 | chybí |
| Farma | 60 dřeva, 3×3, vyčerpá se 🟡 | chybí |
| Start | 200/200/100/200, 3 vesničané a průzkumník 🟡 | 200/200/100, 3 vesničané, 2 vojáci (jen proti AI) |

**Sklady jsou jádro ekonomiky.** Vesničan nosí suroviny k nejbližšímu skladu, takže se rozhoduje, kam ho postavit.
**Víc stavitelů:** čas = 3 × základ / (počet + 2). Dva staví o třetinu rychleji, ne dvakrát. 🟡

## 5. Věky

| Přechod | Cena 🟡 | Co přinese |
|---|---|---|
| Temný → feudální | 500 jídla | lučištníci, věže, první vylepšení |
| Feudální → hradní | 800 jídla, 200 zlata | rytíři, obléhání, další Town Center |
| Hradní → imperiální | 1000 jídla, 800 zlata | nejsilnější jednotky |

Pro naši verzi stačí první dva přechody.

## 6. Boj

Vzorec poškození ✅:

```
max(1, (max(0, úder − brnění) + max(0, průraz − brnění proti střelám) + Σ bonusy proti třídám) × výška)
```

Výška: 1,25 při útoku shora, 0,75 zdola. ✅

**Trojúhelník:** kopiník poráží jízdu, jízda lučištníka, lučištník pěchotu. 🟡

| Jednotka 🟡 | Cena | HP | Útok | Brnění | Role |
|---|---|---|---|---|---|
| Domobrana | 60 jídla, 20 zlata | 40 | 4 | 0/1 | základ, proti budovám |
| Kopiník | 35 jídla, 25 dřeva | 45 | 3 (+15 proti jízdě) | 0/0 | levná obrana proti jízdě |
| Lučištník | 25 dřeva, 45 zlata | 30 | 4, dosah 4 | 0/0 | síla ve skupině |
| Průzkumník | 80 jídla | 45 | 3 | 0/2 | rychlost, výhled |
| Rytíř | 60 jídla, 75 zlata | 100 | 10 | 2/2 | silný, drahý |

## 7. Mlha války

Tři stavy: **neprozkoumané** (černá), **prozkoumané** (terén a naposledy viděné budovy), **viditelné**
(vše v dohledu). V multiplayeru musí filtrovat server, jinak si klient přečte celou mapu. 🟡 / návrh

## Práva

Pravidla Microsoftu pro používání obsahu jejich her ✅ dovolují jen osobní nekomerční použití, zakazují
vytahovat soubory z her zpětnou analýzou a používat název tak, aby to vypadalo jako oficiální produkt.
Praktický závěr (není to právní rada): **žádné sprity, zvuky ani hudba z AoE2** a raději vlastní název.
Náhrada existuje: Kenney Castle Kit i základní verze Quaternius Medieval Village MegaKit jsou CC0. ✅

## Zdroje

- [openage: vzorec poškození](https://simonsan.github.io/openage-webdocs/sphinx/doc/reverse_engineering/game_mechanics/damage.html)
- [openage: formát spritů](https://simonsan.github.io/openage-webdocs/sphinx/doc/media/slp-files.html)
- [openage: terén](https://simonsan.github.io/openage-webdocs/sphinx/doc/media/terrain.html) a [přechody](https://simonsan.github.io/openage-webdocs/sphinx/doc/media/blendomatic.html)
- [AoE wiki: vesničan](https://ageofempires.fandom.com/wiki/Villager_(Age_of_Empires_II)) (jen úryvky z vyhledávače)
- [AoE2 guide: suroviny](https://aoe2-guide.pages.dev/en/learn/01-resources)
- [Přehled zkratek, tutorialtactic](https://tutorialtactic.com/blog/age-of-empires-shortcuts/) a [Diamond Lobby](https://diamondlobby.com/age-of-empires-2/hotkey-guide-aoe2/) (jen úryvky, v části si odporují)
- [Microsoft Game Content Usage Rules](https://www.xbox.com/en-US/developers/rules)
- [Kenney Castle Kit](https://www.kenney.nl/assets/castle-kit), [Quaternius Medieval Village MegaKit](https://quaternius.itch.io/medieval-village-megakit)
