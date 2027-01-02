# Hratelnost a balanc

Zjednodušená obdoba AoE2. Cíl: **zničit nepřátelský Town Center**. Ztráta vlastního = porážka
(`checkVictory` v `shared/src/sim/state.ts`).

## Suroviny
Čtyři: **dřevo**, **jídlo**, **zlato** a **kámen**. Začíná se s 200 / 200 / 100 / 200.

| Zdroj | Na dlaždici |
|---|---|
| strom | 100 dřeva |
| keř | 125 jídla |
| zlato | 400 |
| kámen | 250 |

| pole | 175 jídla, pak se samo oseje za 60 dřeva |
| hejno ryb | 200 u břehu, 225 na hloubce |
| ovce, krocan / srna / kanec | 100 / 140 / 340 jídla, zabité se pomalu kazí |

Vesničan těží do plného nákladu a nosí ho do nejbližšího skladu, který tu surovinu bere. Pak se vrací.
Když zdroj dojde nebo je kolem něj plno, vezme si nejbližší stejného druhu.

| Konstanta | Hodnota | Význam |
|-----------|---------|--------|
| `CARRY_CAP` | 10 | kolik vesničan unese |
| `GATHER` ve `stats.ts` | dřevo 1.3, zlato 1.27, kámen 1.2, bobule 1.03, pole 1.07, ovce 1.1, zvěř 1.37, ryby od břehu 1.43, rybářská loď 2 / s | rychlost těžby |
| `GATHER_RANGE` | 1.6 | dosah k těžbě |
| `DROP_RANGE` | 1.8 | dosah k odložení do budovy |

## Tabulky
Jednotky, budovy, technologie a národy jsou v `shared/src/data/`. Řádky mají původní čísla z `docs/plan/09` až `12`,
na naše tempo je převádí `tempo.ts` (výcvik × 0.25, stavba a výzkum × 0.3, rychlost × 2.5, doba mezi údery × 0.5).
Skutečné hodnoty hráče i s národem a technologiemi počítá jen `shared/src/sim/stats.ts`.

Odchylky od dokumentů: vesničan chodí 2.6, vojáci vidí aspoň na 7 dlaždic, Town Center má brnění proti úderu 2 místo 3,
dům stojí 30 a kasárna 150 dřeva. `soldier` je domobrana, první stupeň pěchoty.

| | Cena | Čas | HP | Útok | Dosah | Úder za |
|--|--|--|--|--|--|--|
| Vesničan | 50 jídla | 6 s | 25 | 3 | 1 | 1 s |
| Domobrana | 60 jídla, 20 zlata | 5 s | 40 | 4 | 1 | 1 s |

Zblízka se na budovu dosáhne na 1.3 dlaždice. Kde se čísla liší od dokumentů kvůli vyvážení a jak se to měří, je v
[plan/14-VYVAZENI.md](plan/14-VYVAZENI.md).

## Věky a výzkum
- Čtyři věky. Do dalšího jsou potřeba dvě různé budovy z předchozího (`AGE_NEEDS`), do posledního stačí i hrad.
- Zkoumá se ve frontě budovy vedle výcviku, zrušení vrátí celou cenu. Totéž nejde zkoumat dvakrát.
- Vylepšení linie změní i jednotky, které už stojí nebo čekají ve frontě. Poměr zdraví zůstane, stejně u věží a zdí.

### Stavění a opravy
- Staví vesničani, bez nich stavba stojí. Každý další stavitel přidá třetinu rychlosti.
- Přerušené staveniště počká. Zbourání rozestavěné budovy vrátí cenu za to, co ještě nestojí.
- Příkaz bez stavitelů vezme až tři nečinné vesničany do 10 dlaždic, jinak nejbližšího. Ten se pak vrátí k práci.
- Po dokončení jde vesničan na další vlastní staveniště do 12 dlaždic, od nového skladu rovnou těžit, jinak je volný.
- Oprava trvá čtyřikrát déle než stavba a z nuly stojí polovinu ceny. Když dojdou suroviny, zastaví se.
- Na cizí jednotku se stavět nedá, vlastní uhnou. Komu vede cesta přes novou budovu, ten ji obejde.

### Pole, zdi, brány a posádka
- Pole je průchozí a pracuje na něm jeden vesničan. Prázdné se oseje samo, bez dřeva sedlák počká. Kdo se na pole nevejde, jde na jiné volné pole nebo na keře poblíž.
- Zeď se staví po řadě, i šikmá je neprůchozí. Brána je 3×1, pustí majitele a spojence, nepřítele ne, natočí se podle vlastní zdi, u které se staví, a nahradí její dílky, které jí stojí v cestě.
- Hotovou bránu jde zamknout a zase odemknout tlačítkem v jejím panelu, jen myší, klávesu nemá. Zamčenou neprojde nikdo, ani majitel a spojenci. Kdo jí zrovna prochází, vyjde na tu stranu, kam šel, jinak na bližší, a komu vede cesta přes ni, ten ji obejde nebo před ní zastaví. Zámek vidí jen majitel a spojenci.
- Do budov s posádkou se schová kdokoli kromě strojů, do beranidla a šaliny jen pěší. Každý schovaný přidá věži, hradu
  nebo Town Center jeden šíp. Po zboření všichni vyjdou ven.
