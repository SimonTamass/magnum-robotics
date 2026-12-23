# MAGNUM ROBOTICS

**A működő V4-es oldal a [website](website/README.md) könyvtárban található.** A grafit-kék változatot a [helyi szerveren](http://127.0.0.1:4321/ro/) lehet kipróbálni. Windows alatt a [MAGNUM-V4.cmd](website/MAGNUM-V4.cmd) indítja újra leállítás után.

A [helyi adminfelületen](http://127.0.0.1:4321/admin/) hozhatod létre az első rendszergazdai fiókot. A [kezelési útmutatóban](website/docs/ADMIN.md) találod a jogosultságokat és a verziók visszaállítását.

A [szerveres admin](https://magnum-robotics.peweb.ro/admin/) HTTPS-en, az üzemeltető számára a [MAGNUM-ADMIN.cmd](website/MAGNUM-ADMIN.cmd) indítása után SSH-n át is elérhető. A két példány fiókjai és verziói különállóak. A statisztikák, a CSV-export és a GA4 beállításai a kezelési útmutatóban szerepelnek.

A GitHub `deploy` ágára érkező frissítések elindítják a [szerveres előnézet automatikus telepítését](website/ops/hosted/README.md#automatikus-telepítés-a-github-deploy-ágáról). Az [ügyféljogosultságok és a helyreállítás](website/docs/CLIENT-ACCESS.md) útmutatója mellett az [ügynökök közös szabályai](AGENTS.md) érvényesek.

## Korábbi tervezési átadás

**Kezdés** — kicsomagolás után nyisd meg a [START.html](START.html) fájlt. A négy fülön összevetheted a teljes asztali és mobiloldalakat. A „Kattintható prototípus” gomb a kiválasztott oldalt nyitja. A román **Grilă** kapcsoló megmutatja a rácsot. A használathoz elég egy böngésző.

**Átadás Claude Code-nak** — nyisd meg benne a teljes kicsomagolt projektmappát, majd másold be a [CLAUDE_PROMPT.txt](CLAUDE_PROMPT.txt) tartalmát. A [CLAUDE.md](CLAUDE.md) adja a projektszabályokat. A mappában kész Astro-forrás, telepíthető csomaglista és nyolc nézetkép található.

**Átadás csak beszélgetésben** — csatold az [oldaltervet](docs/OLDALTERV.md), a [funkcionális specifikációt](docs/FUNKCIOK.md), a [projektszabályokat](CLAUDE.md) és a [nyolc képet](docs/kepek/). A szöveges utasítás ugyanaz. A forrásfájlokkal végzett munkához a teljes projekt kell.

A két visszajelzési körhöz és a döntések követéséhez rendelkezésre áll egy [kitölthető tervellenőrző lista](docs/REVIZIOK.md).

## Mit nézz meg először?

1. [Főoldal](elozetes/ro/index.html) → az öt irány egyike → [szállítási kategória](elozetes/ro/roboti/categorie/livrare/index.html). Válts alkategóriát, majd állítsd vissza a szűrőket.
2. [Katalógus](elozetes/ro/roboti/index.html) → keress rá a `curatare` szóra. Próbáld ki az üres találati listát és a visszaállítást.
3. [Teljes termékadatlap](elozetes/ro/roboti/robot-de-livrare/index.html) → **Solicită demonstrație**. Ellenőrizd a terméket és a megkeresés típusát. Hasonlítsd össze a [rövid változattal](elozetes/ro/roboti/senzor-de-proximitate/index.html).
4. [Szállodai alkalmazás](elozetes/ro/aplicatii/hoteluri/index.html) → **Discută un proiect**. A beágyazott űrlapon a terület és a projekt előre kiválasztott. Csak fiktív adatokkal próbáld ki.
5. [Kapcsolat](elozetes/ro/contact/index.html) → válts a négy típus között. A **Simulează o eroare** jelöléssel egyszeri hibát lehet próbálni. A következő sikeres helyi ellenőrzés törli a próbaadatokat.

## Állapot és ütemezés

A forrás a HexaLab 358/24.11.2026 számú ajánlata. Az ajánlatban szereplő hat hét a szerződésre, a szükséges anyagokra és az időben megérkező jóváhagyásokra épülő becslés. Az alábbi bontás az ajánlat 7. fejezetét követi.

| Időszak | Feladat | Következő döntés |
|---|---|---|
| 1. hét | Oldalstruktúra, terv, projektszabályok és funkciók. Az éles munkához még szükséges a GitHub-szervezet, a tárolók és a kiadási folyamat. | Struktúra és specifikációk elfogadása. |
| 1–2. hét | **A most átadott alapra** Claude elkészíti a négy látványtervet két képernyőméretben. Két visszajelzési kör. | MAGNUM tervjóváhagyása. |
| 2–5. hét | Jóváhagyott sablonok, tartalmi folyamat, űrlapok háttere, jogosultságok, SEO, hozzájárulás, üzemeltetés és mentések megvalósítása. | Ellenőrzés a védett előnézeten. |
| 4–5. hét | Jóváhagyott anyagok és hat valódi adatlap betöltése, funkcionális, mobilos és műszaki vizsgálatok. | Előzetes átvétel. |
| 6. hét | Fiókok, dokumentáció, oktatás, mentési és visszaállítási gyakorlat, majd jóváhagyott kiadás. | Végső átvétel és indulási engedély. |

A kategóriák, alkategóriák, alkalmazások, robotok és a mezőlista **minták**. A műszaki adatok, a jogi szövegek, a cégadatok, a képek és az arculati anyagok a MAGNUM jóváhagyásával véglegesíthetők. A forrásként kapott ajánlat a pontos űrlapmezőket külön követelményjegyzékre bízza.

A csomag helyi tervezési segédlet. Nincs éles küldés, szerveroldali tárolás, külső követés, GitHub- vagy Claude-integráció, felhőtelepítés és mentés. A későbbi működés és a nyitott kérdések az [F17–F27 pontokban](docs/FUNKCIOK.md) követhetők. A futtatási parancsokat a [CLAUDE.md](CLAUDE.md) tartalmazza.
