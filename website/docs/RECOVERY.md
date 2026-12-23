# Operarea solicitărilor și recuperarea site-ului

Responsabilul tehnic MAGNUM păstrează inventarul, aprobările și rezultatele într-un spațiu privat al companiei. Înainte de lansare se numesc titularul și înlocuitorul pentru baza de date, e-mail, alerte și recuperare. Se consemnează durata acceptată a întreruperii, pierderea maximă de date și termenele de păstrare. Exemplele de mai jos servesc exercițiilor. Ele nu stabilesc politica MAGNUM.

## Acces și chei

Într-un cluster PostgreSQL nou, administratorul de roluri aplică o dată `server/inquiries/groups.sql`. În baza dedicată, proprietarul schemei aplică `server/inquiries/schema.sql`, apoi `server/inquiries/grants.sql`. La restaurare, schema vine din arhivă și scriptul de restaurare aplică automat drepturile. Nu rulați `schema.sql` înainte de restaurare.

Configurați conexiuni cu TLS verificat, schema `public` administrată exclusiv de proprietar și câte un cont LOGIN fără drepturi administrative pentru fiecare funcție. Acordați fiecărui cont doar grupul indicat. Numele de utilizator și parolele lipsesc intenționat din arhivă. Secretele se injectează numai în procesul autorizat, prin seiful companiei. Pentru comenzile Node folosiți `SITE_MODE=production`, URL-uri PostgreSQL fără parametri și `PG_CA_FILE` dacă autoritatea este privată.

| Grup NOLOGIN | Proces și conexiune | Operații |
|---|---|---|
| `magnum_runtime` | Serviciul web, `DATABASE_URL` | Primește cereri, gestionează livrări și limite |
| `magnum_export` | Export, `EXPORT_DATABASE_URL` | Citește ID, data și conținutul criptat |
| `magnum_monitor` | Monitor, `MONITOR_DATABASE_URL` | Citește doar coloanele necesare pentru starea livrărilor |
| `magnum_retention` | Expirare, `RETENTION_DATABASE_URL` | Citește data și poate șterge cereri |
| `magnum_backup` | Copiere, serviciul libpq `PGSERVICE` | Citește cele trei tabele ale aplicației |

Pentru libpq folosiți un fișier de servicii protejat cu `sslmode=verify-full`, certificatul CA și autentificare separată. Pentru aplicație consultați [.env.example](../.env.example). Păstrați în două locații controlate de MAGNUM identitatea privată age și cheia de date `INQUIRY_DATA_KEY` de 32 de octeți în Base64. Păstrați separat versiunile necesare fiecărei arhive și data rotației. Identitatea age deschide arhiva. Cheia de date deschide înregistrările. Schimbarea directă a cheii pe o bază populată blochează citirea datelor anterioare. Rotația necesită migrare verificată în prealabil.

Reconstruiți din seif și legăturile cu domeniul, DNS, CDN, TLS, serviciul de publicare, registrul de imagini, GitHub Apps, PostgreSQL, SMTP și alertele. Reemiteți acreditările compromise. Rotiți `INQUIRY_SECRET` separat de cheia datelor. La rotație, vizitatorii cu o verificare antispam începută trebuie să solicite alta.

## Monitorizare și incidente de livrare

Programați separat următoarele două comenzi, de exemplu la fiecare cinci minute. Un monitor extern alertează responsabilul de serviciu și înlocuitorul printr-un canal independent de SMTP, inclusiv dacă lipsește execuția programată. Niciuna nu necesită cheia de date.

```sh
node server/inquiries/operations.mjs monitor
node server/inquiries/operations.mjs smtp
```

Prima raportează doar totaluri pe destinație. Codul 2 semnalează cel puțin două încercări pentru o livrare încă neconfirmată, o scadență depășită cu peste cinci minute sau o livrare blocată după restaurare. A doua verifică TLS și autentificarea cu `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` și opțional `SMTP_CA_FILE`. Nu trimite e-mail. Codul 1 indică acces refuzat, configurație invalidă ori indisponibilitate. Codul 0 indică verificare reușită.

