# Budovy, mapy a příroda

Podklad z Age of Empires II: Definitive Edition a z něj odvozený návrh pro naši hru. Stav k 28. 12. 2026.

**Jak číst čísla:** ✅ dohledáno ve zdroji na konci. 🟡 nepotvrzeno, zdroje si odporují nebo je to jen z jednoho
hráčského zdroje. **Návrh** = naše číslo, ne údaj z AoE2. Fandom a Liquipedia automatické čtení stránek odmítají,
údaje z nich mám jen z úryvků ve vyhledávači. Statistiky budov jsou z dat, která komunita vytáhla ze souborů hry.

Zkratky cen: D dřevo, K kámen, Z zlato, J jídlo.

## 1. Budovy

### Originál

Cena, HP, brnění (úder/průraz), čas, posádka a útok ✅ z dat SiegeEngineers. Věk ✅ podle stromu Britů. HP platí pro
základní podobu, s věkem u řady budov roste.

| Budova | Cena | HP | Brnění | Půdorys | Čas | Věk | Posádka | Útok / dosah | Funkce |
|---|---|---|---|---|---|---|---|---|---|
| Town Center | 275 D + 100 K | 2400 | 3/5 | 4×4 ✅ | 100 s ¹ | temný, další od hradního | 15 | 5 / 6, jen s posádkou | vesničané, věky, odevzdání všeho |
| Dům | 25 D | 550 | −2/7 | 2×2 ✅ | 25 s | temný | – | – | +5 populace |
| Mlýn | 100 D | 600 | 0/7 | 2×2 ✅ | 35 s | temný | – | – | odevzdání jídla |
| Sklad dřeva | 100 D | 600 | 0/7 | 2×2 ✅ | 35 s | temný | – | – | odevzdání dřeva |
| Důl | 100 D | 600 | 0/7 | 2×2 ✅ | 35 s | temný | – | – | odevzdání zlata a kamene |
| Farma | 60 D | 480 | 0/0 | 3×3 ✅ | 15 s | temný | – | – | 175 jídla ✅ |
| Přístav | 150 D | 1800 | 0/7 | 3×3 ✅ | 35 s | temný | 5 | 3 / 6 | lodě, odevzdání ryb |
| Rybí past | 100 D | 250 | 1/1 | 🟡 | 40 s | feudální | – | – | 715 jídla ✅ |
| Kasárna | 175 D | 1200 | 0/7 | 3×3 ✅ | 50 s | temný | 10 | – | pěchota |
| Střelnice | 175 D | 1500 | 1/8 | 3×3 ✅ | 50 s | feudální | 10 | – | lučištníci |
| Stáj | 175 D | 1500 | 1/8 | 3×3 ✅ | 50 s | feudální | 10 | – | jízda |
| Kovárna | 150 D | 1800 | 0/7 | 3×3 ✅ | 40 s | feudální | – | – | vylepšení |
| Tržiště | 175 D | 1800 | 1/8 | 4×4 ✅ | 60 s | feudální | 10 | – | směna, obchod |
| Klášter | 175 D | 2100 | 0/7 | 3×3 ✅ | 40 s | hradní | 10 | – | mniši, relikvie |
| Univerzita | 200 D | 2100 | 2/9 | 4×4 ✅ | 60 s | hradní | – | – | vylepšení staveb |
| Obléhací dílna | 200 D | 1500 | 1/8 | 4×4 ✅ | 40 s | hradní | 10 | – | obléhací stroje |
| Hrad | 650 K | 4800 | 8/11 | 4×4 ✅ | 200 s | hradní | 20 | 11 / 8, 5 šípů ✅ | speciální jednotky |
| Hláska (outpost) | 25 D + 5 K | 500 | 0/0 | 1×1 ✅ | 15 s | temný | – | – | výhled |
| Strážní věž | 35 D + 125 K | 850 | 1/7 | 1×1 ✅ | 80 s | feudální | 5 | 5 / 8 | obrana |
| Hlídková věž | 35 D + 125 K | 1500 | 2/8 | 1×1 | 80 s | hradní | 5 | 7 / 8 | vylepšená věž |
| Tvrz (keep) | 35 D + 125 K | 2250 | 3/9 | 1×1 | 80 s | imperiální | 5 | 8 / 8 | vylepšená věž |
| Dělová věž | 125 K + 100 Z | 2220 | 3/9 | 1×1 | 80 s | imperiální | 5 | 120 / 8 | proti budovám |
| Palisáda | 3 D | 150 | 2/5 | 1×1 ✅ | 7 s | temný | – | – | zeď |
| Brána v palisádě | 30 D | 240 | 🟡 | 4×1 ✅ | 30 s | temný | – | – | průchod |
| Kamenná hradba | 5 K | 1080 | 8/10 | 1×1 | 10 s | feudální | – | – | zeď |
| Zesílená hradba | 5 K | 3000 | 12/12 | 1×1 | 10 s | hradní | – | – | vylepšená zeď |
| Kamenná brána | 30 K | 1650 | 🟡 | 4×1 ✅ | 70 s | feudální | – | – | průchod |
| Div světa | 1000 D + 1000 K + 1000 Z | 4800 | 3/10 | 5×5 ✅ | 3500 s | imperiální | – | – | vítězství |

¹ Data mají pro další Town Center ještě záznam se 150 s, který platí v aktuální verzi, jsem neověřil.

Pravidla kolem budov:

- Čas stavby s více vesničany: `3 × čas / (počet + 2)` ✅. Postup stavby nezávisí na HP ✅.
- Town Center bez posádky nestřílí, nejvíc má 10 šípů. Věž má 1 až 5, hrad 5 až 20 ✅.
- Přístav potřebuje aspoň jednu dlaždici na souši a střed v mělké vodě ✅.
- Směna: poplatek 30 %, výchozí cena 100 (kámen 130), každý obchod posune cenu o 3 ✅ (údaj z původní hry).

### Doporučená sada pro nás (návrh)

Naše Town Center má 1000 HP proti 2400, kasárna 500 proti 1200, dům 250 proti 550. Poměr je tedy asi **0,42** a stejně jsou
přepočtené i nové budovy. Čas stavby je zhruba 0,3× originálu. Ceny zůstávají původní, u hotových budov naše.

