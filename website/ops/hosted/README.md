# MAGNUM – szerveres előnézet

Ez az üzemmód egyetlen webhelyet és egyetlen Node 24 folyamatot szolgál ki. A nyilvános Apache-könyvtárba a `gateway.php` kerül `magnum-gateway.php` néven és a `htaccess` tartalma kerül a webhely saját szabályai közé. Az ACME-ellenőrzést és a tárhely külön segédoldalait meg kell őrizni. A PHP 8.1+ és a Node ugyanazzal a webhelyfelhasználóval fusson. A PHP-nak cURL-re, Unix socket támogatásra, a saját privát mappa elérésére és az alkalmazás újraindításához folyamatindításra van szüksége.

## Automatikus telepítés a GitHub deploy ágáról

A [Deploy hosted preview](../../../.github/workflows/deploy.yml) a [GitHub-tároló](../../../) `deploy` ágára érkező push vagy összeolvasztás után frissíti a szerveres előnézetet. A főoldal címe `$PREVIEW_URL/ro/`. A helyi tárolóban a `github/deploy` jelöli ezt a távoli ágat. A HexaLab `origin/deploy` és az [éles jóváhagyási folyamat](../../docs/OPERATIONS.md) külön marad.

### Futási idő és ellenőrzések

A cél egy előkészített módosításnál 1–2 perc a PR műszaki ellenőrzésének indulásától a sikeres szerveres visszaigazolásig. Az Actions felületén a **Technical preview review** indulását és a hozzá tartozó **Deploy hosted preview** befejezését hasonlítsd össze. Az egymást átfedő feladatok időtartamát ne add össze. A várakozás a futtatóra, a szükséges emberi jóváhagyás vagy a szerveres referencia külön frissítése meghosszabbíthatja ezt az időt.

- A [közös build](../../../.github/workflows/preview-build.yml) a teszteket az adat- és típusellenőrzéssel párhuzamosan indítja. Az Astro ellenőrzés és a build egymás után fut. Bármelyik lépés hibája megállítja a kiadást.
- A védett ágon a szerver ellenőrzése és a pontos commit buildje egyszerre indul. A telepítés mindkettő sikerére vár. A csomag letöltése után még az SSH-kapcsolat előtt ellenőrzi a commitot és a csomag SHA-256 lenyomatát.
- A PR csomagja csak összehasonlításra szolgál. A kiadás saját futásából veszi át a csomagot, és megtartja a környezeti jóváhagyásokat, a mentést, a szerveroldali ellenőrzést és a visszaállítást.

### Kézi indítás a GitHubon

Nyisd meg az **Actions → Deploy hosted preview → Run workflow** menüt. Válaszd ki az ágat, majd az `operation` mezőben a műveletet. A `revision` mezőt csak telepítéskor töltsd ki.

| Művelet | Választható ág | Eredmény |
| --- | --- | --- |
| `status` (alapértelmezett) | `main` vagy `deploy` | Megmutatja az aktív szerververziót és a `deploy` ág legutóbbi commitját, jelzi az eltérést. A szerveren semmit sem módosít. |
| `check` | `main` vagy `deploy` | A `deploy` ág legutóbbi commitján futtatja a teszteket és elkészíti az előnézeti buildet, SSH-kapcsolat és telepítés nélkül. |
| `deploy` | Csak `deploy` | A `revision` mezőbe másold a `deploy` ág ellenőrzött, legutóbbi commitjának teljes, 40 karakteres SHA-azonosítóját. Ugyanazok az ellenőrzések és jóváhagyások érvényesek, mint push esetén. |

A telepítés csak akkor folytatódhat, ha a szerveren aktív commit megegyezik a célcommittal vagy annak őse. Ha az előzmények eltérnek, a telepítés leáll. Ilyenkor egyeztesd a szerver és a `deploy` ág változásait az üzemeltetővel. A kézi indítás is megőrzi a futtatókód, a JavaScript és az SVG-fájlok külön ellenőrzését, valamint a hibás váltás utáni automatikus visszaállítást.

