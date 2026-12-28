# Audit současného stavu

Postup: přečtený celý kód klienta, simulace a serveru, spuštěné existující testy, hra projetá
v prohlížeči (1440×900, 60 FPS) a podezřelá místa přeměřená skriptem.
Značka **[měřeno]** = chování jsem reprodukoval, **[kód]** = plyne z kódu, nespouštěl jsem ho.

## Co hra umí

| Oblast | Stav |
|---|---|
| Mapa | 48×48, generovaná ze seedu (natvrdo `12345`): tráva, voda, les, zlato, keře |
| Suroviny | dřevo, jídlo, zlato; vesničan těží, nosí do Town Center a vrací se |
| Jednotky | vesničan, voják |
| Budovy | Town Center (z UI postavit nejde), dům, kasárna |
| Boj | útok zblízka, automatické zaměření u vojáků, bez brnění a bonusů |
| Pohyb | A* v 8 směrech, rozmístění skupiny do čtverce |
| Ovládání | klik, rámeček, Shift pro přidání, pravý klik, posun a zoom kamery, minimapa |
| Multiplayer | 1v1, autoritativní server, 20 snapshotů za sekundu |
| Konec hry | zničení Town Center |

Dobrý základ: simulace je oddělená od vykreslování, neví nic o prohlížeči a běží stejně na klientu
i serveru. Díky tomu se dá dobře testovat a není důvod začínat znovu.

## Chyby v ovládání

| ID | Problém | Kde | Ověření |
|---|---|---|---|
| A1 | **Klik trefí správnou dlaždici jen ve 25 %.** Střed dlaždice je na celém čísle, ale převod dělá `Math.floor` místo `Math.round`. Týká se pohybu, těžby i stavby. | `client/src/render/iso.ts:15` | [měřeno] 20 000 náhodných bodů, 25,1 % |
| A2 | Budovu vybere jen klik do 34 px od bodu u její paty. Klik na střechu Town Center vybral vesničana před ní. | `view.ts:465` | [měřeno] |
| A3 | Poloměr výběru je v pixelech obrazovky a nebere ohled na zoom. | `view.ts:467` | [kód] |
| A4 | Posun kamery horním okrajem nefunguje. Lišta HUD má 40 px, okraj 24 px, myš je nad lištou. | `view.ts:299`, `hud.ts:36` | [měřeno] |
| A5 | Po přepnutí okna se zasekne držená klávesa a kamera ujíždí. | `view.ts:397` | [měřeno] |
| A6 | Kamera nemá hranice, jde odjet do prázdna. | `scene.ts:50` | [měřeno] |
| A7 | Příkaz nemá žádnou odezvu: ani značku na zemi, ani změnu kurzoru, ani zvuk. | `view.ts:516` | [měřeno] |
| A8 | Tlačítka nepoznají, že na akci nemáš suroviny nebo populaci. Klik tiše selže. | `hud.ts:68` | [kód] |
| A9 | Nápověda při umisťování budovy se zobrazí, ale tlačítka v ní zůstávají aktivní. Další klik na „Dům“ přidá druhého ducha a první zůstane viset na mapě. | `view.ts:351` | [kód] |
| A10 | Minimapa je čtverec, svět je kosočtverec. Směry nesedí. Tažení po ní nefunguje. | `minimap.ts` | [měřeno] |
| A11 | Po skončení hry nejde začít novou bez obnovení stránky. | `view.ts:245` | [kód] |

## Chyby v simulaci

| ID | Problém | Kde | Ověření |
|---|---|---|---|
| A12 | U 19 ze 148 zdrojů na výchozí mapě vesničan nezačne těžit. Místo k stání se vybírá podle vzdálenosti, ne dosažitelnosti. | `pathfinding.ts:102` | [měřeno] ze základny hráče 0 |
| A13 | Vesničan s 9 dřeva poslaný na zlato má rázem 9 zlata. | `economy.ts:110` | [měřeno] |
| A14 | Budova se postaví sama, i když hráč nemá jediného vesničana. | `economy.ts:144` | [měřeno] |
| A15 | Jednotky se překrývají na jednom bodě. | `step.ts:154` | [měřeno] |
| A16 | Town Center přijme přes příkaz výcvik vojáka. | `step.ts:128` | [měřeno] |
| A17 | A* přes mapu trvá v průměru 16 ms. Skupina 20 jednotek tak zablokuje hru na desítky snímků. | `pathfinding.ts:55` | [měřeno] jedna cesta; dopad na skupinu je dopočet |
| A18 | `MAX_POP` se nikde nepoužívá, strop 200 z dokumentace neplatí. | `state.ts:114` | [kód] |
| A19 | Lokální hra krokuje simulaci podle snímků, ne pevnými 50 ms. Pod 20 FPS se hra zpomaluje. | `view.ts:230`, `driver.ts:69` | [kód] |

