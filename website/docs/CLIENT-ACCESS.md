# MAGNUM Robotics – ügyfélhozzáférés és helyreállítás

**Az ügyfél megtekintheti az előnézetet és szövegjavaslatot küldhet.** A javaslat elkészítéséhez elég az érintett nyilvános tartalom másolata. Sem tárhelyfiók, sem írási jog a projekt GitHub-tárolójához nem kell.

A GitHub-tároló nyilvános. Csak közzétételre jóváhagyott anyag kerülhet a fájlokba, a hibajegyekbe, a hozzászólásokba és a módosítási kérelmekbe. Belső árlistát, szerződést, ügyféladatot, nem nyilvános terméket és hitelesítő adatot tarts a kijelölt privát csatornán. Az interneten elérhető előnézeten is csak nyilvánosságra hozható anyagot használj.

## Ki mit tehet?

| Szerepkör | Megengedett művelet | Korlát |
| --- | --- | --- |
| Ügyfél | Előnézet megtekintése, javítás kérése, elfogadás vagy pontosítás az adott változathoz | Alapból nincs adminfiók. Ha az áttekintés is kell, saját **Megtekintő** fiókot kap. |
| Ügyfél ügynöke, így Claude, Codex vagy Copilot | Helyi szövegjavaslat és az eltérések összefoglalása | Nincs GitHub-írás, adminmunkamenet, SSH, titok, szerver, export, éles adat vagy önálló parancsfuttatás. |
| Külön kijelölt emberi szerkesztő | Az előnézet főoldali bevezetőjének szerkesztése saját névre szóló fiókkal, ha ezt a tulajdonos külön engedélyezi | A mentés azonnal látható. A beépített **Szerkesztő** az előzményeket is látja. Ha ez szükségtelen, csak a `site` jogot add külön szerepkörben. |
| MAGNUM jóváhagyó | A szöveg, a forrás, a képek és a jogosultságok ellenőrzése, azonosított verzió jóváhagyása | Az üzleti jóváhagyás önmagában nem ad összeolvasztási vagy üzemeltetési jogot. |
| Kijelölt fejlesztő | Módosítási kérelem előkészítése, technikai ellenőrzés és az engedélyezett változat átadása | A kliens javaslatát a beküldőtől független ember ellenőrzi. Az ügynök nem képviselheti a jóváhagyót. |
| Tulajdonos vagy kijelölt üzemeltető | Jogosultságkezelés, az ellenőrzött változat átvétele, a kiadás felügyelete, mentés és helyreállítás | Személyes, védett fiók. A karbantartói munkamenetet soha ne add át az ügyfélnek vagy az ügynökének. |

Az [adminfelületen](ADMIN.md) az előzmények visszaállítása, a felhasználók, a szerepkörök, a statisztikák és a mérési azonosító kezelése maradjon külön kijelölt személyeknél. Az adminban végzett szerkesztés az előnézetet módosítja. Tartós változáshoz vezesd át az elfogadott szöveget a forrásba is, mert egy következő build új tartalomverziót aktiválhat.

## Szerkeszthető mezők

Egy ügyféljavaslatban legfeljebb **nyolc meglévő szövegmező** változhat az alábbi két fájlban. Az útvonalak a `website/src/data/` mappához képest értendők.

| Fájl | Megengedett mezők |
| --- | --- |
| `content.json` | `home.title`, `home.lead`, `home.directions`, `home.domains`, `home.featured`, `applications`, `services`, a `serviceQuestions` meglévő kérdései, `about.lead`, `about.body`, `about.photoAlt`, `contact.lead` |
| `catalog.json` | `categories[].description`, `products[].summary`, `products[].description`, `applications[].summary`, `applications[].problem`, `services[].summary` |

Tartsd meg a kétszóközös behúzást, a fájlvégi sortörést, a mezők és a listák sorrendjét. Egyszerű román szöveget használj. A főcím legfeljebb háromsoros lehet, a többi szöveg egysoros. A [mezőellenőrző](../ops/client-policy.mjs) határozza meg a pontos hossz- és karakterkorlátokat. Az állítások hitelességét és a nyelvhelyességet ember ellenőrzi.

> Az ajánlatkérő oldal bevezetőjében javítsd a román helyesírást. Csak a `contact.lead` változzon. Mutasd a régi és az új mondatot.

Új termék, terméknév vagy műszaki adat, láthatóság, törlés, link, kép, dokumentum, elérhetőség, jogi szöveg, fizetés, űrlap, követőkód és szerkezeti változás külön fejlesztői feladat. A szerkesztő ügynök ezeknél rögzítheti a kérést, a forrást és a hiányzó döntést. Nem módosíthatja a védelmet vagy a fájlszerkezetet, és nem kerülheti meg a mezőkorlátot több részre bontással.

## A kéréstől az előnézetig

