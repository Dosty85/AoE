# Volby startu, osm hráčů, skóre všech a pauza v multiplayeru

Schváleno 29. 12. 2026.

**Proč:** zápas si jde nastavit jako v AoE2 a hrát ve větší partě.

## Přístup
- **Vybráno:** volby jsou nová nepovinná pole v `MatchSettings`. Chybějící pole znamená dnešní chování. Místnost, server i hra
  proti počítači je tak dostanou stejnou cestou.
- Zvlášť menu pro hru proti počítači: zamítnuto, pravidla by byla na dvou místech.
- Pauza jako herní příkaz v simulaci: zamítnuto, stojící simulace by ho neprovedla. Pauzu drží místnost.

## Start
| Volba | Chování |
|---|---|
| Národ | „Náhodný“ i pro počítače. Losuje se při startu, do té doby ho nikdo nezná. |
| Hráči | až 8, týmy 1–4 ve „Vlastních týmech“ |
| Populace | 100, 200 (výchozí), 300 |
| Suroviny dřevo/jídlo/zlato/kámen | Standard 200/200/100/200, Nízké 100/100/50/100, Medium 500/500/300/300, Vysoké 1000/1000/700/700 |
| Doba | Standard = dnešní začátek. Dark bez domu a kasáren. Feudal, Castle, Imperial začnou v daném věku. Post-Imperial má i vše vyzkoumané. |
| Mapa | navíc 120 a 144, pro 5–8 hráčů nejméně 96, v Temném lese 120 |
| All Techs | celý společný strom, žádné bonusy národů. Zvláštní jednotky a technologie má jen vlastní národ. |
| Lock Teams | výchozí zapnuto. Vypnuté = spojenectví jde měnit v každém režimu. Režim „Volná diplomacie“ zaniká. |

## Ve hře
- Tabulka skóre všech hráčů, jde rozbalit a sbalit. Server posílá součty všech, rozpad dál jen spojencům.
- Pauzu zapne i zruší každý, kdo ještě nevypadl. Všichni vidí, kdo ji zapnul. Rozhovor běží, rozkazy počkají.

## Změřeno
Krok serveru má 50 ms. Bitva 8 × 300 jednotek stojí na vývojovém Macu průměrně 10–13 ms včetně zpráv všem, hra osmi počítačů kolem
4 ms. Předtím bitva stála 27 ms, zrychlilo ji rozhlížení jen po okolí (`shared/src/sim/nearby.ts`), průběh bojů se nezměnil.
Na ostrém serveru měřeno nebylo.

## Mimo rozsah
Nové typy map, časový limit, přepisování vzorce skóre.
