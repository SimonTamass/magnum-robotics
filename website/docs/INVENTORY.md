# Inventarul sistemului și matricea de acces

Completați la preluare un exemplar privat, împreună cu MAGNUM. Fiecare câmp „de confirmat” indică o dovadă lipsă din livrarea locală. Nu înscrieți secrete, tokenuri, coduri de recuperare sau conținutul mesajelor.

## Registrul conturilor

Pentru fiecare rând consemnați în registrul beneficiarului ID-ul contului, adresa consolei, proprietarul contractual, administratorul nominal și înlocuitorul, operatorii, metoda 2FA, procedura de recuperare, regiunea, data ultimei verificări, expirarea și dovada revocării. Beneficiarul rămâne proprietar, gestiunea tehnică poate fi delegată individual.

| Serviciu | Rol și limită tehnică | Dovadă de completat |
|---|---|---|
| Registrar și domeniu .ro | MAGNUM înregistrează și controlează reînnoirea și delegarea | Titular, domeniu, dată, NS |
| Cloudflare | Zona, DNS, protecție, CDN, TLS și reguli de cache | ID de zonă și export de reguli |
| GitHub | Organizație MAGNUM, magnum-website-dev și magnum-website-prod private. Repo-ul infra este opțional | ID-uri, administratori, protecție main, 2FA |
| GitHub Actions și aplicații | Separarea dintre proposals, preview, production și backup | Roluri, scope efectiv, medii și jurnale |
| Claude și gateway-uri | Procesarea cererilor în limitele aprobate. Cheia Claude rămâne la serviciul de propuneri | Titular, model ales, documente admise, limite și revocare |
| Previzualizare | Instanțe fără bază de producție, fără SMTP, fără secrete sau acces la rețeaua producției | Furnizor, domeniu, control de acces, eliminare după închidere |
| Găzduire OCI și registry | Cont MAGNUM în UE, imagine fixată la digest, istoric de revenire | Regiune, contract, TLS origine, retenția imaginilor |
| PostgreSQL | Instanță privată, roluri independente, TLS, cheie de date separată | Proprietar, CA, schema, rotație și ultima restaurare |
| E-mail tranzacțional | Expeditor validat, notificare și confirmare | Domeniu, adrese, SPF/DKIM/DMARC conform furnizorului, probe de livrare |
| S3 compatibil și runner | Cont MAGNUM în UE, versiuni, criptare, reguli de retenție, acces separat la descărcare | Regiune, bucket, politici, chei în custodie și ID probă |
| Analitice și Search Console | Acces de administrator MAGNUM. Analitice oprite până la configurare | Decizie serviciu, proprietate, verificare și sursa scriptului |
| Antispam | Provocare proprie, câmp capcană și limitare. Fără furnizor extern în configurația locală | Decizie privind metoda și contul dacă se cere un serviciu extern |
| Monitorizare și alerte | Disponibilitate, SMTP, cozi, backup, expirarea certificatelor | Canal, persoană de gardă și ultima alertă de test |
| Seif și arhivă privată | Cheile de restaurare separate de backup și de aplicația publică | Localizatori interni ai secretelor, custode și procedura de urgență |

## Drepturi minime propuse

| Identitate | Permis | Refuzat sau separat | Control la preluare |
|---|---|---|---|
| Proprietar MAGNUM | Administrare organizație, facturare, recuperare, acordarea accesului | Nu se partajează parole | Test de recuperare cu al doilea administrator desemnat |
| Solicitant | Cerere, clarificare, consultare PR și link | Publicare fără desemnare | Cerere cu propriul ID și refuz de publicare |
| 1–2 aprobatori MAGNUM | Decizia finală după preview, revocare și revenire | Nu acordă și aviz tehnic | Decizie pe versiune curentă și refuz pe versiune veche |
| Dezvoltator | Lucru în dev, aviz tehnic și documentație | Scriere directă prod, aprobare de beneficiar | Testarea separării listelor, apoi retragere |
| Asistent și bot propuneri | Intrări aprobate, ramura proprie în dev, PR și clarificări | Prod, secrete, DNS, solicitări, aprobare | Inspectați instalarea GitHub App și contul serviciului |
| Verificări PR | Construire izolată și raportare | Secrete, Docker socket și acreditări în codul candidatului | Inspectați sursa de încredere a workflow-ului |
| Operator de preview | Artefact verificat și instanță izolată | Secrete de producție și aprobare | Verificați digest, SHA, noindex și test formular |
| Promovare | Scriere automată prod, imagine aprobată și instalare | Lansare fără decizia cerută | Protecția ambelor ramuri și jurnal |
| Proces HTTP | Fișiere livrate și drepturile minime ale aplicației pe DB | Modificări DDL, export complet, secrete de backup | Pornire cu rol dedicat, test de acces |
| Export, monitorizare, retenție | Roluri diferite conform RECOVERY.md | Acces generic la toate înregistrările pentru monitorizare | Export explicit și exercițiu de refuz |
| Backup | Citire ambele istorice, dump, cheie publică, scriere și verificare S3 | Cheie privată de decriptare în runnerul de salvare | Rulare zilnică și după lansare |
| Restaurare MAGNUM | Descărcare și recuperare pe destinație curată | Restaurare peste datele active | Simulare de la zero, jurnal fără date personale |