- Tržiště mění po stovkách za zlato s přirážkou 30 %. Každý obchod cenu posune o 3, ceny jsou společné všem.

## Voda a lodě
- Lodě jezdí po vodě a brodech, na břeh nesmějí. Přístav se staví na břehu a sám se natočí k vodě.
- Rybářská loď loví všechna hejna, vesničan jen ta u břehu. Ryby přijímá jen přístav.
- Transportní loď uveze 20 jednotek i se stroji. Pro toho, kdo na ni nedojde, dopluje k nejbližšímu břehu. Potopená vezme náklad s sebou.
- Zápalná loď vybuchne jednou a zraní i vlastní. Lodě se můžou schovat v přístavu.

## Zvířata
- **Ovce a krocan** patří tomu, kdo je najde první, a chodí za ním. Co se pase u Town Center, je jeho od začátku. Cizí jde odvést, když ji nikdo nehlídá.
- **Srna** před vojákem a po zásahu utíká. **Kanec** se brání a samotného vesničana zabije. **Vlci** útočí ve smečce, když je někdo blízko.
- Vesničan divokou zvěř loví lukem ze tří dlaždic a maso pak nosí do mlýna nebo Town Center.
- Zvířata se nepočítají do populace, skóre ani do vítězství.

## Rozkazy za sebou a hlídka
- Se Shiftem se rozkaz zařadí za ty, které jednotka už má, nejvýš 20 (`MAX_PLAN`). Kdo nic nedělá, začne hned. Rozkaz bez Shiftu a stop frontu zruší.
- Zařadit jde všechno, co jde zadat pravým klikem, útok za pochodu, hlídka i stavby. Dokud se Shift drží, je trasa vybraných jednotek vidět.
- Co mezitím přestalo platit, to se přeskočí: mrtvý nebo neviditelný cíl, vytěžený zdroj, hotová stavba, nepřítel, který je už spojenec.
- Těžba, za kterou něco čeká, skončí vytěžením vybraného zdroje (pole jednou sklizní) a odnesením nákladu. Stavba se Shiftem na těžbu nečeká.
- Zeď se dostaví celá, teprve pak se jde na další rozkaz. Kdo se schová, pokračuje ve frontě, až vyjde ven.
- **Hlídka** chodí mezi místem, kde stála, a cílem. Cestou bojuje jako útok za pochodu a pak se vrátí na trasu. S dalším rozkazem ve frontě skončí na nejbližším konci trasy.
- **Skupina jde pohromadě:** na přesunu, útoku za pochodu i hlídce drží všichni tempo nejpomalejšího. Do boje vyrazí každý naplno.

## Postoje a doprovod
Postoj říká, do čeho se voják pustí sám. Rozkaz hráče k útoku platí vždycky a pronásleduje se při něm v každém postoji.
Mají ho všichni, kdo umějí bojovat, i lodě a stroje. Vesničanů, mnichů a budov se netýká, mnich sám nikdy nepřemlouvá.

| Postoj | Klávesa | Co dělá |
|---|---|---|
| Útočný | `Q` | výchozí, vyběhne za každým v dohledu, nejvýš 12 dlaždic |
| Obranný | `W` | napadne, kdo přijde do 5 dlaždic (střelec na dostřel), jde za ním nejvýš 6 a pak se vrátí na své místo |
| Stát na místě | `E` | nepohne se, bije jen toho, na koho dosáhne, střelec ani katapult neustupuje |
| Neútočit | `R` | sám nezaútočí ani se nebrání |

- Postoj platí i cestou na útoku za pochodu a na hlídce, při obraně a při pomoci ostatním. Nová i přemluvená jednotka začíná útočným.
- Změna postoje přeruší jen boj, který si jednotka vybrala sama. Soupeř ani spojenec ho nevidí.
- **Doprovod** (`T`): jednotka se drží do 2 dlaždic od vlastní nebo spojenecké jednotky či budovy a pustí se do toho, kdo na ni zaútočí. Pak se vrátí.
  Skončí, když chráněný padne nebo se schová, nebo když na jednotku čeká další rozkaz a došla k němu.

## Formace
Formace říká, jak se skupina srovná **v cíli**. Cestou jde pohromadě, ale tvar nedrží. Bez formace si každý vezme nejbližší volné místo.

| Formace | Klávesa | Tvar |
|---|---|---|
| Řada | `A` | široké řady napříč směrem pochodu: bojovníci, za nimi střelci, vzadu stroje a mniši |
| Čtverec | `S` | odolní po obvodu, slabší uvnitř |
| Rozestup | `D` | šachovnice, kámen mangonelu zasáhne méně lidí |
| Křídla | `F` | dvě stejně silné skupiny s mezerou uprostřed |

- Klik srovná vojsko hned a vojáci si formaci pamatují. Kdo zrovna bojuje, dojde na své místo po boji.
- Další klik rozházené vojsko znovu srovná. Srovnanému formaci zruší, nikdo se tím nepohne.
- Po boji rozhoduje postoj: útoční zůstanou, kde dobojovali, obranní se vrátí na svá místa. Kdo má držet tvar, tomu dej obranný postoj.
- Platí na přesunu, útoku za pochodu i na první cestě hlídky, i se Shiftem. V boji se vojáci rozejdou za cíli.
- Mají ji pozemní vojáci, stroje a mniši, lodě a vesničané ne. Ve smíšené skupině rozhoduje většina.
- Kdo má své místo ve zdi, lese nebo vodě, postaví se na nejbližší volné.
- Počítač formace nepoužívá.

