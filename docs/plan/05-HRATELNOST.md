# Hratelnost

Až po ovládání a první vlně grafiky. Výjimkou jsou chyby v první tabulce, ty kazí i samotné ovládání.

## Opravy pravidel

| ID | Úkol | Test | Vel. |
|---|---|---|---|
| H-01 | Dosažitelné místo u zdroje (A12): hledat cestu ke kterékoli sousední dlaždici, nedostupný cíl nahradit nejbližším dostupným | u každého dostupného zdroje vesničan začne těžit, u nedostupného se nezasekne | M |
| H-02 | Změna suroviny (A13): starý náklad se zahodí, ne přemění | 9 dřeva → 0 zlata | S |
| H-03 | Stavbu dělá vesničan (A14): `build` nese `ids`, staví se jen v dosahu | bez vesničana se nestaví, dva staví rychleji | M |
| H-04 | Kontrola výcviku (A16) a strop populace (A18) | Town Center odmítne vojáka, 201. jednotka neprojde | S |
| H-05 | Pevný krok (A19): akumulátor po `SIM_DT` v `LocalDriver` | stejný výsledek při 20, 60 a 144 FPS | S |
| H-06 | Rychlejší hledání cest (A17): binární halda, limit na krok, sdílená cesta pro skupinu | 50 jednotek přes mapu bez viditelného seknutí | M |
| H-07 | Rozestupy jednotek (A15) | po příchodu mají jednotky minimální odstup | L |

Pozor u H-03: mění příkaz `build`, tedy i protokol. Server a klient se musí nasadit společně.

## Mechaniky z AoE2

| ID | Úkol | Proč | Vel. |
|---|---|---|---|
| H-08 | Skutečná AI (A20): těží, staví domy, cvičí, útočí ve vlnách, 3 obtížnosti. Jen přes stejné příkazy jako hráč. | bez soupeře není hra | L |
| H-09 | Sklad dřeva, důl, mlýn | rozhodování v ekonomice | M |
| H-10 | Férová mapa: u každé základny zaručené dřevo, jídlo a zlato, náhodný seed | dnes záleží na náhodě | M |
| H-11 | Farmy a ovce | stálý přísun jídla | M |
| H-12 | Mlha války, filtrovaná na serveru (A26) | průzkum a překvapení | L |
| H-13 | Brnění, bonusy, lučištník, kopiník, jízda | složení armády | L |
| H-14 | Věky a vylepšení | růst během hry | L |
| H-15 | Kámen, hradby, věže, schovávání v Town Center | obrana | L |

## Server

| ID | Úkol | Vel. |
|---|---|---|
| H-16 | Validace příkazů (A21), sloty hráčů a návrat do hry (A22, A23), reset po zápase (A24), později víc místností | M |

**Validaci příkazů bych udělal hned**, nezávisle na zbytku. Živý server může dnes shodit kdokoli jednou zprávou.

## Záměrně ne

37 národů, kampaně, námořní boj, reliéf a obchod. Každé z toho je samostatný projekt.
