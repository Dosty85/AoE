# Plán: aby se to hrálo jako Age of Empires II

> **Současný stav a další kroky jsou v [15-ROZBOR-A-NAVRHY.md](15-ROZBOR-A-NAVRHY.md).** Zjištění níž popisují hru před opravami.

Stav k 28. 12. 2026, commit `e89e5ef`. Priorita je **ovladatelnost a grafika**. Hratelnost je popsaná,
ale jde až potom.

## Hlavní zjištění

1. **Klik míří vedle.** Pravý klik a umístění budovy trefí dlaždici pod kurzorem jen asi ve 25 % případů.
   `worldToTile` zaokrouhluje dolů, ale dlaždice má střed na celém čísle. Oprava je malá a dopad největší z celého plánu.
2. **Chybí základní RTS ovládání**: klávesové zkratky, skupiny, dvojklik, nečinný vesničan, rally point,
   attack-move, fronta příkazů, potvrzení příkazu.
3. **Grafika má špatná měřítka a barvy.** Vesničan (193 px) je vyšší než dům (164 px), stromy a keře jsou
   tyrkysové, voják a vesničan vypadají skoro stejně.
4. **Hra nemá soupeře.** AI pošle na začátku dva vojáky, ve 27. sekundě je po nich a dál nic nedělá.
5. **Chybí pojistka.** `npm test` nemá jediný test a push do `main` rovnou nasazuje na živý server.

## Dokumenty

| Soubor | Co v něm je |
|---|---|
| [01-AUDIT.md](01-AUDIT.md) | Co hra dnes umí, ověřené chyby a jak byly změřené |
| [02-AOE2-REFERENCE.md](02-AOE2-REFERENCE.md) | Jak funguje AoE2: ovládání, obraz, ekonomika, boj |
| [03-OVLADANI.md](03-OVLADANI.md) | Úkoly pro ovládání `O-01` až `O-20` |
| [04-GRAFIKA.md](04-GRAFIKA.md) | Úkoly pro grafiku `G-01` až `G-17` |
| [05-HRATELNOST.md](05-HRATELNOST.md) | Úkoly pro mechaniky `H-01` až `H-16` |
| [06-TESTY.md](06-TESTY.md) | Jak nic nerozbít, úkoly `T-01` až `T-09` |
| [07-ROADMAP.md](07-ROADMAP.md) | Pořadí prací, závislosti, kdy je fáze hotová |
| [08-ZADANI.md](08-ZADANI.md) | Zadání další etapy: co zbývá, v jakém pořadí, kdy je hotovo |
| [09-NARODY-A-JEDNOTKY.md](09-NARODY-A-JEDNOTKY.md) | Rešerše: národy, jednotky, věky včetně imperiálního, data v JSON |
| [10-BUDOVY-MAPY-PRIRODA.md](10-BUDOVY-MAPY-PRIRODA.md) | Rešerše: budovy, typy map, příroda, místnost před hrou |
| [11-BRNANE.md](11-BRNANE.md) | Brňané: žertovný národ, ale vyvážený |
| [12-PRAZACI.md](12-PRAZACI.md) | Pražáci: soupeř Brňanů |
| [13-DIPLOMACIE-SKORE-PREHLED.md](13-DIPLOMACIE-SKORE-PREHLED.md) | Rešerše a zadání: diplomacie, skóre, přehled národů, nastavení, chat, soupeř, vyvážení |
| [14-VYVAZENI.md](14-VYVAZENI.md) | Vyvážení jednotek a národů: změny, příčiny, měření |
| [15-ROZBOR-A-NAVRHY.md](15-ROZBOR-A-NAVRHY.md) | Kde hra je, co projít, co rozhodnout a co přidat |

## Pravidla pro každou změnu

- Oprava chyby začíná testem, který kvůli ní padá.
- Jeden úkol = jedna větev a jedno PR. Do `main` se nepushuje přímo.
- Herní pravidla patří do `shared/src/sim`, rozhodování o vstupu do čistých funkcí bez PixiJS.
- Každý nový příkaz musí fungovat lokálně i přes server a server ho musí validovat.
- Žádné soubory vytažené z AoE2. Jen CC0 nebo vlastní.

## Co je potřeba rozhodnout

| # | Otázka | Návrh |
|---|---|---|
| R1 | Kamera na WASD, nebo zkratky jako v AoE2? Obojí naráz nejde, písmena se tlučou. | Kamera na šipkách a okrajích, písmena pro příkazy. WASD jako volba v nastavení. |
| R2 | Zůstat u 3D modelů renderovaných do spritů? | Ano, takhle vznikala i grafika AoE2 a pipeline už existuje. |
| R3 | Vlastní název hry? | Ano, dřív než se hra začne víc šířit (viz [02](02-AOE2-REFERENCE.md#pr%C3%A1va)). |