## AI

**A20** [měřeno]: v 10minutové simulaci AI ztratila oba vojáky ve 22,8 s a 26,2 s a pak už neudělala nic.
Netěží, necvičí, nestaví. Na konci měla stále 200/200/100 surovin.

## Server

| ID | Problém | Ověření |
|---|---|---|
| A21 | **Jeden vadný příkaz shodí server.** `ids: null` i neznámý druh budovy vyhodí nezachycenou výjimku. Systemd proces zvedne, ale rozehraná hra je pryč. | [měřeno] výjimky vyvolané přímo na třídě `Room` lokálně, živý server jsem nezkoušel |
| A22 | Když odejde hráč 0 a připojí se nový, dostane slot 1. Oba pak hrají za stejnou stranu. | [měřeno] |
| A23 | Vytěžené zdroje se posílají jen jednou. Kdo se připojí později, vidí stromy, které už neexistují. | [kód] |
| A24 | Po konci zápasu se místnost neresetuje, je potřeba restart serveru. | [kód] |
| A25 | V multiplayeru klient nezná frontu výcviku ani obsazené dlaždice, takže ukazuje frontu 0 a zelený náhled i na místě budovy. | [kód] |
| A26 | Server posílá všem všechno. S mlhou války by šlo podvádět. | [kód] |

## Grafika

Změřené rozměry při zoomu 1 (dlaždice je 128×64 px):

| Sprite | Zobrazená velikost | Využití plochy PNG | Převažující barva |
|---|---|---|---|
| Town Center | 244×394 | 36,6 % | béžová, cihlová |
| Kasárna | 129×289 | 14,2 % | šedohnědá |
| Dům | 126×164 | 7,9 % | béžová |
| Strom | 92×161 | 5,6 % | **tyrkysová** |
| Zlato | 53×47 | 1,0 % | okrová |
| Keř | 67×57 | 1,5 % | **tyrkysová** |
| Vesničan | 98×**193** | 1,8 % | šedá |
| Voják | 111×**220** | 2,3 % | šedá |

- **A27** Jednotky jsou vyšší než dům a zakrývají budovy.
- **A28** Vesničan je v konfiguraci hnědý, ve skutečném PNG šedý jako voják. Nemá nástroj, voják nemá zbraň.
- **A29** Jednotky mají jediný směr. Při chůzi kamkoli je vidět stejný pohled zezadu.
- **A30** Nepřítel je přebarvený celý včetně kůže a barva hráče u budov chybí.
- **A31** Terén je z jednoho opakovaného vzoru s obrysem každé dlaždice, takže vypadá jako kachličky. Chybí přechody.
- **A32** 24 PNG po 1024×1024 je většinou prázdná plocha, po rozbalení asi 96 MB v grafické paměti.
- **A33** Dům je věž bez střechy, kasárna jsou věž se špičatou střechou. Nejde poznat, co je co.
- **A34** Chybí animace útoku, smrti a těžby, rozestavěná budova i poškození.

## Testy a nasazení

| ID | Zjištění |
|---|---|
| A35 | `npm test` končí chybou „No test files found“. Vitest navíc bere kořen `client/` z `vite.config.ts`, testy v `shared/` by nenašel. |
| A36 | Skripty `test_*.mjs` při neúspěchu jen vypíšou `FAIL`, ale skoro všechny skončí kódem 0. CI by nic nepoznalo. |
| A37 | `test_econ` padá kvůli sobě: počítá jednotky obou hráčů, takže úmrtí nepřítele vyruší nového vesničana. |
| A38 | `test_mp` při softwarovém vykreslování nestihne limit 6 s. S GPU prošel. |
| A39 | `deploy.yml` nasazuje při každém pushi do `main` bez testů. Skript navíc starý build smaže dřív, než nahraje nový. |

Výsledky existujících testů: `move`, `combat`, `win`, `server` prošly. `mp` prošel s GPU. `econ` neprošel (A37).
`prod` a `remote` jsem nespouštěl, `remote` by zasahoval do živé hry.
