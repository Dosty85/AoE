# Pořadí prací

> Původní plán. Aktuální pořadí je v [08-ZADANI.md](08-ZADANI.md).

Každá fáze končí hratelnou verzí a dá se nasadit samostatně.

| Fáze | Obsah | Hotovo, když |
|---|---|---|
| **0. Pojistka** | T-01 až T-05, validace příkazů z H-16 | rozbitá změna se nedostane na server |
| **1. Dá se ovládat** | O-01 až O-07, H-01, H-02, H-04, H-05 | klik vždy udělá, co ukazuje kurzor |
| **2. Dá se na to koukat** | G-01 až G-05 | jednotky, budovy a zdroje jdou poznat bez kliknutí |
| **3. Hraje se jako RTS** | O-08 až O-15, O-17, H-03, H-06, T-06 | otevření hry jde odehrát z klávesnice |
| **4. Vypadá jako AoE** | G-06 až G-11, T-07 | 8 směrů, barvy hráčů, vlastní siluety budov |
| **5. Má soupeře** | H-08 až H-10, zbytek H-16, O-18 | AI dokáže začátečníka porazit |
| **6. Hloubka** | O-16, O-19, O-20, G-12 až G-17, H-07, H-11 až H-15 | podle chuti, po jednom |

Fáze 1 a 2 na sobě skoro nezávisejí a můžou běžet vedle sebe. Jediný společný soubor je `view.ts`, proto
v něm napřed udělat rozdělení z [03](03-OVLADANI.md).

**Stav:** hotová je fáze 0 kromě T-05 a E2E v CI, celá fáze 1 (O-01 až O-07, H-01, H-02, H-04, H-05),
validace příkazů a správa hráčů na serveru (H-16). Z grafiky G-01 až G-12 (vlastní modely místo Blenderu, chybí jen nošení nákladu z G-11),
z G-13 staveniště a trosky, z G-15 ikony a dřevěný panel. Popis je v [GRAPHICS.md](../GRAPHICS.md).

## Závislosti

- O-07 potřebuje `orders.ts`, jinak se kurzor a příkaz časem rozejdou.
- G-07 až G-11 potřebují G-06, jinak naroste paměť. A také činnost a směr ve snapshotu.
- G-10 s novými půdorysy potřebuje podporu sudých velikostí v `state.ts`, `canPlace` i `setBuildingBlocked`.
- O-13 až O-16 a H-03 mění protokol. Klient a server nasadit zároveň, přidat číslo verze do zprávy `init`.
- H-12 se dělá na serveru. Mlha jen v klientu by nebyla ochrana.

## První tři PR

1. **Pojistka:** T-01, T-02 a T-04. Hra se nemění.
2. **Přesný klik:** O-01 s testem. Nejmenší změna s největším dopadem.
3. **Měřítka a barvy:** G-01 a G-02 se snímky před a po.

## Rizika

| Riziko | Co s tím |
|---|---|
| Rozbití živé hry | fáze 0 první, `main` jen přes PR |
| Přepis `view.ts` změní chování | přesouvat po modulech, každý krok s testy |
| Klient a server v různých verzích | číslo protokolu, po neshodě výzva k obnovení stránky |
| Grafika zpomalí hru | rozpočet 60 FPS a 200 jednotek, měření před a po |
| Chybějící modely nebo Blender | fáze 2 je nepotřebuje, pro fázi 4 je zajistit předem |
| Bobtnání rozsahu | nejdřív fáze 0 až 3, pak znovu rozhodnout |
