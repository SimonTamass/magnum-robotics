# MAGNUM Robotics – ügyfélhozzáférés és helyreállítás

**Az ügyfél chatből létrehozhat vagy átírhat teljes oldalakat és termékeket.** A szerkesztési javaslathoz elég az elkülönített ügyfélcsomag és egy megfelelő asszisztens. Az ügyfél egyszerűen elmondja, mit szeretne. A publikus webhely látogatóinak nincs szükségük AI-ra. Az [F21–F23](../../docs/FUNKCIOK.md) szerinti előnézetet és az emberi jóváhagyást minden kiadás előtt meg kell ismételni.

A GitHub-tároló nyilvános. Csak közzétételre jóváhagyott anyag kerülhet a fájlokba, a hibajegyekbe, a hozzászólásokba és a módosítási kérelmekbe. Belső árlistát, szerződést, ügyféladatot, nem nyilvános terméket és hitelesítő adatot tarts a kijelölt privát csatornán. Az interneten elérhető előnézeten is csak nyilvánosságra hozható anyagot használj.

## Ki mit tehet?

| Szerepkör | Megengedett művelet | Korlát |
| --- | --- | --- |
| Ügyfél | Új tartalom kérése, előnézet, pontosítás, javítás és visszajelzés az adott változathoz | Alapból nincs adminfiók. Ha az áttekintés is kell, saját **Megtekintő** fiókot kap. |
| Ügyfél ügynöke, így Claude, Codex vagy Copilot | Új vagy javított tartalom, kapcsolatok, piszkozat, összehasonlítás, hiányzó adatok tisztázása | Nincs GitHub-írás, adminmunkamenet, SSH, titok, szerver, export, éles adat vagy önálló parancsfuttatás. |
| Külön kijelölt emberi szerkesztő | Az előnézet főoldali bevezetőjének szerkesztése saját névre szóló fiókkal, ha ezt a tulajdonos külön engedélyezi | A mentés azonnal látható. A beépített **Szerkesztő** az előzményeket is látja. Ha ez szükségtelen, csak a `site` jogot add külön szerepkörben. |
| MAGNUM jóváhagyó | A szöveg, a forrás, a képek és a jogosultságok ellenőrzése, azonosított verzió jóváhagyása | Az üzleti jóváhagyás önmagában nem ad összeolvasztási vagy üzemeltetési jogot. |
| Kijelölt fejlesztő | Módosítási kérelem előkészítése, technikai ellenőrzés és az engedélyezett változat átadása | A technikai ellenőrzés és a MAGNUM üzleti jóváhagyása két külön döntés. Az ügynök nem lehet jóváhagyó. |
| Tulajdonos vagy kijelölt üzemeltető | Jogosultságkezelés, az ellenőrzött változat átvétele, a kiadás felügyelete, mentés és helyreállítás | Személyes, védett fiók. A karbantartói munkamenetet soha ne add át az ügyfélnek vagy az ügynökének. |

Az [adminfelületen](ADMIN.md) az előzmények visszaállítása, a felhasználók, a szerepkörök, a statisztikák és a mérési azonosító kezelése maradjon külön kijelölt személyeknél. Az adminban végzett szerkesztés az előnézetet módosítja. Tartós változáshoz vezesd át az elfogadott szöveget a forrásba is, mert egy következő build új tartalomverziót aktiválhat.

## Szerkeszthető mezők

Egy kérésben összetartozó változtatások szerepelhetnek, például új oldal, menüpont és SEO-cím. A [magyar és román példákat tartalmazó ügyfélleírás](../ops/editor-chat/README.md) és az [ügynök útmutatója](../ops/editor-chat/AGENTS.md) az elkülönített csomagba is bekerül.