| Budova | Půdorys | Cena | Stavba | HP | Věk | Posádka | Co dělá (poškození/dosah) | Vlna |
|---|---|---|---|---|---|---|---|---|
| Town Center `townCenter` | 3×3 | 350 D + 100 K | 30 s | 1000 | temný | 15 | Vesničané, odevzdání všeho, 9/6 | hotovo, přidat kámen |
| Dům `house` | 1×1 | 30 D | 8 s | 250 | temný | – | +5 populace | hotovo |
| Sklad dřeva `lumberCamp` | 1×1 | 100 D | 10 s | 250 | temný | – | Odevzdání dřeva | 1 |
| Důl `miningCamp` | 1×1 | 100 D | 10 s | 250 | temný | – | Odevzdání zlata a kamene | 1 |
| Mlýn `mill` | 3×3 | 100 D | 10 s | 250 | temný | – | Odevzdání jídla | 1 |
| Farma `farm` | 3×3 | 60 D | 5 s | 200 | temný | – | 175 jídla, pak obnova za 60 dřeva | 1 |
| Přístav `dock` | 3×3 | 150 D | 12 s | 750 | temný | 5 | Lodě, odevzdání ryb | 3 |
| Kasárna `barracks` | 3×3 | 150 D | 14 s | 500 | temný | 10 | Pěchota | hotovo |
| Střelnice `archeryRange` | 3×3 | 175 D | 14 s | 630 | feudální | 10 | Lučištníci | 2 |
| Stáj `stable` | 3×3 | 175 D | 14 s | 630 | feudální | 10 | Jízda | 2 |
| Kovárna `blacksmith` | 3×3 | 150 D | 12 s | 750 | feudální | – | Vylepšení zbraní a zbroje | 3 |
| Tržiště `market` | 3×3 | 175 D | 18 s | 750 | feudální | – | Směna surovin | 3 |
| Palisáda `palisadeWall` | 1×1 | 3 D | 2 s | 60 | temný | – | Levná překážka | 2 |
| Brána v palisádě `palisadeGate` | 3×1 | 30 D | 9 s | 100 | temný | – | Průchod pro vlastní | 2 |
| Kamenná hradba `stoneWall` | 1×1 | 5 K | 3 s | 450 | feudální | – | Pevná překážka | 2 |
| Kamenná brána `stoneGate` | 3×1 | 30 K | 15 s | 700 | feudální | – | Průchod pro vlastní | 2 |
| Strážní věž `watchTower` | 1×1 | 35 D + 125 K | 24 s | 350 | feudální | 5 | 1 šíp, 9/6 | 2 |
| Hrad `castle` | 5×5 | 650 K | 60 s | 2000 | hradní | 20 | 5 šípů, 11/7, elitní jednotky | 3 |
| Klášter `monastery` | 3×3 | 175 D | 12 s | 880 | hradní | 10 | Mnich, relikvie | 4 |
| Obléhací dílna `siegeWorkshop` | 3×3 | 200 D | 14 s | 630 | hradní | 10 | Beranidlo, katapult | 4 |

**Půdorysy.** `BUILDING_RADIUS`: 0 = 1×1, 1 = 3×3, 2 = 5×5.

| Originál | U nás | Důvod |
|---|---|---|
| 1×1 | 1×1 | beze změny |
| 2×2 dům, sklad dřeva, důl | 1×1 | vejdou se těsně k lesu a k ložisku |
| 2×2 mlýn | 3×3 | kolem něj leží farmy 3×3, mřížka sedí a lopatky jsou vidět |
| 3×3 | 3×3 | beze změny |
| 4×4 Town Center, tržiště, dílna | 3×3 | Town Center už takové máme |
| 4×4 hrad | 5×5 | musí převyšovat všechno ostatní |
| 4×1 brána | 3×1 | tři segmenty zdi v řadě, prostřední se otevírá. Jediná výjimka ze čtverců. |

- **Vlna 1** (sklady, mlýn, farma) hned dává rozhodování, kam stavět. **Vlna 2** (kámen, zdi, věž, střelnice, stáj) dává
  smysl kameni. **Vlna 3** hrad, přístav, tržiště, kovárna. **Vlna 4** klášter a dílna.
- **Tržiště ano, ale až ve vlně 3** a jen směna surovin bez obchodních vozů. Zachrání hráče, kterému došel kámen nebo zlato.
- **Vynechat:** univerzita, div světa, rybí past, hláska, dělová věž. Univerzitu nahradí kovárna.
- Town Center má podle N-07 střílet i bez posádky. To je vědomý rozdíl proti AoE2.

### Jak mají vypadat

| Budova | Silueta a materiály |
|---|---|
| Town Center | Mohutná hala na nízkém kamenném soklu, uprostřed vyvýšená věž se zvonem, otevřené dřevěné přístřešky po stranách, vlajka. Nejširší stavba základny. |
| Dům | Jedna sedlová střecha, hrázděné stěny, komín, u zdi polínka. Dvě otočené varianty, aby ulice nevypadala stejně. |
| Sklad dřeva | Otevřený přístřešek na čtyřech kůlech, pod ním hranice klád, vedle špalek se sekerou. Nízký, bez stěn. |
| Důl | Dřevěná bouda s kladkou, vozík, hromádka rudy a kamene, krumpáč. Šedá suť kolem. |
| Mlýn | Kulatá kamenná věž se čtyřmi lopatkami (animace otáčení), pytle a vůz. Musí být poznat na dálku. |
| Farma | Ploché pole s brázdami, nízký proutěný plot jen v rozích. Tři stavy: hlína, zelené, zlaté. Je průchozí. |
| Přístav | Dřevěné molo na kůlech, bouda s šikmou střechou na břehu, jeřáb, sudy a sítě. Molo míří do vody, proto 4 otočení. |
| Kasárna | Už hotová: věž s cimbuřím, červená střecha, ohrazený dvůr se slaměnými panáky. |
| Střelnice | Dlouhý otevřený přístřešek podél jedné strany, na dvoře tři slaměné terče, stojan s luky. |
| Stáj | Nízká dlouhá budova s půlenými vraty, ohrada, seno, žlab. V ohradě stojí kůň. |
| Kovárna | Kamenný dům se širokým komínem, otevřená výheň s oranžovou září, kovadlina venku. Stále kouří. |
| Tržiště | Čtyři pruhované plachty v barvě hráče kolem studny, bedny, amfory, koberce. Žádná velká střecha. |
| Palisáda | Zahrocené kůly různé výšky svázané lanem. Dílky: rovný, roh, T, kříž, konec. |
| Brána v palisádě | Dvojice vyšších kůlů s břevnem, křídla z prken. Šířka 3×1, viz pravidlo níže. |
| Kamenná hradba | Kvádrová zeď s cimbuřím a ochozem, o třetinu vyšší než postava. Stejná sada dílků jako palisáda. |
| Kamenná brána | Oblouk mezi dvěma hranatými věžičkami, padací mříž, vlajky v barvě hráče. Šířka 3×1. |
| Strážní věž | Štíhlá kamenná věž, nahoře dřevěný ochoz a stanová stříška. Výška asi 3 domy, půdorys 1×1. |
| Hrad | Čtyři nárožní věže, vysoký střední donjon, brána s mostkem, praporce. Nejvyšší stavba ve hře. |
| Klášter | Kaple s věžičkou a rozetou, křížová chodba kolem malé zahrady. Uložená relikvie svítí v okně. |
| Obléhací dílna | Vysoká otevřená hala z trámů, uvnitř rozestavěné kolo a beran, venku dřevo a lana. |

Barvu hráče nese vždy látka (vlajka, plachta, markýza), ne střecha. Střecha je potřeba pro odlišení národů.

## 2. Architektonické rodiny

Hra má dnes 13 sad ✅ (jeden hráčský přehled). Popis vzhledu je z části z úryvků wiki ✅, zbytek z obecné znalosti 🟡.

