# MAGNUM ROBOTICS · Funkcionális specifikáció

Forrás a HexaLab 358/24.11.2026 számú ajánlata. A §-hivatkozások az ajánlat fejezeteire mutatnak. A cél, hogy a látogató feladat vagy robot alapján megtalálja a megfelelő megoldást, és a kiválasztott termékre vagy alkalmazásra vonatkozó megkeresést indítson.

**A design átadásakor** az F01–F16 szerinti látogatói útvonalakat és állapotokat kell megtervezni. A négy jóváhagyandó látványtervet az F27 sorolja fel. A mintatartalom a tördelést és a működést szemlélteti. A végleges termékállításokat, adatokat és médiát a MAGNUM hagyja jóvá. **Az éles rendszerhez** az F17–F26 követelményei is tartoznak. Az átvételi próbák javasolt ellenőrzési lépések.

## 1. Oldalak és látogatói útvonalak

| Azonosító | Ajánlati vállalás | Átvételi próba |
|---|---|---|
| F01 · §4, §8.2 | Önálló, román nyelvű weboldal. Főmenü sorrendben **Acasă · Roboți · Aplicații · Soluții & servicii · Despre noi · Contact**. Fő művelet a **Solicită ofertă**. | Mobilon és asztali nézetben mind a hat cél elérhető. A látogató minden főoldaltípusról eljut az ajánlatkéréshez. A publikus felületről kimarad az ár, a kosár, a fizetés és az automatikus készletüzenet. |
| F02 · §4 | A nyitóképen vagy videón a **Descoperă roboții** és a **Solicită ofertă** két külön célt szolgál. Az oldalon öt tevékenységi irány, alkalmazási területek, kiemelt robotok és a **Cum lucrăm** szakasz szerepel. | Az első gomb a katalógust, a második az ajánlatkérést nyitja. Mind az öt irány saját oldalra visz. A kiemelés visszavonása után a termék a katalógusban továbbra is szerepelhet. |
| F03 · §4, §8.2 | Öt irányhoz öt kategóriaoldal. A kategóriák, alkategóriák, sorrendjük és a termékek besorolása adatokból szerkeszthető. | Kategóriára lépve az adott irányhoz tartozó publikált termékek látszanak. Egy termék átsorolása után a kártya, a termékoldal és a szűrő ugyanazt a kategóriát mutatja. |
| F04 · §4, §8.2 | Az **Aplicații** gyűjtőoldalról három induló alkalmazásoldal nyílik. Mindegyiken szerepel a megoldandó probléma, az előnyök, a kapcsolódó robotok és egy űrlap. | A látogató az alkalmazásból eljut egy ajánlott robothoz, vagy rögtön érdeklődhet az oldalról. Új alkalmazás a meglévő sablonból felvehető. |
| F05 · §4, §8.2 | A szolgáltatások gyűjtőoldalához előkészítendő a tanácsadás, bemutató, telepítés, oktatás, szerviz és bérlés aloldala. Mindegyik külön kapcsolható. | Egy kikapcsolt szolgáltatásra a publikus navigáció és a gyűjtőoldal sem hivatkozik. Visszakapcsoláskor a jóváhagyott tartalmával elérhető. |
| F06 · §4, §8.2–8.3 | Bemutatkozás, kapcsolat, adatvédelmi tájékoztató, sütitájékoztató és jogi adatok. | A **Despre noi** és a **Contact** a főmenüből elérhető. A láblécből megnyitható mindhárom jogi oldal. Az éles szövegek és elérhetőségek a MAGNUM jóváhagyott anyagaival egyeznek. |

## 2. Katalógus és termékadatlap