La alertă verificați întâi conectivitatea, certificatul, autentificarea și limitele furnizorului. Corectați cauza și verificați din nou coada. Serviciul reîncearcă automat livrările scadente, cu intervale care cresc până la șase ore. Nu reluați manual trimiterea în paralel. Opriți temporar procesarea când reconciliați starea după un incident. Folosiți referința și Message-ID în evidența privată. Nu includeți adrese, conținut, fișiere CSV sau secrete în alerte.

La recepție trimiteți o solicitare fictivă către două căsuțe aprobate. Verificați în ambele aceeași referință, mesajul intern la MAGNUM și confirmarea fără textul introdus la solicitant. Într-un mediu de test provocați o eroare de autentificare, confirmați alerta, apoi remedierea și golirea cozii. Verificați separat mesajele respinse ulterior de furnizor.

## Export, păstrare și ștergere

1. Responsabilul autorizează scopul și destinatarul. Folosiți contul de export și cheia de date, apoi fixați în configurația protejată `INQUIRY_EXPORT_KEY_SHA256`, amprenta SHA-256 în hexazecimal a tokenului aleatoriu. Furnizați separat `INQUIRY_EXPORT_TOKEN` de minimum 32 de caractere. Operatorul nu trebuie să poată modifica amprenta aprobată. Restricționați accesul la contul și la seiful de export.
2. Setați `INQUIRY_EXPORT_DIR` la un director privat absolut, pe volum criptat, în afara proiectului. Pe Linux folosiți modul 0700, pe Windows un ACL rezervat operatorului. Rulați `node server/inquiries/export.mjs /cale/privata/cereri-001.csv` cu un nume nou în acel director. Se exportă toate cererile existente. Verificați accesul permis și refuzul cu rolul web sau cu un token greșit. Importați coloanele ca text.
3. Evidențiați operatorul, momentul, scopul, destinatarii și termenul, fără conținutul fișierului. Ștergeți toate copiile CSV la termen inclusiv din spațiile sincronizate și din coș. Cereți confirmarea destinatarilor. Aplicați politici separate pentru căsuțe, mesaje expediate, jurnale SMTP, alerte și arhive. Aceste copii nu sunt eliminate prin ștergerea înregistrării PostgreSQL.
4. După aprobare setați `INQUIRY_RETENTION_DAYS` la numărul întreg pozitiv de zile de la primire. Rulați mai întâi `node server/inquiries/operations.mjs retention`. Verificați pragul UTC, numărul de cereri și eventualele blocări de ștergere. Dacă există excepții, suspendați execuția și soluționați-le înainte de continuare. Procesul nu recunoaște automat excepții.
5. Numai pentru politica aprobată, programați zilnic `node server/inquiries/operations.mjs retention --apply`. Comanda șterge și livrările asociate, inclusiv pe cele în așteptare. Verificați din nou fără `--apply`. Păstrați rezultatele agregate și investigați erorile. Contul de ștergere nu primește cheia de date.

Pentru o cerere individuală, titularul validează identitatea și aprobarea, apoi administratorul identifică referința în spațiul protejat. Șterge doar acea cerere printr-o interogare parametrizată după ID, confirmă efectul asupra cozii și urmărește copiile din afara bazei. Păstrați separat, cu acces limitat, evidența minimă a ștergerilor necesară pentru restaurare până la expirarea ultimelor arhive afectate. Înainte de redeschidere reaplicați ștergerile și expirarea.

## Inventar și arhive

Configurați în mediul GitHub `backup` valorile din [fluxul de copiere](../.github/workflows/backup.yml). Folosiți un bucket dedicat, deținut de MAGNUM, într-o regiune UE acceptată, cu versiuni active. Pregătiți pentru fiecare profil fișa de configurare fără secrete, numerotată și păstrată independent de serverele restaurate. Fiecare identificator din `BACKUP_INVENTORY_JSON` trimite la versiunea exactă a fișei. Folosiți doar litere mici, cifre, cratime și puncte. Nu introduceți chei, adrese personale sau parole.

```json
{
  "dns": "dns-v1", "tls": "tls-v1", "cdn": "cdn-v1", "hosting": "host-v1",
  "database": "db-v1", "mail": "smtp-v1", "analytics": "disabled",
  "alerts": "alerts-v1", "access": "roles-v1", "keyInventory": "keys-v1",
  "postgresMajor": 17, "smtpPort": 465
}
```