| Rodina | Národy ✅ | Střecha | Stěny | Poznávací znak |
|---|---|---|---|---|
| Západoevropská | Britové, Keltové, Frankové, Burgunďané | strmá, došky, později taška 🟡 | hrázdění, světlá omítka, šedý kámen 🟡 | normanské hrady ✅ |
| Středoevropská | Gótové, Hunové, Teutoni | strmá, tmavá 🟡 | trámy a hrubý kámen 🟡 | mohutný tvar 🟡 |
| Severoevropská | Vikingové, Dánové | došky, pak šindel, pak dehtovaný šindel ✅ | dřevo, místy rašelina ✅ | dlouhé domy 🟡 |
| Východoevropská | Slované, Poláci, Češi, Maďaři | strmá, cibulové báně 🟡 | roubené dřevo, bílá omítka 🟡 | báně 🟡 |
| Středomořská | Byzantinci, Italové, Španělé, Portugalci | mírná, červenooranžová taška ✅ | světlá omítka, kámen 🟡 | kupole podle Florencie ✅ |
| Blízkovýchodní | Peršané, Saracéni, Turci, Berbeři | plochá, kupole 🟡 | pískovec, hlína 🟡 | mamlúcké kupole, maurské cimbuří ✅ |
| Východoasijská | Číňané, Japonci, Korejci, Mongolové | prohnutá, šedá taška 🟡 | dřevo a světlé výplně ✅ | zvednuté rohy 🟡 |
| Mezoamerická | Aztékové, Mayové | plochá nebo došky 🟡 | vápenec s reliéfem ✅ | stupňovité pyramidy ✅ |
| Ostatní | africká, jihoasijská, jihovýchodní, středoasijská, jihoamerická | různé | různé | samostatné modely |

### Čtyři nejlevnější varianty (návrh)

Stejná geometrie, mění se jen parametry v `tools/art/buildings.js`.

| Styl `id` | Střecha | Stěny | Doplněk | Pracnost |
|---|---|---|---|---|
| `western` (základ) | sklon 45°, taška `#A8452F`, dům došky `#B79A5B` | omítka `#D9CBA8`, trámy `#5A3E28`, kámen `#8C8A82` | komín | hotovo |
| `northern` | sklon 55°, tmavý šindel `#4A3A2E` | prkna `#7A5A3C`, sokl z kamene | zkřížené štítové prkno | jen barvy a sklon |
| `mediterranean` | sklon 25°, oranžová taška `#C96F3B` | bílá omítka `#EDE3CC`, bez trámů | oblouk nad dveřmi, cypřiš | jen barvy a sklon |
| `middleEastern` | plochá s atikou, na velkých budovách kupole `#5E9A94` | pískovec `#D8B678` | pruhovaná markýza | nový díl střechy a kupole |

Východoasijská sada chce prohnutou střechu a mezoamerická pyramidy, obě tedy nové modely. Nechat na později. Yucatán vypadá
jako džungle i bez nich. Věže, zdi a hrad stačí ve dvou kamenech: šedý a pískový.

Pozor na objem: čtyři styly znamenají čtyřikrát víc obrázků budov. Načítat jen styly hráčů, kteří jsou v zápase.

## 3. Mapy v AoE2

Velikosti ✅: nejmenší běžná (2 hráči) 120×120, malá (3) 144, střední (4) 168, normální (6) 200, velká (8) 220. Naše 48 až 96 jsou
tedy menší i než miniatura (80) nebo jen o málo větší. Vzdálenosti se nedají přenést jedna ku jedné.

**Standard na hráče** ✅ (vzdálenost od Town Center v dlaždicích, původní skripty / DE):

| Zdroj | Množství | Původní | DE |
|---|---|---|---|
| Bobule | 6 keřů | 10–12 | od 10 |
| Hlavní zlato | 7 | 12–16 | od 10 |
| Druhé a třetí zlato | 4 a 4 | 18–26 a 25–35 | od 18 a od 21 |
| Hlavní kámen | 5 | 14–18 | od 12 |
| Druhý kámen | 4 | 20–26 | od 16 |
| Ovce | 4, pak 2× 2 | 10–12, 14–30 | asi 7, 14–24 |
| Jeleni | 3–4 | 14–30 | 14–24 |
| Kanci | 2× 1 | 16–22 | od 16 |
| Vlci | 2, v DE 1 | 30–40 | od 34 |
| Stromy jednotlivě | 2 a 3 | 4–5 a 6–8 | stejně |
| Relikvie (celá mapa) | 5 | od 25 | 5 až po střední mapu |

Rozložení níže je z původních skriptů (verze Conquerors) ✅, verze v DE se v detailech liší. Les v % je z plochy, kterou skript zadává.

| Mapa | Terén | Zdroje proti standardu | Voda | Jaká je hra |
|---|---|---|---|---|
| Arábie | otevřená, les 12 % v 10 shlucích, 10–15 útesů | standard, navíc jeleni | žádná, v poušti oázy | rychlé útoky, průzkum |
| Temný les | celá mapa je les, základny jsou mýtiny, cesty je spojují | 3 kanci navíc | pár rybníčků s rybami | hradby v úzkých místech, dlouhá ekonomika |
| Yucatán | džungle 30 %, rozsekaná mýtinami | dvojnásob bobulí, ovcí (krocani) a jelenů, 3 pekari + další | malé laguny, pobřežní ryby | bohatý start, růst místo raného útoku |
| Zlatá horečka | uprostřed suchá pánev, les 17 % | u základny jen 4 + 3 zlata, uprostřed asi 6 ložisek po 12 | malé rybníky | boj o střed, hlídají ho vlci |
| Aréna | základna v kamenné hradbě (18–22 od středu), kolem mapy les | standard, část venku | žádná | rychlý hradní věk, obléhání |
| Ostrovy | každý má svůj ostrov, k tomu ostrůvky | 2× 7 zlata a 2× 5 kamene doma, další na ostrůvcích | všude, hodně ryb | nadvláda na moři, výsadky |
| Týmové ostrovy | jeden ostrov na tým | jeleni a kanci navíc | velká, mezera mezi týmy 22 | obrana pobřeží, výsadky |
| Baltské moře | souš kolem velkého moře, mezi týmy úzké cesty | ovce a jeleni navíc, relikvie na ostrově | střed, hodně ryb | kdo má moře, má ekonomiku |
| Středomoří | vnitřní moře, souš dokola | 6 ovcí navíc | střed | volba mezi lodí a jízdou |
| Pobřeží | souš 52–65 %, moře u okrajů | standard | dvě až tři strany | smíšená hra |
| Řeky | základny dělí řeky s brody | navíc jeleni, zlato na ostrůvku uprostřed | řeky, pobřežní ryby | boj o brody |
| Nomád | jako Pobřeží, start bez Town Center, 3 vesničané, 275 D a 100 K navíc | rozházené, bez útesů | kolem souše | hledání místa, rané šarvátky |
| Kontinent | jedna velká souš v moři | ovce a bobule navíc | dokola | lodě jen jako doplněk |
| Vysočina | souš s řekami, les 17 % | ovce a kanci navíc | úzké řeky | brody a úzká místa |
| Přízračné jezero | sníh, uprostřed zamrzlé jezero, po kterém se nestaví 🟡 | ovce navíc | led | volný střed, útoky ze všech stran |