| Azonosító | Ajánlati vállalás | Átvételi próba |
|---|---|---|
| F07 · §4, §8.2 | Kereshető katalógus hat induló termékkel. Szűrés típus, felhasználási terület, funkció és kategória szerint. Minden kártyán fotó, név, rövid leírás, kategória, **Detalii** és **Solicită ofertă**. | A találatok a keresésnek és az aktív szűrőknek egyaránt megfelelnek. A **Detalii** a megfelelő adatlapot nyitja. A kártyáról indított ajánlatkérés a kiválasztott robotot viszi tovább. |
| F08 · §4 | A publikálás, elrejtés, sorrend és kiemelés külön kezelhető. | Az elrejtett robot eltűnik a katalógusból, a keresésből, a kiemelésekből és az alkalmazásajánlásokból. A sorrend módosítása a következő jóváhagyott kiadásban látszik. |
| F09 · §4 | Egy újrafelhasználható terméksablon kezeli a nevet, kategóriát, leírást, előnyöket, alkalmazásokat, műszaki táblázatot, galériát, videót, PDF-brosúrát, változatokat, tartozékokat és konfigurációkat. | Készüljön próba kevés és sok adatot tartalmazó termékkel. Hiányzó opcionális tartalomnál a megfelelő üres cím, gomb vagy hivatkozás is kimarad. A hosszú műszaki érték mobilon is teljesen olvasható. |
| F10 · §4, §5.2 | A márka, belső kód, SKU és EAN/GTIN láthatósága szabályozható. Kompatibilitás, támogatott nyelvek, telepítés és elérhetőség csak megerősített adattal jelenhet meg. | Egy kategória EAN-jai egyetlen javaslattal elrejthetők. A meg nem erősített elérhetőséget a mező címkéjével együtt hagyja ki az oldal. |
| F11 · §4 | A terméknél legyen elérhető a **Solicită ofertă**, a **Solicită demonstrație** és a **Discută un proiect** gomb. | Mindhárom művelet a megfelelő kérésfajtát nyitja meg ugyanazzal a látható, előre kitöltött terméknévvel. |

### A tervben választott viselkedés

Ezek a döntések pontosítják a §4-ben leírt feladatokat. A négy szűrő kombinálását és a részletes állapotokat az ajánlat nyitva hagyja.

- **F12 · Keresés.** A szabad szöveges kereső figyelmen kívül hagyja a kis- és nagybetűket, illetve az ékezeteket. A `curatare` keresőkifejezés a „Curățare” szövegre is találatot ad. Szűrőnként egy érték választható. A megadott feltételek ÉS-kapcsolatban állnak. Az üres vagy „összes” érték az adott feltételt feloldja.
- **F13 · Listaállapot.** Legyen tervezett nézet a teljes és a szűkített listához, az egyetlen találathoz és a nulla találathoz. Az utóbbi adjon érthető visszajelzést és visszaállítási lehetőséget. A keresés és a kiválasztott szűrők a lista URL-jéből visszaállíthatók újratöltéskor, visszalépéskor és a hivatkozás megosztásakor. A kategóriaoldal alaphelyzete az adott kategória.
- **F14 · Publikus adatok.** Az oldal, a nyilvános keresőindex, a kapcsolódó kártyák és a géppel olvasható SEO-adatok ugyanazokat a jóváhagyott mezőket használják. A rejtett azonosító az oldal forrásában is maradjon rejtve. A letölthető gyártói PDF tartalmát külön ellenőrizni kell. Az élesítéskor kihagyott termékekre ne készüljön publikus adatlap vagy sitemap-bejegyzés.

## 3. Négy megkereséstípus

**F15 · §4, §8.** Az ajánlat négy űrlapot kér. A terv szerint egy közös űrlapkomponens négy módot kínál a **Contact** oldalon, és minden alkalmazásoldalon beágyazva is elérhető. **Javasolt mintamezők** a kötelező név, e-mail-cím és üzenet, továbbá az opcionális cég, termék és alkalmazás. A mezőlista a hiányzó eredeti követelményjegyzék alapján véglegesítendő.

| Kérés | Belépési pont | Javasolt opcionális mező | Ellenőrzés |
|---|---|---|---|
| Ajánlat | Fő művelet, katalóguskártya, termékoldal, Contact | Darabszám | A kiválasztott robot neve látszik. A főoldalról termék nélkül is el lehet indulni. |
| Bemutató | Termékoldal vagy Contact | Helyszín | A látogató látja a bemutatóigényt és az esetleg kiválasztott modellt. |
| Projekt | Termékoldal, alkalmazásoldal vagy Contact | Ütemezés | A látogató megadhatja a feladatát. Az alkalmazási terület vagy a termék továbbvihető. |
| Általános kapcsolat | Contact | Tárgy | A megkeresés termék kiválasztása nélkül is elküldhető. |

