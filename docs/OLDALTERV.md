# MAGNUM ROBOTICS · Oldalterv és elrendezés

**Döntésre előkészített váz · 01**  
A HexaLab 358/24.11.2026 ajánlatának 4., 5.5., 7. és 8. fejezete adja a tartalmi keretet. A négy oldaltípus és a mobil- és asztali változat az ajánlat része. A méretek, az elrendezés, az URL-ek, a mintaszövegek és a bemutatott adatok saját tervezési javaslatok. Az eredeti, hivatkozott követelményjegyzék nincs a csomagban.

[Áttekintő a nyolc képpel](../START.html) · [Kattintható oldalváz](../elozetes/index.html) · [Követelmények és próbák](FUNKCIOK.md)

## 1. Milyen utat jár be a látogató?

| A látogató helyzete | Útvonal | Sikerfeltétel |
|---|---|---|
| Ismeri a robot típusát | Acasă → Roboți → keresés és szűrés → Detalii → Solicită ofertă | A terméknév már szerepel az ajánlatkérésben. |
| A feladatot ismeri | Acasă → az öt irány egyike → megfelelő robot → Solicită demonstrație | Az űrlapban a robot és a bemutató mód is helyes. |
| Megoldást keres saját területére | Aplicații → terület → probléma és előnyök → ajánlott robot vagy helyi űrlap | A terület a helyi űrlapon előre kiválasztott. Robot megadása opcionális. |
| Egyedi megoldást keres | Soluții & servicii → szolgáltatás → kapcsolatfelvétel | Az adott szolgáltatáshoz illő kérésfajta nyílik. |
| Rögtön írna | Fejléc → Solicită ofertă vagy Contact | Ajánlatot vagy általános kapcsolatot termék nélkül is kérhet. |

**Két eltérő rendezés** működik ugyanarra a katalógusra. A kategória azt írja le, mit csinál az eszköz. Az alkalmazás azt, hol használják. A szállítórobot ezért egy kategóriában és több alkalmazási oldalon is megjelenhet, ugyanazzal az adatlappal.

## 2. A reszponzív rács

| Képernyő | Hasáb | Oldalsó margó minimuma | Hasábköz | Szakasz belső függőleges térköze |
|---|---:|---:|---:|---:|
| 1120 px-től | 12 | 48 px | 24 px | 72 px |
| 720–1119 px | 8 | 32 px | 20 px | 54 px |
| 371–719 px | 4 | 20 px | 16 px | 40 px |
| 320–370 px | 4 | 14 px | 16 px | 40 px |

Középre zárt, legfeljebb **1248 px** széles tartalom. A 1440-es asztali nézetben kétoldalt 96 px marad, egy hasáb 82 px. A 390-es nézetben 350 px a tartalom szélessége. A fejléc, a törzs és a lábléc azonos igazítási pontokat használ. A széles háttérszínek kifuthatnak a képernyő széléig.

- Azonos súlyú párok asztalon 6 + 6, tableten 4 + 4, mobilon 4, majd 4 hasábot foglalnak el.
- A 5 + 7 és 7 + 5 párok tableten 4 + 4 arányra váltanak. A 4 + 8-as kapcsolatfelvétel tableten 3 + 5. Mobilon minden mezőcsoport egymás alá kerül.
- Termékek és alkalmazások soronként 3, 2, majd 1 kártyával jelennek meg. A főoldali öt irány saját belső rácsot kap. Soronként 5, 3, majd 2 kártya fér el. Az utolsó sor balra zár.
- A fejlécben 1120 px alatt összecsukható menü marad. Az ajánlatkérő gomb mindig elérhető. A főmenü sorrendjét az F01 rögzíti.
- A felső sötét sáv kizárólag az értékeléshez készült. A **Grilă** kapcsoló a tényleges rácsot vetíti az oldalra. A mellette lévő lista nézetet vált. Az éles oldalról ez a sáv lekerül.

A közös méretek a `src/styles/base.css` elején találhatók. A jelenlegi betű, vonalak, robotábrák és színek az arányok bemutatására szolgálnak. Claude az arculatot, a képi világot, a tipográfiát, a színeket, a komponensek megjelenését és az interakciók vizuális visszajelzéseit tervezi.

## 3. A négy jóváhagyandó oldal

### 01 · Főoldal · Acasă

[Váz](../elozetes/ro/index.html) · [1440](kepek/01-kezdolap-1440.png) · [390](kepek/01-kezdolap-390.png) · F01–F04, F07