## 4. Osm map pro nás

Jména odpovídají `MapType` a biomy tabulce `MAPS` v `shared/src/match.ts`. Všechna čísla jsou **návrh**.

| Mapa | Biom | Lodě | Hráči na 48 / 72 / 96 |
|---|---|---|---|
| Arábie `arabia` | mediterranean | ne | 2 (jde i 4) / 2–4 / 2–4 |
| Temný les `blackForest` | temperate | ne | 2 / 2–4 / 2–4 |
| Zlatá horečka `goldRush` | autumn | ne | 2 / 2–4 / 2–4 |
| Yucatán `yucatan` | jungle | ne | 2 / 2–4 / 2–4 |
| Pobřeží `coast` | mediterranean | hodí se, nejsou nutné | 2 / 2–4 / 2–4 |
| Řeky `rivers` | temperate | ne, přes brody | 2 / 2–4 / 2–4 |
| Aréna `arena` | autumn | ne | 2 / 2–4 / 2–4 |
| Ostrovy `islands` | jungle | **nutné** | 2 / 2–4 / 2–4 |

**Dokud nejsou lodě, Ostrovy v místnosti nenabízet.** Nejmenší použitelná sada lodí: rybářská (75 D ✅), transportní (125 D,
20 míst ✅) a jedna válečná (90 D + 30 Z ✅), k tomu přístav. Pobřeží jde pustit dřív, ryby u břehu chytí i vesničan.

### Společná část na hráče

Vzdálenost = střed skupiny od středu Town Center v dlaždicích.

| Zdroj | Počet | 48 | 72 | 96 |
|---|---|---|---|---|
| Jednotlivé stromy `stragglerTrees` | 5× 1 | 5–8 | 5–8 | 5–8 |
| Bobule `berries` | 1× 6 keřů | 7–9 | 7–9 | 7–10 |
| Hlavní zlato `goldMain` | 1× 7 | 8–11 | 8–11 | 9–12 |
| Hlavní kámen `stoneMain` | 1× 5 | 8–12 | 9–12 | 10–13 |
| Druhé zlato `goldSecond` | 1× 4 | 12–16 | 15–20 | 18–25 |
| Druhý kámen `stoneSecond` | 1× 4 | 12–17 | 16–21 | 19–26 |
| Domácí lesy `homeForests` | 2× 22 | 9–13 | 10–14 | 11–15 |
| Ovce u základny `sheepNear` | 1× 4 | 5–7 | 5–7 | 5–7 |
| Ovce dál `sheepFar` | 2× 2 | 9–14 | 11–18 | 13–22 |
| Jeleni `deer` | 1× 4 | 10–15 | 12–18 | 14–22 |
| Kanci `boar` | 2× 1 | 9–13 | 11–15 | 13–18 |

### Odchylky a tvar terénu

| Mapa | Co se na hráče mění | Tvar terénu a vody |
|---|---|---|
| Arábie | nic | bez vody, 10 % suché hlíny v 6 / 8 / 10 skvrnách |
| Temný les | 3 kanci, bez domácích lesů | všechno je les. Mýtina kolem Town Center o poloměru 12 / 15 / 18, střed 4 / 6 / 8, cesty ke středu široké 3. Druhé zlato a kámen v kapse o poloměru 3 s cestou širokou 2. Rybníky 1 / 2 / 4 po 9–14 dlaždicích. |
| Zlatá horečka | hlavní zlato jen 4 (7–10), druhé jen 3 | suchá pánev uprostřed o poloměru 7 / 10 / 13, v ní společné zlato. Rybníky 0 / 2 / 3 po 9–16. |
| Yucatán | 2× 6 bobulí, 8 ovcí u základny, 2× 4 jeleni, 3 kanci | laguny 4 / 7 / 11 po 18–32 dlaždicích |
| Pobřeží | 1 domácí les | 2 hráči: moře v rohu, kde `x − y > 16 / 23 / 31`, tedy stejně daleko od obou. 3–4 hráči: moře dokola široké 6 / 8 (jen 72 a 96), základny posunout dovnitř. Písek 1–2 dlaždice. |
| Řeky | nic | řeka na hranici mezi hráči, široká 3 / 4 / 5. Brody široké 4: pro dva hráče 2 / 3 / 3, pro čtyři jeden na každém rameni. Uprostřed ostrůvek o poloměru 4 / 5 / 7 se zlatem, brod k němu. |
| Aréna | vše hlavní uvnitř, druhé zlato, kámen a jeleni venku (16–20 / 19–24 / 23–30), bez vzdálených ovcí | hradba o poloměru 14 / 17 / 20, dvě brány. Dílků hradby na hráče vychází 38 / 49 / 62. Les hlavně v pásu 5 dlaždic u okraje mapy. |
| Ostrovy | druhé zlato i kámen doma, 3 domácí lesy po 20, 2 ovce navíc, 3 jeleni, 1 kanec | ostrov o poloměru 12 / 15 / 20. Ostrůvky 2 / 1 / 5 o poloměru 4 / 4 / 5: na 48 v prázdných rozích, na 72 uprostřed, na 96 uprostřed a v půli každé strany. |

### Společné zdroje a lesy

Základna = vzdálenost středu Town Center od obou okrajů mapy. Zlato a kámen: počet ložisek × dlaždic. Ryby: u břehu / na hloubce.
Les je celkový i s domácími. U Pobřeží platí druhé číslo základny pro 3–4 hráče.