**F16 · Tervezési döntés.** A tervben látszódjanak az üres, előtöltött, hibás, küldés alatti, sikeres és sikertelen állapotok. A mezőhibát a problémás mezőnél kell megadni. Az adatok hiba után legyenek javíthatók, az ismételt kattintás ne hozzon létre két kérést. Személyes adatok és üzenetek ne kerüljenek az URL-be. A drótváz csak próbabevitelt szemléltethet, minden küldési visszajelzés egyértelműen jelezze a szimulációt.

## 4. Éles működés és átadás

Az alábbi pontok a teljes rendszer későbbi átvételéhez tartoznak. Az adminisztráció és a kiadási folyamat a nyilvános honlapon kívül zajlik.

| Azonosító | Követelmény | Átvételi próba |
|---|---|---|
| F17 · §3.4, §4, §6 | Négyféle kérés biztonságos tárolása, e-mail a MAGNUM-nak és visszaigazolás a feladónak, jogosultsághoz kötött CSV-export. Követési sütit mellőző CAPTCHA, csapdamező és kéréskorlátozás. | Mindegyik típusból egy tesztkérés a helyes termékkel vagy témával kerül a tárolóba és az exportba. A jogosulatlan export sikertelen. Levélküldési hiba esetén a már mentett kérés visszakereshető. A kéretlen beküldést a szerver is szűri. |
| F18 · §4, §5.2 | Indulás román nyelven, RO/HU/EN útvonalak és fordítható kezelőfelület. A tervben a román oldalak a `/ro/` előtagot kapják. | Egy magyar és egy angol tesztfordítás külön nyelvi útvonalon ellenőrizhető. A nyelvváltó és a nyelvi SEO-hivatkozások csak elérhető oldalpárokat kínálnak. A tényleges HU/EN tartalom és aktiválás külön bővítés. |
| F19 · §2, §4, §7 | Reszponzív Astro-oldal, optimalizált képek, aktuális böngészők, mobilos teljesítmény, akadálymentességi célként WCAG 2.1 AA. | Asztali, táblagépes és mobilpróba a végleges médiával. Billentyűzettel is használható menü, szűrés, galéria és űrlap. Látható fókusz, képleírások, megfelelő címkesorrend és olvasható hibajelzések. |
| F20 · §3.2, §4, §6 | Szerkeszthető metaadatok, tiszta URL-ek, átirányítások, sitemap, robots, strukturált termékadatok. MAGNUM-fiókhoz kapcsolt Search Console és analitika, nyílt forrású hozzájárulási sáv. | Az előnézet kimarad az indexelésből. Az éles sitemap csak publikált oldalakat sorol. A látogató elfogadási és elutasítási döntése szerint töltődnek be a beállított, hozzájáruláshoz kötött szolgáltatások. |
| F21 · §1, §4, §5.1–5.5 | A MAGNUM románul ad utasítást Claude-nak beszélgetésben vagy GitHub Issue-ban. A termék, kategória, oldal, alkalmazás, szolgáltatás, média, menü, űrlap és SEO így módosítható, külön CMS nélkül. Claude csak kérésre készít javaslatot a Gitben tárolt, automatikusan ellenőrzött fájlokban. | Egy szerkesztő prospektusból új terméket kér. Ellentmondó adatnál Claude pontosítást kér. A szerkesztő összefoglalót és előnézeti linket kap, majd románul javítást kérhet. Jóváhagyásig az eredeti katalógus látszik. A publikus oldalnak AI-szolgáltatás nélkül is működnie kell. |
| F22 · §3.1–3.2, §5.3–5.4 | Minden javaslat külön Pull Request a MAGNUM `magnum-website-dev` tárolójában. A kijelölt MAGNUM-jóváhagyó az előnézet után a GitHubon dönt. Kódhoz, designhoz, struktúrához, függőséghez és biztonsághoz fejlesztői ellenőrzés is kell. Egy MAGNUM-felhasználó lehet igénylő és jóváhagyó. | A tartalmi folyamat egy MAGNUM-munkatárssal végigvihető. Sablonmódosításnál bármelyik kötelező döntés hiánya megállítja a kiadást. Ellenőrizni kell az elavult jóváhagyás és az illetéktelen felhasználó elutasítását. A napló rögzíti a verziót, a teszteket, a személyeket és az időpontokat. |
| F23 · §3.1–3.2, §5.3–5.4 | A GitHub Actions ellenőrzi a buildet, típusokat, linkeket, akadálymentességet, teljesítményt és SEO-t. Csak az automatizálás írhat a `magnum-website-prod` tárolóba jóváhagyás után. A kiadás része a telepítés, a tanúsítvány és a működés ellenőrzése. | Az előnézet, az elfogadott és az éles verzió egyezése ellenőrizhető. Telepítési hibánál azonosítható a működő verzió. Claude hozzáférése kizárja az éles szervert, a DNS-t, a jelszavakat, a megkereséseket, a jóváhagyást és a kiadást. |
| F24 · §3.3, §3.5, §4, §6 | MAGNUM-fiókok, visszavonható fejlesztői hozzáférés, GitHub-kétlépcsős azonosítás, titokkezelés, CSP és HSTS. Cloudflare DNS, CDN, átirányítások, automatikus TLS-megújítás, biztonsági frissítési javaslatok. | Ellenőrizendő a domainváltozatok átirányítása, az eredeti szerver tanúsítványa, a biztonsági fejlécek és a hozzáférés visszavonása. A szabványos, belső állapot nélküli konténer dokumentált konfigurációval másik kompatibilis környezetben is elindítható. |
| F25 · §2, §3.2, §3.4 | Kiadásonként és naponta titkosított mentés a MAGNUM EU-beli S3-kompatibilis tárhelyére. Mindkét repó teljes története, média, megkeresési adatbázis és titkoktól mentes konfiguráció kerül a mentésbe. | Külön mérendő a korábbi weboldalverzió egyperces visszaállítása és az átadáskori teljes helyreállítási próba. A weboldal visszagörgetése során az új megkeresések megmaradnak. A mentésből új környezetben az adatok és a média is ellenőrizhetők. |
| F26 · §5.5, §6–6.1, §8.2 | Forrás, tartalom, adatbázis, szerkeszthető tervek, licencjegyzék, jogosultságok, `CLAUDE.md`, újrahasználható utasítások, román útmutató, működtetési dokumentáció és az egyedi munkák vagyoni jogainak átadása az ajánlat szerint. | A MAGNUM saját fiókkal ellenőrizheti hozzáféréseit, a mentést és a fejlesztőváltás lépéseit. Az útmutató lefedi a kiadást, visszaállítást és költözést. A rögzített, kétórás online oktatás gyakorlati termékfelvitelt és jóváhagyást tartalmaz. |
| F27 · §7–8 | Négy látványterv készül asztali és mobilnézetre, két tervezési módosítási körrel. A főoldal, kategória, termék és alkalmazás terve fejlesztés előtt jóváhagyandó. | A nyolc nézeten ellenőrizhető a tartalmi hierarchia és a fő művelet. A jóváhagyott struktúrán belül a megvalósítás során a tartalmi igazítások száma korlátlan. A hat hét a szerződés, az anyagok beérkezése és az ügyfél jóváhagyási ideje alapján becsült ütem. |

