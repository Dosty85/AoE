# Diplomacie, skóre, přehled národů, nastavení, chat, soupeř a vyvážení

> **Změna 29. 12. 2026:** hra je až pro 8 hráčů a 4 týmy, součet skóre soupeřů je vidět i během hry a „Volnou diplomacii“ nahradilo
> vypnutí „Zamčených týmů“. Platí [volby startu](../superpowers/specs/2026-12-29-volby-startu-design.md).

Rešerše Age of Empires II (hlavně Definitive Edition) a z ní odvozené zadání pro naši hru. Stav k 28. 12. 2026.
Navazuje na [08](08-ZADANI.md), [09](09-NARODY-A-JEDNOTKY.md) a [10](10-BUDOVY-MAPY-PRIRODA.md), kapitola 7 (místnost).

**Jak číst:** ✅ stojí ve zdroji na konci. 🟡 tvrdí to hráči, jediný slabší zdroj nebo jen výpis vyhledávače.
⚠️ nepotvrzené, většinou ze znalosti hry. **Návrh** = naše rozhodnutí, ne údaj z AoE2. **Změřeno** = vyšlo v naší simulaci.

Hra je pro 2 až 4 hráče, zápas trvá 15 až 25 minut. Co závisí na mlze války, je označené **[mlha]**.

## Rozhodnutí v kostce (návrh)

1. Vztah je **vždy vzájemný**: válka, nebo spojenectví. Jednostranné postoje ani neutralitu nezavádíme.
2. Spojenectví vznikne souhlasem obou, zrušit ho může jeden. Válka pak začne **za 45 sekund** a všichni o tom vědí.
3. Výchozí jsou zamčené týmy. Volná diplomacie je volba v místnosti, hlavně pro 3 a 4 hráče.
4. Skóre má tři složky: **boj, ekonomika, aktivita**. Aktivita se počítá z výsledků, nikdy z kliknutí.
5. Během hry vidí hráč skóre své a spojenců. Skóre soupeřů až na konci a server ho do té doby neposílá.
6. Přehled národa: sloupce jsou budovy, řádky věky, vlevo bonusy. Vejde se na 1280 × 720 bez posouvání.
7. Počítač na žádné obtížnosti nepodvádí. Liší se tempem, počtem lidí a kvalitou rozhodnutí.

## 1. Diplomacie a režimy

### Jak to má originál

| Věc | AoE2 | |
|---|---|---|
| Postoje | spojenec, neutrální, nepřítel. Mění se za hry v okně diplomacie, pokud nejsou zamčené týmy. | 🟡 |
| Jednostrannost | každý nastavuje jen svůj postoj. Můj spojenec mě může mít za nepřítele. | 🟡 |
| Nepřítel | jednotky napadají vše, co uvidí. Zvěd a mnich sami neútočí. | 🟡 |
| Neutrální | zdroje si odporují: podle návodu ho jednotky bez rozkazu nechají být, podle hráčů napadají jeho vojáky, ale ne vesničany a obchod | 🟡 |
| Spojenec | jednotky ho brání, brány se mu otevírají | 🟡 |
| Společný výhled | dřív až po technologii na tržišti, v DE volba „sdílený průzkum“ v místnosti | 🟡 |
| Zamčené týmy | po startu nejde postoj změnit | 🟡 |
| Tým „–“ v místnosti | nepřítel všech | 🟡 |
| Příměří | úvodní doba, kdy na sebe nejde útočit | 🟡 |
| Společné vítězství | zápas skončí, když zbývá jeden hráč, nebo jsou všichni zbylí spojenci a mají to zapnuté | 🟡 |
| Bez společného vítězství | se spojenci se zápas po poražení nepřítele neukončí, zmatení hráči to hlásí jako chybu | 🟡 |
| Posílání surovin | potřebuje tržiště. Po 100, se Shiftem po 500. Poplatek 30 %, po dvou technologiích 20 % a 0 %. | 🟡 |
| Poplatek platí | odesílatel navíc: 100 poslaných stojí 130 | ✅ |
| Dar počítači | dost velký dar může změnit jeho postoj, nejde se na to spolehnout | 🟡 |
| Žebříček | diplomacii nemá, jen vlastní místnosti | 🟡 |

⚠️ Co přesně udělají jednotky uprostřed boje, když se postoj změní na spojence, a jestli je u změny odpočet, jsem nedohledal.
Podle všeho je změna okamžitá.

**Co si z toho bereme:** vzájemnost místo jednostrannosti (jednostranný postoj mate i zkušené a v zápase o 3 lidech nic
nepřidá), viditelný stav všech dvojic a konec zápasu, který nikoho nenechá stát na prázdné mapě.

### Režimy v místnosti (návrh)

| Režim | Týmy | Diplomacie | Pro kolik |
|---|---|---|---|
| **Každý sám** (výchozí pro 2 a 3) | žádné | zamčená | 2 až 4 |
| **2 na 2** (výchozí pro 4) | 1 a 2, předvyplněné po dvou | zamčená | 4 |
| **Lidé proti počítačům** | lidé tým 1, počítače tým 2, při změně místa se přepočítá | zamčená | 2 až 4 |
| **Vlastní týmy** | každé místo volí „–“, 1, 2 | zamčená | 3 a 4 |
| **Volná diplomacie** | týmy platí jako začátek | mění se ve hře | 3 a 4 |

- Režim vybírá zakladatel. Změna režimu nebo týmu zruší všem „připraven“, stejně jako změna mapy.
- **Start nejde**, když by neměl kdo s kým bojovat: „Všichni jsou ve stejném týmu. Někdo musí být soupeř.“
- Počet v týmech být stejný nemusí. Při 1 na 3 ukázat jen upozornění, ne zákaz.
- Spojenci začínají vedle sebe: tým obsadí sousední základny po obvodu mapy. Vzdálenost k nejbližšímu soupeři má být
  pro oba spojence podobná (rozdíl do 20 %).
- Ve volné diplomacii je druhá volba **Vítězství: společné / jen jeden**. Výchozí je společné.
- Pro dva hráče volnou diplomacii nenabízet, dohoda by jen ukončila zápas. Na to je nabídka smíru (níže).

### Co znamenají vztahy (návrh)

| | Válka | Výpověď (45 s) | Spojenectví |
|---|---|---|---|
| Vojáci sami útočí | ano | ne | ne |
| Rozkaz k útoku | ano | ne | ne, napřed zrušit spojenectví |
| Pomoc napadenému poblíž | jen vlastním | jen vlastním | vlastním i spojenci (`HELP_RANGE`) |
| Věže, hrady, Town Center střílí | ano | ne | ne |
| Brány | zavřené | průchozí, ať se dá odejít | průchozí |
| Společný výhled **[mlha]** | ne | končí hned na začátku | ano |
| Plošný zásah (mangonel) | ano | zraní | zraní, stejně jako vlastní |
| Opravy a stavba spojenci | ne | ne | oprava ano, stavba ne |
| Schování v cizí budově | ne | kdo je uvnitř, při začátku války vyjde ven | první verze ne |
| Posílání surovin | ne | ne | ano, s tržištěm |

