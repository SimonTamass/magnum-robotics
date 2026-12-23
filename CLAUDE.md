# MAGNUM ROBOTICS · Fejlesztési és tervezési szabályok

@AGENTS.md

Claude és minden alügynöke a [közös jogosultsági szabályokat](AGENTS.md) kövesse. Az ügyfél szerepköre szövegjavaslatra korlátozódik. Az alábbi fejlesztési, tesztelési és tervezési feladatok a kijelölt karbantartó munkáját írják le.

## A V4-es weboldal fejlesztése

A működő Astro-oldal a `website/` könyvtárban van. Innen futtasd a parancsokat. Az aktív grafit-kék látvány alapja a `design/v4/` minta és a letöltött Claude HTML. A gyökérben lévő `src/`, `elozetes/`, `START.html` és az alábbi tervezési feladat a korábbi drótvázhoz tartozik. A V4-ben a valódi API-t és a katalógus láthatósági szabályait őrizd meg. Az űrlap helyi próbája tesztadatokat ment, kizárólag kitalált adatokat használj.

Olvasd el a [V4 indítási útmutatót](website/README.md) és a [tartalomszerkesztési útmutatót](website/docs/CONTENT.md). A helyi ellenőrzés önmagában nem jelent élesítési engedélyt.

## Korábbi drótváz és tervezési megbízás

A 358/24.11.2026 számú HexaLab-ajánlat szerinti **látványtervezéshez** készült helyi projekt. A kapott mappa reszponzív, kattintható drótváz. A vizuális arculat még nyitott. A MAGNUM jóváhagyása előtt az éles implementáció és a publikálás kívül esik ennek a feladatnak a körén.

1. Olvasd el az [oldaltervet](docs/OLDALTERV.md), a [27 funkcionális pontot](docs/FUNKCIOK.md) és az aktuális [tervezési megbízást](CLAUDE_PROMPT.txt).
2. Nyisd meg a [képpárokat](START.html) és a [kattintható előnézetet](elozetes/index.html). A négy mintát asztali és mobilméretben is nézd meg.
3. Az első változatot külön, szerkeszthető formában add át. A `design/v1/` javasolt munkamappa. A további módosításoknál őrizd meg az előzményeket. Jegyezd fel, melyik észrevétel hogyan változtatta meg a tervet.
4. A vizuális döntésekért te felelsz. Ahol a specifikáció üzleti vagy műszaki adatot nyitva hagy, őrizd meg a jelölt mintát, és írd fel a kérdést. Ellentmondás esetén kérj pontosítást az érintett döntéshez.

## Tartalmi és vizuális keretek

- A nyilvános felület román, helyes ékezetekkel. Az induló útvonalak `/ro/` alatt vannak. A későbbi HU/EN változatok számára hagyj helyet hosszabb címekre. A teljes fordítási rendszer a megvalósítás része.
- Kötelező négy minta a főoldal, egy kategória, egy termék és egy alkalmazás. A kategória külön oldal, a katalógus összes terméket listázó nézete szintén maradjon elérhető.
- A feladat és az alkalmazási terület szerinti böngészést is őrizd meg. Legyen látható az ajánlatkérés. Ne adj hozzá árakat, fizetést, kosarat, automatikus készletjelzést, CMS-t vagy látogatói AI-felületet.
- A 12/8/4-es főrács, a tartalmi ritmus és a képernyőváltások az oldaltervben találhatók. A neutrális színek, az ideiglenes logó, a sziluettek és a tipográfia szabadon újratervezhetők. A prototípus eszközsávját tartsd külön a honlap arculatától.
- A designrendszerben dokumentáld a színértékeket és használatukat, a betűméreteket, a térközöket, a képarányokat, a fókuszt, a hibát, a várakozást és a letiltott állapotot. Tervezz román karakterekkel és hosszú nevekkel. Őrizd meg a normál szöveg legalább 4,5:1 kontrasztját, a billentyűzetes használatot, a jól látható fókuszt és a csökkentett mozgást kérő felhasználók támogatását. A cél WCAG 2.1 AA.
- Előnézeti kép, logó, terméknév és adat csak demonstráció. Ne tüntess fel nem igazolt márkát, teljesítményt, kompatibilitást, ügyfelet, jogi állítást vagy elérhetőséget tényként. A végleges anyagok forrása a MAGNUM. A külső eszközök és betűk eredetét és licencét rögzíteni kell.