| Mit kérhet chatből? | Hogyan működik? |
| --- | --- |
| Önálló oldal létrehozása és javítása | A `content.pages` tömbben cím, bevezető és 1–30 szakasz. Az oldal címe `/ro/<slug>/`. Felkerül a láblécbe, a főmenübe kérésre. A meglévő címek és a jogi oldalak védettek. |
| Új termék, műszaki adatok, kép és besorolás | Névvel már készülhet piszkozat. A megjelenítéshez típus, kategória, rövid leírás és regisztrált, a modellhez használható kép is kell. A javaslatban szerkeszthető a kiemelés, galéria, alkalmazások, előnyök, tartozékok és műszaki adatok is. |
| Kategóriák, alkategóriák, alkalmazások és szolgáltatások | Új és meglévő bejegyzések a sablon szerint. A kategóriákhoz, szolgáltatásokhoz és alkalmazásokhoz azonosítóval lehet kapcsolódni. |
| Szövegek, menü és SEO | Főoldal, bemutatkozás, szolgáltatási kérdések, nyitvatartás, kapcsolatfelvételi bevezető, a négy űrlapmód súgója, belső menü, lépések, oldalankénti SEO-cím és leírás. |
| Új fénykép, brosúra, videó vagy űrlapmező | A chatben kérhető, a szerkesztő megnevezi a szükséges anyagot és az érintett helyet. A jogosultság, fájl és adatkezelés ellenőrzését, az új sablont vagy kódot külön fejlesztői javaslat kezeli. |
| Egyetlen nyilvános termék törlése | Kifejezett kérés, külön javaslat, pontos név és slug. A régi termékcím és a hozzá tartozó korábbi átirányítások a katalógusra vezetnek. |

A tartalmi folyamat a kifejezetten törlésre kijelölt terméken kívül megőrzi a meglévő nyilvános bejegyzéseket és URL-eket. Egyéb törlés, visszavonás, külső hivatkozás, tetszőleges átirányítás, jogi vagy címzettváltozás, azonosító láthatóvá tétele és műszaki állítás megerősítése külön döntést igényel. A megrendelő árat és értékesítési folyamatot nem kért. Az automatikus szűrők mellett az ember ellenőrizze a tényeket, a képek felhasználhatóságát, a titkosságot, a szöveg jelentését és az üzleti kockázatot is.

## Egy termék törlése

A kliens beírhatja például, hogy „Töröld a Demo Sprint terméket a katalógusból”. Ha több modell neve egyezik, kérd el a pontos termékcímet. A klienscsomagban egyetlen `produs` műveletet adj meg `sterge` akcióval, az aktuális `slug` és `nume` értékkel. Korábbi szerkesztési javaslatot őrizz meg külön. Privát Issue esetén a [román útmutató](EDITOR.md) szerinti külön kérés használható.

A karbantartó ellenőrizze a `review.json` fájlban a `removal` részt és a teljes különbséget. Csak az adott termék rekordja, közvetlen menüpontja és saját SEO-bejegyzése kerülhet ki. Az adatlap és a korábban oda vezető címek egy lépésben, 308-as válasszal a `/ro/roboti/` oldalra irányítanak. A teljes katalógus törlése, másik rekord változása, önkényes célcím vagy elavult verzió elutasítandó. A megosztott képek, korábbi megkeresések és a Git-előzmények megmaradnak. Csatolt PDF vagy videó esetén előbb külön kell rendezni a fájlokat. A más oldalak szövegében lévő említéseket is nézd át.

A jóváhagyó ellenőrizze a megfelelő modellt, a többi termék meglétét, a katalógust, keresőt, ajánlatkérőt, oldaltérképet és a régi címeket. Lemondáskor zárja le a külön javaslatot. Kiadás után a karbantartó a törlési commit visszafordítását külön, ellenőrzött módosításként adja ki. A patch az azonos állapoton `git apply --reverse --check <patch>` paranccsal előzetesen ellenőrizhető. Helyreállításkor a 308-as átirányítás gyorsítótárát is ellenőrizd. A [szerveres előnézet](../ops/hosted/README.md) rögzített referenciájának módosítása külön üzemeltetői feladat.

## A kéréstől az előnézetig