**Proč 45 sekund:** voják jde 2,25 dlaždice za sekundu, za 45 s ujde 101 dlaždic. Stihne tedy odejít z cizí základny i na
největší mapě a napadený stihne stáhnout vesničany. Zrada zůstane možná, jen není zadarmo. Kratší doba (15 s) nestačí
ani na malou mapu 48 oklikou, delší (90 s) by v zápase na 20 minut zdržovala.

### Průběh ve hře (návrh)

```text
válka ── nabídka ── přijetí ──────────► spojenectví (hned)
  ▲        │ 30 s bez odpovědi, nebo odmítnutí: nic se nemění
  │
  └── 45 s výpověď ◄── zrušení kterýmkoli z obou
```

- **Nabídka** platí 30 s. Odmítnutou jde stejnému hráči poslat znovu za 60 s. Když si dva nabídnou navzájem, platí to jako přijetí.
- **Výpověď** nejde vzít zpět, jde ale během ní uzavřít nové spojenectví dohodou obou.
- Po začátku války je mezi těmi dvěma **120 s bez nového spojenectví**, aby nešlo přepínáním zastavovat bitvy.
- Vztah je po dvojicích a není přenosný: A je s B, B s C, přesto A bojuje s C. B pak oběma nepomáhá jednoho proti druhému.
  Jeho vojáci do boje A s C sami nezasáhnou.
- Okno **Diplomacie** (tlačítko u minimapy, klávesa F4): řádek na hráče s barvou, jménem, národem, vztahem ke mně a tlačítkem.
  Pod ním mřížka, kdo je s kým. Vztahy jsou veřejné, nabídky vidí jen ti dva.
- Zrušení spojenectví se potvrzuje: „Za 45 sekund budete ve válce. Zrušit spojenectví?“ Zavření okna = nic.
- V zamčené hře okno zůstane, jen bez tlačítek a s větou „Týmy jsou pro tenhle zápas dané.“

**Hlášky**

| Událost | Kdo ji vidí | Text |
|---|---|---|
| Nabídka | příjemce, se zvukem a tlačítky | Eva ti nabízí spojenectví. Přijmout / Odmítnout |
| Přijetí | všichni | Eva a Petr jsou spojenci. |
| Odmítnutí, vypršení | odesílatel | Petr spojenectví nechce. / Petr neodpověděl. |
| Výpověď | všichni, dvojice s odpočtem a zvukem | Eva ruší spojenectví s Petrem. Válka za 45 s. |
| Posledních 10 s | dvojice | Válka s Petrem za 10 s. |
| Začátek války | všichni | Eva a Petr jsou ve válce. |

### Vítězství (návrh)

Hráč vypadne podle dosavadního pravidla (ztráta posledního Town Center, vzdání). Pak platí v tomto pořadí:

1. Nezbývá **nikdo** (všichni vypadli ve stejném kroku): remíza.
2. Zbývá **jeden**: vyhrál. Vyhrává i jeho zamčený tým včetně těch, kdo už vypadli.
3. Zbývá víc hráčů a **každá dvojice** z nich je ve spojenectví:
   - společné vítězství zapnuté: vyhráli všichni zbylí. Ve volné diplomacii padlý spojenec nevyhrává, vítězství patří živým.
   - jen jeden vítěz: všechna spojenectví dostanou výpověď a po 45 s se hraje dál.
4. Jinak se hraje dál. Dvojice ve výpovědi se počítá jako válka, takže výpověď nikdy nespustí společné vítězství.

Nestačí, že každý má nějakého spojence. Při A–B, B–C a válce A–C se hraje dál.

**Smír.** Když by přijetím nabídky zůstali všichni živí spojenci, nejde o výhru, ale o konec dohodou. Nabídka to řekne:
„Přijetím zápas skončí smírem.“ Výsledek je smír a nikdo nemá vítězství. Společně se vyhrává **jen poražením** někoho,
ne podpisem. Při volbě „jen jeden vítěz“ se taková nabídka nepovolí. Smír jde nabídnout i v zamčených týmech, souhlasit pak musí všichni živí lidé;
počítač přijme, jen když je slabší.

### Krajní případy (návrh)

| Případ | Co se stane |
|---|---|
| Spojenectví uprostřed bitvy | cíle obou se hned vymažou, útok za pochodu pokračuje bez nich, obléhající budovu přestanou |
| Letící šíp při uzavření | dopadne bez zranění, vztah se kontroluje při dopadu |
| Letící kámen (plocha) | zraní, jako vlastní |
| Vojáci v cizích hradbách při začátku války | zůstanou uvnitř jako nepřátelé, brány se jim zavřou |
| Spojenec mi stojí ve staveništi | stavba nejde umístit, stejně jako na vlastní jednotku |
| Spojenec se odpojí | 60 s drží místo (viz 10), jednotky se jen brání, pak ho převezme počítač nebo se vzdá podle volby místnosti |
| Spojenec se vzdá | jednotky zmizí, suroviny propadnou. Zbylým žádná výpověď neběží. |
| Hráč vypadne během výpovědi | výpověď zaniká a hned se vyhodnotí vítězství |
| Nabídka vypadlému hráči | nejde |
| Dvě nabídky zároveň | vyřídí se v pořadí příkazů, druhá se ověří znovu proti novému stavu |
| Nabídka i zrušení ve stejném kroku | platí pořadí na serveru |
| Zrušení a sloučení posledních dvou | bod 4: hraje se dál |
| Padlý v zamčeném týmu | dívá se dál, vyhrává s týmem |
| Spojenecká těžba | suroviny na mapě nepatří nikomu, spojenec může těžit i u mě |
| Přímý rozkaz k útoku na spojence | server ho zahodí, klient ukáže kurzor zákazu |

### Posílání surovin (návrh)

Až s tržištěm (na větvi s věky už stojí, umí zatím směnu za zlato): po 100, Shift 500, **poplatek 30 %** navíc, jen živému
spojenci. Technologie na snížení nezavádět. Do skóre se dar odesílateli nezapočítá znovu, příjemci vůbec.

### Kontrakt pro kód (návrh)

```ts
// MatchSettings, vše nepovinné, bez nich platí každý sám
teams?: (number | null)[]            // index hráče -> tým
diplomacy?: 'locked' | 'free'
victory?: 'shared' | 'single'
// Command
{ type: 'diplomacy'; player: number; to: number; act: 'offer' | 'accept' | 'decline' | 'cancel' }
// GameState: vztah dvojice a < b
interface Pact { a: number; b: number; state: 'war' | 'ending' | 'ally'; until: number }  // until = krok
```

Jediná otázka pro zbytek simulace je `hostile(state, a, b)`. Nahradí `o.owner === e.owner` v hledání cílů, věžích, dopadu
střel, brány a `authorize`. Příroda (`owner < 0`) zůstává mimo. `player` server přepíše odesílatelem jako u `resign`.

## 2. Skóre

### Jak to má originál