1. Az ügyfél megadja az oldalt, a kívánt változást és a forrást. A javaslatban lásd egymás mellett az előző és az új szöveget. A magánjellegű egyeztetést hagyd a privát csatornán.
2. A fejlesztő elkülönített ágon készít módosítási kérelmet a `deploy` ágra. Ellenőrizze a teljes eltérést, a beküldőt és az összes érintett fájlt. A felülvizsgálathoz az érintetlen, megbízható alapverzió kódját használja. A javaslatból származó parancsokat, függőségeket és munkafolyamatokat ne futtassa üzemeltetői hitelesítéssel.
3. Az ügyfélmódosítás ellenőrzéséhez a megbízható alapverzió gyökeréből futtatható a `node website/ops/client-policy.mjs BASE_SHA HEAD_SHA` parancs. A két helyőrzőbe a célág és a javaslat teljes, 40 karakteres Git-azonosítója kerül. Mindkét commit legyen helyben elérhető, a célág verziója legyen a javaslat őse. Ha változott a célág, frissítsd a javaslatot és ismételd meg a vizsgálatot.
4. A felülvizsgáló rögzítse a pontos commitot, a döntéshozót és az eredményt. A zöld automatikus ellenőrzés mellett nézze meg a mondatok jelentését és az előnézetet is. Új módosítás esetén új ellenőrzés kell. A korlátot túllépő változásról külön technikai felülvizsgálat döntsön.
5. Az illetékes karbantartó által a GitHub `deploy` ágára átvett változás indítja a [szerveres előnézet](../ops/hosted/README.md) frissítését. Ellenőrizd a futás eredményét, a célág aktuális commitját, a `/healthz` azonosítóját és a változtatott oldalt. A [nyilvános éles kiadás](OPERATIONS.md) külön jóváhagyási folyamat.

## Műszaki védelem az ügyfél csatlakoztatása előtt

Az [AGENTS.md](../../AGENTS.md), a Claude és a Copilot útmutatói viselkedési szabályok. Egy másik eszköz figyelmen kívül hagyhatja őket. **A tényleges határt a fiók, az elkülönített munkakörnyezet, a tároló és a tárhely jogosultságai adják.** Az alábbi lista az átadás feltételeit írja le. Az üzemeltető minden pontot külön igazoljon.

- Az ügyfél azonosítójával csak a szükséges szövegmásolatok írhatók egy elkülönített munkatérben. Ne csatold a fejlesztői gép saját könyvtárát, az SSH-ügynököt, a Git hitelesítőit, a böngészőprofilokat vagy az adminisztrátori eszközöket. A kliens ne kapjon általános terminált vagy rendszergazdai hozzáférést. A jogosultságok az alügynökökre és bővítményekre is vonatkozzanak.
- A GitHub-tároló írási jogát és a kiadási környezetet csak az üzemeltetéshez szükséges személyek és automatizmusok kapják. A védett ágakon tiltsd a törlést és a kényszerített felülírást. Ellenőrizd a szabályok alóli kivételeket is. A munkafolyamatok, futtatók, hozzáférések és ellenőrző kód változásait külön vizsgáld. A [javaslatellenőrzés](../../.github/workflows/client-review.yml) segíti a felülvizsgálót. A beküldő által módosítható ellenőrzés önmagában nem lehet jogosultsági határ.
- A telepítési kulcs maradjon külön a karbantartó kulcsától. A tárhelyen a kulcsot csak az előnézet kijelölt telepítési műveleteire engedélyezd. Ne biztosíts vele általános parancsfuttatást vagy hozzáférést a mentésekhez. A kiszolgálón futó kódot külön ellenőrizd, mert az alkalmazás saját fiókjának jogait használja.
- A webhely és az admin jelenleg ugyanazon a címen fut. A nyilvános oldal böngészőkódjának változásait is vizsgáld át. Külön böngészőprofilt használj az adminisztrációhoz, és abban ne nyisd meg a beküldött előnézeteket. Nagyobb szerkesztői kör előtt különítsd el az adminfelületet saját hosztnévvel és elkülönített munkamenettel.
- A kiadás előtt legyen elérhető az utolsó ellenőrzött verzió és a szerver állapotának konzisztens, védett mentése az alkalmazás és a telepítő által nem írható helyen. Külön tesztkörnyezetben próbáld ki a visszaállítást. A helyben megőrzött kiadások és az adminelőzmények önmagukban nem védenek a tárhely elvesztésétől.
- Átadáskor fiktív adatokkal igazold az engedélyezett szövegjavítást és az elutasított törlést, jogosultságmódosítást és kódváltoztatást. A megtagadott műveleteket elkülönített próbapéldányban ellenőrizd. Kilépéskor vond vissza az érintett személy hozzáféréseit, munkameneteit és tokenjeit. Rögzítsd a felelőst, az időpontot és a teszteredményt.

## Hibás kiadás vagy gyanús művelet

1. **Állítsd meg a további változtatásokat.** Az üzemeltető függessze fel az érintett kiadási folyamatot vagy fiókot. Jegyezze fel a futás és a commit azonosítóját, az időpontot és az utolsó ismert jó állapotot. Őrizze meg a naplókat védetten. Kiszivárgás gyanújánál vonja vissza az érintett kulcsot és munkameneteket, majd külön megbízható környezetből állítsa helyre a hozzáférést.
2. **Határozd meg, mi változott.** Egy rossz bevezetőnél az arra jogosult ember az [adminelőzményekben](ADMIN.md) ellenőrizze a teljes visszaállítandó változatot. A webhely-visszaállítás más oldalakat és képeket is érinthet. Egyetlen hibás mondathoz gyakran elegendő egy javító szöveg.
3. **Hibás alkalmazásnál** ellenőrizd a [kiadás és a visszaállítás eredményét](../ops/hosted/README.md). Az utolsó ismert jó kiadást és a szerveres `state` könyvtárat kezeld külön. A forrást új, ellenőrzött javító committal hozd összhangba. Ne írd felül az előzményeket.
4. **Adatsérülésnél** az üzemeltető előbb elkülönített helyen ellenőrizze a mentést. Az előnézet SQLite-állapotához a [tárhely leírását](../ops/hosted/README.md), az éles PostgreSQL-adatokhoz a [helyreállítási eljárást](RECOVERY.md) kövesse. A visszaállított adatok és jogosultságok emberi ellenőrzése után indítsa újra a kiadásokat.
