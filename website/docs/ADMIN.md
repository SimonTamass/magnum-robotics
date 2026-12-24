# A MAGNUM adminfelület használata

## Tesztoldal

A szerveres adminfelület megnyitásához illeszd az `/admin/` útvonalat a GitHub-tároló [`PREVIEW_URL` változójában](../ops/hosted/README.md#egyszeri-beállítás) megadott HTTPS-alapcím végére. Az üzemeltető az [SSH-indítóval](../MAGNUM-ADMIN.cmd) is csatlakozhat a projekt gyökerében lévő privát `ssh.env` beállításaival. Ilyenkor hagyd nyitva az ablakot, majd nyisd meg az [SSH-kapcsolaton futó oldalt](http://127.0.0.1:4322/admin/). Az „Conexiune SSH” felirat jelzi, hogy a szerveren dolgozol. A kapcsolatot a Ctrl+C billentyűkkel állíthatod le.

Az `/admin/` címen az első rendszergazda a felhasználónevével vagy az e-mail-címével és a jelszavával léphet be. Az első fiók neve akkor használható belépésre, ha 3–64 karakteres, és csak ékezet nélküli latin betűt, számot, pontot, kötőjelet vagy aláhúzást tartalmaz. A név megváltoztatása ezt a belépési nevet is módosítja. A többi fiókhoz e-mail-cím és jelszó kell.

A főoldal szerkesztése és a verziók visszaállítása azon a példányon lép érvénybe, amelybe bejelentkeztél. A tesztoldalon a látogatók is azonnal látják a változtatást. Új build indításakor az új változat lesz aktív. Az előző változat elérhető marad a verzióelőzményekben.

## Az űrlapok értesítési címe

A szuperadmin az **Prezentare generală → E-mail** kártyán állítja be a címzettet. A **Adaugă destinatar** vagy **Schimbă adresa** gombra kattintva egyetlen postafiókot adhat meg. A cím törlése és a mentés kikapcsolja a küldést. A címet és a módosítások előzményeit csak a védett rendszergazdai szerepkör láthatja és állíthatja vissza. A belépéshez használt e-mail-cím ettől független.

Bekapcsolt küldésnél az ajánlatkérés, a bemutatókérés, a projekt és az általános kapcsolatfelvétel a beállított postafiókba küld valódi levelet. A tárgy elején a `[TEST]` jelzés látszik. A tesztoldalon használj fiktív beküldői adatokat. A kitöltő tesztcímére nem megy levél. Címzettváltás után töltsd újra a korábban nyitva hagyott űrlapot.

Az űrlap jelzi, ha a levelező átvette az üzenetet. A beérkezést a címzett postafiókjában ellenőrizd. Kikapcsolt állapotban a gomb felirata „Testează formularul”, és a próba nem küld e-mailt.

## Statisztikák és Google Analytics

A **Statistici** menü 7 vagy 30 napot összesít UTC szerint. A saját mérés az engedélyezett oldalmegtekintéseket, a leggyakrabban megnyitott oldalakat és a megkereséseket mutatja. A számlálók megtekintéseket mérnek, ugyanaz a látogató többször is szerepelhet. A tesztoldal a sikeres tesztbeküldések napi darabszámát tárolja. Az űrlap tartalma bekapcsolt küldésnél a címzett postafiókjába kerül. A napi adatokat CSV-fájlként letöltheted.

A mérési azonosítóhoz válaszd a **Statistici** menü Google Analytics kártyáját. A mező kizárólag GA4-mérési azonosítót fogad, például `G-ABC123DEF4`. Üresen hagyva a külső mérés kikapcsolt állapotban marad. Az azonosító mentéséhez statisztikai és beállítási jog szükséges. A változás naplózott és visszaállítható. A Google-kód csak HTTPS-en és a megfelelő látogatói hozzájárulás után indulhat. A korábbi hozzájárulás új mérési azonosítóra nem érvényes. Az adminfelületet a mérés kihagyja.

## Helyi fejlesztői példány

Indítsd el a [MAGNUM-V4.cmd](../MAGNUM-V4.cmd) fájlt, majd nyisd meg a [kezelőfelületet](http://127.0.0.1:4321/admin/). Parancssorból a `website` mappában Node 24-gyel az `npm run build`, majd az `npm start` parancsot használd. A szerver leállításához nyomj Ctrl+C-t az indítóablakban.

## Első belépés

Az első fiókot a kijelölt tulajdonos állítja be az üres példányon. Ehhez külön művelet tartozik, a belépőoldalon nincs telepítőűrlap. Az azonos eredetű `POST /admin/api/setup` JSON-mezői a `name`, `email` és `password`. A tesztoldalon HTTPS és a külön átadott egyszeri kód (`setupToken`) is szükséges. A szerver csak a kód lenyomatát tárolja. A helyi beállítás csak a saját gépen használható. Meglévő fiók mellett az API elutasítja az ismételt beállítást. Jelszót és kódot ne írj parancselőzménybe vagy a forráskódba.

Használj legalább 12 karakteres egyedi jelszót, és mentsd el jelszókezelőbe. A további fiókokat a **Utilizatori** menüben lehet létrehozni. Saját jelszavadat az oldalsáv alján a nevedre kattintva módosíthatod. Mobilon előbb nyisd ki a menüt.

A munkamenet nyolc óráig érvényes. Fiók letiltása, jelszócsere, e-mail-cím vagy szerepkör módosítása után az érintett régi munkamenetek megszűnnek. A saját fiókodat nem tudod letiltani vagy más szerepkörbe helyezni. Másik rendszergazda beállíthat új jelszót. Automatikus e-mailes jelszó-visszaállítás nincs.

## Fiók kérése és jóváhagyása

Az első beállítás után a román belépőoldalon a **Nu ai cont? Înregistrează-te** hivatkozás nyitja meg a regisztrációt (`/admin/#inregistrare`). A kérelmező megadja a teljes nevét, e-mail-címét és saját jelszavát, majd a **Trimite cererea** gombra kattint. Őrizze meg a megjelenő kérelemszámot. Ezzel önmagában nem lehet belépni. Automatikus e-mailt a rendszer nem küld.

A **Administrator** a **Utilizatori → Cereri în așteptare** listában nyithatja meg a kérelmet. Az e-mail-cím nincs automatikusan hitelesítve. Jóváhagyás előtt egy korábbról ismert csatornán azonosítsd a kérelmezőt, és kérd el tőle a kérelem számát. A jelszavát soha ne kérd el. Egyezés esetén válaszd ki a feladatához szükséges szerepkört, majd kattints a **Aprobă** gombra. A kérelmező ezután a saját jelszavával léphet be. A regisztrációs folyamatban rendszergazdai szerepkör nem választható.

A függő kérelem külön tárolja a nevet, e-mail-címet, jelszólenyomatot, kérelemszámot és időpontot. Az elutasítás külön megerősítést kér, eltávolítja a kérelmet, és nem hoz létre fiókot. Ugyanarra a címre beküldött újabb kérés nem módosít meglévő fiókot vagy függő kérelmet. Ilyenkor az első kérelem száma marad érvényes. Ha a szám elveszett vagy nem egyezik, ellenőrizd a személyazonosságot, utasítsd el a régi kérelmet, és kérj új regisztrációt. A várólista legfeljebb 100 kérelmet fogad.

## Ki mit láthat?

Minden aktív fiók látja az oldalak, robotmodellek és helyi megkeresések számát, valamint a katalógust. A beküldött űrlapok tartalmát az adminfelület nem mutatja. Fiókonként egy szerepkör választható.

| Induló szerepkör | Hozzáférés |
| --- | --- |
| Administrator | Minden funkció. A szerepkör védett. |
| Editor | Áttekintés, a román főoldal bevezetőjének szerkesztése és a weboldal előzményei. |
| Observator | Áttekintés. |

A **Roluri** menüben új szerepköröket állíthatsz össze. Külön adható a főoldal szerkesztése, a felhasználókezelés, a szerepkörök kezelése, az előzmények olvasása és a visszaállítás. Az előzményolvasás a weboldal változásait mutatja. A fiókok és szerepkörök történetéhez az adott kezelési jog is kell. A visszaállításhoz mindhárom szükséges, azaz előzményolvasás, visszaállítás és az érintett terület kezelése.

Csak saját jogaidon belül adhatsz hozzáférést. A saját szerepköröd jogosultságait nem módosíthatod. A fiókok letilthatók. Archiválás előtt a szerepkör minden fiókját másik szerepkörbe kell áthelyezni.

## Belépés saját fiókkal az MCP-n keresztül

1. Az online előnézeten lépj be a saját jóváhagyott fiókoddal. A **Conexiuni MCP → Copiază adresa** gomb a kiszolgáló címét másolja. Ezt add meg a kliensben távoli HTTP MCP-kiszolgálóként, OAuth-hitelesítéssel. A kliensben a dinamikus regisztrációt válaszd, ha rákérdez. Mindenki külön kapcsolódjon.
2. A böngészőben kizárólag a MAGNUM saját belépési oldalán add meg a jelszavadat. Ellenőrizd a nevedet, a megjelenő fiókazonosítót, a visszatérési címet és a kért engedélyeket. A **Permite accesul** gomb engedélyezi a kapcsolatot, a **Refuză** elutasítja. Ha nem te kezdeményezted a belépést, utasítsd el.
3. Kérd le a kapcsolt fiókot a `magnum_whoami` eszközzel, majd az aktuális bevezetőt a `magnum_get_intro` eszközzel. A `magnum:read` csak ezeket engedi. A `magnum:write` engedély és a meglévő `site` szerkesztési jog együtt teszi elérhetővé a `magnum_propose_intro` eszközt. A román szöveget és a lekért verziót add át. A javaslatot csak te látod a **Propuneri de verificat** alatt, legfeljebb 24 órán át.
4. Hasonlítsd össze a két szöveget. Az **Aprobă și publică** az előnézeten azonnal közzéteszi a változást. A **Respinge** visszautasítja. Időközben változott szöveghez kérj új javaslatot. A közzétett módosítás az **Istoricul versiunilor → Site** alatt a névvel, azonosítóval, MCP-jelöléssel, idővel és a régi és új szöveggel szerepel. A javaslat nem indít GitHub-kiadást. Tartós változtatáshoz a jóváhagyott szöveget a forrásban is át kell vezetni a meglévő kiadási eljárással.
5. A **Conexiuni MCP → Conexiunile mele → Revocă accesul** lezárja a választott kapcsolatot és törli annak függő javaslatait. A böngészőből való kijelentkezés önmagában nem vonja vissza a kapcsolatot. A hozzáférés legfeljebb 30 napig él. Jelszó-, e-mail-, szerep- vagy jogosultságváltozás és a fiók letiltása érvényteleníti az érintett kapcsolatokat.

## Telepítések és visszatérés az előző kiadásra

Az **Istoricul versiunilor** menü **Publicări** szűrője a szerveren naplózott telepítéseket és visszaállításokat mutatja. A **Toate** listán is megtalálod őket, akkor is, ha csak az adminfelület vagy a szerver kódja változott. A **Site** szűrő a weboldal tartalmi verzióit mutatja.

Nyiss meg egy bejegyzést. Az **Activă** jelöli a jelenlegi kiadást, a **Finalizată** a korábban sikeresen lezárult műveletet, az **Eșuată** a sikertelen próbálkozást. A művelet időpontja mellett külön láthatod a biztonsági mentés idejét és elérhetőségét a **Copie de siguranță** sorban. A **Fără dată înregistrată** azt jelzi, hogy nincs rögzített mentési időpont.

A két verzió azonosítója és a **Fișiere modificate** lista segít áttekinteni a változást. A **listă parțială** jelzésnél csak a fájlok egy része látszik. Ha elérhető a **Compară pe GitHub** hivatkozás, a tárolóhoz hozzáférő felhasználók a kód eltéréseit is megnézhetik.

A **Cont GitHub** a futtatáshoz tartozó fiók, a **Relansată de** az újraindító személy, az **Autori GitHub** pedig a módosítások ismert szerzőit mutatja. Az adminból indított visszaállításnál a **Cont administrator** sorban látod a kezdeményező nevét és azonosítóját. A **Cont MCP** csak akkor jelenik meg, ha a rendszer a művelethez hitelesített MCP-fiókot is kap.

1. **Administrator** szerepkörrel nyisd meg az **Activă** jelzésű bejegyzést.
2. Válaszd a **Revino la versiunea anterioară** gombot. Csak a szerveren közvetlenül előtte futó kiadásra térhetsz vissza. A gomb akkor jelenik meg, ha a szerver ezt a kiadást visszaállíthatónak jelzi.
3. Ellenőrizd a két verzióazonosítót, írd be az aktuális jelszavad a **Parola actuală** mezőbe, majd kattints a **Confirmă revenirea** gombra.

A váltás előtt új biztonsági mentés készül. A weboldal, az adminfelület és a szerver kódja együtt vált vissza. Az adatbázis aktuális állapota, a fiókok, a megkeresések, a feltöltések és a beállítások megmaradnak. A GitHubon tárolt kód változatlan marad. A sikeres ellenőrzés után az adminfelület újratöltődik. Régebbi kiadásban még hiányozhat a **Publicări** nézet.

## Verzió visszaállítása

1. Nyisd meg az **Istoricul versiunilor** menüt, majd válaszd ki a weboldal, a fiókok vagy a szerepkörök szűrőjét.
2. Kattints a kívánt állapotot tartalmazó bejegyzésre. A részletekben ellenőrizd a szerzőt, az időpontot és a módosított mezőket.
3. Válaszd a **Restaurează versiunea** gombot. Ellenőrizd az aktuális és a visszaállítandó értékeket, majd erősítsd meg. Csak eltérő, engedélyezett állapotnál jelenik meg ez a gomb.
4. Frissítsd a megnyitott weboldalt. A művelet új bejegyzést hoz létre, így az előző állapot később ugyanígy újra kiválasztható.

A fiók és a szerepkör külön állítható vissza. A jelszó nem része a verzióknak. A weboldal visszaállítása a teljes mentett statikus változatot, a képeket, az űrlap katalógusát és a bevezetőt együtt váltja át. A megkeresések, a felhasználók és a jogosultságok megmaradnak.

## Mentés és hatókör

A szerver indításkor menti az új helyi buildet. A **Site** listában az automatikusan rögzített tartalmi verzió szerzője **Sistem**. A telepítés kezdeményezőjét a **Publicări** bejegyzésben keresd. Az adminfelületen végzett módosításokhoz a felhasználó neve és azonosítója tartozik.

A főoldal bevezetőjének mentése azonnal látszik a helyi változatban. Ugyanazon build újraindítása megőrzi a kiválasztott állapotot. Eltérő build indításakor az új változat lesz aktív, az előző továbbra is visszaállítható. A helyi szerkesztés és visszaállítás érintetlenül hagyja a forrásfájlokat és a Git-előzményeket. Az éles oldal publikálását és visszaállítását továbbra is a [jóváhagyási és kiadási folyamat](OPERATIONS.md) kezeli.

Az alapértelmezett helyi adatbázis a `website/.local-private/admin.sqlite`. A Windows-indító ugyanezt használja. Egyedi futtatáskor az `ADMIN_DATA_DIR`, ennek hiányában az `INQUIRY_DATA_DIR` határozza meg a mappát. Egy adatbázist egyszerre egy szerverrel használj. A mentett verziók helyet foglalnak, automatikus törlés nincs. Biztonsági másolathoz állítsd le a szervert, majd a fájlt védd a fiókadatoknak megfelelően. A megkeresések adatbázisa külön mentendő.

A tesztfiókok elkülönített, ideiglenes adatbázisban futnak. A szerveroldali ellenőrzés az `npm test` része, a felület próbája helyi build után az `npm run test:admin` paranccsal fut. A `node scripts/deployment-browser.mjs` a telepítési előzményeket és a megerősítést tesztadatokkal, tényleges visszaállítás nélkül ellenőrzi. A tesztoldalhoz a [telepítési útmutató](../ops/hosted/README.md) tartozik.