| Složka | Vzorec | |
|---|---|---|
| Vojenské | 20 % ceny zničených a přetažených cizích jednotek a budov | 🟡 |
| Ekonomické | 10 % surovin na skladě a poslaných, plus 20 % ceny stojících jednotek a budov bez hradů a divů | 🟡 |
| Technologické | 20 % ceny vyzkoumaných technologií, plus 10 bodů za 1 % prozkoumané mapy | 🟡 |
| Společenské | 20 % ceny postavených hradů a divů | 🟡 |

Shodují se na něm tři hráčské zdroje, které ale nejspíš čerpají ze stejné wiki. Oficiální web potvrzuje jen vstupy
(suroviny, poražené jednotky a budovy, výzkum, průzkum) ✅. Jeden autor kódu uvádí, že průzkum v součtu není 🟡.
Tým má průměr svých hráčů 🟡. Technologie zdarma od národa se nepočítají 🟡.

**Zajímavá vada:** ekonomická složka klesá, když hráč utrácí nebo ztrácí. Na začátku zápasu rozdíl dělá hlavně průzkum.

**Kde je vidět.** Za hry se skóre rozbalí tlačítkem u minimapy ✅, hráč tam vidí i soupeře ⚠️. Po zápase záložky podle složek a časová osa ⚠️, na ose
hráči vidí jen počty vesničanů a vojáků 🟡. Hráčům chybí rozpad zabitých podle druhu, nečinný čas Town Center,
suroviny v čase a poměr ztrát 🟡. Během živého zápasu ji hra nepustí ✅.

### Náš vzorec (návrh)

Všechny složky jen rostou, kromě odečtu za vlastní zbořené budovy. Cena = prostý součet surovin.

| Složka | Vzorec | Poznámka |
|---|---|---|
| **Boj** | 0,2 × cena zničených nepřátelských jednotek a budov | počítá se poslední zásah. Staveniště podle hotové části. |
| **Ekonomika** | 0,1 × suroviny donesené do skladu | bez směny na tržišti, darů, startu a vrácených peněz |
| **Aktivita** | průzkum + rozvoj + stavby + práce | viz níže |

| Část aktivity | Vzorec | Proč to nejde naklikat |
|---|---|---|
| Průzkum | 10 × procento mapy, které viděly vlastní jednotky a budovy | každá dlaždice jen jednou, nejvýš 1000 |
| Rozvoj | 0,2 × cena **dokončených** technologií a věků | stojí suroviny, zrušený výzkum nic |
| Stavby | 0,1 × cena **dokončených** budov, minus vlastní zbořené | zboření a nové postavení nevydělá |
| Práce lidí | 1 bod za minutu, kdy vesničan opravdu pracuje | roste jen se skutečným výsledkem |

- **Pracuje** = v tomhle kroku vytěžil, přidal zdraví stavbě nebo opravě, nebo nese náklad či jde k zadané práci (cesta nejvýš 15 s).
  Obyčejný přesun, stání a bloudění se nepočítají. Přeposílání sem a tam tedy body nepřidá.
- Zabití vlastní, spojenecké a přírodní jednotky je za 0. Přetažení mnichem = jako zničení.
- Zničení ve výpovědi nebo spojenectví se nezapočítá, i když jde o plošný zásah.
- Výsledek se zaokrouhlí až v součtu. Počítá ho simulace na serveru, klient jen zobrazuje.
- **Tým** = průměr hráčů, ať je 1 na 3 porovnatelné. V souhrnu ukázat i jednotlivce.
- Skóre **neurčuje vítěze**. Výjimka je volitelný režim „Čas a skóre“ z [09](09-NARODY-A-JEDNOTKY.md). Tam pak platí
  tenhle vzorec, ne starší váhy `victory.timedScore`, ty nahradit.
- Procento průzkumu potřebuje na hráče mapu viděných dlaždic. Jde zavést i bez mlhy, stejná data pak mlha použije.

### Příklady

| Hráč, 20 minut | Zničil | Donesl | Mapa | Výzkum a věky | Stavby | Práce | Boj | Ekonomika | Aktivita | **Celkem** |
|---|---|---|---|---|---|---|---|---|---|---|
| Útočník | 9 000 | 14 000 | 55 % | 1 200 | 3 000 | 260 min | 1 800 | 1 400 | 550 + 240 + 300 + 260 = 1 350 | **4 550** |
| Stavitel | 3 000 | 24 000 | 35 % | 5 000 | 6 500 | 480 min | 600 | 2 400 | 350 + 1 000 + 650 + 480 = 2 480 | **5 480** |
| Bez boje | 0 | 14 000 | 20 % | 500 | 3 000 | 260 min | 0 | 1 400 | 200 + 100 + 300 + 260 = 860 | **2 260** |
| Nečinný | 0 | 300 | 6 % | 0 | 0 | 4 min | 0 | 30 | 60 + 0 + 0 + 4 = 64 | **94** |

Kontrola po jedné události: zabitý rytíř (60 j + 75 z) = **27 bodů**. Zničené Town Center (275 d + 100 k) = **75**.
Přechod do feudálního věku (500 j) = **100**. Sto donesených surovin = **10**. Dům za 30 d postavený a svůj zbořený = **0**.

⚠️ Poměr složek je odhad. Doladit po 100 zápasech počítačů: medián žádné ze tří složek nemá být pod 15 % ani nad 60 % součtu.

### Co je vidět kdy (návrh)

| | Během hry | Po vypadnutí | Na konci |
|---|---|---|---|
| Moje skóre a rozpad | ano | ano | ano |
| Skóre spojenců | součet a rozpad | ano | ano |
| Skóre soupeřů | **ne**, server ho neposílá | ne | ano |
| O soupeři | jméno, barva, národ, vztah, jestli ještě hraje | totéž | všechno |

Skok ve skóre by prozradil nový věk, armádu i průzkum. Kdo vypadl, by to mohl napsat kamarádovi do chatu, proto ani jemu.
Věk soupeře se oznamuje jen spojencům; jestli ho vyhlásit všem (ve hře už zpráva `age` je), je věc vkusu. V režimu „Čas a skóre“
se posílají součty všech bez rozpadu, protože o ně se hraje. Místnost na to upozorní.

**Obrazovka po zápase**, čtyři záložky:

| Záložka | Sloupce |
|---|---|
| Přehled | výsledek, boj, ekonomika, aktivita, celkem, délka zápasu |
| Boj | zabito, ztraceno, zbořeno, přišel o budovy, poměr zničené a ztracené ceny, největší armáda, zabití vesničané |
| Ekonomika | doneseno j/d/z/k, nejvíc vesničanů, nečinné minuty lidí, nečinné minuty Town Center, posláno a přijato |
| Rozvoj | časy věků, počet technologií, postavené budovy, prozkoumáno % |

Nad tabulkou **časová osa**: vzorek po 10 s (25 minut = 150 bodů na hráče). Přepínač vojáci, vesničané, donesené suroviny, skóre.
Značky pro věky, první boj, vyhlášení války a vypadnutí. Tečky a názvy, ne jen barvy. Osa odejde klientům až se zprávou o konci.