Fișele includ zona DNS, rutele și regulile CDN, certificatele, porturile, regiunea, imaginea și resursele aplicației, versiunea și serviciul bazei, releul de e-mail, opțiunea de analiză, escaladarea, rolurile și identificatorii versiunilor din seif. Verificați fișele după fiecare schimbare. Arhiva păstrează referințele, adresele site-ului și ale serviciilor publice, configurația de stocare, ambele depozite Git, media, manifestul și datele aplicației.

Pentru reconstrucția de bază salvați în mediul privat de backup și `BACKUP_PROFILES_JSON`. Fluxul o citește separat de referințele de versiune. În `config.json` din arhiva criptată se păstrează și secțiunea `profiles`. Eșecul validării oprește copia și trebuie tratat imediat. Înainte de activarea programării pregătiți toate cele zece secțiuni și testați o copie manuală. Nu introduceți URL-uri de conectare, adrese personale, parole sau chei. Verificați manual că fiecare valoare reprezintă o setare nesensibilă. Nu folosiți valorile demonstrative ca date de producție.

```json
{
  "dns": {
    "apex": "origin.example.org",
    "www": "example.org",
    "preview": "preview-eu.example.org",
    "ttl": 300
  },
  "tls": {
    "edge": "auto",
    "origin": "acme",
    "strict": true
  },
  "cdn": {
    "cacheStaticSeconds": 31536000,
    "cacheHtmlSeconds": 0,
    "cacheApi": false,
    "redirectHttps": true,
    "canonical": "apex"
  },
  "hosting": {
    "region": "eu-central-1",
    "port": 4321,
    "replicas": 1
  },
  "database": {
    "host": "pg.example.org",
    "port": 5432,
    "database": "magnum",
    "tls": "verify-full",
    "retentionDays": 30
  },
  "mail": {
    "host": "smtp.example.org",
    "security": "tls",
    "senderDomain": "example.org"
  },
  "analytics": {
    "service": "disabled",
    "consentRequired": true
  },
  "alerts": {
    "channel": "mail",
    "intervalMinutes": 5
  },
  "access": {
    "twoFactor": true,
    "privateRepos": true,
    "productionBotOnly": true
  },
  "keyInventory": {
    "escrow": "offline",
    "copies": 2
  }
}
```

La restaurare verificați întâi manifestul și reviziile. Porniți de la `profiles` pentru țintele DNS, cache, certificate, regiune, porturi, replici, conexiunile PostgreSQL și SMTP, consimțământ, monitorizare și roluri. TTL și cache sunt în secunde. Pentru portul 587 folosiți `starttls`, pentru 465 `tls`. Regiunea și politica de păstrare se verifică împreună cu titularul. Comparați fiecare secțiune cu fișa independentă indicată în `inventory`, apoi documentați diferențele și încercați serviciile pe infrastructura nouă. Configurațiile specifice furnizorului, exportul complet al zonei, utilizatorii nominali și secretele se recuperează separat. Păstrați și testați accesul independent la aceste documente înainte de lansare.

Exemplu de test pentru `BACKUP_RETENTION_DAYS_JSON` exprimat în zile, inclusiv intervalul suplimentar al versiunilor anterioare.

```json
{"daily":30,"monthly":365,"manual":7,"release":14,"noncurrent":1}
```

În S3 activați patru reguli fără filtre suplimentare, câte una pentru `daily/`, `monthly/`, `manual/` și `release/`. Pentru fiecare, `Expiration.Days` trebuie să corespundă valorii prefixului, iar `NoncurrentVersionExpiration.NoncurrentDays` valorii `noncurrent`. Nu conservați versiuni printr-o limită de număr. Confirmați inclusiv durata suplimentară de păstrare cu MAGNUM. Copia lunară este generată la execuția zilnică din prima zi UTC a lunii. Verificați că există și investigați orice execuție lipsă.