### Kiadási előzmények és visszaállítás az adminból

Első bevezetéskor az üzemeltető a korábbi, igazolt GitHub-futásokat és a szerveren idő szerint hozzájuk párosított mentéseket opcionálisan a privát `guard/history-seed.json` fájlban készítheti elő. A napló az első sikeres váltással egy tranzakcióban olvassa be a [sorrendben ellenőrzött rekordokat](ledger.mjs). Az utolsó rekordnak a váltás előtti kiadáshoz kell tartoznia. Az importált sorokhoz nem jár visszaállítási jogosultság.

Az **Istoricul versiunilor → Publicări** lapon a szerveres kiadásokat és visszaállításokat találod. Az adminban végzett tartalmi szerkesztések külön események. A GitHubon elindított build önmagában még nem jelent szerveres váltást.

A [telepítő](deploy.mjs) a korlátozott SSH-kapcsolaton küldi el a GitHub-futás kezdeményezőjét, az összefoglalót és az előző aktív commit óta módosult fájlok listáját. Nagy változásnál a lista részleges lehet. Az [aktiváló](activate.mjs) a szerveren állapítja meg a két verziót és a mentés idejét. Sikeres ellenőrzés után a [napló](ledger.mjs) a `revisions` táblába írja az eseményt. Sikertelen váltáskor megkísérli a hibát is rögzíteni. A metaadatokba ne kerüljön titok, token vagy személyes elérhetőség. A mentés időpontja a régi bejegyzésben a mentéspár cseréje után is látható.

A GitHub-fiók a futás eredeti kezdeményezője. Újrafuttatáskor az eltérő indító külön szerepel. A commitokhoz a GitHub által társított szerzők tájékoztató adatok. Sem a nevük, sem a commit szövege nem igazol helyi adminfiókot. A későbbi MCP-integráció a szerveren, a commit létrehozása után és a kiadás előtt hívhatja a [`bindDeploymentActor(db, authenticatedUserId, sha)`](../../server/admin/attribution.mjs) függvényt. A felhasználó azonosítóját a hitelesített munkamenetből, a teljes SHA-t a ténylegesen létrehozott commitból vedd. Ez a hozzárendelés nem ad kiadási vagy visszaállítási jogot.

1. Az aktív kiadás részleteiben ellenőrizd a célverziót. A **Revino la versiunea anterioară** művelethez tulajdonosi fiók, `history` és `restore` jogosultság, valamint jelszavas megerősítés kell.
2. Csak a közvetlenül előző, ellenőrzött kiadásra lehet visszaváltani. A szerver újra ellenőrzi a jogosultságot és a fájlok sértetlenségét, majd friss adatbázismentést készít. A webhely, az admin és a szerver a korábbi kóddal és futtatókörnyezettel indul. Az adatbázisok, fiókok, feltöltések és beállítások aktuális állapota megmarad. Ha az ellenőrzés sikertelen, az aktiváló automatikusan visszakapcsol a művelet előtti kiadásra.
3. Egy régebbi kiadás adminfelületéről még hiányozhat a kiadási előzmények nézete. A GitHub `deploy` ágának aktuális állapotához a fenti kézi munkafolyamatban futtasd a `status`, majd a `check` műveletet. A `deploy` ágon indítsd a `deploy` műveletet az ellenőrzött legfrissebb teljes SHA-val és az előírt jóváhagyásokkal.

### Személyes MCP-kapcsolatok