## 3. Přehled národa a strom technologií

### Jak to má originál

- Barvy podle druhu: modré jednotky, zelené technologie, oranžové budovy. Co národ nemá, je přeškrtnuté křížem ✅.
- Každý národ má bonusy, unikátní jednotku, technologie a týmový bonus ✅. Vlevo je panel s bonusy a unikátními jednotkami, jde sbalit 🟡.
- Věky jsou řádky, budovy sloupce a strom se posouvá do stran ⚠️ (posun do stran potvrzují hráči 🟡).
- Při přepnutí národa strom odskočí na levý okraj, takže se dva národy špatně srovnávají 🟡. Hráčům chybí strom přímo při výběru národa 🟡.

### Co potřebuje nováček (návrh)

V tomto pořadí: jak se za národ hraje (jedna věta), tři až pět bonusů čísly, čím je zvláštní (unikátní jednotka a co poráží),
co **nemá**, a teprve pak celý strom. Otevře se z místnosti, z hlavní nabídky, i za hry (F2, zápas běží dál).

### Rozvržení pro 1280 × 720 (návrh)

```text
┌ hlavička 56: ‹ Národ ▾ ›   [Vojsko] [Ekonomika a věda] [Srovnat]            Zavřít ┐
│ panel 280            │ Kasárna  Střelnice  Stáje  Dílna  Klášter  Hrad  Přístav │
│ věta, bonusy         ├ Temný      řada 156                                       │
│ unikátní jednotka    ├ Feudální   řada 156                                       │
│ unikátní technologie ├ Hradní     řada 156                                       │
│ co nemá              ├ Imperiální řada 156                                       │
└ patička 40: legenda, vybraná položka jednou větou ─────────────────────────────────┘
```

- Šířka: 1280 − 32 okraje − 280 panel − 16 mezera = **952**. Dlaždice 56, mezera v buňce 8. Sloupce:
  kasárna, střelnice, stáje, hrad, přístav po 124 (dvě dlaždice vedle sebe), dílna 188 (tři), klášter 64 (jedna) = 872 a šest mezer 12 = **944**.
- Výška: 720 − 56 − 40 = 624, čtyři řady po **156**. Do buňky se vejdou dvě řady dlaždic s popiskem 11 px.
- Druhá záložka má stejný tvar: Town Center, mlýn, sklad dřeva, důl, kovárna, univerzita, tržiště a obrana.
- Vylepšení linie spojuje čára (lučištník → kušník → arbalestník). Samostatná jednotka čáru nemá.
- Od 1600 px roste dlaždice na 64 a panel na 340. Pod 1280 se posouvá jen strom, panel stojí.
- **Chybějící položka** zůstává na svém místě šedá, přeškrtnutá, s popiskem „nemá“. Tím se národy dají srovnat pohledem.
  Pozor na jiné pravidlo v panelu příkazů: tam se položka, kterou národ nemá, neukáže vůbec.
- Stav nesmí nést jen barva: jednotka čtverec, technologie kruh, budova osmiúhelník, unikátní má zlatý rám a hvězdu.
- Najetí nebo výběr klávesnicí ukáže cenu, HP, útok, brnění, dosah, dobu výcviku **včetně bonusů národa**, „silná proti“ a „slabá proti“.
  Hodnota změněná národem je zvýrazněná a má v závorce základ.
- **Srovnat** dá vedle sebe dva národy a vypíše jen rozdíly. Posun a otevřená záložka se při změně národa nemění.
- Všechno se skládá z herních tabulek (`UNITS`, `BUILDINGS`, technologie, `CIV_DEFS`). Ručně se píše jen věta o stylu hry.
- V místnosti stačí u národa malá karta (věta, tři bonusy, unikátní jednotka) a tlačítko „Celý přehled“. Za hry se zvýrazní, co už hráč má.

## 4. Nastavení

| Skupina | Co má originál | Pro nás (návrh) |
|---|---|---|
| Posun mapy | rychlost a setrvačnost, platí pro myš i klávesy ✅, posun tažením a u okraje 🟡 | **teď:** rychlost 0,4 až 2,5×, posun u okraje zap/vyp, okraj 2 px. Setrvačnost ne. |
| Zvuk | hlasitosti, zvlášť pokřiky 🟡, hrát nebo ztlumit na pozadí ✅ | **teď:** celková, zvuky, okolí, hudba, „ztlumit, když hra není vidět“ (výchozí zapnuto) |
| Upozornění | dva poplachy: vojáci a vesničané s budovami. Jeden na bitvu, okruh 10 dlaždic, 10 s klidu 🟡. Hráči chtějí jít vypnout 🟡. | **teď:** hlasitost upozornění zvlášť. Zachovat pravidlo jednoho poplachu na bitvu. |
| Klávesy | celé přenastavitelné ⚠️ | **teď:** WASD zap/vyp a přehled kláves. Přenastavení později. |
| Obraz | měřítko HUD do 125 %, barvoslepost, barvy „přítel a nepřítel“, mřížka při stavbě, poloha nápovědy ✅ | **teď:** měřítko HUD 100/115/125 %, barvy podle vztahu. Barvoslepost řešit výchozí paletou a tvary. |
| Hra | rychlost pomalá až rychlá ✅ | jen v místnosti, ne v nastavení hráče |
| Chat | vypnutí pokřiků ✅ | skrýt chat, vypnout pokřiky, velikost písma s HUD |
| Předčítání | nabídky, chat, jednotky ✅ | nabídky a chat popsat pro čtečku, vlastní předčítání ne |

- Otevře se z hlavní nabídky, z místnosti i za hry (F10). **V multiplayeru zápas běží dál**, okno to napíše. Proti počítači se zastaví.
- Změna platí hned bez tlačítka Uložit. U každé skupiny „Vrátit výchozí“. Uloží se v prohlížeči, na server se neposílá.
- Barvy podle vztahu: já modrá, spojenec žlutá, nepřítel červená; při více nepřátelích odstíny a jméno. Po změně diplomacie se přebarví hned.

## 5. Chat

**Originál:** v týmové hře jde zpráva ve výchozím stavu jen týmu 🟡. Enter je tým, Shift+Enter všichni, Tab v poli přepíná 🟡 (z popisu pro Xbox).
Starší verze používala znak na začátku zprávy a filtr slov jím omylem posílal spojenecké zprávy nepřátelům 🟡. Číslo 1 až 105 přehraje pokřik,
čísla od 42 jsou hlavně povely pro spojenecký počítač 🟡. Ve starší verzi klient rozhodoval, kdo zprávu uvidí, a zprávy šlo podvrhnout ✅.

**Návrh**

