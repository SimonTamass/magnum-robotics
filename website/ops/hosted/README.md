# MAGNUM – szerveres előnézet

Ez az üzemmód egyetlen webhelyet és egyetlen Node 24 folyamatot szolgál ki. A nyilvános Apache-könyvtárba a `gateway.php` kerül `magnum-gateway.php` néven és a `htaccess` tartalma kerül a webhely saját szabályai közé. Az ACME-ellenőrzést és a tárhely külön segédoldalait meg kell őrizni. A PHP 8.1+ és a Node ugyanazzal a webhelyfelhasználóval fusson. A PHP-nak cURL-re, Unix socket támogatásra, a saját privát mappa elérésére és az alkalmazás újraindításához folyamatindításra van szüksége.

## Előkészítés

1. A webgyökér mellett a `private/magnum` könyvtárban tartsd a `bin/node` futtatót, a `releases` és a `state` könyvtárakat. A saját könyvtárak jogosultsága 0700, a bizalmas fájloké 0600. A Node futtatót ellenőrzött forrásból telepítsd. A `host` fájlba csak a webhely neve kerüljön protokoll és útvonal nélkül. A `web-root.txt` első sora ennek a privát mappának az SSH-kiszolgáló által látott abszolút útvonala.
2. Készíts 32 véletlen bájtból egyszeri beállítási kódot base64url formában. A `state/setup.sha256` fájlba csak a kód SHA-256 lenyomata kerüljön 64 kisbetűs hexadecimális karakterként. A kódot külön add át a tulajdonosnak. Meglévő adatbázis esetén a kód nem ad belépési jogot.
3. A `website` mappában a kiadásból építs a zárolt függőségekkel, Node 24 alatt. Állítsd be a `SITE_MODE=preview`, `ADMIN_HOSTED=1` és `SITE_URL=https://<webhely>` változókat, majd futtasd az `npm run build` parancsot. A helyi build és a hagyományos statikus előnézet külön üzemmód.
4. Minden kiadás külön könyvtárat kap a `releases` alatt. Tartalmazza a `dist` könyvtárat a rejtett manifesttel, az `admin`, `server`, `ops/hosted` könyvtárakat, a `src/data/catalog.json` fájlt, a Nodemailer futtatócsomagját és a teljes Git-azonosítót tartalmazó `REVISION` fájlt. A csomag ne tartalmazzon fejlesztői adatbázist, SSH-konfigurációt vagy jelszót.

## Kiadás és helyreállítás

A `current` szimbolikus hivatkozást egyetlen átnevezéssel váltsd át a kiválasztott kiadásra. A régi folyamat egy másodpercen belül észleli a váltást, lezárja az adatbázist és a hallgató socketet. Az első webes kérés a privát mappából indítja a `bin/node current/ops/hosted/run.mjs` folyamatot. A kapu kizárólag helyi Unix sockethez csatlakozik, a szerver publikus TCP-portot nem nyit. Újraindítás után ellenőrizd a `/healthz` revízióját, az admin belépést és a nyilvános főoldalt.

Hibánál a korábbi hivatkozást állítsd vissza. Első telepítésnél a korábbi statikus dokumentumok továbbra is a webgyökérben maradhatnak, a kapu visszavonásához az eredeti Apache-szabályokat állítsd vissza. A weboldal verzióelőzményei és a program kiadásai külön kezelhetők. A `state` nem része a kiadási könyvtárnak. Mentéséhez használj konzisztens SQLite-mentést vagy a folyamat leállítása után készíts védett másolatot a teljes mappáról.

Az előnézeti adminhoz HTTPS vagy a [helyi SSH-indító](../../MAGNUM-ADMIN.cmd) szükséges. A célgépen a `127.0.0.1:4322` cím a szerver saját socketjéhez vezet. A nyilvános kapu nem fogad el a kliens által küldött protokoll- vagy IP-felülírást. Az admin első fiókját csak a kijelölt tulajdonos hozza létre. Az éles űrlap, a levélküldés és az indexelés külön jóváhagyott kiadáshoz tartoznak.

## A kiadás ellenőrzése

A szerveres build helyi másolatában, a `REVISION` fájl és a beállított HTTPS `SITE_URL` mellett futtasd a `node scripts/check-hosted.mjs` parancsot. A `--test-form` kapcsoló egyetlen fiktív beküldést is végez az ellenőrzött előnézeten. A `node scripts/performance.mjs --cold-home --deployed-preview` parancs tíz független mobilos mérést végez ugyanazon a HTTPS-címen.
