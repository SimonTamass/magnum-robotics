# Previzualizare verificată înainte de publicare

`ops/gateway.mjs preview` și `ops/preview-package.mjs` verifică artefactul și pregătesc un director temporar pentru operatorul de găzduire. `ops/preview-unpack.py` citește numai date. Niciun modul, script de instalare sau executabil din propunere nu rulează pe gateway. Codul din directorul pregătit rămâne neîncrezător, chiar dacă arhiva și identitatea sunt valide.

## Pregătirea serviciului

- Instalați Node 24 și Python 3.10+ cu actualizările de securitate pe serviciul Linux dedicat. Scriptul folosește biblioteca standard, fără `pip`. Păstrați fișierele din `ops/` în versiunea aprobată, în afara zonei temporare și fără drept de scriere pentru serviciu.
- Configurați instanța OIDC pentru `preview` conform [procedurii de livrare](PIPELINE.md). Stabiliți domeniul distinct `PREVIEW_DOMAIN`, comanda absolută `PROVIDER_COMMAND` și `DEV_TOKEN_FILE` cu calea absolută către tokenul de instalare GitHub App reînnoit separat. Acesta are numai citire pentru Actions și pull requests în depozitul privat de dezvoltare.
- `PREVIEW_ARTIFACT_HOSTS` conține numele DNS exacte permise pentru descărcarea din stocarea GitHub, separate prin virgulă. Nu introduceți URL-uri, semne wildcard sau adrese IP. Operatorul confirmă numele curente pentru cont și configurează ieșirea HTTPS către aceste gazde, API-ul GitHub și emitentul OIDC. O schimbare de gazdă blochează transferul până la reverificare. Nu înregistrați în jurnale adresa semnată, antete sau conținutul arhivei.
- `PREVIEW_PYTHON` este opțional și indică o cale absolută către interpretorul verificat. Implicit se folosește `/usr/bin/python3` pe Linux. Pentru testele locale pe Windows este acceptat și `python` din PATH.
- Rezervați o zonă `TMPDIR` privată locală, cu `noexec,nodev,nosuid`, cel puțin 1,1 GiB per transfer, cotă și limită de concurență la intrare. Folosiți un cont fără drepturi administrative, fără socket Docker și fără acces la producție. Stabiliți o politică de curățare după opriri forțate. Proxy-ul trebuie să permită durata cererii de până la 270 s.

## Ce verifică serviciul

1. Gateway-ul validează semnătura și identitatea OIDC, inclusiv execuția, depozitul privat, workflow-ul de pe `main` și mediul `preview`. Verifică prin API că PR-ul este intern, deschis, cu baza și revizia exacte. Metadatele artefactului trebuie să indice aceeași execuție, ID, nume, digest și stare neexpirată.
2. Serviciul cere fișierul ZIP din API-ul GitHub cu tokenul de instalare. Acceptă o singură redirecționare 302 spre o gazdă HTTPS aprobată și face a doua cerere fără token. Limita transferului este 45 s și 520 MiB. Numărul de octeți și SHA-256 recalculat trebuie să corespundă metadatelor. SHA-256 se aplică întregului ZIP, inclusiv antetelor.
3. Un interpretor izolat (`-I -S -B`, maximum 30 s, limită Linux 256 MiB memorie virtuală și 20 s CPU) citește o singură intrare ZIP obișnuită, necriptată, `dist.tar`, de maximum 512 MiB. Acceptă numai USTAR cu cel mult 10 000 de intrări și fișiere obișnuite de cel mult 256 MiB. Refuză legături, dispozitive, căi absolute, segmente ascunse sau de traversare, duplicate inclusiv cu litere mari/mici și date nenule după final. Nu aplică permisiunile din arhivă.
4. Directorul poate conține numai fișiere statice servite din `dist/`, cod `.mjs` și `.sql` în `server/`, cele două manifeste npm și `src/data/catalog.json` redus la produsele publicate și aplicațiile active. Verificările includ configurația `dist/.release.json` pentru originea exactă a reviziei, `mode=preview`, analytics oprit, `robots.txt` cu `Disallow: /` și prezența punctelor de intrare. Configurația, catalogul și manifestele au limita individuală de 8 MiB.
5. Înainte de predare se verifică din nou PR-ul. Gateway-ul trimite numai datele validate și calea locală a directorului. Elimină directorul și arhiva la încheiere, inclusiv în caz de eroare.