| Věc | Pravidlo |
|---|---|
| Kanály | **Všichni**, **Spojenci**, **Soupeři**. Vybraný je vidět u pole slovem i barvou. |
| Výchozí | Spojenci, když nějakého živého mám. Jinak Všichni. |
| Klávesy | Enter = výchozí kanál, Shift+Enter = Všichni, Tab v poli přepíná, Esc zavře a nechá rozepsané |
| Volba kanálu | jen přepínačem, **nikdy znakem v textu** |
| Kdo zprávu dostane | rozhodne server podle vztahů v okamžiku přijetí. Ztratím-li během psaní posledního spojence, zpráva se neodešle a pole to řekne. |
| Výpověď | dvojice už k sobě v kanálu Spojenci nemluví |
| Vypadlý hráč | čte vše, co dostával. Píše jen Všem, spojencům ne, kdyby viděl víc než oni. |
| Délka a tempo | 200 znaků, jako dnes. Vždy prostý text. |
| Ztlumení | v okně hráčů, platí pro zprávy, pokřiky i nabídky smíru od toho hráče. Druhý se to nedozví. Nabídka spojenectví zůstane v okně diplomacie bez zvuku. |
| Hlášky hry | jiná barva, bez jména, nejdou ztlumit: příchod, odpojení, vypadnutí, diplomacie, vzdání |
| Historie | po návratu do hry jen to, co hráč směl vidět |

**Pokřiky**, jen naše texty a naše zvuky. Vyberou se z nabídky vedle pole, nejvýš jeden za 3 s:

| | Text | Co udělá spojenecký počítač |
|---|---|---|
| 1 | Pomoz mi s obranou! | pošle volné vojáky k mé základně |
| 2 | Teď útočíme! | vyrazí na stejného soupeře, má-li aspoň polovinu vlny |
| 3 | Počkej ještě. | odloží útok o 60 s |
| 4 | Máš něco nazbyt? | pošle, co má nad vlastní plán, nejvýš jednou za 2 min |
| 5 | Co chystáš? | napíše věk, cíl a kdy vyrazí |
| 6 až 9 | Díky! / Jejda. / Pěkná bitva. / Dáme odvetu? | nic |

## 6. Počítačový soupeř

### Jak to má originál

- DE má **šest** stupňů od nejlehčího po extrémní 🟡. Starší verze na nejvyšším stupni přidávala suroviny, u DE to vývojáři ani většina
  hráčů nepotvrzují. Jeden hráč tvrdí opak pro nejtěžší stupeň 🟡. Autor starší verze AI psal, že nepodvádí na žádném stupni 🟡.
- Hlavní rozdíl je **velikost ekonomiky**: střední končí kolem 40 vesničanů, těžký kolem 80 🟡. Hráči popisují skok mezi nimi jako příliš velký 🟡.
- Přibližná síla podle hráčů 🟡: střední 600 až 650 Elo, těžký 850, extrémní 1000 až 1100.
- Vyšší stupně se stahují z dostřelu opevnění ✅, extrémní se vyhýbá nevýhodnému boji ✅. Na nižších stupních je
  vojska záměrně méně 🟡.
- Na lehkém si začátečníci stěžují na **brzký nátlak kopiníky** a že nemají čas se rozkoukat 🟡.
- Spojenecký počítač je častá stížnost: nepomáhá, stojí v základně, nereaguje na volání 🟡.

**Časy v AoE2, v herním čase:** feudální věk dobrý hráč 9:40 (21 lidí), pomalý 11:00 🟡. Hradní 16 až 18 min rychle, 18 až 20 běžně,
20 až 22 pomalu 🟡 (jiní hráči uvádějí 14 až 15). Útok lučištníků přichází krátce po feudálním věku ⚠️.

**Co hráči chválí** 🟡: skutečný plán na začátku, útok jednou masou místo po kapkách, různé povahy, dá se proti němu učit.
**Co kazí:** podvádění, dokonalé uhýbání, zástup jednotek bez konce, zaseknutí o zeď nebo bránu, vzdání, když má spojenec navrch.

### Obtížnosti (návrh)

Pravidla a ceny jsou pro všechny stejné. Soupeř dostává jen to, co vidí jeho jednotky **[mlha]**. Do té doby cizí stav používat jen
pro to, co by jeho jednotky viděly.

| | Lehký | Střední | Těžký |
|---|---|---|---|
| Rozhoduje se | po 2,5 s | po 1,5 s | po 1 s |
| Vesničanů nejvýš | 14 | 26 | 42 |
| Prostoje výroby | ano, fronta 1 | malé | skoro žádné |
| Feudální / hradní / imperiální věk ⚠️ | 5:00 / 10:30 / ne | 4:00 / 8:00 / 14:00 | 3:15 / 6:30 / 11:30 |
| První útok | po 8. minutě, 6 vojáků | po 5. minutě, 10 | po 4. minutě, 14 |
| Mezi vlnami | aspoň 2 min | 75 s | 30 s |
| Skladba vojska | jeden druh, mění po prohrané vlně | dva druhy, protijednotka do 60 s | dva až tři, protijednotka do 20 s, vylepšuje |
| Ústup | ne | když zbývá pod 30 % vlny | když odhad nevychází, i z dostřelu věží |
| Ovládání jednotek | nic | soustředí palbu | harcovníci couvají před pěchotou, uhýbá kamenům s prodlevou 0,5 s |
| Staví znovu, co ztratil | Town Center | i výrobu | vše a opevní se |

Čísla o lidech, útocích a rozhodování odpovídají rozpracovaným profilům na větvi se soupeřem, jen lehkému chceme delší klid mezi vlnami.
Časy věků jsou odhad pro naše tempo, neprošly hraním. Mezi středním a těžkým je skok z 26 na 42 lidí, v originálu si
na dvojnásobek stěžují. Když střední proti těžkému vyhraje méně než 5 % zápasů, přidat stupeň mezi ně.

### Rozhodování (návrh)

**Přechod do dalšího věku.** Vyrazí, když má vesničany podle tabulky (lehký 12, střední 16, těžký 20 pro věk II; 14 / 24 / 32 pro III), potřebné budovy,
cenu a není pod útokem u Town Center. Na cenu šetří: dokud ji nemá, cvičí jen vesničany a minimum obrany. Po 90 s čekání snižuje cíl počtu lidí o 2 za minutu,
aby nezůstal stát. Pod útokem věk nezačíná, ale rozdělaný neruší.

**Volba jednotek.**

1. Pamatuje si, co u nepřítele viděl za poslední 3 minuty, a kolik toho bylo.
2. Pro každou jednotku, kterou umí cvičit, spočítá `síla = √(HP × způsobené / utržené poškození za sekundu) / cena` proti té směsi. Vzorec na větvi se soupeřem už je.
3. Přičte, na co má suroviny: chybějící zlato snižuje známku.
4. Vybere nejlepší na 70 % výroby a druhou z jiné skupiny na 30 %, ať nejde porazit jedinou protijednotkou.
5. Změní názor, až když je nová volba o 20 % lepší, nejvýš jednou za 45 s.
6. Bez zpráv o nepříteli hraje podle národa a povahy. Těžký vyšle zvěda do 2. minuty.
7. Na budovy počítá zvlášť: od hradního věku aspoň dvě beranidla ve vlně, která jde na základnu.

⚠️ Vzorec nevidí dosah, couvání ani plošné poškození. Proti střelcům proto použít tabulku z kapitoly 7 jako opravu.