1. A karbantartó **megbízható kódból** dolgozik Node 24, Git és a rögzített npm-függőségek mellett. A `website` mappából futtatott `npm run editor -- export ../magnum-chat` új könyvtárat készít. Csak ennek a tartalmát adja át, a `.github` fájllal együtt. Az export nem ír felül korábbi munkát. A kliens számára külön fiókot és fájlhozzáférést állíts be.
2. Az ügyfél az új mappát nyitja meg Claude Code-ban, Codexben vagy más engedélyezett szerkesztőben. A beszélgetésből az ügynök a `propunere.json` fájlt készíti el. Az eredeti `previzualizare.html` megnyitása és a JSON kiválasztása hálózat nélküli összehasonlítást ad. Javításkor ugyanazt a javaslatot módosítják. Az új piszkozatot a javaslatban őrizzék, amíg elkészül. A kiadási nézet kihagyja a piszkozatokat.
3. Csak a javaslat JSON-fájlját fogadd vissza privát csatornán. Az ügyféltől visszaküldött kódot, HTML-t vagy csomagot ne futtasd. A következő példában a fájlt a karbantartó a `website/reports` mappába tette.

```sh
npm run editor -- validate reports/propunere.json
npm run editor -- preview reports/propunere.json --serve
```

A második parancs külön példányban felépíti és ellenőrzi a honlapot. A helyi cím [127.0.0.1:4691/ro/](http://127.0.0.1:4691/ro/). Az űrlap memóriában szimulálja a próbát. Sem levelet, sem tartós megkeresési rekordot nem hoz létre. A szerver Ctrl+C billentyűvel állítható le. A `--serve` elhagyható. A `reports/editor-…` mappában készül a `review.json`, a `content.patch` és a teljes ellenőrző példány. A mappa belső használatú, a forrásadatok és a különbség is tartalmazhat nem nyilvános mezőt. Az eredeti munkapéldány és a futó webhely érintetlen marad.

4. Eltérő adatrevíziónál készíts friss exportot, egyeztesd a korábbi módosításokat és építsd újra az előnézetet. A `revizie` az öt adatfájl kanonikus tartalmának SHA-256 lenyomata. Az elavulást jelzi, személyazonosságot és jóváhagyást nem bizonyít. A kliens által megadott összefoglaló és forrás állítás, a tényleges különbséget külön ellenőrizd.
5. A megbízható gépen készült patch az egész projekt gyökeréből `git apply --check <patch>` paranccsal ellenőrizhető. Önálló `magnum-website-dev` tárolónál a `website/` előtag miatt `git apply --check -p2 <patch>` kell. A kijelölt karbantartó külön, friss javaslati ágon vegye át a különbséget. A monorepóban a `node website/ops/client-policy.mjs BASE_SHA HEAD_SHA` ellenőrzi a két teljes Git-azonosító közti változást. A védett alapverziót használd.
6. Az [Issue-folyamat](PIPELINE.md) a privát MAGNUM-tárolóban külön PR-t, automatikus ellenőrzést és verzióhoz kötött előnézeti linket ad, ha az adaptereket beállították. A `previzualizare.html` szükség esetén előállítja a privát Issue-ba másolható importüzenetet bármelyik szerkesztőhöz. Ezt az azonosított igénylő küldi be. Javításkor az aktuális PR teljes SHA-ja is kell. A helyi csomag önmagában nem küld semmit a GitHubra. Új commit esetén ismételd meg a tesztet, az előnézetet és a döntést. Tartalmi módosításnál a kijelölt MAGNUM-jóváhagyó lehet az igénylő is. Sablon, kód, design, struktúra, függőség, biztonság vagy első kiadás esetén külön fejlesztői ellenőrzés is kell. A nyilvános bemutató GitHub-védelme ezen felül előírhat másik PR-felülvizsgálót.
7. A `deploy` ág frissítése a [szerveres előnézetet](../ops/hosted/README.md) indítja. Ellenőrizd a futást, a commitot, a `/healthz` választ és a módosított oldalakat. [Az éles kiadás](OPERATIONS.md) saját jóváhagyási folyamatot követ. A nyilvános demóban csak publikálható adatok szerepeljenek, a forrásfájlokban és a PR-ban is.

## Műszaki védelem az ügyfél csatlakoztatása előtt

Az [AGENTS.md](../../AGENTS.md), a Claude és a Copilot útmutatói viselkedési szabályok. Egy másik eszköz figyelmen kívül hagyhatja őket. **A tényleges határt a fiók, az elkülönített munkakörnyezet, a tároló és a tárhely jogosultságai adják.** Az alábbi lista az átadás feltételeit írja le. Az üzemeltető minden pontot külön igazoljon.

- Az ügyfél azonosítójával csak a javaslatfájl legyen írható egy elkülönített munkatérben. Ne csatold a fejlesztői gép saját könyvtárát, az SSH-ügynököt, a Git hitelesítőit, a böngészőprofilokat vagy az adminisztrátori eszközöket. A kliens ne kapjon általános terminált vagy rendszergazdai hozzáférést. A jogosultságok az alügynökökre és bővítményekre is vonatkozzanak.
- A GitHub-tároló írási jogát és a kiadási környezetet csak az üzemeltetéshez szükséges személyek és automatizmusok kapják. A védett ágakon tiltsd a törlést és a kényszerített felülírást. Ellenőrizd a szabályok alóli kivételeket is. A munkafolyamatok, futtatók, hozzáférések és ellenőrző kód változásait külön vizsgáld. A [javaslatellenőrzés](../../.github/workflows/client-review.yml) segíti a felülvizsgálót. A beküldő által módosítható ellenőrzés önmagában nem lehet jogosultsági határ.
- A telepítési kulcs maradjon külön a karbantartó kulcsától. A tárhelyen a kulcsot csak az előnézet kijelölt telepítési műveleteire engedélyezd. Ne biztosíts vele általános parancsfuttatást vagy hozzáférést a mentésekhez. A kiszolgálón futó kódot külön ellenőrizd, mert az alkalmazás saját fiókjának jogait használja.
- A webhely és az admin jelenleg ugyanazon a címen fut. A nyilvános oldal böngészőkódjának változásait is vizsgáld át. Külön böngészőprofilt használj az adminisztrációhoz, és abban ne nyisd meg a beküldött előnézeteket. Nagyobb szerkesztői kör előtt különítsd el az adminfelületet saját hosztnévvel és elkülönített munkamenettel.
- A kiadás előtt legyen elérhető az utolsó ellenőrzött verzió és a szerver állapotának konzisztens, védett mentése az alkalmazás és a telepítő által nem írható helyen. Külön tesztkörnyezetben próbáld ki a visszaállítást. A helyben megőrzött kiadások és az adminelőzmények önmagukban nem védenek a tárhely elvesztésétől.
- Átadáskor fiktív adatokkal igazold az új oldal, termék és javítás elkészítését és az egyedi terméktörlést, illetve az elutasított tömeges törlést, jogosultságmódosítást és kódváltoztatást. A megtagadott műveleteket elkülönített próbapéldányban ellenőrizd. Kilépéskor vond vissza az érintett személy hozzáféréseit, munkameneteit és tokenjeit. Rögzítsd a felelőst, az időpontot és a teszteredményt.

## Hibás kiadás vagy gyanús művelet

1. **Állítsd meg a további változtatásokat.** Az üzemeltető függessze fel az érintett kiadási folyamatot vagy fiókot. Jegyezze fel a futás és a commit azonosítóját, az időpontot és az utolsó ismert jó állapotot. Őrizze meg a naplókat védetten. Kiszivárgás gyanújánál vonja vissza az érintett kulcsot és munkameneteket, majd külön megbízható környezetből állítsa helyre a hozzáférést.
2. **Határozd meg, mi változott.** Egy rossz bevezetőnél az arra jogosult ember az [adminelőzményekben](ADMIN.md) ellenőrizze a teljes visszaállítandó változatot. A webhely-visszaállítás más oldalakat és képeket is érinthet. Egyetlen hibás mondathoz gyakran elegendő egy javító szöveg.
3. **Hibás alkalmazásnál** ellenőrizd a [kiadás és a visszaállítás eredményét](../ops/hosted/README.md). Az utolsó ismert jó kiadást és a szerveres `state` könyvtárat kezeld külön. A forrást új, ellenőrzött javító committal hozd összhangba. Ne írd felül az előzményeket.
4. **Adatsérülésnél** az üzemeltető előbb elkülönített helyen ellenőrizze a mentést. Az előnézet SQLite-állapotához a [tárhely leírását](../ops/hosted/README.md), az éles PostgreSQL-adatokhoz a [helyreállítási eljárást](RECOVERY.md) kövesse. A visszaállított adatok és jogosultságok emberi ellenőrzése után indítsa újra a kiadásokat.
