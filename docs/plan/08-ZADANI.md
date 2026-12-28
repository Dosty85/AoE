# Zadání: co řešit teď

Stav k 28. 12. 2026, po nasazení nové grafiky. Hra se dobře ovládá a vypadá k světu, ale **není proti komu
a o co hrát**. Tohle zadání říká, co s tím, v jakém pořadí a jak poznáme, že je hotovo.

Čísla úkolů O, G, H a T odkazují na podrobnosti v [03](03-OVLADANI.md), [04](04-GRAFIKA.md),
[05](05-HRATELNOST.md) a [06](06-TESTY.md). Úkoly N jsou nové. Velikost: S malá, M střední, L velká.

## Cíl

Jeden člověk otevře hru, zahraje si 15 až 25 minut proti počítači a chce odvetu. Dva lidé si zahrají
přes odkaz, aniž by jim to někdo vysvětloval.

## Co je dnes špatně

Všechno změřeno na současném kódu.

| Zjištění | Důsledek |
|---|---|
| Kdo nic nedělá, neprohraje ani za hodinu. | Soupeř jen pošle dva vojáky na začátku, pak už nic. |
| Útok všemi pěti jednotkami ve 40. sekundě vyhraje v 91. sekundě. | Ekonomika ani stavění nejsou k výhře potřeba. |
| Na 235 z 300 náhodných map chybí aspoň jedné základně nějaká surovina do 12 dlaždic. Na mapě, která se hraje, nemá zlato poblíž nikdo. | O výsledku rozhoduje poloha, ne hráč. Mapa je navíc pořád stejná. |
| Budova se postaví sama a dá se postavit i na stojící vesničany. Kdo má cestu naplánovanou přes ni, projde skrz. | Stavění nemá cenu času ani lidí. |
| Vesničan, na kterého útočí voják, se nebrání ani neutíká. | Hráč o něj tiše přijde. |
| Ze 100 vojáků při útoku na Town Center jich stojí víc na sobě, dohromady jen na 13 místech. | Velikost armády není vidět. |
| Když spadne server, hra zamrzne bez jediného slova. | Hráč neví, co se děje, a nemá jak se vrátit. |
| Multiplayer začne hned, jak se připojí první. | Druhý přijde do rozjeté hry. Kdo je sám, hraje proti prázdné základně. |
| V multiplayeru je fronta výcviku vždy 0. | Hráč neví, kolik jednotek objednal. |
| Zápas o 200 jednotkách posílá každému hráči přes 4 Mb/s. | Na slabším připojení se bude sekat. |
| Obrázky (8 MB) se posílají bez pravidel pro cache. | Prohlížeč je může stahovat znovu při každém spuštění. |

Co je naopak v pořádku a není potřeba řešit: 200 jednotek běží na 60 FPS i se čtyřikrát zpomaleným
procesorem a rozkaz pro 200 jednotek zabere 36 ms. H-06 je tím splněné. Slabá grafická karta vyzkoušená není.

---

## Etapa 1: Opravit, co kazí hru hned

Malé věci, které jdou udělat bez rozmýšlení o pravidlech.

| ID | Úkol | Hotovo, když | |
|---|---|---|---|
| N-01 | Výpadek spojení: hláška, automatické připojení, návrat do stejného slotu podle tajného klíče | po restartu serveru hráč vidí, co se stalo, a po výpadku sítě pokračuje za sebe | M |
| N-02 | Čekárna: zápas začne, až jsou dva. Odkaz na pozvání jde zkopírovat. | druhý hráč nikdy nepřijde do rozjeté hry | M |
| N-03 | Fronta výcviku ve snapshotu | v multiplayeru sedí fronta, populace i důvod u šedého tlačítka | S |
| N-04 | Napadený vesničan se brání, voják oplatí úder. Po ručním útoku se vesničan vrátí k mírumilovnému chování. | nikdo nestojí a nečeká na smrt | S |
| N-05 | Stavba nejde na stojící jednotky, cesty se po stavbě přepočítají | nikdo neprojde zdí ani v ní neuvízne | S |
| N-06 | Pravidla pro cache: obrázky s otiskem v názvu napořád, `index.html` vždy ověřit | druhé spuštění nestahuje obrázky, po nasazení nikdo nevidí starou verzi | S |
| T-05, T-09 | Nasazení jen po zelených testech, nahrát vedle, přepnout, ověřit odpověď, při chybě vrátit | nepovedené nasazení hráč nepozná | M |