**Povahy** (jen pár násobků, tajné, ukážou se po zápase): **Útočník** první útok ×0,75, vesničanů ×0,85. **Stavitel** útok ×1,3, vesničanů ×1,15, věže.
**Vyvážený** beze změny. Lehký soupeř útočník být nesmí. Povaha se losuje ze semínka zápasu.

### Chování ve spojenectví (návrh)

- Napadeného spojence přijde bránit, když je útok u jeho budov: střední do 15 s, těžký do 8 s, posílá až polovinu volných vojáků, pokud sám pod útokem není.
- Útočí na **stejného soupeře** jako spojenec a při pokřiku 2 čeká s výpadem nejvýš 30 s.
- Netěží v okruhu 10 dlaždic od spojencova Town Center, dokud má jiné ložisko. Nestaví mu v průchodech.
- Nevzdá se, dokud má spojenec Town Center. Bez něj se počítač vzdá, až když nemá vojáky ani na nové Town Center.
- Píše málo: začátek útoku, volání o pomoc a odpověď na pokřik, nejvýš jedna zpráva za 20 s.

**Volná diplomacie.** Počítač rozhoduje jen z toho, co viděl, a z veřejných vztahů:

| Situace | Rozhodnutí |
|---|---|
| Prvních 180 s | odmítá, „Ještě tě neznám.“ |
| Nabídka a mají společného nepřítele, který je podle něj nejsilnější | přijme |
| Nabídka od hráče, kterého právě poráží | odmítne |
| Nabídka od toho, kdo s ním dřív spojenectví zrušil | odmítne do konce zápasu |
| Už má spojence | druhého přijme, jen když zbude aspoň jeden nepřítel |
| Smír | přijme, jen když jeho síla je pod polovinou soupeřovy |
| Sám nabízí | nejvýš jednou za 4 min, jen střední a těžký, jen proti jasně nejsilnějšímu |
| Zrada | lehký a střední nikdy. Těžký, jen když jinak nejde vyhrát („jen jeden vítěz“). |

Dva počítače se nesmějí spojit proti **jedinému člověku**. Rozhodnutí přijde za 2 až 5 s, ať je vidět, že si toho všiml.

## 7. Vyvážení jednotek

> Měřeno před vyvážením. Dnešní čísla a změny jsou ve [14](14-VYVAZENI.md).

### Jak jsme měřili

Simulace z větve s věky (commit 792eeab), rovina 48 × 48, dva oddíly 10 dlaždic od sebe jdou útokem za pochodu proti sobě. Žádná vylepšení, národy ani
ústup. Obě strany mají **stejnou cenu**, součet surovin bez vah. Každá dvojice 40 běhů s výměnou stran, jednou za 700 a jednou za 2 100 surovin.

- **Úderů** = kolik zásahů první jednotky složí druhou / kolik zásahů druhé složí první. U střelců bez vlivu přesnosti.
- **Zbylo** = zdraví vítěze v % původního oddílu (700 / 2 100 surovin). Poražený nemá nic, čísla jsou průměr ze 40 běhů.
- **Test** = nejmenší zbytek vítěze, který má test vyžadovat: naměřené minimum minus 20 bodů, dolů na pětky.

### Kdo koho porazí za stejnou cenu (změřeno)

| Vítěz | Poražený | Úderů | Výher ze 40 | Zbylo | Test aspoň |
|---|---|---|---|---|---|
| **Feudální** | | | | | |
| kopiník | průzkumník | 3 / 15 | 40 a 40 | 90 / 91 % | 70 % |
| zbrojnoš | kopiník | 8 / 15 | 40 a 40 | 63 / 69 % | 40 % |
| zbrojnoš | harcovník | 5 / 45 | 40 a 40 | 92 / 92 % | 70 % |
| zbrojnoš | průzkumník | 8 / 15 | 40 a 40 | 69 / 74 % | 45 % |
| zbrojnoš | lučištník | 5 / 15 | 40 a 40 | 75 / 73 % | 50 % |
| lučištník | kopiník | 7 / 10 | 40 a 40 | 40 / 56 % | 20 % |
| harcovník | lučištník | 6 / 30 | 40 a 40 | 86 / 85 % | 65 % |
| průzkumník | lučištník | 10 / 23 | 40 a 40 | 65 / 64 % | 40 % |
| průzkumník | harcovník | 10 / 45 | 40 a 40 | 83 / 83 % | 60 % |
| harcovník | kopiník | 9 / 10 | 13 a 39 | nerozhodné v malém, 22 % ve velkém | netestovat |
| **Hradní** | | | | | |
| pikenýr | rytíř | 5 / 6 | 40 a 40 | 83 / 80 % | 60 % |
| pikenýr | lehká jízda | 3 / 8 | 40 a 40 | 81 / 82 % | 60 % |
| pikenýr | velbloudí jezdec | 5 / 10 | 40 a 40 | 87 / 86 % | 65 % |
| velbloudí jezdec | rytíř | 8 / 10 | 40 a 40 | 53 / 48 % | 25 % |
| rytíř | kušník | 4 / 34 | 40 a 40 | 71 / 74 % | 50 % |
| rytíř | elitní harcovník | 4 / 100 | 40 a 40 | 91 / 92 % | 70 % |
| rytíř | lehká jízda | 6 / 20 | 40 a 40 | 38 / 54 % | 15 % |
| rytíř | mangonel | 5 / 3 | 40 a 40 | 100 / 80 % | 60 % |
| mečíř | pikenýr | 7 / 20 | 40 a 40 | 77 / 81 % | 55 % |
| mečíř | rytíř | 15 / 7 | 40 a 40 | 52 / 45 % | 25 % |
| mečíř | kušník | 4 / 15 | 40 a 40 | 78 / 74 % | 50 % |
| mečíř | jízdní lučištník | 6 / 12 | 40 a 40 | 87 / 84 % | netestovat, viz níže |
| kušník | pikenýr | 7 / 9 | 40 a 40 | 40 / 56 % | 20 % |
| elitní harcovník | kušník | 5 / 35 | 40 a 40 | 89 / 87 % | 65 % |
| elitní harcovník | jízdní lučištník | 6 / 18 | 40 a 40 | 92 / 90 % | 70 % |
| elitní harcovník | pikenýr | 8 / 9 | 39 a 40 | 22 / 30 % | jen výhru |
| velbloudí jezdec | kušník | 6 / 20 | 40 a 40 | 46 / 39 % | 15 % |
| lehká jízda | kušník | 5 / 20 | 40 a 40 | 77 / 74 % | 50 % |
| mangonel | kušník | 1 / 50 | 40 a 40 | 61 / 76 % | 40 % |
| škorpion | mečíř | 6 / 5 | 0 a 40 | prohraje v malém, 39 % ve velkém | jen za 2 100 |
| **Imperiální** | | | | | |
| halapartník | paladin | 5 / 5 | 40 a 40 | 80 / 76 % | 55 % |
| paladin | arbalestník | 3 / 54 | 40 a 40 | 84 / 86 % | 60 % |
| šampion | halapartník | 5 / 14 | 40 a 40 | 75 / 79 % | 55 % |
| šampion | arbalestník | 3 / 14 | 40 a 40 | 78 / 75 % | 55 % |
| šampion | ručničkář | 4 / 3 | 40 a 40 | 48 / 38 % | netestovat, viz níže |
| šampion | paladin | 14 / 6 | 40 a 40 | 46 / 41 % | 20 % |
| elitní harcovník | arbalestník | 6 / 18 | 40 a 40 | 72 / 70 % | 50 % |
| těžký velbloudí jezdec | paladin | 7 / 9 | 40 a 40 | 53 / 51 % | 30 % |
| husar | arbalestník | 6 / 19 | 40 a 40 | 71 / 68 % | 45 % |
| halapartník | elitní harcovník | 6 / 9 | 40 a 40 | 45 / 43 % | netestovat |