**Cél** — a látogató néhány másodperc alatt értse, milyen feladatokban segítenek a robotok, és választhasson a katalógus és az ajánlatkérés között.

| Sorrend | Tartalom és viselkedés | Elrendezés |
|---|---|---|
| 1 | Egy H1, rövid magyarázat, **Descoperă roboții** és **Solicită ofertă**, kép vagy videó | 6 + 6. Mobilon a szöveg és a két gomb megelőzi a médiát. |
| 2 | Öt irány, mindegyikhez rövid cím, kép és saját részoldal | Öt egyenlő kártya a teljes szélességen. |
| 3 | Három alkalmazás, képpel, névvel és egymondatos helyzetleírással | Közös alkalmazáskártya, új elemnél új sor. |
| 4 | Kiemelt robotok a katalógusból | Csak a publikált és kiemelt elemek. Üresen a teljes szakasz kimarad. |
| 5 | **Cum lucrăm** és a szolgáltatások felé mutató hivatkozás | A mintában három lépés van. A lépések üzleti tartalma jóváhagyandó. |
| 6 | Projektindítás, majd közös lábléc | A gomb projekt típusú űrlapot nyit. |

**Próba** — a két elsődleges útvonal célja már az első képernyőn érthető. Minden irány, alkalmazás és kiemelt termék saját oldalra nyílik.

### 02 · Kategória · Livrare și transport

[Váz](../elozetes/ro/roboti/categorie/livrare/index.html) · [1440](kepek/02-kategoria-1440.png) · [390](kepek/02-kategoria-390.png) · F03, F07–F08, F12–F14

**Cél** — a kiválasztott irányon belül könnyű legyen terméket választani és átjutni az adatlapra.

1. Morzsamenü, kategórianév és rövid leírás balra, kategóriakép jobbra, 7 + 5 hasáb. Mobilon a cím kerül felülre.
2. Kategóriaváltó, aktív irány és visszaút a teljes katalógusra. A szállítási mintában külön alkategória-szűrő válik elérhetővé. A [takarítási példában](../elozetes/ro/roboti/categorie/curatenie/index.html) ez a mező kimarad.
3. Keresés, típus, felhasználási terület és funkció. A kategória maga az útvonalból adott. A teljes katalógusban külön negyedik szűrő a kategória.
4. Találatszám, alaphelyzet, termékrács, majd projektindítás. Kevés terméknél megmarad a normál kártyaszélesség.
5. A kártya elemei kép, kategória, név, összefoglaló, **Detalii**, **Solicită ofertă**. A kép és a név is az adatlapra visz.

**Próba** — két találatból lehessen egyet és nullát előállítani. A visszaállítás a kategóriában marad. Az üres állapot kínáljon kiutat. Mobilon a kiválasztott szűrőérték visszanézhető legyen.

### 03 · Termék · Robot de livrare cu tăvi modulare

[Váz](../elozetes/ro/roboti/robot-de-livrare/index.html) · [1440](kepek/03-termek-1440.png) · [390](kepek/03-termek-390.png) · F09–F11, F14–F16

**Cél** — a műszaki tartalom áttekintése után az érdeklődő az adott termékkel folytathassa.

1. Fent morzsamenü és kategória-visszalépés. Asztalon balra 6 hasáb galéria, jobbra 6 hasáb kategória, terméknév, leírás és három művelet. Mobilon a névvel és a gombokkal kezdünk, ezt követi a galéria.
2. Az elsődleges **Solicită ofertă** mellett **Solicită demonstrație** és **Discută un proiect**. Mindhárom a termékazonosítót és a kérés típusát viszi át. A második és harmadik művelet kapjon eltérő vizuális hangsúlyt.
3. Előnyök és műszaki táblázat. Asztalon 5 hasáb szöveg, 1 hasáb lélegzetnyi hely, 6 hasáb táblázat. Mobilon törhető címke és érték. A sorok száma változó.
4. Változatok, tartozékok és konfigurációk adatok szerint. A rövid [szenzorpéldán](../elozetes/ro/roboti/senzor-de-proximitate/index.html) mindhárom szakasz kimarad.
5. A szállítórobotnál megjelenik egy mintamárka, SKU és telepítési sor, továbbá a videó és a PDF helye. A szenzornál ezek a blokkok kimaradnak. Élesben a hiányzó fájlok teljes blokkját el kell hagyni. A kódok és a megerősítésre váró mezők szabályait az F10 és F14 rögzíti.
6. Kapcsolódó alkalmazások és megismételt bemutatókérés. A galéria három gombja a vázban a nézetváltást mutatja.