## Útok na zem
- Mangonel, onager, obléhací onager, kanon, houfnice a dělová galeona umějí střílet na místo (`G` a klik). Trebuchet ne, jeho kámen zasáhne jen jeden cíl.
- Stroj dojede na dostřel a střílí, dokud nedostane jiný rozkaz. Čeká-li na něj další ve frontě, vystřelí jednou a jde dál. Nepřítel poblíž ho nevyruší.
- Střílet jde i do mlhy, jestli střela něco trefila, se nepozná. Kameny zraní i vlastní a spojence, koule z děl ne.
- Na místo blíž než nejmenší dostřel to nejde. Počítač tenhle rozkaz nepoužívá.

## Zvon
- Tlačítko `Z` v hotovém Town Center pošle všechny vesničany do nejbližšího Town Center, věže nebo hradu, kde je místo. Na koho nezbylo,
  čeká u nejbližšího. Vojáků a lodí se netýká, každý hráč má svůj.
- Druhé zazvonění pustí ven ty, které zvon schoval, a vrátí je k práci i s rozkazy ve frontě. Když je původní zdroj pryč, najdou nejbližší stejný.
- Kdo mezitím dostane vlastní rozkaz, toho se druhé zazvonění už netýká.

## Relikvie
- Leží na mapě od začátku: na velikosti 60 tři, na 90 čtyři a na 120 pět, na větších víc (`shared/src/data/maps.ts`), pro tři a čtyři hráče nejmíň tolik, kolik má mapa souměrných rohů.
  Všichni to k nim mají podobně daleko, nejblíž 12 dlaždic od Town Center. Na Ostrovech má každý hráč svoje na vlastním ostrově.
- Zvedne je jen mnich. S relikvií jde o čtvrtinu pomaleji (`RELIC_SLOW`), neléčí, nepřemlouvá a do ničeho jiného než lodi se neschová. Když padne, zůstane ležet.
- V klášteře vydělává každá 0,5 zlata za sekundu (`RELIC_GOLD`), asi jako 40 % vesničana u zlata. Zbořený klášter své relikvie pustí na zem.
- Uložení a ztrátu se dozví všichni. V mlze zůstane relikvie tam, kde ji hráč viděl naposledy, i kdyby ji už někdo odnesl.
- Do skóre jde zlato z nich a 25 bodů aktivity za každou, nejvíc kolik jich hráč měl naráz. Vyhrát se jimi nedá.

## Volby před startem
Nastavuje je zakladatel v místnosti, tabulky jsou v `shared/src/match.ts`. Co se nenastaví, platí jako dřív.
- **Národ** může být náhodný, i u počítače. Losuje se až při startu.
- **Suroviny** (jídlo, dřevo, zlato, kámen): Standard 200, 200, 100, 200; Nízké 100, 100, 50, 100; Střední 500, 500, 300, 300; Vysoké 1000, 1000, 700, 700.
- **Doba:** Standard je temný věk s domem a kasárnami, Temný věk začíná bez nich. Feudální, Hradní a Imperiální začnou rovnou
  v tom věku, Post-Imperial má i všechno vyzkoumané.