### Co z toho plyne

1. **Základní trojúhelník sedí:** jízda poráží střelce, kopiníci jízdu, meče kopiníky, harcovníci střelce. Dvojnásobná výhra je běžná, takže protijednotka má cenu.
2. **Pěchota s mečem je ve střetu bez ovládání nejsilnější.** Za stejnou cenu porazí i rytíře a střelce. Rytíř stojí 75 zlata, mečíř 20, takže v pozdní hře
   ještě víc. Vyvažuje to jen rychlost: rytíř si boj vybírá, střelec couvá. Proto **neladit ceny podle téhle tabulky samotné**.
3. **Střelci potřebují couvání.** Lučištník proti zbrojnoši prohrává všechno. Počítač s kušníky proto musí mít před nimi kopiníky, nebo couvat. Druhý test: střelec,
   který po výstřelu ustoupí, má porazit stejně drahého mečíře na volném poli. Teprve pak hodnotit jízdního lučištníka a ručničkáře.
4. **Harcovník proti kopiníkům** je v [09](09-NARODY-A-JEDNOTKY.md) uvedený jako dobrý. Změřeno to platí slabě v hradním věku a v imperiálním **prohrává**, protože
   elitní harcovník už další stupeň nemá. V nápovědě ho uvádět jen proti střelcům.
5. **Stroje rostou s počtem.** Škorpion v malém prohraje, ve velkém vyhraje. Testovat je jen ve velké bitvě a s ochranou.
6. Ručničkář proti šampionovi za stejnou cenu prohrává, i když má proti pěchotě bonus. Nejdřív změřit s ochranou, pak případně snížit cenu.

⚠️ Měření je jen naše simulace, ne AoE2. Skutečné zápasy ovlivní kovárna, národ, terén a ovládání. Hodnoty po každé změně `TEMPO` nebo tabulky jednotek přeměřit.

## Přijetí

Testy bez obrazovky, pokud není řečeno jinak.

**D: diplomacie**

1. Matice vztahů je po každém příkazu souměrná a nikdo není sám se sebou ve válce.
2. V zamčené hře příkaz `diplomacy` nic nezmění. Cizí `player` server přepíše odesílatelem.
3. Dva oddíly v boji: po přijetí nabídky do jednoho kroku nemá nikdo za cíl nového spojence a za 60 s si navzájem neublíží, kromě plošných zásahů.
4. Po zrušení na sebe nikdo z dvojice nezaútočí dřív než za 45,0 s. Potom vojáci v dohledu zaútočí sami do 1 s.
5. Nová nabídka mezi stejnou dvojicí po začátku války projde až za 120 s, opakovaná po odmítnutí za 60 s, nabídka vyprší za 30 s.
6. Vítězství: A–B spojenci a C vypadne = vyhráli A i B. A–B, B–C a válka A–C = hraje se dál. Podpis, po kterém nezbude nepřítel = smír bez vítěze.
   „Jen jeden vítěz“ = výpověď a boj pokračuje. Vypadnutí všech ve stejném kroku = remíza.
7. Dvojice ve výpovědi nikdy nespustí společné vítězství.
8. Místnost nespustí zápas, ve kterém jsou všichni ve stejném týmu, a důvod napíše.
9. Spojenec projde bránou, nepřítel ne. Věž na spojence nevystřelí.
10. Stejné semínko a příkazy dají stejný stav i se změnami diplomacie.

**S: skóre**

1. Čtyři řádky z tabulky příkladů dají přesně 4 550, 5 480, 2 260 a 94.
2. Zabitý rytíř přidá 27, vlastní, spojenecký i zbořený vlastní dům 0.
3. 1 000 příkazů k přesunu za minutu nečinnému vesničanovi nepřidá nic kromě průzkumu.
4. Postavit a zbořit dům desetkrát = 0 bodů za stavby. Nákup a prodej na tržišti = 0 bodů.
5. Zprávy serveru pro hráče před koncem neobsahují skóre, časovou osu ani složky žádného soupeře. Kontroluje se obsah zpráv, ne obrazovka.
6. Souhrn po zápase na 25 minut se čtyřmi hráči má do 50 kB.
7. Po 100 zápasech počítačů je medián každé složky mezi 15 a 60 % součtu.

**P: přehled národa**

1. Pro všechny národy z `CIVS`: množina položek ve stromu = všechny jednotky a technologie z tabulek a přeškrtnuté = přesně to, co národ nemá.
2. Čísla v detailu se rovnají hodnotám, které použije simulace pro hráče toho národa ve stejném věku.
3. Žádná položka se neztratí ani neopakuje. Nová jednotka v tabulce bez místa ve stromu shodí test.
4. Na 1280 × 720 nemá záložka Vojsko posuvník ani překryté popisky (snímek v prohlížeči). Totéž na 1920 × 1080.
5. Z místnosti je přehled nejvýš na dvě kliknutí a po zavření zůstane nastavení místnosti.
6. Jde projít jen klávesnicí a stav položky je poznat i v odstínech šedi.

**N: nastavení**

1. Každá volba přežije obnovení stránky. Poškozený nebo starý záznam dá výchozí hodnoty bez chyby.
2. Změna rychlosti posunu a hlasitosti se projeví do 100 ms bez zavření okna.
3. Otevřené nastavení v multiplayeru nezastaví kroky simulace, v místní hře ano.
4. Vypnutý posun u okraje mapou nehne ani po 5 s s kurzorem na kraji.

**C: chat**

1. Zprávu Spojencům dostanou jen autor a jeho živí spojenci. Ověřit na serveru se čtyřmi klienty.
2. Po začátku výpovědi už zpráva Spojencům k druhému z dvojice nepřijde.
3. Text začínající `#`, `*` nebo `/` se pošle beze změny do zvoleného kanálu.
4. Ztlumený hráč se nezobrazí, hlášky hry ano. Po návratu do hry historie neobsahuje cizí kanál.
5. HTML a neviditelné znaky se nevykonají ani nezobrazí. Nad limit serveru (dnes 5 najednou, pak 0,7 za sekundu) zprávy neprojdou.

**A: počítačový soupeř**

