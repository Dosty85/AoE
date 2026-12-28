# Ovladatelnost

Velikost: **S** = pár řádků až jeden soubor, **M** = několik souborů, **L** = zásah do simulace i protokolu.

## Nejdřív rozdělit `view.ts`

`client/src/game/view.ts` má 541 řádků a míchá vykreslování, vstup, výběr i příkazy. Bez prohlížeče se
nedá testovat. Rozhodování vytáhnout do čistých funkcí:

| Nový modul | Odpovědnost |
|---|---|
| `client/src/input/picking.ts` | co je pod kurzorem |
| `client/src/input/selection.ts` | klik, rámeček, dvojklik, skupiny |
| `client/src/input/orders.ts` | výběr + cíl → `Command` |
| `client/src/input/hotkeys.ts` | klávesa + kontext → akce |
| `client/src/render/camera.ts` | posun, zoom, hranice |

`GameView` pak jen předává události a kreslí. Přesouvat po jednom modulu, chování přitom neměnit.

## Fáze 1: opravit, co je rozbité

| ID | Úkol | Hotovo, když | Test | Vel. |
|---|---|---|---|---|
| O-01 | Přesný klik (A1): `Math.round` v `worldToTile` | každý bod uvnitř dlaždice vrátí tu dlaždici | převod tam a zpět přes celou mapu, včetně okrajů dlaždice | S |
| O-02 | Výběr podle tvaru (A2, A3): u budovy obrys spritu a půdorys, u jednotek obdélník těla. Vyhrává nejbližší k divákovi, jednotka před budovou. | klik na střechu Town Center ho vybere při každém zoomu | tabulka bodů × zoom 0,4 / 1 / 2,5 | M |
| O-03 | Kamera (A4–A6): okraje podle celého okna, vyčištění kláves při `blur`, hranice mapy | kamera nejde mimo mapu, po přepnutí okna stojí | jednotkový test hranic, E2E na `blur` a horní okraj | S |
| O-04 | Umisťování (A9): nový výběr zruší starého ducha, Shift umístí víc budov | na mapě je vždy nejvýš jeden duch | test stavu umisťování | S |
| O-05 | Nedostupné akce (A8): šedé tlačítko, důvod v popisku | hráč ví, co mu chybí | funkce `canTrain(state, …) → důvod` | S |

## Fáze 2: aby to bylo RTS

| ID | Úkol | Hotovo, když | Test | Vel. |
|---|---|---|---|---|
| O-06 | Odezva příkazu (A7): značka na zemi, bliknutí cíle, červená pro útok | odezva do jednoho snímku, i v multiplayeru | E2E snímek | S |
| O-07 | Kurzor podle cíle: jdi, těž, útoč, stav, nelze | kurzor vždy odpovídá příkazu, který klik vydá | kurzor i příkaz bere ze stejné funkce v `orders.ts` | S |
| O-08 | Dvojklik a Ctrl+klik vybere stejný typ na obrazovce | jednotky mimo obrazovku se nevyberou | jednotkový | S |
| O-09 | Rámeček: když jsou v něm vojáci, vybere jen vojsko. Shift+klik odebere vybraného. | | jednotkový | S |
| O-10 | Skupiny 1–9: uložit, vyvolat, přidat, dvojstisk = kamera | mrtvé jednotky ze skupiny zmizí | jednotkový | M |
| O-11 | Zkratky: nečinný vesničan, Town Center, výcvik, stavba, stop, smazat | celé otevření hry jde odehrát bez panelu | jednotkový přes tabulku zkratek | M |
| O-12 | Počítadlo nečinných vesničanů v liště, klik na dalšího | | jednotkový | S |
| O-13 | Rally point u budov, i přímo na surovinu | vycvičený vesničan jde rovnou těžit | sim test a server | M |
| O-14 | Fronta výcviku: ikony, průběh, zrušení s vrácením ceny, Shift = 5 | funguje i v multiplayeru (A25) | sim test na vrácení, snapshot nese frontu | M |
| O-15 | Stop a attack-move | skupina cestou napadne nepřátele a pak dojde do cíle | sim test | M |
| O-16 | Řetězení příkazů se Shiftem | postav dům, pak jdi těžit | sim test | L |
| O-17 | Minimapa jako kosočtverec (A10), tažení, pravý klik = příkaz, obrys pohledu | sever na mapě a minimapě sedí | převod souřadnic tam a zpět | M |

## Fáze 3: pohodlí

| ID | Úkol | Vel. |
|---|---|---|
| O-18 | Nová hra, pauza, menu a nastavení: rychlost kamery, WASD, přemapování kláves (A11) | M |
| O-19 | Upozornění: útok na základnu, plná populace, skok na událost | M |
| O-20 | Hlídka, postoje a formace | L |

## Návrh zkratek

| Klávesa | Akce |
|---|---|
| šipky, okraje, prostřední tlačítko | kamera |
| `H` | Town Center |
| `.` / `,` | nečinný vesničan / voják |
| `Q W E R T` / `A S D F G` / `Z X C V B` | pole v panelu příkazů podle polohy |
| `1–9`, s Ctrl uložit, se Shift přidat | skupiny |
| `Mezerník` | poslední událost |
| `Esc` | zrušit umisťování, pak výběr |
| `Delete` | smazat vlastní jednotku, u budovy s potvrzením |

**Pozor na českou klávesnici.** Číslice jsou se Shiftem a Y/Z jsou prohozené. Zkratky proto číst z `e.code`
(`Digit1`, `KeyZ`), ne z `e.key`. Popisky v panelu ukazovat podle skutečného rozložení.
**Pozor na prohlížeč.** Ctrl+číslo může přepínat karty nebo plochy. Vyzkoušet v Chrome, Firefoxu a Safari
a mít náhradu (třeba Alt+číslo). Ctrl+W ani Ctrl+T stránka spolehlivě nezachytí, nepoužívat.

## Dotyk

Plán počítá s myší a klávesnicí. Telefon a tablet jsou mimo rozsah.