| Mapa | Mapa má | Základna | Les: % = dlaždic / shluků | Zlato | Kámen | Relikvie | Vlci | Ryby |
|---|---|---|---|---|---|---|---|---|
| Arábie | 48 | 9 | 12 % = 276 / 6 | 1×4 | 1×3 | 1 | 2 | 0 / 0 |
|  | 72 | 12 | 12 % = 622 / 8 | 2×4 | 1×4 | 3 | 4 | 0 / 0 |
|  | 96 | 15 | 12 % = 1106 / 10 | 4×4 | 2×4 | 5 | 6 | 0 / 0 |
| Temný les | 48 | 9 | výplň | 1×4 | 1×3 | 1 | 3 | 2 / 0 |
|  | 72 | 12 | výplň | 2×4 | 1×4 | 3 | 5 | 4 / 0 |
|  | 96 | 15 | výplň | 3×4 | 2×4 | 5 | 8 | 8 / 0 |
| Zlatá horečka | 48 | 9 | 15 % = 346 / 6 | 3×6 | 1×4 | 1 | 3 | 0 / 0 |
|  | 72 | 12 | 15 % = 778 / 9 | 4×7 | 2×5 | 3 | 6 | 3 / 0 |
|  | 96 | 15 | 15 % = 1382 / 13 | 6×8 | 3×5 | 5 | 9 | 5 / 0 |
| Yucatán | 48 | 9 | 28 % = 645 / 11 | 1×4 | 1×3 | 1 | 2 | 8 / 0 |
|  | 72 | 12 | 28 % = 1452 / 18 | 2×4 | 1×4 | 3 | 4 | 16 / 0 |
|  | 96 | 15 | 28 % = 2580 / 26 | 4×4 | 2×4 | 5 | 6 | 28 / 0 |
| Pobřeží | 48 | 9 | 10 % = 230 / 4 | 1×4 | 1×3 | 1 | 0 | 6 / 6 |
|  | 72 | 12 / 18 | 10 % = 518 / 6 | 2×4 | 1×4 | 3 | 2 | 10 / 12 |
|  | 96 | 15 / 23 | 10 % = 922 / 9 | 3×4 | 2×4 | 5 | 4 | 16 / 20 |
| Řeky | 48 | 9 | 11 % = 253 / 5 | 1×5 | 1×3 | 1 | 2 | 6 / 0 |
|  | 72 | 12 | 11 % = 570 / 8 | 2×4 | 1×4 | 3 | 4 | 12 / 0 |
|  | 96 | 15 | 11 % = 1014 / 11 | 2×6 | 2×4 | 5 | 6 | 20 / 0 |
| Aréna | 48 | 9 | 16 % = 369 / 3 | 1×4 | 1×3 | 1 | 0 | 0 / 0 |
|  | 72 | 12 | 16 % = 829 / 5 | 2×4 | 1×4 | 3 | 2 | 0 / 0 |
|  | 96 | 15 | 16 % = 1475 / 8 | 3×4 | 2×4 | 5 | 4 | 0 / 0 |
| Ostrovy | 48 | 13 | jen domácí | 2×4 | 0 | 1 | 0 | 10 / 10 |
|  | 72 | 17 | jen domácí | 2×4 | 1×4 | 1 | 0 | 20 / 22 |
|  | 96 | 22 | jen domácí | 5×4 | 2×4 | 3 | 0 | 34 / 40 |

### Pravidla generátoru

1. Pořadí: tvar země a vody → základny → zlato a kámen → bobule → lesy → stromy → zvířata → ozdoby.
2. Shluk roste ze středu po sousedních dlaždicích. Kolem zlata, kamene a bobulí zůstane 1 volná dlaždice.
3. Zdroj hráče musí být blíž k jeho Town Center než ke kterémukoli cizímu.
4. Společné ložisko leží aspoň 14 / 20 / 27 od nejbližší základny a vzdálenosti ke dvěma nejbližším se liší nejvýš o čtvrtinu.
   Na Zlaté horečce a Řekách leží uprostřed, na Ostrovech na ostrůvcích.
5. **Po lesích zkontrolovat, že se ke každému ložisku dá dojít.** Když ne, prosekat k němu cestu širokou 2.
6. Nakonec ověřit počty, vzdálenosti a propojení základen. Když něco nesedí, zkusit další semínko.
7. Úvodní budovy a volná plocha kolem nich (`clearBaseAreas`) mají přednost. Na Ostrovech a Pobřeží nesmí čištění přepsat moře.

**Ověřeno prototypem.** Recepty jsem zkusil vygenerovat, 100 map na každou kombinaci. Základny byly kromě Ostrovů vždy
propojené a na mapy 48 pro dva hráče se zdroje vejdou. Bez pravidla 5 ale les obklíčil aspoň jedno ložisko u Arábie na 0 až 23 map
ze 100, u Yucatánu na 20 až 60 a u Arény až na 87. S pravidlem 5 (40 map na kombinaci) zbyly nejvýš 2 mapy ze 40 u Yucatánu
a jedna u Řek, příčinu jsem dál nezkoumal. Ty zachytí pravidlo 6. Prototyp neřešil brány, ryby, relikvie, vlky ani úvodní dům a kasárna.
Čtyři hráči na 48 se u Temného lesa slijí do jedné mýtiny (les klesne z 58 na 20 %), proto tam jen dva.

## 5. Zdroje v přírodě

| Zdroj | Zásoba v AoE2 | Sběr v AoE2 za s ✅ | Naše zásoba (návrh) | Náš sběr za s (návrh) |
|---|---|---|---|---|
| Strom | 100 ✅, osamocený 125 ✅ | 0,39 | 100 | 1,30 |
| Zlato, dlaždice | 800 ✅ (jeden průvodce píše 850 🟡) | 0,38 | 400 (dnes 150) | 1,27 |
| Kámen, dlaždice | 350 ✅ (jeden průvodce píše 400 🟡) | 0,36 | 250 | 1,20 |
| Keř bobulí | 125 ✅ | 0,31 | 125 (dnes 75) | 1,03 |
| Ovce | 100 ✅ | 0,33 | 100 | 1,10 |
| Jelen | 140 ✅ | 0,41 | 140 | 1,37 |
| Kanec | 340 ✅ | 0,41 | 340 | 1,37 |
| Farma | 175 ✅, vylepšeními víc | 0,53, s chůzí po poli asi 0,32 | 175 | 1,07 |
| Ryby u břehu | 200 🟡 (údaj z prvního dílu) | 0,43 | 200 | 1,43 |
| Ryby na hloubce | 225 ✅ | jen loď, 🟡 | 225 | loď 2,0 |
| Relikvie | nevyčerpatelná | 0,5 zlata za s ✅ | stejně | 0,5 |

- Náš sběr je originál × 3,33, aby dřevo zůstalo na dnešních 1,3 a poměry seděly.
- **Zásoba zlata a kamene je zhruba poloviční až dvoutřetinová**, protože zápas má trvat 15 až 25 minut. Hlavní kámen dá 1250,
  tedy hrad a čtyři věže. Doladit podle odehraných zápasů.
- Náklad vesničana je 10, lovec unese 35 ✅. Pro nás 10 všude, u lovu časem 35.
- **Zabité zvíře se kazí.** Jelen ztrácí 0,25 a kanec 0,4 jídla za s ✅ (starší zdroj uvádí 0,5 🟡). Do první verze vynechat.
- **Ovce** patří tomu, kdo ji najde, a jde za ním. **Jelen** utíká. **Kanec** se brání a dá se přilákat k Town Center.
- **Vlk** má 25 HP a útok 3 ✅. Zaútočí na 12 dlaždic, na lehčí obtížnosti na 4 až 6 ✅. Na našich mapách stačí 5. Jídlo nedává.
- **Relikvii** nosí jen mnich do kláštera ✅. Do té doby na mapě nebýt nemusí, může tam ležet jako ozdoba.

## 6. Příroda pro modeláře

Seřazeno podle toho, co nejvíc změní dojem. Dnes máme dub, jehličnan, pařez, zlato, bobule, trávu, květiny a kamínky.
Chybí hlavně **výška, jiné barvy země a pohyb**.