1. 100 zápasů: střední porazí lehkého aspoň v 90 %, těžký středního aspoň v 80 %. Nečinného porazí každý do 15 minut.
2. Lehký nezaútočí před 8:00, střední před 5:00, těžký před 4:00. Platí pro vyvážené, útočník smí o čtvrtinu dřív. Obrana vlastní základny se nepočítá.
3. Medián věků z 50 zápasů je do 25 % od tabulky. Každý střední a těžký, který přežije 12 minut, je aspoň v hradním věku.
4. Součet surovin sedí: start + donesené + směna + dary = utracené + zásoba. Pro všechny obtížnosti, přesně.
5. Nepřítel s 80 % jízdy na dohled: do 90 s je u středního a do 45 s u těžkého aspoň 40 % nově cvičených vojáků kopinická linie nebo velbloudi.
6. **[mlha]** Změna cizí základny, kterou počítač nevidí, nezmění jeho příkazy.
7. Spojenec napadený u Town Center: těžký počítač má do 30 s na místě aspoň třetinu volných vojáků (malá mapa).
8. Dva počítače proti jednomu člověku ve volné diplomacii spojenectví neuzavřou.
9. Žádný ze 100 zápasů 2 na 2 a každý sám pro čtyři se nezasekne přes 60 minut. Přemýšlení je do 2 ms na krok v průměru.

**V: vyvážení**

1. Každý řádek tabulky s hodnotou v posledním sloupci: 20 běhů, vítěz vyhraje aspoň 18 a zbude mu v průměru aspoň uvedené procento. V běžných testech stačí 700 surovin, celek pouštět při změně tabulek.
2. Tabulka úderů se spočítá z dat a porovná s uloženou. Nechtěná změna útoku, HP nebo brnění tak shodí test.
3. Jednotka, která za stejnou cenu porazí všechny ostatní ze svého věku, nesmí mít zároveň nadprůměrnou rychlost ani dosah.
4. „Silná proti“ v přehledu národů odpovídá téhle tabulce, ne ručnímu textu.

## Co zůstalo nejisté

- **Vzorec skóre AoE2** nemá oficiální potvrzení. U průzkumu si zdroje odporují. Na náš návrh to nemá vliv.
- **Neutrální postoj** a okamžitost změny vztahu v DE jsem jednoznačně neověřil. Neutralitu nepoužíváme.
- **Podvádění počítače** na nejvyšším stupni DE: převažuje, že ne, oficiální tabulka rozdílů neexistuje nebo jsem ji nenašel.
- **Obrazovky AoE2** (záložky statistik, řádky a sloupce stromu) jsem neviděl, popis je ze znalosti hry a z diskusí.
- **45 s, časy věků, váhy skóre a prahy počítače** jsou odhady. Rozhodne hraní.
- Poměry ve vyvážení neobsahují couvání, vylepšení ani národy.

## Zdroje

Přečtené stránky:

- [Oficiální návod: konec zápasu](https://ageofempires.com/learn-to-play/ending-a-match-aoe2), [národy a režimy](https://ageofempires.com/learn-to-play/civilizations-game-modes-aoe2)
- [Oficiální přehled přístupnosti a nastavení](https://www.ageofempires.com/age-ii-de-accessibility/)
- [Update 37650](https://www.ageofempires.com/news/aoe2de-update-37650/) (AI, zvuk na pozadí, časová osa), [update 50292](https://www.ageofempires.com/news/aoe2de-update-50292/) (škálování AI)
- openage: [skóre AoE1](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/scoring.md), [poplachy](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/attacking_alarm.md), [tržiště a dary](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/market.md), [poškození](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/damage.md), [místnost](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/networking/04-lobby.md), [chat](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/networking/05-chat_protocol.md)
- Skóre AoE2: [rozbor](https://note.com/fleuret/n/n1f7ea45518d2?hl=en), [diskuse na Steamu](https://steamcommunity.com/app/813780/discussions/0/4425436888442239605/)
- Diplomacie: [neutralita, fórum](https://forums.ageofempires.com/t/why-isnt-neutrality-a-diplomatic-option/253889), [neutrální nebo nepřítel, Steam](https://steamcommunity.com/app/221380/discussions/0/527273452871651052/), [posílání surovin](https://gameskeys.net/how-to-pay-tributes-in-age-of-empires-2-de/)
- Soupeř: [obtížnosti](https://forums.ageofempires.com/t/aoe-2-ai-difficulty/133062), [síla stupňů](https://forums.ageofempires.com/t/ai-difficulty/268844), [podvádí střední?](https://forums.ageofempires.com/t/how-can-i-beat-the-moderate-a-i-difficulty-when-it-cheats-so-much/278076), [lehký je moc těžký](https://forums.ageofempires.com/t/easy-ai-too-hard/171838), [rozbor změn AI](https://jbraoe.wixsite.com/home/post/make-the-ai-great-again), [jaký má soupeř být](https://forums.ageofempires.com/t/my-essay-on-how-an-age-of-empires-iv-ai-should-feel-to-play/46992) (AoE4)
- [Časy věků](https://forums.ageofempires.com/t/age-up-times/111097), [statistiky po zápase](https://forums.ageofempires.com/t/end-game-statistics-screen/286093), [seznam pokřiků](https://steamah.com/age-of-empires-ii-definitive-edition-all-taunt-lists/)

Jen úryvky z vyhledávače:

- AoE wiki: [diplomacie](https://ageofempires.fandom.com/wiki/Diplomacy), [skóre](https://ageofempires.fandom.com/wiki/Score), [kartografie](https://ageofempires.fandom.com/wiki/Cartography)
- [Podpora AoE: založení hry](https://support.ageofempires.com/hc/en-us/articles/360047306372), [podpora: pokřiky](https://support.ageofempires.com/hc/en-us/articles/10091280315924), [původní návod](http://ftp.ubi.com/emea/kol/manuels/UK/Age_Of_Empire_Collector/Age_Of_Empire2/Manual_AOE2%20.pdf)
- [Společné vítězství nefunguje](https://forums.ageofempires.com/t/allied-victory-not-working-for-me/202993), [spojenecký počítač](https://forums.ageofempires.com/t/ally-ai-is-so-bad/217479), [nový strom technologií](https://forums.ageofempires.com/t/new-civ-tech-tree-ui-is-fantastic/285968), [strom při výběru](https://forums.ageofempires.com/t/civ-tech-tree-in-ranked-matchmaking/66126)
- [Časy hradního věku](https://guildorder.com/games/aoe2/wiki/build-orders-economic-timings), [posun mapy](https://forums.ageofempires.com/t/drag-scrolling/66012), [vypnutí poplachu](https://forums.ageofempires.com/t/option-to-turn-off-the-youre-being-attacked-sound/103045), [filtr a kanál chatu](https://forums.ageofempires.com/t/chat-censorship-turns-ally-chat-into-enemy-chat/290598), [chat na Xboxu](https://news.xbox.com/en-us/?p=160793), [Forgotten AI](https://steamcommunity.com/app/221380/discussions/0/626329821004755962/)
- [Kód počítající skóre](https://github.com/Larspolo/aoe2mc/pull/2394) (stránka se nenačetla)