Dnes nasazení nejdřív smaže starou verzi a pak teprve nahrává novou, testy před tím nepustí.

## Etapa 2: Zápas, který má smysl

**Nejdůležitější část zadání.** Pořadí je dané: bez férové mapy a stavění se počítačový soupeř nedá vyladit.

| ID | Úkol | Hotovo, když | |
|---|---|---|---|
| H-10 | Férová mapa: každá základna má stejně dřeva, jídla a zlata ve stejné vzdálenosti, uprostřed je něco, o co se bojuje. Mapa je pokaždé jiná. | na 300 náhodných mapách ani jedna základna bez surovin | M |
| H-03 | Staví vesničani, víc jich staví rychleji. Opravují poškozené budovy. | bez vesničana stavba stojí, příkaz jde zrušit s vrácením ceny | M |
| N-07 | Vyvážení začátku: Town Center se brání šípy a pár jednotek ho nezboří | útok v první minutě prohraje, první vážný útok přijde kolem 5. minuty | M |
| H-08 | Počítačový soupeř: těží, staví, cvičí, brání se a útočí ve vlnách. Tři obtížnosti. | viz níže | L |
| N-08 | Konec zápasu: vzdát se, souhrn (suroviny, jednotky, čas), odveta bez obnovení stránky | po zápase vede další krok na jedno kliknutí | M |

### Počítačový soupeř

- Rozhoduje jen přes stejné příkazy jako hráč a nepodvádí. Leží v `shared/src/sim`, aby šel pustit i na
  serveru místo chybějícího druhého hráče.
- **Lehký** útočí až po 8. minutě malými skupinami. **Střední** drží výrobu vesničanů a útočí od
  5. minuty. **Těžký** staví bez prostojů a posílá vlny, dokud nevyhraje.
- Ověření: 100 zápasů bez obrazovky. Střední porazí lehkého aspoň v 90 %, těžký středního aspoň v 80 %.
  Nečinného hráče porazí každý do 15 minut. Žádný zápas neskončí zaseknutím.

## Etapa 3: Ovládání jako ve strategii

| ID | Úkol | |
|---|---|---|
| O-08, O-09 | Dvojklik vybere stejný typ, rámeček dá přednost vojákům, Shift přidává a ubírá | S |
| O-10 | Skupiny 1–9, dvojí stisk přesune kameru | M |
| O-11, O-12 | Klávesové zkratky a tlačítko na nečinného vesničana s počtem | M |
| O-13, O-14 | Shromaždiště budovy, fronta s průběhem a zrušením | M |
| O-15 | Stop a útok za pochodu | M |
| O-17 | Minimapa natočená stejně jako mapa, tažení a příkazy přes ni | M |
| H-07 | Rozestupy: jednotky nestojí na sobě a cíl obklíčí | L |
| O-18, O-19 | Pauza, nastavení, upozornění na útok a plnou populaci | M |

**Hotovo, když** jde první tři minuty odehrát z klávesnice a 30 vojáků je vidět jako 30 vojáků.
`view.ts` má přes 600 řádků, před touhle etapou ho rozdělit podle [03](03-OVLADANI.md).

## Etapa 4: Hloubka

Pustit se do ní až po odehrání pár desítek zápasů z etapy 2. Po jednom, v tomhle pořadí.

| ID | Úkol | Proč | |
|---|---|---|---|
| H-09 | Sklad dřeva, důl, mlýn | rozhoduje se, kam postavit | M |
| H-13 | Lučištník, kopiník, jízda a brnění | každá jednotka má něco, co ji porazí | L |
| H-12 | Mlha války, počítaná na serveru | průzkum a překvapení, zároveň konec podvádění | L |
| H-11 | Farmy a ovce | jídlo nedojde | M |
| H-14 | Věky a vylepšení | zápas se vyvíjí | L |
| H-15 | Kámen, hradby, věže | obrana | L |