| Pořadí | Co | Varianty | Proč |
|---|---|---|---|
| 1 | Terén: suchá tráva, hlína, písek, lesní hrabanka, sníh, mělčina, hluboká voda | 7 povrchů s přechody | mění celou obrazovku naráz |
| 2 | Strom podle biomu (tabulka níže) | 3 na druh, 2 velikosti | mapu poznáš na první pohled |
| 3 | Kamenné ložisko | 3 | je potřeba pro hru. Světle šedé hranaté kvádry, od zlata poznat barvou i tvarem. |
| 4 | Zvířata: ovce, jelen, kanec, vlk, krocan | chůze, pastva, smrt | jídlo i život na mapě |
| 5 | Pobřeží: rákos, lekníny, mokré kameny, pěna | 3 + 2 + 3 | zjemní ostrý okraj vody |
| 6 | Útesy a skalní stěny | rovný, roh, konec | dávají mapě výšku a tvoří úzká místa |
| 7 | Velké balvany a skupiny skal | 4 | rozbijí prázdné louky |
| 8 | Podrost: kapradí, keře, vysoká tráva | 5 | les přestane mít holý okraj |
| 9 | Suché a padlé stromy, pařezy po těžbě | 4 | vypráví, že se tu něco děje |
| 10 | Ptáci (jestřáb, racek, ara), motýli | 3 | pohyb nad mapou, jen v klientu |
| 11 | Ryby: hejno, stín, čeření hladiny | 3 | musí být poznat, kde lovit |
| 12 | Květiny, houby, listí, mušle, kosti | po 3 | levné doladění, každému biomu jeho |
| 13 | Ruiny, menhir, relikvie, vrak lodi | 4 | orientační body, nejvýš 1–3 na mapu |

| Biom | Stromy | Podrost a detaily | Země |
|---|---|---|---|
| `temperate` | dub, buk, borovice, u vody vrba | kapradí, houby, bílé a žluté květy | svěží tráva, tmavá hrabanka |
| `autumn` | dub a javor v oranžové a rudé, bříza | spadané listí, suchá tráva | žlutozelená tráva, hnědá hlína |
| `mediterranean` | pinie, cypřiš, oliva | levandule, suché keře, agáve | suchá tráva, okrová hlína, písek |
| `jungle` | vysoký prales s kořeny, palma, banánovník, u vody mangrove | velké listy, liány, červené květy, ara | sytá tráva, tmavé bahno |
| `snow` | smrk se sněhem, holá bříza | zasněžené keře, rampouchy na skalách | sníh, šedá tráva, led |

- **Výkon:** les kreslit z několika hotových spritů a střídat zrcadlení. Yucatán na mapě 96 má asi 2 600 stromů a Temný les pro
  dva hráče na 96 ještě víc.
- **Čitelnost:** koruna smí zakrýt nejvýš jednu dlaždici za stromem, jinak se v džungli ztratí jednotky. Pomůže obrys z G-14.
- Bříza a listí z podzimu jdou z dubu jen přebarvením. `oak()` už přijímá odstíny zeleně.
- Ozdoby (ptáci, květiny, kosti) nemají vliv na hru a nepatří do `shared`.

## 7. Místnost před hrou

### Co má AoE2

| Skupina | Volby |
|---|---|
| Místnost ✅ | veřejná nebo skrytá, hodnocená nebo ne, volná místa a boti |
| Hra ✅ | režim, mapa, velikost, rychlost, počáteční a konečný věk, suroviny, strop populace, vítězství, odkrytí mapy (normální, prozkoumaná, viditelná), příměří |
| Týmy ✅ | číslo týmu, týmy u sebe, zamčené týmy, sdílený průzkum |
| Hráč ✅ | národ, barva, tým, obtížnost bota, handicap |
| Pokročilé ✅ | záznam hry, zamčená rychlost, cheaty, turbo, celý strom technologií, semínko mapy |
| Rychlosti | 1,0 / 1,5 / 1,7 / 2,0× (jeden hráčský zdroj 🟡) |
| Suroviny (J/D/Z/K) ✅ | nízké a standard 200/200/100/200, střední 500/500/300/400, vysoké 1000/1000/700/800. „Nízké“ podle jiného zdroje znamená jen 200 dřeva 🟡. |
| Připraven, chat | běžná výbava místnosti, v čitelných zdrojích výslovně nepopsaná 🟡 |

### Co dát do naší

| Volba | Hodnoty | Kdo mění | Kdy |
|---|---|---|---|
| Jméno | do 20 znaků, pamatuje si ho prohlížeč | každý své | hned |
| Barva | 8 barev, obsazená nejde vybrat | každý svou | hned |
| Národ | seznam a „náhodně“, u každého jedna věta o výhodě | každý svůj | hned |
| Mapa | obrázek, název, jedna věta, „náhodně“ | zakladatel | hned |
| Velikost | 48 / 72 / 96, malá jen pro dva | zakladatel | hned |
| Boti | lehký, střední, těžký na volném místě | zakladatel | hned |
| Připraven | každý, při změně mapy nebo velikosti se zruší | každý | hned |
| Chat | text do 200 znaků, posledních 50 zpráv, hlášky o příchodu a odchodu | všichni | hned |
| Odkaz na pozvání | tlačítko Kopírovat | všichni | hned |
| Tým | 1, 2, nebo každý za sebe | každý svůj | se spojenci ve hře |
| Suroviny | standard, střední, vysoké | zakladatel | druhá verze |
| Rychlost | klidná 0,75×, normální 1×, rychlá 1,5× | zakladatel | druhá verze |
| Příměří | 0 / 5 / 10 minut | zakladatel | druhá verze |

- Start jde zmáčknout, až jsou všichni připravení. Pak odpočet 3 s, který jde zrušit.
- Když zakladatel odejde, převezme roli další hráč. Při výpadku drží místo 60 s.
- Nedostupné mapy (Ostrovy bez lodí) nezobrazovat vůbec, šedá položka jen mate.
- Text z chatu a jméno se vypisují jako prostý text, ne HTML. Omezit na 1 zprávu za sekundu.

## 8. Co zůstalo nejisté

- Zásoba ryb u břehu, rychlost rybářské lodi a brnění bran nejsou potvrzené. Půdorys rybí pasti jsem nenašel.
- Rozložení map vychází ze skriptů verze Conquerors, DE je od té doby upravila.
- Popis střech a stěn u většiny architektur je z obecné znalosti, ne ze zdroje.
- Ceny, HP, zásoby a recepty pro naši hru jsou výchozí návrh. Zápas s nimi ještě nikdo nehrál.

## 9. Data pro kód

Pole o třech prvcích platí postupně pro mapy 48, 72 a 96. Dvojice u `dist` je `[od, do]`. `player` v mapě přepisuje
ve `standardPlayer` jen uvedené klíče (i uvnitř položky), `null` položku vypíná. `shared.gold` a `shared.stone` jsou `[počet ložisek, dlaždic v ložisku]`.
`wolves`, `relics` a ryby jsou počty kusů na celou mapu.