- **Všechny technologie:** každý má celý společný strom a žádný bonus národa. Zvláštní jednotky a technologie má dál jen jejich národ.
- **Události přírody a Legendy:** viz [Příroda a Legendy](#příroda-a-legendy). První zápas s průvodcem je má vypnuté.

## Příroda a Legendy
Dvě na sobě nezávislé volby, obě jsou na začátku vypnuté a hra se pak chová, jako by nebyly. Hlavní pravidlo: **zabolí, ale
nerozhodne.** Všechna čísla jsou v `shared/src/data/nature.ts`.

| Volba | Hodnoty |
|---|---|
| **Události přírody** (`nature`) | Žádné, Občas (událost průměrně po 10 minutách), Často (po 5), Velmi často (po 2,5). Rozestup kolísá o 30 % |
| **Legendy** (`legends`) | Ne, Ano: legendární místa, krysař a výjevy |
| **Jaké budou** (`mood`) | platí pro obě: Dobré i škodlivé, Jen dobré, Jen škodlivé, Jen na pohled. V kódu a níž se tomu říká Ráz |

| Ráz | Příroda | Legendy |
|---|---|---|
| Dobré i škodlivé | škodlivé a dobré události půl na půl | všechno, jak je popsané níž |
| Jen dobré | jen dobré, bouřka a mlha jen na pohled | v koni je vždycky zlato, bůh se nerozzlobí, saň a krysař nejsou |
| Jen škodlivé | jen škodlivé, odměna za poražené zůstává | v koni jsou vždycky vojáci, obětiště nežehná a obr přijde sám, Excalibur a Stonehenge nejsou |
| Jen na pohled | bouřka, mlha a duha bez vlivu na hru | jen výjevy |

V místnosti pod volbami vždycky stojí jednou větou, co vybrané nastavení udělá (`client/src/ui/natureText.ts`), a tlačítko „Co je co?“
otevře nápovědu s popisem všech událostí a míst.

### Co příroda nesmí
- Na Town Center ani div příroda a příšery nesáhnou, nikdo kvůli nim neprohraje.
- První dobrá událost přijde nejdřív ve 3. minutě, škodlivá v 5. Dvě minuty před vítězstvím divem už nic škodlivého nezačne.
- Před škodou přijde varování: zpráva, zvuk a značka na minimapě. Místo zná jen cíl, jeho spojenci a kdo tam vidí, ostatní vědí
  jen, že se něco děje. O dobrých událostech a mlze vědí všichni. Jen na Ostrovech patří poutníci, vrak i velryba vždycky jednomu hráči,
  vědí o nich on a jeho spojenci a ostatní, až když je sami uvidí.
- Bouřka, požár a tornádo vezmou jednomu hráči nejvýš 3 jednotky a 1 budovu, obr všem dohromady 8 a 2. Komu by zásah vzal víc, tomu zůstane 1 HP.
- Škodlivá událost jde na toho, na koho jich zatím přišlo nejmíň. Pak má 4 minuty klid, na Velmi často 3. Kdo má 5 a méně vesničanů, toho si nevybere.
  Od pěti hráčů míří na dva naráz.
- Co zničí příroda, to se do skóre nepočítá. Zlato z odměn taky ne, vytěžený meteorit a maso z velryby ano.
- Kdo si o škodu řekne sám (rozbije koně, vzbudí saň, pošle loď k chobotnici), toho pravidla o čase, stropu a střídání nechrání.

### Škodlivé události
| Událost | Od | Varování | Co se stane | Co s tím |
|---|---|---|---|---|
| **Bouřka** | Občas | 15 s | 45 s, okruh 10 dlaždic, 4 blesky. Zásah 40 HP, do 1,5 dlaždice 10 HP a odhození. Budova ztratí 20 % a za 30 s požáru dalších 15 %, pod 10 % neklesne | kruh na zemi je vidět 3 s předem, uhnout z něj. Oprava oheň hned uhasí |
| **Požár lesa** | z blesku | není | 3 až 6 stromů shoří za 40 s, dřevo je pryč a vznikne průchod. Kdo stojí vedle, ztrácí 2 HP/s | odejít. Do 12 dlaždic od Town Center a v prstenci Arény nehoří |
| **Mlha** | Občas | 10 s | 60 s vidí všichni o 40 % míň, nejmíň 3 dlaždice, dostřel zůstává. Na Arábii a Pobřeží je to písečná bouře, na Yucatánu a Ostrovech liják | hodí se na přepadení |
| **Smečka** | Občas | 15 s | 4 vlci, na Velmi často 6, projdou kolem kraje základny a za 90 s se usadí jinde | vojáci, zvon |
| **Nájezdníci** | Často | 25 s | podle nejvyššího věku na mapě 3, 4, 6 nebo 8 mužů jde na vesničany a krajní budovy, po 90 s utečou | za každého zabitého 15 zlata, za celou bandu navíc 60 |
| **Tornádo** | Velmi často | 12 s | 40 s jde rychlostí vesničana po dráze, která je celá vidět předem. Jednotka ztratí 15 HP, odletí o 3 až 5 dlaždic a 2 s leží, budova ztratí 30 %, loď 25 % | uhnout z dráhy, k Town Center blíž než na 6 dlaždic nejde |

**Chobotnice** není událost. Od úrovně Často hlídá na Pobřeží a Ostrovech od 5. minuty jedno hluboké místo s rybami, od mapy 120 dvě, a bubliny ji prozradí.
Loď, která je do 4 dlaždic od ní 8 sekund, chytí a za 20 s ji stáhne. Pustí ji, když chobotnici někdo ubere 100 z 300 HP.
Za zabití je 200 zlata, nová přijde za 4 minuty. Transport s nákladem nechá být.
Když jsou události Jen dobré nebo Jen na pohled, není.

Smečka, nájezdníci, tah zvěře, kupec, žoldák ani meteorit na Ostrovech nejsou.

### Dobré události
| Událost | Od | Co se stane |
|---|---|---|
| **Duha a vláha** | po bouřce | v polovině případů, 90 s nesou všechna pole o 25 % rychleji |
| **Tah zvěře** | Občas | 8 srn přejde přes střed mapy |
| **Poutníci** | Občas | 2 vesničani se přidají k tomu, kdo k nim první dojde, i nad strop populace. Na Ostrovech čekají u každého zvlášť |
| **Vrak** | Občas | 3 hromádky po 60 zlata na břehu, Pobřeží, Řeky a Ostrovy |
| **Velryba** | Občas | 600 jídla na mělčině, pomalu se kazí, Pobřeží a Ostrovy |
| **Kupec** | Často | jde 3 minuty přes mapu. Čí voják je do 6 dlaždic, dostává 1 zlato za sekundu. Kdo ho okrade, má hned 150, ale příští nájezdníci jdou na něj |
| **Žoldák** | Často | silný voják u ohně, kdo první zaplatí 80 zlata, tomu patří |
| **Meteorit** | Často | 12 s předem je vidět, kam dopadne, vždycky daleko od základen. Zůstanou 3 dlaždice po 400 zlata |

### Legendární místa
Stojí na mapě od začátku a hráč je musí najít. Na velikosti 60 jsou dvě, na 90 tři, na 120 čtyři a na větších pět, pokud jich Ráz tolik dovolí. Na Ostrovech je jedno,
na prostředním ostrově. Všem jsou podobně daleko, nejblíž 14 dlaždic od Town Center, a každé je na mapě jen jednou. Vojáci na nic z toho sami neútočí.

- **Obětiště** patří bohovi podle krajiny: Zeus (Arábie), Poseidon (Pobřeží, Ostrovy), Kukulkan (Yucatán), jinde Perun. Oběť přinese vesničan nebo mnich
  a platí se, až když dojde. Bůh pak 90 s žehná: za 200 jídla vesničané těží a staví o 15 % rychleji, za 200 dřeva se budovy samy opravují o 1 % za 2 s,
  za 100 zlata se jednotky léčí o 1 HP za sekundu. Další oběť, od kohokoli, vezme až 2 minuty po poslední.
- **Hněv a obr.** V nabídce je napsaná šance, že se bůh urazí: první oběť 10 %, každá další téhož hráče o 20 % víc. Na toho, kdo ho urazil, pošle obra.
  Když do 14. minuty nikdo neobětuje, přijde obr sám. Dřív než v 8. minutě nepřijde nikdy, za zápas nejvýš jednou a bez obětiště vůbec.
  Země se třese 30 s předem. Má 900 HP a ránu za 25 kolem sebe, odejde po 90 s nebo po stropu škod. 500 zlata si rozdělí ti, kdo ho skolili,
  podle toho, kolik mu kdo ubral.
- **Trojský kůň** (300 HP) nikomu nic neudělá, dokud ho někdo nerozbije. Je v něm 250 zlata, nebo 5 vojáků a pod nimi 100 zlata, půl na půl.
  Vojáci uvnitř zhruba po 12 s zaťukají, slyší to jen ten, kdo má někoho do 4 dlaždic. Minuta ticha znamená zlato.
- **Excalibur** zkusí pěší voják vytáhnout: 5 s, šance 8 %, každý jen jednou a hráč jednou za minutu. Komu se to povede, je hrdina se jménem, má o polovinu
  víc zdraví a útoku a mnich ho nepřemluví. Když padne, meč je zpátky v kameni.
- **Stonehenge:** kdo má u kamenů jednotku a žádný nepřítel tam není, vidí 15 dlaždic kolem. Spojenci se počítají dohromady.
- **Saň** spí v jeskyni na zlatě. Vzbudí ji zásah, nebo když je někdo déle než 3 s do 2 dlaždic. Má 1200 HP, plive oheň na 4 dlaždice, honí nejdál 12 dlaždic od jeskyně
  a po minutě klidu se vyléčí a usne. Zůstanou po ní 4 hromádky po 200 zlata a jiná už nepřijde.

**Krysař** přijde jednou mezi 6. a 15. minutou k jednomu hráči. Obchází základnu a odvádí až 8 ovcí a krocanů, a když žádné nejsou, tak 3 nečinné vesničany.
Stačí k němu poslat vojáka a uteče, jinak je po minutě pustí sám. Nikdo při tom neumře.

**Výjevy** jsou jen na okrasu: Nessie, Ikaros, Don Quijote u mlýna a Blaničtí rytíři v mlze. Přicházejí od 3. minuty nejmíň po 4 minutách, každý nejvýš jednou.
Vidí je jen ten, kdo se tam zrovna dívá, a kdo má v systému omezené animace, nevidí nic.

### Počítačový soupeř
Ví o přírodě jen to, co by na jeho místě věděl člověk. Rozdíly jsou v `shared/src/sim/ai/profile.ts`.

| | Začátečník, lehký | Střední | Těžký |
|---|---|---|---|
| Uhne blesku a tornádu | ne | vesničané | všichni |
| Hasí hořící budovu | ano | ano | ano |
| Zažene krysaře | ne | ano | ano |
| Poutníci, vrak, meteorit, velryba | jen u základny | po celé mapě | po celé mapě |
| Žoldák, kupec | ne | najme žoldáka | najme žoldáka, hlídá kupce |
| Obětiště | ne | ne | nejvýš dvakrát, jen z přebytku |
| Saň | nechá být | nechá být | když má aspoň 25 vojáků, je klid, nechodí obr a vychází mu to |
| Před obrem a vzbuzenou saní vesničané utečou | ano | ano | ano |

Na Ostrovech neobětuje nikdo, k obětišti se tam dá jen lodí. Koně, Excalibur a Stonehenge nechává být každý.
Proti vlkům a nájezdníkům se brání jako proti jinému útoku. Na obra jde vojsko společně a jen tehdy, když ho podle odhadu skolí dřív, než se nasytí. Jinak se mu vyhne
u Town Center. Ke spící sani nikdo nechodí pracovat a vojsko ji obchází.

## Populace
5 základ + 5 za každý hotový dům, strop si volí místnost: 100, 200 (výchozí) nebo 300 (`state.maxPop`). Počítají se i jednotky ve frontě a schované.
Zrušení výcviku vrátí celou cenu.

## Boj
`poškození = max(1, max(0, útok − brnění proti danému typu) + bonusy proti třídám)`

- Nečinný voják napadne nepřítele v dohledu, jednotky mají přednost před budovami. Dál než 12 dlaždic sám nepronásleduje.
- Napadený se brání. Vesničan se od práce vzdálí nejvýš 4 dlaždice a pak se k ní vrátí. Nečinní vojáci do 9 dlaždic přijdou na pomoc.
- Kdo jde na rozkaz, útoku si nevšímá. Útok za pochodu cestou bojuje a pak pokračuje.
- Každý bojující má u cíle vlastní místo. Na koho nezbylo, čeká opodál.
- Střela letí na místo, kde cíl byl, takže se jí dá uhnout. S balistikou míří před něj. Náhoda je součást stavu hry.
- Kameny zraní všechny kolem, ke kraji o polovinu méně, a i vlastní. Šíp škorpionu projde celou řadou.
- Lučištníci a další střelci před nepřítelem zblízka mezi výstřely couvají, nejvýš 8 dlaždic. Na rozkaz hráče stojí a střílí.
- Kdo má minimální dosah, od bližšího nepřítele ustoupí. Trebuchet střílí jen rozložený.
- Beranidla a trebuchety si samy vybírají jen budovy. Zdi napadnou vojáci až jako poslední, nebo když stojí v cestě.
- **Mnich** léčí kolem sebe a přetahuje cizí jednotky na 9 dlaždic: od 4. sekundy čtvrtinová šance každou sekundu, v 10. jistě.
- **Town Center střílí**: šíp za 5 poškození každou sekundu na 6 dlaždic. Poškození dopadne až se šípem.
- Pět úvodních jednotek ho nezboří. Osmnáct vojáků, které slušný hráč nacvičí kolem 5. minuty, už ano.

## Rychlost hry
Vybírá ji zakladatel před zápasem: velmi pomalá (0,5×), pomalá (0,75×), běžná, rychlá (1,5×) a velmi rychlá (2×). Mění jen, jak rychle plyne
čas, pravidla a výsledky zůstávají stejné. Hodiny nahoře ukazují herní čas.

## Mlha války
V místnosti se volí mapa na začátku: **neznámá** (výchozí), **známý terén** (krajina je vidět, soupeř ne), nebo **všechno odkryté**.

- Neprozkoumané je černé. Kde už hráč byl a teď tam nevidí, je krajina ztlumená a cizí budovy jsou tak, jak je viděl naposledy.
- Každá jednotka a budova vidí na svůj dohled, staveniště jen dlaždici kolem sebe. Spojenci výhled sdílejí, s výpovědí to končí.
- Napadnout jde jen to, co je vidět. Na zapamatovanou budovu se vyrazí útokem za pochodu.
- Kdo zmizí z dohledu na 3 sekundy, toho jednotky přestanou honit.
- Na neznámém místě se nedá stavět.
- Kdo vypadl, vidí všechno, po zápase také ostatní.

## Konec hry
Kdo přijde o poslední hotové Town Center nebo se vzdá, prohrál a jeho jednotky zmizí. Ostatní hrají dál, poslední vyhrává.
Když jsou všichni živí navzájem spojenci, vyhráli společně. V pevném týmu vyhrává i ten, kdo už padl.
Když má zápas zapnuté `wonders`, vyhraje i ten, kdo postaví div a 5 minut ho ubrání.

## Spojenci
Režim se volí v místnosti: každý sám, dva týmy, lidé proti počítačům, vlastní týmy (až čtyři). Když zakladatel
vypne „Zamčené týmy“, vztahy se za hry mění v panelu F4, a to v každém režimu (dál „volná diplomacie“).

- **Dva týmy:** na výběr je jen Tým 1 a Tým 2 pro dva až osm hráčů. Kdo přijde, dostane se do menšího. Týmy nemusí být stejně
  velké, místnost na to jen upozorní.
- Spojenectví vzniká souhlasem obou, nabídka platí 30 s, po odmítnutí jde zopakovat za minutu.
- Zrušení dá 45 s výpovědi: ještě se neútočí a brány jsou průchozí, ale už si nepomáhají. Po začátku války jde nová dohoda za 2 minuty.
- Spojenci na sebe neútočí, projdou si odemčenými branami, brání se, léčí se a opravují si budovy. Kameny zraní i spojence.
- S tržištěm jde spojenci poslat 100 nebo 500 surovin, odesílatel platí 30 % navíc.
- Dohoda, po které nezbude nepřítel, končí smírem. S volbou „jen jeden hráč“ poslední spojenci dostanou výpověď.

## Skóre
Ceny jsou prosté součty surovin. O vítězi skóre nerozhoduje, součet všech ukáže tlačítko Skóre nad minimapou. Z čeho se
skládá soupeřovo, je vidět až po zápase.

- **Boj**: 0,2 × cena zničených nebo přetažených nepřátel, počítá se poslední zásah.
- **Ekonomika**: 0,1 × suroviny donesené do skladu.
- **Aktivita**: 0,2 × cena technologií a věků + 0,1 × cena postavených budov bez vlastnoručně zbořených + 1 za minutu práce vesničana
  + 10 za procento prozkoumané mapy, i na odkryté mapě.

## Brňané a Pražáci
Zvláštnosti, které nejsou jen číslo v tabulce, jsou v `shared/src/sim/customs.ts`: zvony každých 11 minut, kulička z orloje,
rozkopaný štatl, turisté, náplava, apoštolové každých 10 minut, vyhazování z budov a derby. Čísla jsou v `docs/plan/11` a `12`.

## Počítačový soupeř na vodě
| | Lehký | Střední | Těžký |
|---|---|---|---|
| Přístavů nejvýš | 1 | 1 | 2 |
| Rybářských lodí nejvýš | 2 | 5 | 10 |
| Válečných lodí nejvýš | 1 | 4 | 8 |
| Transportů najednou | 1 | 2 | 2 |
| Loď na průzkum od | 5:30 | 3:30 | 2:30 |

- Na ostrovech najde nepřítele lodí, naloží vojsko a vyloží ho na břeh mimo dostřel Town Center. Další vlny vozí stejně.
- Těžký posílá válečné lodě i na cizí přístavy.
- Na pobřeží staví přístav, jen když blízko zná dost ryb, vojsko posílá po souši. Na mapách bez moře lodě nestaví.
- Kdo na ostrově nemá suroviny ani loď a pět minut nemůže nic změnit, vzdá se, pokud nemá spojence.
- Střední vycvičí jednoho mnicha, těžký až tři: léčí a přetahují drahé jednotky. S velkým výsadkem plují nejvýš dva a drží se za vojskem.
- Mnichy posílá i pro relikvie, o kterých ví, když u nich není nepřátelský voják ani dostřel cizí budovy a nejsou blíž k nepříteli.
- Těžký postaví až dvě věže tam, kde na něj někdo útočil.
- Střední a těžký loví srny a ke stádu si postaví mlýn. Kance u skladu složí pět vojáků, vesničany na něj neposílají.
- Těžký hledá místo na hrad až 24 dlaždic od základny. Hradby nestaví.
- Nabídku spojenectví posuzuje podle toho, co viděl. Zbytek cizí síly odhaduje.
- Ve volné diplomacii střední a těžký sám nabídne spojenectví, když ho nejsilnější soupeř přerostl skoro o třetinu
  a je silnější i než ten, komu nabízí. Témuž hráči jednou za šest minut a nejvýš třikrát za zápas.

## Mapy
Osm typů (`MAPS` v `shared/src/match.ts`), velikosti 60, 90, 120, 150, 180 a 210, dva až osm hráčů. Pátý a další hráč má základnu
uprostřed strany mapy, proto je pro víc než čtyři nejmenší velikost 120, v Temném lese 150 (`minSize`). Recepty jsou v `shared/src/data/maps.ts`.

- Každá základna má kolem sebe totéž, jen pootočené: dva lesy, keře, zlato, kámen a pár osamocených stromů do 10 dlaždic.
- Zlato, kámen a keře mimo základny leží souměrně, část přímo uprostřed.
- Na souši vede cesta mezi všemi základnami i ke každému ložisku. Kde by nebyla, generátor ji prošlápne nebo udělá brod.
- Brod (`shallow`) jde přejít, stavět se na něm nedá. Na Řekách suroviny nezahradí cestu od brodu k základně na jeho břehu.
- Ostrovy nejsou propojené, vojsko se vozí transportní lodí.
- Temný les pro víc než dva hráče chce aspoň mapu 90 (`minSize`).

## První zápas a průvodce

Tlačítko **První zápas** v menu spustí hned hru na malé Arábii proti jednomu počítači pro začátečníky. Kdo ještě nikdy nevyhrál, má ho jako hlavní tlačítko. Po první výhře se přesune dolů a průvodce se vypne.

Průvodce je panel vpravo nahoře. Ukazuje jeden cíl, jak na něj, kolik zbývá a kolik surovin chybí. Na mapě označí, koho vybrat nebo kam kliknout, a v panelu příkazů rozsvítí správné tlačítko. Nic nezamyká: cíl je splněný, jakmile to platí ve hře, a kdo je napřed, hotové přeskočí. Panel jde sbalit (−), vypnout (×) a zapnout v nastavení. Po síti není.

Cílů je 19: ovce, 6 vesničanů, dům, sklad dřeva, 4 lidi na dřevo, 10 vesničanů, mlýn, feudální věk, farma, 3 lidi na zlato, 5 vojáků, 8 farem, 20 vesničanů, střelnice, zbrojnoši, průzkum, 25 vojáků, útok a zboření Town Center. Když vojsko padne pod 10, průvodce se vrátí k jeho stavění.

Vedle cílů občas poradí: někdo přes 20 s stojí, není místo pro další lidi, přes 800 jedné suroviny leží ladem, útočí soupeř, poblízku je kanec. Každá rada zazní nejvýš dvakrát.

Ceny, klávesy a jména berou texty z tabulek (`client/src/guide/goals.ts`). `tests/guidePlay.test.ts` podle průvodce odehraje celý zápas. Kdo přidá cíl nebo změní začátek hry, ať ho pustí.

## Ovládání
| Akce | Ovládání |
|------|----------|
| Výběr | levý klik na jednotku nebo budovu / tažení rámečkem (jen vlastní jednotky), Shift přidá nebo ubere. Dvojklik nebo Ctrl + klik vezme všechny stejné na obrazovce, rámeček dá přednost vojsku |
| Prohlížení | levý klik na cizí jednotku, budovu, zvíře, strom nebo ložisko ukáže, co o nich víš. Rozkazy nedostávají, u soupeře jsou čísla bez jeho vylepšení |
| Skupiny | Ctrl nebo Alt + 1–9 uloží, Shift + číslo přidá, číslo vybere, dvakrát rychle přesune kameru |
| Zkratky | `H` Town Center, `.` nečinný vesničan, `,` nečinný voják, `Q W E R T / A S D F G / Z X C V` pole panelu, `Delete` rozpustit nebo zbořit, mezerník poslední událost, `P` pauza (zapne i zruší ji kdokoli, kdo ještě hraje), `F1` nápověda, `F2` přehled národů, `F4` diplomacie, `F10` nabídka, `Esc` zrušit |
| Pohyb | pravý klik na zem |
| Těžba | pravý klik vesničanem na zdroj nebo vlastní pole |
| Lov, porážka ovce | pravý klik vesničanem na zvíře |
| Transport | pravý klik vojskem na loď naloží, pravý klik naloženou lodí na břeh vyloží |
| Útok | pravý klik na nepřítele |
| Výcvik, výzkum, stavba | panel vlevo dole, každá věc má pevné pole. `V` listuje stavbami: hospodářské, vojenské, hradby. S vojskem je na `V` hlídka. Shift + klik staví další po řadě, `Esc` nebo pravý klik zruší |
| Zdi | tah myší odkud kam, náhled ukáže počet dílků a cenu. Brána jde postavit do vlastní zdi, pole se samo přisune k mlýnu |
| Zámek brány | tlačítko v panelu vybrané brány, platí pro všechny vybrané |
| Kamera | šipky (WASD jde zapnout v nastavení) / okraje obrazovky / prostřední tlačítko |
| Zoom | kolečko |
| Kurzor | ukazuje, co udělá pravý klik (těžit, útočit, opravit, schovat, léčit, přemluvit, nelze) |
| Minimapa | klik nebo tažení = přesun kamery, pravý klik = rozkaz |
| Útok za pochodu, stop | `Z` a klik na cíl, `X` |
| Hlídka | `V` s vybraným vojskem a klik na druhý konec trasy |
| Postoje, doprovod | s vybraným vojskem `Q` útočný, `W` obranný, `E` stát na místě, `R` neútočit, `T` a klik na chráněného. Platný postoj je v panelu zelený, u smíšeného výběru čárkovaně |
| Formace | s vybraným vojskem `A` řada, `S` čtverec, `D` rozestup, `F` křídla. Podruhé srovná rozházené, srovnaným ji zruší |
| Útok na zem | `G` s vybraným mangonelem, dělem nebo dělovou galeonou a klik na místo |
| Rozkazy za sebou | Shift + pravý klik, u útoku za pochodu a hlídky Shift + levý klik, i na minimapě |
| Shromaždiště | pravý klik s vybranou budovou, která cvičí. Na surovině, vlastní ovci, srně nebo zabitém zvířeti se vesničani rovnou pustí do práce, k živému kanci jen dojdou |
| Pomoc se stavbou, oprava | pravý klik vesničanem na vlastní rozestavěnou nebo poškozenou budovu nebo na Golema |
| Posádka | pravý klik na Town Center, věž, hrad nebo vůz, do ostatních budov Alt + pravý klik. `C` zamíří schování nebo vypustí všechny ven |
| Vypustit jednoho | klik na jeho obrázek v panelu budovy, se Shiftem všechny stejné |
| Zvon | `Z` s vybraným Town Center, podruhé zpátky do práce |
| Mnich | pravý klik na vlastního zraněného léčí, na cizí jednotku přemlouvá |
| Legendární místo | levý klik ukáže, co to je. Pravý klik pěším vojákem na Excalibur ho zkusí vytáhnout, na Stonehenge se jednotky postaví mezi kameny |
| Oběť | levý klik na obětiště, nebo pravý klik vesničanem či mnichem, otevře nabídku. Teprve v ní se vybere, co obětovat |
| Trojský kůň, saň | pravý klik vojskem zaútočí |
| Kupec | pravý klik vojákem ho doprovodí, Alt + pravý klik okrade |
| Žoldák, krysař | pravý klik jednotkou žoldáka najme, pravý klik vojákem krysaře zažene |
| Relikvie | pravý klik mnichem na relikvii ji zvedne, pravý klik na vlastní klášter ji uloží |
| Tržiště | horní řada kupuje, prostřední prodává po stovce, se Shiftem pětkrát |
| Věk | tlačítko nahoře ukazuje postup, klik vybere Town Center |
| Fronta | jednotky i výzkumy, Shift = pět jednotek najednou, klik na obrázek zruší a vrátí cenu |

Jednotky a budovy jsou v tabulkách `shared/src/data/units.ts` a `buildings.ts`, ostatní čísla v `shared/src/constants.ts`.
