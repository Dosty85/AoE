# Rozbor hry a co dál

Stav k 29. 12. 2026. Co je hotové, co máš projít ty, co rozhodnout a co bych přidal.

## Kde hra je

| Oblast | Jak je udělaná | Stav |
|---|---|---|
| Pravidla | Jedna sdílená simulace pro prohlížeč i server, 20 kroků za sekundu | pevné, 1 100+ testů |
| Obsah | 10 národů, 4 věky, mapy na souši i na vodě, div | hotové, vyvážení viz níž |
| Soupeř | Posílá stejné příkazy jako člověk a vidí jen to, co by viděl hráč | hraje celý zápas, i po moři |
| Multiplayer | Pravidla drží server, klient posílá jen příkazy, přes mlhu nic neuniká | 2 až 4 hráči, návrat po výpadku |
| Grafika | Vlastní 3D modely převedené na obrázky, terén kreslí shader | hotové, část vylepšených jednotek sdílí vzhled |
| Zvuk | Všechno vygenerované, žádné cizí nahrávky | hotové, ale nikdo ho neslyšel |
| Nasazení | Sloučení do `main` pustí testy, vyzkouší verzi vedle běžící a přepne | po chybě se vrátí stará verze |

Jak to do sebe zapadá, popisuje [ARCHITECTURE.md](../ARCHITECTURE.md), čísla jsou v [GAMEPLAY.md](../GAMEPLAY.md)
a ve [14-VYVAZENI.md](14-VYVAZENI.md).

## Co projít osobně

Tohle test nepozná, chce to člověka. Seřazeno podle důležitosti.

1. **Zvuk a hudba.** Pusť si jeden zápas se sluchátky. Hlavně jestli hudba po deseti minutách neleze na nervy, jestli je
   slyšet poplach a jestli od sebe jde poznat výhra a prohra (podle vlnové křivky jsou si podobné).
2. **Zápas proti střední obtížnosti.** Jestli tlačí tak akorát. Měřené jsou jen zápasy počítačů mezi sebou.
3. **Zápas ve dvou přes internet.** Dva lidé proti sobě to ještě nehráli, jen testy.
4. **Brňané a Pražáci.** Jestli jsou vtipní. Podklady: [11-BRNANE.md](11-BRNANE.md), [12-PRAZACI.md](12-PRAZACI.md).
5. **Safari a Firefox.** Zkoušelo se jen v Chromu.

## Co rozhodnout

| # | Otázka | Návrh |
|---|---|---|
| 1 | Jméno hry. „AoE“ je cizí značka a hra je veřejná. | Vlastní název, než odkaz pošleš dál. |
| 2 | Doména a HTTPS. Teď běží na holé adrese bez šifrování. | Doména a certifikát, postup je v [DEPLOYMENT.md](../DEPLOYMENT.md). |
| 3 | Kolik her unese server. Limit je 60 místností, ale se třemi těžkými počítači v každé zvládne odhadem 8 až 10. | Počítat zátěž a novou hru s počítači při plném serveru odmítnout s vysvětlením. |
| 4 | Zápas, kde všichni lidé prohráli a jen se dívají, běží dál bez omezení. | Po deseti minutách ho ukončit. |
| 5 | Spojení hráče spadne a jeho vesnice stojí. | Po minutě ji převezme střední počítač, po návratu ji hráč dostane zpět. |
| 6 | Výcvik při plné populaci. Teď ho hra odmítne, v AoE2 počká ve frontě na dům. | Udělat jako v AoE2. |
| 7 | Průzkumník na začátku. Teď máš tři vesničany a černou mapu. | Přidat, ale znovu proměřit rychlé útoky. |
| 8 | Postoje jednotek (útočný, obranný, stát na místě). Teď vojáci honí nepřítele až 12 dlaždic. | Přidat aspoň „stát na místě“. |

## Známé slabiny

**Vyvážení.** V zápasech počítačů vyhrávají Britové 64 %, Frankové 61 %, Vikingové 58 %, Pražáci 56 %, Čechové 50 %,
Saracéni 47 %, Byzantinci 44 %, Mongolové, Mayové a Brňané 39 %. Rozptyl je částečně tím, jak počítač hraje: jízdní lučištníky
a couvání neumí využít.

**Počítač.** Nestaví hradby, necvičí ručničkáře, kanony, brněnského draka ani golema, mniši nejezdí přes
moře, spojenectví jen přijímá a sám nenabízí. Občas nenajde místo na hrad. Na Ostrovech umí nečinného hráče porazit za šest minut.

**Drobnosti.** Shromaždiště na vytěženém zdroji a odmítnutá stavba můžou prozradit, co je v mlze. „Vypustit ven“
pustí vždy všechny. Rybaření a zvířata jsou bez zvuku. Když pošleš na pole víc vesničanů, než se vejde, zbytek jen stojí.

## Co přidat

Pořadí podle toho, kolik to hráči dá za kolik práce.

| # | Co | Proč | Práce |
|---|---|---|---|
| 1 | **První zápas s průvodcem**: ovce, dům, dřevorubci, deset vesničanů, feudální věk, vojsko | Nový hráč teď neví, co dělat | střední |
| 2 | **Uložení hry proti počítači** a tlačítko Pokračovat | Obnovení stránky teď zápas zahodí, hra se aspoň zeptá | střední |
| 3 | **Počty vesničanů u surovin** v horní liště | Hned je vidět, kde chybí lidi | malá |
| 4 | **Zvonice v Town Center**: všichni se schovají, druhý klik je pošle zpátky do práce | Obrana proti nájezdu jedním klikem | malá |
| 5 | **Relikvie** a sbírání mnichy | Důvod bojovat o střed mapy, mniši dostanou smysl | střední |
| 6 | **Záznam zápasu a přehrání** | Simulace je na to připravená, stačí ukládat příkazy. Pomůže i hledat chyby | střední |
| 7 | **Další způsoby hry**: smrtící zápas, král, o pahorek | Jiný zápas za málo práce, pravidla jsou oddělená | střední |
| 8 | **Krátké hlášky v rozhovoru** (jako „11“ v AoE) | Zábava ve více lidech | malá |
| 9 | **Kampaň Brno proti Praze**, tři až pět misí | Tohle nikdo jiný nemá | velká |
| 10 | **Žebříček a profil** | Dává smysl až s více hráči | velká |

Doporučuju 1, 2 a 3, pak 9. První tři pomůžou každému, kdo hru otevře poprvé, a kampaň je to, čím se hra liší.