```json
{
  "sizes": [48, 72, 96],
  "resourceAmounts": {"tree": 100, "goldTile": 400, "stoneTile": 250, "berryBush": 125, "sheep": 100, "deer": 140, "boar": 340, "shoreFish": 200, "deepFish": 225, "farm": 175, "relicGoldPerSecond": 0.5},
  "gatherRates": {"wood": 1.3, "gold": 1.27, "stone": 1.2, "hunt": 1.37, "sheep": 1.1, "berries": 1.03, "farm": 1.07, "shoreFish": 1.43},
  "buildings": [
    {"id":"townCenter","size":3,"cost":{"wood":350,"stone":100},"buildTime":30,"hp":1000,"age":"dark","garrison":15,"attack":{"arrows":1,"damage":9,"range":6},"dropOff":["wood","food","gold","stone"]},
    {"id":"house","size":1,"cost":{"wood":30},"buildTime":8,"hp":250,"age":"dark","garrison":0,"population":5},
    {"id":"lumberCamp","size":1,"cost":{"wood":100},"buildTime":10,"hp":250,"age":"dark","garrison":0,"dropOff":["wood"]},
    {"id":"miningCamp","size":1,"cost":{"wood":100},"buildTime":10,"hp":250,"age":"dark","garrison":0,"dropOff":["gold","stone"]},
    {"id":"mill","size":3,"cost":{"wood":100},"buildTime":10,"hp":250,"age":"dark","garrison":0,"dropOff":["food"]},
    {"id":"farm","size":3,"cost":{"wood":60},"buildTime":5,"hp":200,"age":"dark","garrison":0,"food":175,"walkable":true},
    {"id":"dock","size":3,"cost":{"wood":150},"buildTime":12,"hp":750,"age":"dark","garrison":5,"dropOff":["food"]},
    {"id":"barracks","size":3,"cost":{"wood":150},"buildTime":14,"hp":500,"age":"dark","garrison":10},
    {"id":"archeryRange","size":3,"cost":{"wood":175},"buildTime":14,"hp":630,"age":"feudal","garrison":10},
    {"id":"stable","size":3,"cost":{"wood":175},"buildTime":14,"hp":630,"age":"feudal","garrison":10},
    {"id":"blacksmith","size":3,"cost":{"wood":150},"buildTime":12,"hp":750,"age":"feudal","garrison":0},
    {"id":"market","size":3,"cost":{"wood":175},"buildTime":18,"hp":750,"age":"feudal","garrison":0},
    {"id":"palisadeWall","size":1,"cost":{"wood":3},"buildTime":2,"hp":60,"age":"dark","garrison":0},
    {"id":"palisadeGate","size":1,"cost":{"wood":30},"buildTime":9,"hp":100,"age":"dark","garrison":0,"segments":3},
    {"id":"stoneWall","size":1,"cost":{"stone":5},"buildTime":3,"hp":450,"age":"feudal","garrison":0},
    {"id":"stoneGate","size":1,"cost":{"stone":30},"buildTime":15,"hp":700,"age":"feudal","garrison":0,"segments":3},
    {"id":"watchTower","size":1,"cost":{"wood":35,"stone":125},"buildTime":24,"hp":350,"age":"feudal","garrison":5,"attack":{"arrows":1,"damage":9,"range":6}},
    {"id":"castle","size":5,"cost":{"stone":650},"buildTime":60,"hp":2000,"age":"castle","garrison":20,"attack":{"arrows":5,"damage":11,"range":7}},
    {"id":"monastery","size":3,"cost":{"wood":175},"buildTime":12,"hp":880,"age":"castle","garrison":10},
    {"id":"siegeWorkshop","size":3,"cost":{"wood":200},"buildTime":14,"hp":630,"age":"castle","garrison":10}
  ],
  "standardPlayer": {
    "stragglerTrees": {"count":5,"dist":[[5,8],[5,8],[5,8]]},
    "berries": {"groups":1,"tiles":6,"dist":[[7,9],[7,9],[7,10]]},
    "goldMain": {"groups":1,"tiles":7,"dist":[[8,11],[8,11],[9,12]]},
    "stoneMain": {"groups":1,"tiles":5,"dist":[[8,12],[9,12],[10,13]]},
    "goldSecond": {"groups":1,"tiles":4,"dist":[[12,16],[15,20],[18,25]]},
    "stoneSecond": {"groups":1,"tiles":4,"dist":[[12,17],[16,21],[19,26]]},
    "homeForests": {"groups":2,"tiles":22,"dist":[[9,13],[10,14],[11,15]]},
    "sheepNear": {"groups":1,"animals":4,"dist":[[5,7],[5,7],[5,7]]},
    "sheepFar": {"groups":2,"animals":2,"dist":[[9,14],[11,18],[13,22]]},
    "deer": {"groups":1,"animals":4,"dist":[[10,15],[12,18],[14,22]]},
    "boar": {"groups":2,"animals":1,"dist":[[9,13],[11,15],[13,18]]}
  },
  "maps": {
    "arabia": {
      "biome": "mediterranean",
      "ground": "dry grass + dirt patches 10 %",
      "forest": "oak + olive",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {},
      "forestPct": 12,
      "forestClumps": [6,8,10],
      "water": {"shape":"none"},
      "shared": {"gold":[[1,4],[2,4],[4,4]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[2,4,6],"fishShore":[0,0,0],"fishDeep":[0,0,0]}
    },
    "blackForest": {
      "biome": "temperate",
      "ground": "grass + leaf litter 4 %",
      "forest": "pine + oak, dense",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {"homeForests":null,"boar":{"groups":3,"animals":1}},
      "forestPct": null,
      "forestClumps": null,
      "forestFill": {"baseClearingRadius":[12,15,18],"centerClearingRadius":[4,6,8],"corridorWidth":3,"secondaryPocketRadius":3},
      "water": {"shape":"ponds","count":[1,2,4],"tiles":[9,14]},
      "shared": {"gold":[[1,4],[2,4],[3,4]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[3,5,8],"fishShore":[2,4,8],"fishDeep":[0,0,0]}
    },
    "goldRush": {
      "biome": "autumn",
      "ground": "grass, dry dirt basin in the center",
      "forest": "autumn oak + birch",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {"goldMain":{"groups":1,"tiles":4,"dist":[[7,10],[7,10],[8,11]]},"goldSecond":{"groups":1,"tiles":3}},
      "forestPct": 15,
      "forestClumps": [6,9,13],
      "centerBasin": {"radius":[7,10,13]},
      "water": {"shape":"ponds","count":[0,2,3],"tiles":[9,16]},
      "shared": {"gold":[[3,6],[4,7],[6,8]],"stone":[[1,4],[2,5],[3,5]],"relics":[1,3,5],"wolves":[3,6,9],"fishShore":[0,3,5],"fishDeep":[0,0,0],"goldInBasin":true}
    },
    "yucatan": {
      "biome": "jungle",
      "ground": "lush grass + leaf litter 4 %",
      "forest": "jungle trees + palms",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {"stragglerTrees":{"count":5,"dist":[[5,11],[5,11],[5,12]]},"berries":{"groups":2,"tiles":6,"dist":[[7,11],[7,11],[7,12]]},"sheepNear":{"groups":2,"animals":4},"deer":{"groups":2,"animals":4},"boar":{"groups":3,"animals":1}},
      "forestPct": 28,
      "forestClumps": [11,18,26],
      "water": {"shape":"lagoons","count":[4,7,11],"tiles":[18,32]},
      "shared": {"gold":[[1,4],[2,4],[4,4]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[2,4,6],"fishShore":[8,16,28],"fishDeep":[0,0,0]}
    },
    "coast": {
      "biome": "mediterranean",
      "ground": "grass, sand beach 1-2 tiles",
      "forest": "umbrella pine + cypress",
      "baseOffset": [9,12,15],
      "needsShips": "useful",
      "player": {"homeForests":{"groups":1,"tiles":22}},
      "forestPct": 10,
      "forestClumps": [4,6,9],
      "water": {"shape":"sea","twoPlayers":"corner x - y > k","k":[16,23,31],"threeOrFour":"ring along the map edge","ringWidth":[null,6,8],"ringBaseOffset":[null,18,23]},
      "shared": {"gold":[[1,4],[2,4],[3,4]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[0,2,4],"fishShore":[6,10,16],"fishDeep":[6,12,20]}
    },
    "rivers": {
      "biome": "temperate",
      "ground": "grass, muddy banks 1 tile",
      "forest": "oak + willow, reeds",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {},
      "forestPct": 11,
      "forestClumps": [5,8,11],
      "water": {"shape":"river on the border between players","width":[3,4,5],"fordWidth":4,"fordsTwoPlayers":[2,3,3],"fordsPerArmFourPlayers":1,"centerIslandRadius":[4,5,7]},
      "shared": {"gold":[[1,5],[2,4],[2,6]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[2,4,6],"fishShore":[6,12,20],"fishDeep":[0,0,0],"goldOnIsland":true}
    },
    "arena": {
      "biome": "autumn",
      "ground": "grass, worn dirt inside the walls",
      "forest": "autumn oak + pine",
      "baseOffset": [9,12,15],
      "needsShips": false,
      "player": {"homeForests":{"groups":2,"tiles":20,"dist":[[9,11],[10,13],[11,14]]},"sheepFar":null,"stragglerTrees":{"count":5,"dist":[[5,11],[5,12],[5,13]]},"goldSecond":{"groups":1,"tiles":4,"dist":[[16,20],[19,24],[23,30]]},"stoneSecond":{"groups":1,"tiles":4,"dist":[[16,20],[19,24],[23,30]]},"deer":{"groups":1,"animals":4,"dist":[[16,20],[18,24],[22,30]]}},
      "playerWall": {"radius":[14,17,20],"gates":2,"material":"stoneWall"},
      "forestPct": 16,
      "forestClumps": [3,5,8],
      "forestAtMapEdge": true,
      "water": {"shape":"none"},
      "shared": {"gold":[[1,4],[2,4],[3,4]],"stone":[[1,3],[1,4],[2,4]],"relics":[1,3,5],"wolves":[0,2,4],"fishShore":[0,0,0],"fishDeep":[0,0,0]}
    },
    "islands": {
      "biome": "jungle",
      "ground": "grass, sand beach 1-2 tiles",
      "forest": "palms + jungle trees",
      "baseOffset": [13,17,22],
      "needsShips": true,
      "player": {"goldSecond":{"groups":1,"tiles":4,"dist":[[8,11],[10,13],[13,17]]},"stoneSecond":{"groups":1,"tiles":4,"dist":[[8,11],[10,13],[13,17]]},"goldMain":{"groups":1,"tiles":7,"dist":[[7,10],[8,11],[9,13]]},"stoneMain":{"groups":1,"tiles":5,"dist":[[7,10],[8,12],[10,14]]},"homeForests":{"groups":3,"tiles":20,"dist":[[7,11],[8,13],[10,17]]},"sheepFar":{"groups":1,"animals":2,"dist":[[7,11],[8,13],[10,17]]},"deer":{"groups":1,"animals":3,"dist":[[7,11],[8,13],[11,17]]},"boar":{"groups":1,"animals":1,"dist":[[8,11],[9,13],[11,17]]}},
      "forestPct": 0,
      "forestClumps": [0,0,0],
      "water": {"shape":"ocean everywhere except islands","islandRadius":[12,15,20],"islets":[2,1,5],"isletRadius":[4,4,5],"isletPlaces":["two empty corners","center","center + middle of each edge"]},
      "shared": {"gold":[[2,4],[2,4],[5,4]],"stone":[[0,0],[1,4],[2,4]],"relics":[1,1,3],"wolves":[0,0,0],"fishShore":[10,20,34],"fishDeep":[10,22,40],"onIslets":true}
    }
  }
}
```