Rolul de copiere are drepturi de citire pentru locație, starea versiunilor și ciclul de viață, încărcare și verificarea obiectului. Comanda `node ops/backup.mjs save` verifică politica înainte de încărcare, folosește destinatarul public `AGE_RECIPIENT` și cere criptare S3 AES256. Păstrați în evidență independentă cheia obiectului, versiunea, SHA-256 și revizia livrată. Verificați separat proprietatea contului, localizarea reală a datelor, replicile și expirarea efectivă.

## Restaurare izolată

1. Alegeți o versiune și o cerere fictivă mai veche din registrul de exerciții. Descărcați acea versiune prin contul de recuperare MAGNUM. Comparați SHA-256 cu evidența independentă. Folosiți un volum privat criptat, sursa de restaurare verificată și un sistem cu Node 24, Git, tar, age compatibil cu identitatea și utilitare PostgreSQL compatibile.
2. Blocați traficul public și SMTP. Pregătiți grupurile NOLOGIN și o bază goală, separată. Serviciul libpq și baza trebuie să aibă același nume, de exemplu `magnum_restore_drill`. Folosiți drepturile proprietarului bazei de test. Setați `RESTORE_PGSERVICE`, `ARCHIVE_SHA256` și `AGE_IDENTITY` cu calea fișierului de identitate protejat.
3. Rulați `node ops/backup.mjs restore /cale/copie.tar.age /cale/director-nou --database`. Verificați manifestul, reviziile Git și fișele inventarului. La orice eroare păstrați ținta izolată și reluați pe o bază nouă. Nu activați automat o țintă parțial restaurată.
4. Reatribuiți conturile LOGIN grupurilor. Refaceți cheia de date corespunzătoare arhivei. Verificați citirea prin aplicație în izolare, refuzul rolului greșit și exportul autorizat al cererii de control. Aplicați expirările și ștergerile ulterioare copiei înainte de a permite accesul utilizatorilor. Distrugeți copia CSV de test.
5. Rulați monitorul. Livrările deja confirmate rămân marcate. Celelalte sunt blocate cu `due_ms = 9223372036854775807`. Administratorul compară fiecare pereche ID–destinație cu confirmările SMTP păstrate separat. Pentru o livrare dovedită completează `sent_ms` cu momentul real. Doar pentru o livrare confirmată ca netrimisă, aprobată spre reluare, actualizează `due_ms` la momentul curent în milisecunde. Nu deblocați în masă.
6. Reconstruiți serviciile conform fișelor, testați rutele, accesul, formularul, alertele și copiile noi. După aprobarea responsabilului reconectați e-mailul și traficul. Documentați duratele, diferențele de date, verificatorii și pașii rămași. Eliminați copiile temporare și revocați conturile de exercițiu.

## Probe reproductibile

Cu date exclusiv fictive, după `npm ci`, adăugați în PATH utilitarele PostgreSQL, OpenSSL, age și age-keygen. Folosiți un utilizator fără drepturi de root.

```sh
RECOVERY_DRILL=full node --test tests/ops-recovery.test.mjs
CONSENT_BROWSER=1 node --test tests/consent.test.mjs tests/consent-browser.test.mjs
```

În PowerShell setați variabilele cu `$env:RECOVERY_DRILL='full'` și `$env:CONSENT_BROWSER='1'` înaintea comenzilor Node. Opțional definiți directorul absolut `INQUIRY_TEST_PG_BIN` și executabilul `INQUIRY_TEST_OPENSSL`. Cu `RECOVERY_DRILL=postgres` se verifică doar restaurarea PostgreSQL. Cu directorul PostgreSQL definit, `node --test tests/inquiries-postgres.test.mjs` verifică și un receptor SMTP local TLS pe portul 465. Aceste exerciții nu demonstrează accesul la bucketul clientului sau livrarea în căsuțele reale.

Pentru statistici, lăsați `PUBLIC_CF_ANALYTICS_TOKEN` gol până la aprobarea soluției, verificarea contului MAGNUM și documentarea licenței componentei. Dezactivați inserarea automată de scripturi la furnizor. Verificați în browser lipsa cererilor de măsurare înainte de acord, activarea după acceptare, oprirea după retragere și reîncărcarea paginii cu stocarea blocată. Testul Chromium folosește un script simulat. Dacă browserul refuză și ștergerea, și salvarea, utilizatorul trebuie să verifice preferințele când stocarea devine disponibilă din nou.