## Contractul cu furnizorul

Executabilul de încredere primește pe stdin un obiect JSON cu `action="preview"`, `repository`, `run`, `pr`, `artifact`, `digest`, `sha`, `url` și `sourceDirectory`. Calea este absolută și valabilă doar pe durata comenzii. Comanda are maximum 140 s. Ea citește conținutul cât timp este disponibil, îl transferă către un mediu separat și răspunde pe stdout cu un singur obiect JSON care confirmă exact `{url, sha, digest}` după pornire. Orice eroare trebuie să producă un cod de ieșire nenul. `ops/provider-demo.mjs` simulează doar confirmarea pentru domenii `.invalid`.

Pe furnizor, configurați o instanță izolată per revizie. Folosiți o imagine Node 24 verificată cu dependențele de runtime aprobate, inclusiv `nodemailer`, deja instalate. Nu folosiți `npm start` sau scripturile candidatului pentru instalare. Predați o copie izolată în citire, accesibilă utilizatorului fără privilegii din instanță. Comanda fixă este `node server/index.mjs` cu `SITE_MODE=preview`, `SITE_URL=url`, `RELEASE_SHA=sha`, portul 4321 și interfața internă aleasă de operator. Închideți ieșirea către Internet și rețele interne, nu injectați secrete, SMTP, baze de date, tokenuri GitHub sau date reale. Impuneți limite CPU, memorie, procese și expirare automată. Nu partajați domeniul cookie-urilor de producție.

Configurați TLS și accesul privat pe domeniul separat, păstrați antetul Host exact și permiteți verificările workflow-ului. După răspuns, acesta verifică `/healthz`, `/ro/` cu `noindex` și `/api/challenge` cu `no-store` și mod preview. Verifică din nou PR-ul înainte de a trimite adresa pentru aprobare. Fără aceste condiții nu există o previzualizare acceptată pentru publicare.

## Repetarea testelor

Din rădăcina proiectului, cu dependențele instalate și Python disponibil, rulați `node --test tests/ops-preview-package.test.mjs tests/ops-pipeline.test.mjs tests/ops-policy.test.mjs`. Testele folosesc un token fictiv, o arhivă generată local și răspunsuri HTTP simulate. Docker nu este necesar implicit.

Pentru proba de pornire separată, folosiți un cont local fără privilegii, Docker și imaginea locală `node:24-bookworm` deja disponibilă. Pe Linux, rulați `PREVIEW_DOCKER_TEST=1 node --test tests/ops-preview-package.test.mjs`. Pe Windows PowerShell, setați `$env:PREVIEW_DOCKER_TEST='1'`, rulați `node --test tests/ops-preview-package.test.mjs` și eliminați apoi variabila cu `Remove-Item Env:PREVIEW_DOCKER_TEST`.

Proba pornește serverul real din arhiva artificială cu o pagină și un catalog fictive. Montează în citire numai directorul pregătit și pachetul local `node_modules/nodemailer`. Folosește `--pull=never --network=none --read-only` și verifică prin loopback în container revizia, pagina, API-ul și inaccesibilitatea manifestului intern. Nu deschide porturi pe calculator. Nu folosiți această probă cu cod primit dintr-un PR neverificat pe un calculator de lucru.

Pentru recepția online rămân de configurat și verificat aplicația GitHub, gazdele și formatul efectiv al artefactului, regulile OIDC, furnizorul, izolarea instanței, domeniul și accesul TLS. Verificați și expirarea previzualizării, o eroare de transfer și respingerea unei propuneri modificate în timpul testului. Proba locală nu confirmă aceste servicii.
