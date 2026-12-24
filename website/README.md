# MAGNUM ROBOTICS · V4

A működő román nyelvű weboldal forrása ebben a könyvtárban van. A projekt gyökerében lévő drótváz és a `design/v4` prototípus külön tervezési előzmény. A fejlesztéshez ezt a könyvtárat nyisd meg. Az ügyfélnek a [külön szerkesztőcsomagot](docs/CLIENT-ACCESS.md) add át. Claude-dal, Codexszel vagy más ügynökkel chatből is kérhet új oldalt, terméket és javítást. A [román útmutatóban](docs/EDITOR.md) mintakérések is vannak.

A karbantartó az `npm run editor -- export ../magnum-chat` paranccsal hozhat létre új ügyfélcsomagot. Az `npm run test:editor` az offline előnézetet és az új oldal, termék, menü, SEO és űrlap együttműködését ellenőrzi helyi Chromiummal. A próba idejére a 4691-es port legyen szabad.

## Kipróbálás

Windows alatt a telepített példányt a [MAGNUM-V4.cmd](MAGNUM-V4.cmd) indítja. Ha a szerver már fut, nyisd meg a [főoldalt](http://127.0.0.1:4321/ro/). A helyi űrlap csak fiktív tesztadatokhoz való. A beküldött kérést és a levélmásolatot helyben menti, külső e-mailt nem küld.

A csomaghoz Node.js 24 LTS ajánlott. Tiszta példányban a `website` mappából futtasd a következőket.

```sh
npm ci
npm run build
npm start
```

A `npm run dev` az Astro sablonok fejlesztését segíti. Az űrlap végigpróbálásához és a biztonsági fejlécekhez a lefordított változatot a `npm start` paranccsal indítsd. Új build után indítsd újra a szervert is.

## Adminisztráció

A [helyi kezelőfelületet](http://127.0.0.1:4321/admin/) a fenti indítás után éred el. A szerveres admin címe a GitHub-tároló `PREVIEW_URL` változójában megadott HTTPS-alapcím és az `/admin/` útvonal együtt. Az [SSH-indító](MAGNUM-ADMIN.cmd) az üzemeltető tartalék elérése. A [kezelési útmutató](docs/ADMIN.md) bemutatja a fiókokat, a jogosultságokat, az előzményeket, a visszaállítást és a statisztikákat. A külön engedélyezett [szerveres előnézet](ops/hosted/README.md) saját adatbázist használ. Az alapértelmezett előnézeti és éles buildben nincs admin.

| Nézet | Helyi oldal |
| --- | --- |
| Főoldal | [Acasă](http://127.0.0.1:4321/ro/) |
| Feladat és ágazat szerinti választó | [Ghid de alegere](http://127.0.0.1:4321/ro/ghid/) |
| Megosztható, nyomtatható összehasonlítás | [Compară modele](http://127.0.0.1:4321/ro/compara/) |
| Katalógus | [Roboți](http://127.0.0.1:4321/ro/roboti/) |
| Kategória | [Livrare și transport](http://127.0.0.1:4321/ro/roboti/categorie/livrare/) |
| Termék | [OrionStar LuckiBot](http://127.0.0.1:4321/ro/roboti/luckibot/) |
| Alkalmazás | [Hoteluri](http://127.0.0.1:4321/ro/aplicatii/hoteluri/) |
| Előre kitöltött ajánlatkérés | [Solicită ofertă](http://127.0.0.1:4321/ro/contact/?tip=oferta&produs=luckibot) |

## Tartalom és ellenőrzés

A [választási útmutató](src/data/advice.ts) tartalmazza a keresési szinonimákat, a modellekhez tartozó próbahelyzeteket, a kategóriák döntési szempontjait, az ágazatok példaszámait és a szolgáltatások részletes leírását. Az azonosítókat a katalógus módosításakor egyeztesd. A példaszámok szabadon módosítható bemeneti értékek. Az eredmény a jelenlegi havi munkaidő becslése. A gyakori kérdések a [Questions.astro](src/components/Questions.astro) komponensben szerepelnek.

Az `npm run test:journeys` az elkészült helyi builden ellenőrzi a keresési javaslatokat, a választót, a két modell összehasonlítását, a nyomtatási nézetet, a kalkulátort és a megkeresések előtöltését. A `reports/chromium-journeys` mappába menti a nézeteket. A teszt ideiglenes szervert indít. A megosztott összehasonlító link csak a két modell nyilvános azonosítóját tartalmazza.

Az [ellenőrzött gyártói források és képek jegyzéke](docs/CATALOG-SOURCES.md) a négy OrionStar robothoz tartozik. A főoldali animáció és a katalógus ugyanazokat a gyártói képeket használja. A pontos választékot, a forgalmazást és a képfelhasználási jogokat a MAGNUM még nem erősítette meg. A [katalógusban](http://127.0.0.1:4321/ro/roboti/#filters) márka, modell és műszaki jellemző is kereshető, például `OrionStar 150 kg`.

A [román szerkesztési útmutató](docs/CONTENT.md) bemutatja az adattáblákat, médiát és jóváhagyási szabályokat. A mintaképek, robotnevek, adatok és a logó véglegesítése MAGNUM-jóváhagyást igényel. A valódi videó és PDF feltöltéséig a hozzájuk tartozó szakasz kimarad. A szolgáltatások és az alkalmazások listáján a két szem a tervezett tartalék grafika. A bemutatkozás mellett a GreetingBot AD látható.

A `npm run verify` végigfuttatja az adatellenőrzést, a típusellenőrzést, a teszteket, a buildet, a böngészős próbát és a mobilos Lighthouse-mérést. Git, Python 3.10+ és Chrome vagy Playwright Chromium szükséges hozzá. A Python az előnézeti archívum külön ellenőrzéséhez kell. A böngésző útvonala a `CHROME_PATH` változóval adható meg. Az elkülönített PostgreSQL-próba az `INQUIRY_TEST_PG_BIN` és szükség esetén az `INQUIRY_TEST_OPENSSL` beállításával fut. A jelentések és a képernyőképek a `reports` könyvtárba kerülnek.

A nyilvános kiadáshoz szükségesek a jóváhagyott cégadatok, jogi szövegek, termékadatok és médiák, továbbá az éles domain, tárhely, adatbázis, levélküldés és kiadási jogosultságok. A helyi változat indexelése tiltott. A `.local-private` tartalma, a titkok és a személyes adatok maradjanak a forráscsomagon kívül.

## A mobilos főoldal mérése

Helyi build után az `npm run test:mobile` három új Chrome-profilt indít. Mindegyikben két mérést végez, a Lighthouse mindkétszer üríti a webhely gyorsítótárát. Az első és ismételt megnyitás eredményei és külön mediánjai a `reports/performance-mobile.json` fájlban olvashatók. Összevetéskor azonos gépet, böngészőverziót és grafikus beállítást használj. Az LCP és a TBT szimulált értékek. A `trace` mezőben a ténylegesen mért idő és a szál processzorideje látható, ha a böngésző átadja őket.

A `npm run test:mobile:cold` tíz, egymástól független Chrome-indítással vizsgálja a főoldalt. Minden kör új profilt kap, és csak az első megnyitást mérjük. A próba akkor sikeres, ha **mind a tíz** megnyitás legalább 91 pontot kap, illetve teljesíti az esetleg beállított szigorúbb keretet. A `reports/performance-mobile-cold.json` fájl az alacsony pontszámokat is megőrzi. Az összehasonlíthatóság érdekében mérés közben ne indíts más teszteket.

## Javítások az audit után

- Az [átadáshoz szükséges anyagok és döntések](docs/MAGNUM.md) és az [átvételi jegyzőkönyv](docs/ACCEPTANCE.md) külön kitölthető román dokumentumok. Az `npm run readiness` ellenőrzi az első átadáshoz tartozó alapadatokat. A bemutatóanyagokra 1-es kilépési kódot ad. További kézi ellenőrzés és ügyféldöntés is kell az élesítéshez.
- [Szerkesztői kézikönyv](docs/EDITOR.md) · [Oldaltípusok](docs/PAGES.md) · [Fordítási próba](docs/LANGUAGES.md) · [Claude és jóváhagyás](docs/PIPELINE.md) · [A projekt szabályai](CLAUDE.md)
- [Hozzáférések és rendszerleltár](docs/INVENTORY.md) · [Üzemeltetés](docs/OPERATIONS.md) · [Előnézeti csomag](docs/PREVIEW.md) · [Szolgáltatói adapter](docs/PROVIDER.md) · [Mentés és visszaállítás](docs/RECOVERY.md) · [Licencleltár](docs/LICENSES.md)
- Kép előkészítéséhez az `npm run media -- eredeti.jpg kep-azonosito "Descriere în limba română"` parancsot használd. A kimenet alapból koncepció marad. A fájlcserét, jóváhagyást és képkivágást lásd a [tartalmi útmutatóban](docs/CONTENT.md).
- A böngészőteszt az elkészült helyi buildet használja. A `PLAYWRIGHT_ENGINE` értéke lehet `chromium`, `firefox` vagy `webkit`. A két utóbbihoz a projekt Playwright-verziójával egyező motor szükséges. A `CONSENT_BROWSER=1` külön aktiválja a tárhelyhibás próbát. A `RECOVERY_DRILL=full` kapcsolóhoz a PostgreSQL eszközei, OpenSSL, age és Git szükségesek. Az opt-in feltételeket a tesztösszegzés kihagyott eseteinél is ellenőrizd.
- Az `npm run licenses` újragenerálja a leltárt a zárolt csomaglistából. Az SVG-feldolgozásban a css-select, css-what és domutils verziója rögzített. Frissítéskor az npm-ellenőrzés mellett az SVG-optimalizálást és az Astro buildet együtt próbáld ki.