A szerveren a személyes belépéshez a PHP-átjárót és az Apache-szabályokat is frissítsd. Az átjáró csak a `/mcp`, `/oauth/register`, `/oauth/token` és `/oauth/revoke` gépi végpontoknál enged hiányzó Origin fejlécet POST esetén. Ezek nem kapnak admin sütit. Az adminműveletek továbbra is azonos eredetű böngészőből, munkamenettel érhetők el. A visszatérési címet a szerver pontosan ellenőrzi. Az asztali alkalmazás dinamikus portú helyi visszahívást használhat a numerikus loopback címen. Webes klienshez a szolgáltató pontos HTTPS visszatérési címeit a szerver privát `guard/mcp-redirects.json` fájljában add meg JSON-tömbként. A módosítás újraindításkor lép életbe. Ne használj helyettesítő karaktert.

A `/.well-known/oauth-protected-resource/mcp` és a `/.well-known/oauth-authorization-server` a beállított HTTPS-címből épül fel. A kliens a `resource` paraméterben mindkét lépésnél a teljes MCP-címet küldje, a kódváltáshoz S256 PKCE szükséges. A hozzáférési kulcs 15 percig érvényes, a frissítőkulcs minden használatkor cserélődik. A belépés és a jóváhagyás próbájához használd a `node --test tests/mcp-login.test.mjs tests/mcp-tools.test.mjs` és a build után a `node scripts/mcp-browser.mjs` parancsot. A [fiókok és javaslatok kezelése](../../docs/ADMIN.md) az adminból történik.

### Egyszeri beállítás

A **Settings → Secrets and variables → Actions → Variables** lapon hozz létre egy `PREVIEW_URL` nevű tárolószintű változót. Az előnézet HTTPS-alapcímét add meg útvonal, záró perjel és lekérdezési paraméterek nélkül. Helyi ellenőrzéshez ugyanazt az értéket állítsd be a `PREVIEW_URL` környezeti változóban.