**Próba** — mindhárom gomb után ellenőrizd a terméket és a kéréstípust. A hosszú és a rövid adatlap ugyanabból a sablonból épüljön. A műszaki adatok 320 px szélességen is olvashatók legyenek.

### 04 · Alkalmazás · Hoteluri

[Váz](../elozetes/ro/aplicatii/hoteluri/index.html) · [1440](kepek/04-alkalmazas-1440.png) · [390](kepek/04-alkalmazas-390.png) · F04, F07, F15–F16

**Cél** — az érdeklődő felismerje a saját helyzetét, majd robotot válasszon vagy a feladatot írja le.

1. Terület neve, rövid helyzetleírás, ugrás a helyi űrlaphoz és munka közbeni kép, 5 + 7 hasáb.
2. A megoldandó probléma és az előnyök párban, 5 + 7 hasáb. Mobilon előbb a probléma, majd a lehetséges eredmények.
3. A termék kapcsolatlistájából származó publikált robotok. Ha nincs ilyen, az érdeklődés lehetősége akkor is marad.
4. Rövid útmutató 4 hasábon, beágyazott űrlap 8 hasábon. A projekt és a terület előre kijelölt. A forma a saját szélessége szerint vált egyoszloposra.

**Próba** — a felső gomb az oldalon belül a megfelelő űrlapra ugrik. Hibás e-mail után javítható a megadott adat. A szimulált sikertelen próbát követően a beírt szöveg megmarad.

## 4. A közös rendszerből épülő további oldalak

| Útvonal a /ro/ alatt | Cél és szükséges tartalom | Átvétel |
|---|---|---|
| [roboti/](../elozetes/ro/roboti/index.html) | Teljes katalógus, kereső és négy kombinálható szűrő, találatszám, termékek, ajánlatkérés. | Az F07 és F12–F13 szerint a szűrők együtt is működnek. |
| [aplicatii/](../elozetes/ro/aplicatii/index.html) | A három terület közötti választás. Cím, bevezető, képes kártyák és projektindítás. | Minden kártyáról a hozzá tartozó területre jutunk. |
| [servicii/](../elozetes/ro/servicii/index.html) és részoldalak | Aktív szolgáltatások, név, összefoglaló, kérdéslista és kapcsolatfelvétel. | A hat előkészített sablonpéldány külön kapcsolható. A mintában mind aktív. |
| [despre-noi/](../elozetes/ro/despre-noi/index.html) | Bemutatkozás, csapatkép helye, munkamenet és kapcsolatfelvétel. | Csak jóváhagyott cégállítások kerülhetnek a végleges oldalra. |
| [contact/](../elozetes/ro/contact/index.html) | Kapcsolati adatok, adatvédelem, négyféle megkeresés és a kérésenként változó mező. | Termékkel és termék nélkül is végigjárható az F15–F16 szerint. |
| [confidentialitate/](../elozetes/ro/confidentialitate/index.html), [cookie/](../elozetes/ro/cookie/index.html), [date-legale/](../elozetes/ro/date-legale/index.html) | Olvasható dokumentum, kapcsolódó jogi oldalak, elérhetőség a láblécből. | A végleges szöveg MAGNUM-anyag. A cookie-beállításokat a hozzájárulási megoldással együtt kell megtervezni. |

**Összesen** 29 tartalmi útvonal a hat bekapcsolt szolgáltatással. A gyökérben lévő második nyitófájl az offline belépést könnyíti. Az éles rendszerben egyetlen indexelhető román kezdőlap legyen.

## 5. Mit kell most átadnia Claude-nak?

- Négy szerkeszthető, teljes hosszúságú látványterv, mindegyikhez asztali és mobilváltozat. A tablet a reszponzív működés ellenőrzésére szolgál.
- Közös vizuális szabályok és komponensminták. Legyen példa a mobilmenüre, az aktív szűrőre, az üres találati listára, a galériára, az űrlaphibára, várakozásra, sikerre, újrapróbálásra és a hozzájárulási sávra.
- A képi anyagok listája oldalanként, javasolt kivágással, mobil fókuszponttal és a hiányzó ügyfélanyagok megjelölésével. A robotok valós megjelenését és a gyártói arculatot csak hiteles forrásból szabad véglegesíteni.
- Az első módosítási körben a hierarchiát, az olvashatóságot és a vizuális irányt ellenőrizzük. A másodikban az elfogadott észrevételeket, a mobilnézeteket és az állapotokat. A visszajelzéseket verziónként kell rögzíteni. A megvalósítás a MAGNUM kifejezett tervjóváhagyását követi.