Každá nová jednotka a budova potřebuje i model v `tools/art`. S tím počítat v odhadu.

## Etapa 5: Zvuk a dojem

| ID | Úkol | |
|---|---|---|
| G-17 | Zvuky: výběr, rozkaz, práce, boj, útok na základnu. Hlasitost a ztlumení. | M |
| G-11 | Vesničan nese dřevo, zlato nebo jídlo, takže je vidět, co dělá | M |
| G-13 | Budova roste ve fázích, poškozená kouří a hoří | M |
| G-14 | Jednotka za stromem nebo domem má obrys v barvě hráče | M |
| G-16 | Šípy, prach, třísky, úbytek zlata a stromů | M |
| G-15 | Panel vybrané jednotky: portrét, zdraví, útok, náklad | M |
| N-09 | Úvodní obrazovka ve stylu hry s výběrem obtížnosti a ukazatelem načítání | S |

Zvuky doporučuju udělat jako první. Hra je dnes úplně tichá a je to nejlevnější velká změna.

## Etapa 6: Provoz

| ID | Úkol | |
|---|---|---|
| N-10 | Víc zápasů najednou, každý s vlastním odkazem. Dnes má celý server jeden zápas pro dva lidi. | L |
| N-11 | Doména a HTTPS. Dnes je hra na holé IP adrese bez šifrování. | S |
| N-12 | Posílat jen změny místo celého stavu, cíl je pod 0,5 Mb/s při 200 jednotkách | M |
| N-13 | Omezit počet příkazů od jednoho hráče za sekundu | S |
| N-14 | Číslo verze ve spojení, při neshodě výzva k obnovení stránky | S |
| N-15 | Sledování: záznam chyb klienta i serveru, upozornění, když hra neběží | M |
| N-16 | Novější Node na serveru i v CI, verze 20 už nedostává opravy | S |
| T-06, T-07 | E2E testy v CI a porovnávání snímků grafiky | M |

N-13 a N-14 udělat nejpozději před tím, než se odkaz dostane mezi cizí lidi. N-10 hned potom.

---

## Pravidla pro každý úkol

1. Nejdřív test, který kvůli chybějící funkci padá, pak oprava.
2. Jeden úkol, jeden PR. Do `main` jen po zeleném CI, sloučení hru rovnou nasadí.
3. Nová pravidla fungují stejně ve hře jednoho hráče i v multiplayeru.
4. Změna vzhledu má v PR snímek před a po. Hra drží 60 FPS s 200 jednotkami.
5. Změna pravidel se zapíše do [GAMEPLAY.md](../GAMEPLAY.md).

## Co teď nedělat

Kampaň, žebříčky, účty hráčů, mobilní ovládání, civilizace, námořní boj. Nic z toho nepomůže,
dokud není dobrý jeden zápas.

## Co je potřeba rozhodnout

| Otázka | Doporučení |
|---|---|
| Hlavní je hra proti počítači, nebo multiplayer? | Proti počítači. Hrát jde kdykoli a soupeř zaskočí i v multiplayeru. |
| Jak dlouhý má být zápas? | 15 až 25 minut. Podle toho se ladí ceny i rychlosti. |
| Zůstane hra soukromá, nebo půjde mezi lidi? | Než půjde ven, přejmenovat ji. „AoE“ odkazuje na cizí značku. |

## Čím začít

1. **N-05, N-04, N-03**: tři malé opravy pravidel.
2. **H-10, H-03, N-07**: férová mapa, stavění, vyvážení začátku.
3. **H-08**: počítačový soupeř.
4. **N-08, G-17**: konec zápasu a zvuky.

T-05 a T-09 můžou běžet vedle, nesahají na hru. Po těchto krocích půjde hra poprvé opravdu hrát.