## Harta DNS și conexiuni

Aceasta este harta de implementat și comparat la recepție. Valorile finale se exportă din contul MAGNUM. Pentru fiecare intrare notați tipul efectiv, numele complet, ținta, TTL, starea proxy, scopul, titularul și ultima probă.

| Nume sau regulă | Configurație ce trebuie verificată |
|---|---|
| NS la registrar | Valorile alocate zonei Cloudflare a beneficiarului. Verificați delegarea înainte de comutare. |
| Domeniu canonic și www | A/AAAA sau CNAME potrivit originii. Alegeți o singură adresă HTTPS, păstrați calea și parametrii la redirecționare. |
| *.{PREVIEW_DOMAIN} | Origine de test izolată. Verificați că certificatul acoperă exact un host de forma {SHA}.{PREVIEW_DOMAIN}, inclusiv la subdomenii pe mai multe niveluri. |
| Gateway | Rutare HTTPS către procesele private strict pentru /v1/proposal, /v1/preview și /v1/deploy. Fără cache, fără jurnalizarea antetelor de autorizare. |
| E-mail și verificări | TXT, MX sau CNAME după instrucțiunile furnizorului. Păstrați serviciile existente. Adăugați dovada Search Console furnizată de titular. |
| TLS | Verificați certificatul public și cel al originii, numele acoperite, validarea strictă în ambele segmente, reînnoirea automată și alertarea. Nu dezactivați validarea certificatului. |
| Cache și protecție | Respectați antetele aplicației. Nu memorați /api/*, /healthz, POST sau pagini private. Invalidați HTML și imaginile schimbate la lansare și revenire. Limitați abuzurile și verificați IP-ul real de la proxy. |

## Configurații fără valori secrete

- Runtime, mesagerie, export și retenție se regăsesc în [.env.example](../.env.example) și [RECOVERY.md](RECOVERY.md). Setați separat variabilele fiecărui proces. SITE_MODE, SITE_URL, RELEASE_SHA, HOST și PORT descriu rularea. I18N_EXAMPLES este limitat la calculatorul de dezvoltare. PUBLIC_CF_ANALYTICS_TOKEN este o opțiune de build, nu o cheie privată.
- GitHub Actions, identități, cheile gateway-ului, artefacte și registrul de imagini sunt descrise în [PIPELINE.md](PIPELINE.md). Verificați și secțiunile env ale workflow-urilor din .github/workflows. Numele de variabile trebuie să corespundă exact implementării.
- La schimbarea prestatorului refaceți acest tabel, confirmați calitatea de administrator a MAGNUM, revocați vechile permisiuni și documentați rezultatul potrivit [OPERATIONS.md](OPERATIONS.md).

### Controlul configurației înainte de activare

| Proces separat | Ce se verifică | Referință |
|---|---|---|
| Previzualizare | PREVIEW_DOMAIN, PREVIEW_ARTIFACT_HOSTS, PREVIEW_PYTHON, PROVIDER_COMMAND, DEV_TOKEN_FILE. Contul de citire, gazdele autorizate, izolarea instanței și distrugerea ei după utilizare. | [PREVIEW.md](PREVIEW.md) |
| Livrare | SITE_URL, REGISTRY_IMAGE, MAGNUM_GATEWAY, identitatea furnizorului, versiunile păstrate, permisiuni de retragere și revocare. | [PIPELINE.md](PIPELINE.md), [PROVIDER.md](PROVIDER.md) |
| Arhivă | BACKUP_INVENTORY_JSON, BACKUP_PROFILES_JSON și BACKUP_RETENTION_DAYS_JSON, S3_BUCKET, S3_REGION, S3_ENDPOINT dacă este cazul, AGE_RECIPIENT și PGSERVICE. Datele de acces se păstrează separat în mediul de backup. | [RECOVERY.md](RECOVERY.md), [backup.yml](../.github/workflows/backup.yml) |
| Restaurare | Amprenta ARCHIVE_SHA256, identitatea AGE_IDENTITY, RESTORE_PGSERVICE și accesul separat la cheia INQUIRY_DATA_KEY. Exercițiul folosește un mediu gol, fără trimitere SMTP. | [RECOVERY.md](RECOVERY.md) |
| Teste | PLAYWRIGHT_ENGINE, BROWSER_TEST_PORT, CHROME_PATH, CONSENT_BROWSER, RECOVERY_DRILL, INQUIRY_TEST_PG_BIN, INQUIRY_TEST_OPENSSL și PREVIEW_DOCKER_TEST. LIGHTHOUSE_MIN_SCORE este opțional și trebuie stabilit explicit în mediul de test. | [README.md](../README.md) |

Păstrați numai denumirile și locurile de administrare în inventar. Nu importați întregul mediu în procesele API, Claude sau în pachetul de previzualizare.