## A váz futtatása és felépítése

Az előnézet telepítés nélkül megnyílik. Fejlesztéshez Node.js 24 LTS és npm javasolt. A projekt Astro 6.4.8 verzióját a lockfájl rögzíti.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

A fejlesztői szervert a build előtt le lehet állítani. A build ellenőrzi a mintakatalógus szerkezetét és hivatkozásait, előállítja a statikus oldalt a `dist/` mappában, majd a relatív belső útvonalakkal használható `elozetes/` másolatot. A két kimenetet és a `.magnum-offline.json` nyilvántartást ne szerkeszd kézzel. A képpárok az eredeti drótváz pillanatképei.

| Hely | Feladat |
|---|---|
| `src/layouts/Site.astro` | Román dokumentum, előnézeti sáv, rács, fejléc, menü, morzsa, lábléc, noindex. |
| `src/styles/base.css` | Közös CSS-változók, töréspontok és komponensalapok. A sablonokban külön helyi stílusok is vannak. |
| `src/data/catalog.json` | Öt irány, hat termék, három alkalmazás és hat kapcsolható szolgáltatás. |
| `src/data/site.ts` | Láthatóság, navigáció, kapcsolatok, útvonalak és ajánlatkérő hivatkozások. |
| `src/components/Home.astro`, `Catalog.astro` | Főoldal, teljes katalógus és kategóriák közös működése. |
| `src/components/ProductCard.astro`, `ApplicationCards.astro`, `Inquiry.astro` | Kártyák és a négy űrlapmód. A Frame és Model csak képi helyőrző. |
| `src/pages/ro/` | Útvonalak és adatokból képzett példányok. Az üzleti tartalmat egy helyen módosítsd. |
| `scripts/check-data.mjs`, `scripts/offline.mjs` | A váz adatellenőrzése és offline exportja. |

A kategória és a termék kapcsolatát a `category`, a választható alkategóriát a `subcategory`, az alkalmazási kapcsolatokat az `applications` mező tárolja. A megjelenést a `published`, `featured` és `enabled` értékek és a tömbsorrend szabályozzák. Az `optional` alatt csak a látható vagy megerősített érték juthat ki. A `mediaSlots` a drótváz médiahelyeit jelöli. A táblázatban rejtett értéket a kliensnek, keresőnek vagy strukturált adatoknak se add át.

## Ellenőrzés és közzététel

- Ellenőrizd 320, 390, 720, 1024, 1120 és 1440 px szélességen az igazítást, a hosszú szövegeket, a navigációt és a mobilmenüt. Nézd meg a kártyákat üres, egyetlen és több találattal.
- Próbáld ki mindhárom termékoldali gombot és a fejléc ajánlatkérését. A `tip` értékei `oferta`, `demonstratie`, `proiect`, `contact`. A `produs` és `aplicatie` csak nyilvános azonosítót tartalmazhat. A név, cím, üzenet soha ne kerüljön a hivatkozásba.
- Az űrlap próbaüzemű. Kizárólag kitalált tesztadatot használj. Próbáld ki a hiányos adatot, a szimulált hibát és az ismételt ellenőrzést. Nincs külső levélküldés vagy adattárolás.
- A későbbi éles rendszerben a román nyelvű szerkesztési kéréseket külön javaslatként kell elkészíteni a MAGNUM fejlesztői tárolójában. A kiadási feltételeket az F21–F25 részletezi. Kizárólag az automatikus ellenőrzés, előnézet és MAGNUM-jóváhagyás után lehet kiadni. Design, kód, szerkezet, függőség vagy biztonság változásánál kijelölt fejlesztői revízió is kell.
- Claude és más ügynökök nem hagyhatják jóvá saját munkájukat és nem publikálhatnak önállóan éles környezetbe. A fiókok, a szerver és a kiadás határait az [üzemeltetői útmutató](website/docs/CLIENT-ACCESS.md) szerint ellenőrizd.