1. A szerveren a `/private/magnum/current` hivatkozás mutasson egy működő `releases/<teljes Git SHA>` könyvtárra. Új tárhelynél előbb végezd el az alábbi kézi előkészítést. A `state` és a `guard` könyvtár tulajdonosa a webhely felhasználója legyen, 0700 jogosultsággal. Az admin és az előnézeti számláló adatbázisának már léteznie kell.
2. Üzemeltetőként telepítsd az átnézett `receiver.mjs`, `verify-site.mjs`, `activate.mjs`, `snapshot.mjs`, `ledger.mjs`, `release-info.mjs` és `rollback.mjs` fájlokat a `guard/` alá. A működő, ellenőrzött kiadásból másold a `dist` könyvtárat a `guard/baseline/dist` helyre, az `admin`, `server`, `ops` és `node_modules` könyvtárakat a `guard/runtime/` alá. Ellenőrizd a friss `guard/runtime/ops/hosted/run.mjs` indítót is. A fogadót, a naplózást és az indítót együtt frissítsd az első új kiadás előtt. Valódi könyvtárakat használj. A külön Ed25519 telepítőkulcs nyilvános részét kizárólag az alábbi [kényszerített paranccsal és korlátozásokkal](https://man.openbsd.org/sshd#restrict) vedd fel az `authorized_keys` fájlba.

   ```text
   restrict,command="cd /private/magnum && LD_LIBRARY_PATH=./bin/compat exec ./bin/node guard/receiver.mjs" ssh-ed25519 <nyilvános-kulcs> magnum-hosted-preview-actions
   ```

   A kulccsal az SSH szabványos bemenetére küldött `check` sorra a `MAGNUM restricted deploy ready` választ kell kapnod. Üres bemenettel a `true` távoli parancs is hibával álljon le. Ha bármelyik próba eltér, vond vissza az új kulcsot. Az üzemeltető személyes kulcsa maradjon a saját gépén.
3. Engedélyezd az Actions futtatását és védd a `deploy` ágat. Csak ellenőrzött módosítás kerülhessen rá, mert a kiadott kód a webhely felhasználójaként fut. A GitHub **Settings → Environments** alatt hozz létre egy [hosted-preview környezetet](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). A **Deployment branches and tags** beállításnál csak a `deploy` ágat engedélyezd. A telepítés az előírt jóváhagyások után automatikusan folytatódik. Privát tárolóban a környezet használatához GitHub Pro, Team vagy Enterprise csomag kell.
4. A `hosted-preview` környezethez add hozzá az öt [Actions-titkot](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets). Az `ssh.env` helyi fájl marad, a GitHub nem olvassa.

| Titok | Érték |
| --- | --- |
| `SSH_HOST` | Az SSH-kiszolgáló neve vagy IPv4-címe, protokoll és port nélkül |
| `SSH_PORT` | A tárhely tényleges SSH-portja |
| `SSH_USER` | Az előnézet SSH-felhasználója |
| `SSH_PRIVATE_KEY` | Az automatizáláshoz létrehozott, interaktív jelszókérés nélkül használható privát kulcs teljes többsoros tartalma |
| `SSH_KNOWN_HOSTS` | Az üzemeltető által hitelesített kiszolgálókulcs teljes `known_hosts` sora. Egyedi portnál a sor eleje `[gépnév]:port`. A helyi `SSH_KNOWN_HOSTS` változó fájlútvonalat ad meg, onnan a megfelelő sort másold ki. |

### Jóváhagyott terméktörlés

A rögzített szerveres referencia az eltűnő oldalt vagy az új átirányítást elutasítja. A klienscsomag és a telepítőkulcs nem módosíthatja ezt a referenciát. Az új referencia előzetes vizsgálatához az üzemeltető az ellenőrzött, törlés előtti forrásból, a jóváhagyott javaslattal és a CI-vel megegyező Linux-környezetben futtathatja a következőt a `website` könyvtárban.

```sh
npm run editor -- reference reports/propunere.json "$PREVIEW_URL"
```

A parancs külön helyi `preview/dist` mappát állít elő a szerveres üzemmódhoz. Nem telepít és nem ér el SSH-kulcsot. A kijelölt üzemeltető hasonlítsa össze a visszaigazolt PR és a helyi patch összes eltérését, ellenőrizze a pontos kiadást és a korábbi hivatkozásokat. Tartsa meg a korábbi referenciát és a visszaállítási lehetőséget. A referenciacserére az alábbi rend vonatkozik. A korábbi termék visszaállításához is a megfelelő referencia kell.

### Első futtatás és hibakezelés

A referenciafájlokat ugyanazzal a Linux-builddel készítsd, mint a GitHub Actions. A JavaScript és az SVG esetében a védelem minden bájtot összevet. Windowsról átvett referencia esetén már az eltérő sorvég is elutasítást okozhat. Egyeztesd a teljes csomag lenyomatát a GitHub által rögzített értékkel, nézd át az eltéréseket, és csak az igazolt referenciafájlt cseréld, a régi példány megőrzésével.

A [futtatókód ellenőrzője](check-runtime.mjs) a Gitben előkészített szerver-, admin- és védelmi fájlokat, a kaput és a zárolt Nodemailer, parse5 és entities csomagokat ellenőrzi. Eltérésnél a build megáll. A `website` mappából a `node ops/hosted/check-runtime.mjs` kiírja a lenyomatot. A `runtime.sha256` értékét kizárólag az új összetevők külön telepítése és ellenőrzése után frissítsd. A szerveren telepített védelem a Gitben lévő lenyomattól függetlenül érvényesül.

Az ellenőrzött módosításokat a gyökérben lévő workflow-val együtt olvaszd be a GitHub `deploy` ágába. Az **Actions → Deploy hosted preview** alatt keresd a megfelelő commitot. A sikeres futás összegzésében a `deployed` értéke egyezzen a `$PREVIEW_URL/healthz` válaszának `revision` értékével.

- A build a `website` mappából, Node 24-gyel fut. Az `npm ci`, `npm run check`, `npm test` és az adminos előnézeti build után egy külön feladat kapja meg az SSH-titkokat. A csomag a `REVISION`, `dist` és `src/data/catalog.json` tartalmára korlátozódik. A csomagolt katalógus kizárólag a nyilvános termékek és alkalmazások nevét, slugját és a termékek publikáltsági jelzőjét tartalmazza. Ezt a workflow összeveti a felépített webhely nyilvántartásával.
- A telepítések egymást követik. A [telepítő](deploy.mjs) feltöltés előtt és váltás előtt is ellenőrzi az ág aktuális commitját. Ha időközben újabb frissítés érkezett, a régi futás összegzésében `skipped` jelenik meg.
- A [fogadó](receiver.mjs) ellenőrzi a műveletet, a futás sorszámát és a fájlokat. A csomag legfeljebb 32 MiB, kicsomagolva 48 MiB, fájlonként 8 MiB és legfeljebb 2000 bejegyzés. Egy feltöltés öt percig, egyszer aktiválható. Ütközésnél ellenőrizd a futó folyamatokat. A `guard/receiver.lock` és a `.new` fájlok csak bizonyítottan megszakadt művelet után vizsgálhatók felül.
- A [referencia-ellenőrzés](verify-site.mjs) elutasítja a rögzített oldalak eltűnését vagy nagyarányú csonkolását, a rögzített modellek és alkalmazások eltávolítását, az új átirányításokat és a jóvá nem hagyott JavaScript- és SVG-változásokat. A Node-program, az admin, a futtatócsomagok, az Apache és a PHP-kapu frissítése külön üzemeltetői feladat. Referenciacserénél állítsd le az automatikus kiadást, teszteld a pontos új verziót elkülönítve, őrizd meg a korábbi referenciát és a futtatókódot, majd az átnézett példányokat üzemeltetőként telepítsd. Az érkező csomag sosem válhat automatikusan referenciává.
- Váltás előtt a [mentés](snapshot.mjs) ellenőrzi a két SQLite-adatbázis privát másolatát. A `guard/backups` a három legutóbbi igazolt mentéspárt őrzi. A két adatbázis mentése külön történik. Az adatbázisok visszaállítása kézi, elkülönített ellenőrzéshez kötött. A tárhely teljes elvesztéséhez külön fiókban őrzött külső mentés kell.
- Az [aktiváló](activate.mjs) egyetlen átnevezéssel váltja át a `current` hivatkozást. A futtató HTTPS-en ellenőrzi a verziót, a román főoldalt, az indexelési tiltást, az előnézeti API-t és az adminoldalt. Ha ez sikertelen, az SSH-kapcsolat megszakad vagy 90 másodperc alatt nincs visszaigazolás, az aktiváló visszavált a korábbi kiadásra. Sikertelen ellenőrzésnél a futtató a korábbi verziót is ellenőrzi, és hibát jelez.
- Ha a visszaállítás sem igazolható, ellenőrizd a `current` célját, a `current/REVISION` fájlt és a `/healthz` választ. A javításig függeszd fel a további kiadásokat. Egy korábbi sikeres változathoz a hibás módosítás visszavonásával, új committal térhetsz vissza. Átmeneti hibánál az ág legutóbbi commitjának teljes futását indítsd újra.
- Siker után az öt legfrissebb `releases/auto-<SHA>-<futás>-<próba>` könyvtár, illetve az aktuális és a közvetlenül előző kiadás megmarad. A kézzel telepített könyvtárakat a takarítás kihagyja. A `state` adatkönyvtár, az Apache-szabályok és a PHP-kapu külön maradnak. Az eltérő build az adminban új aktív tartalomverziót hozhat létre. A korábbi szerkesztések az [előzményekben](../../docs/ADMIN.md) érhetők el.

## Előkészítés

1. A webgyökér mellett a `private/magnum` könyvtárban tartsd a `bin/node` futtatót, a `releases` és a `state` könyvtárakat. A saját könyvtárak jogosultsága 0700, a bizalmas fájloké 0600. A Node futtatót ellenőrzött forrásból telepítsd. A `host` fájlba csak a webhely neve kerüljön protokoll és útvonal nélkül. A `web-root.txt` első sora ennek a privát mappának az SSH-kiszolgáló által látott abszolút útvonala.
2. Készíts 32 véletlen bájtból egyszeri beállítási kódot base64url formában. A `state/setup.sha256` fájlba csak a kód SHA-256 lenyomata kerüljön 64 kisbetűs hexadecimális karakterként. A kódot külön add át a tulajdonosnak. Meglévő adatbázis esetén a kód nem ad belépési jogot.
3. A `website` mappában a kiadásból építs a zárolt függőségekkel, Node 24 alatt. Állítsd be a `SITE_MODE=preview` és az `ADMIN_HOSTED=1` változókat, a `SITE_URL` értékét pedig vedd át a `PREVIEW_URL` változóból. Futtasd az `npm run build` parancsot. A helyi build és a hagyományos statikus előnézet külön üzemmód.
4. Minden kiadás külön könyvtárat kap a `releases` alatt. Tartalmazza a `dist` könyvtárat a rejtett manifesttel, az `admin`, `server`, `ops/hosted` könyvtárakat, a `src/data/catalog.json` fájlt, a zárolt Nodemailer, parse5 és entities futtatócsomagokat és a teljes Git-azonosítót tartalmazó `REVISION` fájlt. Az üzemeltető az ellenőrzött függőségeket a `package-lock.json` alapján, elkülönített könyvtárban telepítse az `npm ci --omit=dev --ignore-scripts` paranccsal. A szerkeszthető mezőket a privát manifest és az archivált oldalak alapján állítja össze a szerver. A csomag ne tartalmazzon fejlesztői adatbázist, SSH-konfigurációt vagy jelszót.

## Kiadás és helyreállítás

A `current` szimbolikus hivatkozást egyetlen átnevezéssel váltsd át a kiválasztott kiadásra. A régi folyamat egy másodpercen belül észleli a váltást, lezárja az adatbázist és a hallgató socketet. Az első webes kérés a privát mappából indítja a `bin/node current/ops/hosted/run.mjs` folyamatot. A kapu kizárólag helyi Unix sockethez csatlakozik, a szerver publikus TCP-portot nem nyit. Újraindítás után ellenőrizd a `/healthz` revízióját, az admin belépést és a nyilvános főoldalt.

Hibánál a korábbi hivatkozást állítsd vissza. Első telepítésnél a korábbi statikus dokumentumok továbbra is a webgyökérben maradhatnak, a kapu visszavonásához az eredeti Apache-szabályokat állítsd vissza. A weboldal verzióelőzményei és a program kiadásai külön kezelhetők. A `state` nem része a kiadási könyvtárnak. Mentéséhez használj konzisztens SQLite-mentést vagy a folyamat leállítása után készíts védett másolatot a teljes mappáról.

Az előnézeti adminhoz HTTPS vagy a [helyi SSH-indító](../../MAGNUM-ADMIN.cmd) szükséges. A célgépen a `127.0.0.1:4322` cím a szerver saját socketjéhez vezet. A nyilvános kapu nem fogad el a kliens által küldött protokoll- vagy IP-felülírást. Az admin első fiókját csak a kijelölt tulajdonos hozza létre. Az éles űrlap, a levélküldés és az indexelés külön jóváhagyott kiadáshoz tartoznak.

## A kiadás ellenőrzése

A szerveres build helyi másolatában, a `REVISION` fájl és a beállított HTTPS `SITE_URL` mellett futtasd a `node scripts/check-hosted.mjs` parancsot. A `--test-form` kapcsoló egyetlen fiktív beküldést is végez az ellenőrzött előnézeten. A `node scripts/performance.mjs --cold-home --deployed-preview` parancs tíz független mobilos mérést végez ugyanazon a HTTPS-címen.