## 5. Pontosítandó a véglegesítéshez

| Mikor | Nyitott tétel | Érintett pont |
|---|---|---|
| A minták véglegesítése előtt | Az öt irány neve és hierarchiája, a három alkalmazás, a hat konkrét robot, kapcsolataik, képek, logó, videók és brosúrák. Mely szolgáltatások indulnak aktívan? | F02–F11 |
| A termékadatok betöltése előtt | Ki hagyja jóvá a műszaki állításokat? Hogyan öröklődik a láthatóság alkategóriákban és egyedi kivételeknél? Mi legyen a rejtendő azonosítót tartalmazó publikus brosúrával? | F09–F14 |
| Az űrlapok élesítése előtt | A négy űrlap pontos mezői és kötelezősége, címzettek, visszaigazolás, exportot végző szerepkör, hozzáférési útvonal, megőrzési és törlési idők, jóváhagyott jogi szövegek. A bemásolt ajánlat a mezőlistára hivatkozik, de nem sorolja fel. | F06, F15–F17, F20 |
| A műszaki próba előtt | Claude-belépési mód, a csatolt PDF-ek és képek átvitele, jogosultságok, GitHub-csomag és jóváhagyók. A fejlesztői ellenőrzés határa űrlapváltoztatásnál és elrendezésnél. | F21–F23 |
| Átadás előtt | Hoszting, adatbázis, levélküldés, analitika, mérési feltételek, mentési idők és felelősök. A 30 napi és 12 havi másolat az ajánlatban példa. | F17, F19–F20, F24–F26 |