## Zdroje

- [SiegeEngineers: data budov a jednotek](https://github.com/SiegeEngineers/aoe2techtree) (cena, HP, brnění, čas, posádka, útok, věk)
- [Původní skripty náhodných map](https://github.com/genie-js/genie-rms/tree/master/demo/src/maps) a [Dry Arabia](https://github.com/SiegeEngineers/rms-check/tree/master/crates/rms-check/tests/rms)
- [Definitive Random Map Scripting Guide](https://forums.ageofempires.com/t/definitive-random-map-scripting-guide/104902) (velikosti map, zdroje v DE, ryby na hloubce)
- [Counterforge: rychlosti sběru z dat hry](https://github.com/aoe2-counterforge/aoe2-counterforge.github.io/blob/main/docs/economy.md)
- openage: [posádka a šípy](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/garrison.md), [tržiště](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/market.md), [vlci](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/wolves.md), [rychlost stavby](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/build_speed.md), [umístění](https://github.com/SFTtech/openage/blob/master/doc/reverse_engineering/game_mechanics/building_placement.md)
- [Volby hry, aoe2control](https://aoe2control.github.io/game-options)
- [Přehled národů a architektur, bloxodes](https://bloxodes.com/wiki/age-of-empires-2/civilizations)
- [Půdorysy, fórum AoE](https://forums.ageofempires.com/t/the-size-of-the-buildings-on-new-dlc-return-of-rome/231606)
- [Průvodce ludo.guide](https://www.ludo.guide/guide/age-of-empires-ii-definitive-edition/b-building-and-the-economy-aok3b) (odlišná zásoba zlata a kamene)
- Jen úryvky z vyhledávače: AoE wiki ([budovy](https://ageofempires.fandom.com/wiki/Building_(Age_of_Empires_II)), [architektura](https://ageofempires.fandom.com/wiki/Architecture_set_(Age_of_Empires_II)), [náhodné mapy](https://ageofempires.fandom.com/wiki/Random_map), [vlk](https://ageofempires.fandom.com/wiki/Wolf), [ovce](https://ageofempires.fandom.com/wiki/Sheep)), [Liquipedia](https://liquipedia.net/ageofempires/Buildings), [podpora AoE: založení hry](https://support.ageofempires.com/hc/en-us/articles/360047306372)
