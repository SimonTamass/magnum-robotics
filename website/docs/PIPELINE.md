# Cerere, previzualizare și lansare MAGNUM ROBOTICS

Ghid pentru echipa MAGNUM și administratorul platformei. Codul include adaptoarele și probele locale. Activarea în conturile MAGNUM, conectarea la furnizor, rulările GitHub, adresele reale, certificatele și timpul de revenire se verifică separat la recepție. Exemplele folosesc numai date fictive.

## Pentru editor

1. În depozitul privat `magnum-website-dev` deschideți **Issues → New issue → Propunere pentru site**. Începeți cererea cu `@claude `. Scrieți în română ce se schimbă, sursa și ce trebuie să rămână ascuns. Excludeți date personale, parole, contracte și solicitări reale. Folosiți doar surse acceptate de MAGNUM pentru procesarea în serviciul Claude.
2. Dacă primiți o întrebare, răspundeți într-un **comentariu nou** pe aceeași cerere. Începeți tot cu `@claude `. Pentru o propunere existentă puteți comenta și pe pagina principală a PR-ului. Comentariile de revizie pe linii de cod, editările mesajelor și reluările unei execuții vechi nu sunt cereri noi. Așteptați răspunsul înainte de următorul comentariu.
3. Urmați linkul către propunere, verificați rezumatul și așteptați finalizarea automatizării **Preview**. În caz de eșec nu se publică un link pentru acel commit. Cereți o corecție sau intervenția unui dezvoltator. Pentru o schimbare ulterioară unei propuneri închise, deschideți o cerere nouă.
4. Pe telefon și desktop verificați titlul, fotografiile și materialele, datele ascunse, informațiile tehnice, meniul, SEO și formularul. Folosiți date fictive. În modul de previzualizare formularul validează cererea fără livrare SMTP sau stocare în baza de producție.
5. Pentru corecturi folosiți încă un comentariu. Veți primi o nouă versiune pe același PR. Verificați **noul** link. Dacă ați aprobat deja, retrageți imediat decizia conform secțiunii următoare. O întrebare sau cerere de corectură nu înlocuiește revocarea.

Exerciții de instruire

> @claude Ascunde EAN pentru toate produsele din Componente. Păstrează celelalte câmpuri.

> @claude Adaugă aplicația „Clinici de recuperare” folosind imaginile deja aprobate pentru Clinici. Întreabă-mă la ce produse o legi.

> @claude Scurtează titlul de pe prima pagină și mută secțiunea „Cum lucrăm” înaintea aplicațiilor. Explică ce trebuie verificat pe mobil.

> @claude [brosura:robot-01] Pregătește o fișă nepublicată. Extrage capacitatea, dimensiunile și condițiile de utilizare. Lasă SKU și EAN ascunse. Semnalează orice contradicție.

### Aprobare în GitHub

Comenzile sunt comentarii noi pe **PR**, fiecare pe o singură linie. Copiați identificatorul complet de 40 de caractere din ultimul comentariu al automatizării. În exemple `<sha>` se înlocuiește inclusiv cu parantezele unghiulare eliminate.

| Cine | Acțiune |
| --- | --- |
| Dezvoltator desemnat | `/tehnic <sha>` după verificarea tehnică, dacă este necesară |
| Aprobator MAGNUM | `/publica <sha>` la final, după previzualizare și după aprobarea tehnică necesară |
| Autorul unei decizii | `/revoca <sha>` pentru retragerea propriei decizii înaintea ultimei verificări |

Un solicitant poate fi și aprobator MAGNUM. Aprobatorul tehnic trebuie să fie o altă persoană. Numai aprobatorul MAGNUM pornește lansarea. Bifarea unui formular, butonul obișnuit de review sau un comentariu editat nu lansează site-ul. Orice commit nou necesită o nouă previzualizare și decizii noi. După începerea activării nu vă bazați pe revocare pentru oprirea publicării. Verificați starea lansării și, dacă a ajuns în producție, cereți revenirea.

**Conținut**. Numai fișierele obișnuite `src/data/catalog.json`, `media.json`, `navigation.json`, `content.json` și `seo.json` din același director, respectiv imaginile conforme `public/img/<slug>-<lățime>.webp` pot trece fără revizie tehnică. Testele de conținut se aplică și acestora. Prima lansare și diferențele tehnice față de ultima versiune publicată necesită și dezvoltator.

**Revizie tehnică**. Cod, structură, CSS, formulare, traduceri, fișiere media PDF/MP4/VTT, automatizări, permisiuni de execuție, dependențe și orice cale din afara listei. Legăturile simbolice și submodulele sunt respinse. O broșură pentru analiză și publicarea unei broșuri au aprobări diferite.

## Import din alt asistent sau dintr-o conversație locală

Cu fluxul privat de propuneri activ, solicitantul autorizat poate folosi ecranul `previzualizare.html`. După verificarea fișierului alege „Pregătește cererea pentru GitHub privat”. Copiază mesajul complet într-un Issue gol din `magnum-website-dev`. Prima linie este `@claude importa`. Urmează propunerea între delimitatorii unui bloc de cod JSON. Nu adăuga câmpuri de formular GitHub sau alte comentarii în mesaj. Când se folosește un șablon de Issue, poți trimite mesajul printr-un comentariu nou într-un Issue deschis de tine.

Cererea trebuie să încapă în 16 000 de caractere, inclusiv delimitatorii. Pentru un document mai mare, folosește validarea locală și canalul privat pentru echipa tehnică. Pentru corecturi păstrează **propunerea completă** în același pachet. Autorul inițial introduce ultimul SHA al PR-ului în ecranul local și trimite un comentariu nou cu mesajul generat. Prima linie devine `@claude importa <sha>` cu SHA-ul real. O versiune depășită, un import ambiguu sau o operație nepermisă opresc scrierea. Dacă s-a schimbat sursa, cere un pachet nou și reconciliază diferențele.

Importul folosește serviciul intern de propuneri și identitatea GitHub a solicitantului. La import nu se face un apel către un model. Un comentariu obișnuit adresat ulterior lui Claude poate trimite istoricul discuției către serviciul Claude. Importul nu aprobă, nu publică și nu acordă asistentului un cont GitHub. Este obligatorie previzualizarea de pe PR.

Pentru [ștergerea unui produs](EDITOR.md#ștergerea-unui-produs), serviciul acceptă o propunere de import izolată sau comanda directă a autorului. Verifică numele și identificatorul folosind catalogul de la baza PR-ului. Un răspuns al modelului, o broșură sau un comentariu anterior nu poate autoriza eliminarea. Verificarea Git reconstituie exact retragerea și redirecționările aferente. Corecturile care ar adăuga o ștergere la o propunere existentă sunt respinse. Un PR de ștergere se închide dacă ținta trebuie schimbată. În cazul unei întreruperi după crearea ramurii și înaintea PR-ului, autorul repetă comanda directă pentru același model.

## Limitele propunerilor Claude

Serviciul verifică în GitHub solicitantul, cererea și PR-ul. Citește regulile `CLAUDE.md` din `main`. Modelul poate cere clarificări sau propune maximum 24 de înlocuiri literale unice în `src/data/catalog.json`, `content.json`, `navigation.json` și `seo.json`. O înlocuire poate adăuga o înregistrare întreagă. Registrul imaginilor furnizează opțiuni pentru selecție. Sunt permise inclusiv pagini editoriale noi, fișe de produs și indicațiile celor patru moduri din `contact.hints`. Limitele sunt 256 KiB pentru fiecare fișier și sub 320 KiB pentru contextul serializat. Pentru cod sau fișiere noi cereți separat o propunere tehnică.

Pe gateway-ul de propuneri instalați dintr-o versiune verificată `ops/`, inclusiv `client-policy.mjs` și `editor-data.mjs`, împreună cu `scripts/check-data.mjs`, `scripts/check-site.mjs` și `src/data/gated.ts` păstrând structura directoarelor. Folosiți Node 24. Verificarea se aplică și ramurilor deja deschise, înaintea scrierii. Un validator absent oprește modificarea. Celelalte roluri de gateway nu trebuie să încarce validatoarele pentru propuneri.

Lista trimisă serviciului Claude poate include date de catalog ascunse publicului. MAGNUM verifică dreptul de a procesa întregul set, inclusiv istoricul recent al conversației, înainte de activare. Nu puneți secrete sau date personale în aceste fișiere. Modelul nu primește cheile, acces de comandă, posibilitatea de a citi URL-uri, serverul, mesajele clienților sau dreptul de aprobare.

Adaptorul deschide ramura `claude/issue-N` și un singur PR către `main`. Corecțiile adaugă commituri fără rescrierea istoricului. Dacă între timp s-a schimbat baza, PR-ul a fost închis sau ramura a primit modificări manuale, cereți dezvoltatorului reconcilierea. Pentru fișiere noi, intervenții în alte componente, activarea unei limbi, schimbarea fluxului de aprobare sau fișiere binare, dezvoltatorul face o propunere tehnică separată. Regulile din [CONTENT.md](CONTENT.md) rămân aplicabile.

Dacă ramura a fost creată, dar PR-ul nu apare, scrieți exact `@claude reia propunerea` într-un comentariu nou pe Issue-ul inițial. Serviciul deschide PR-ul pentru commitul deja pregătit numai dacă identificatorii ramurii, commitului și bazei corespund înregistrării nemodificate a botului în acel Issue. Dacă PR-ul există deja, serviciul indică aceeași propunere. Pentru o ramură veche fără această înregistrare ori cu alt conținut cereți intervenția dezvoltatorului. După deschidere puteți cere corecții. Previzualizarea, verificările și aprobările rămân obligatorii.

### Importul privat al unei broșuri

Funcția este dezactivată implicit. Linkurile și anexele GitHub nu sunt descărcate. Numai o mențiune explicită `[brosura:robot-01]` în mesajul curent permite citirea unui PDF aprobat. Repetați mențiunea doar dacă doriți o nouă analiză. Un text din document, istoricul conversației sau răspunsul modelului nu poate selecta alt fișier.

1. Un operator MAGNUM controlează proveniența, dreptul de transmitere către Claude, metadatele și paginile, scanează documentul și pregătește o copie statică fără parole, scripturi, formulare sau fișiere încorporate. Confirmă limitele de pagini ale modelului ales. Păstrează decizia și data expirării. Filtrul de format din cod nu înlocuiește această examinare.
2. Montați exclusiv pe adaptorul `proposal` un director privat separat de proiect, numai pentru citire, cu fișiere obișnuite și fără legături simbolice sau hardlinkuri. Rulați serviciul fără privilegii. Configurați `BROCHURE_DIRECTORY` cu calea absolută. Identificatorul are maximum 64 de litere mici ASCII, cifre și cratime între grupuri. Operatorul pregătește `robot-01.pdf` de cel mult 8 MiB.
3. Pe o stație controlată calculați `sha256sum robot-01.pdf`. În configurația privată `BROCHURE_APPROVALS_JSON` înregistrați aprobarea. Exemplul este inert și trebuie înlocuit cu valori aprobate.

```json
{"robot-01":{"sha256":"0000000000000000000000000000000000000000000000000000000000000000","requesters":[12345],"expires":"2025-01-01T00:00:00Z"}}
```

4. Numai utilizatorii din lista cererii și din aprobarea fișierului îl pot folosi. La neconcordanță se cere clarificare fără trimiterea documentului. Revocați aprobarea eliminând intrarea. Dezactivați înregistrarea corpurilor HTTP și a antetelor de autentificare în proxy, APM și jurnale. Nu arhivați cererile Claude la nivel de infrastructură.
5. Serviciul transmite PDF-ul prin blocul `document` din [Messages API](https://platform.claude.com/docs/en/build-with-claude/pdf-support). Operatorul verifică rezultatul față de documentul original, inclusiv unitățile, limitele și cifrele. Adaptorul nu adaugă PDF-ul în Git și refuză modificarea asocierilor `pdf` din catalog. Pentru o descărcare publică, un dezvoltator verifică din nou o copie destinată publicării, o adaugă separat la `public/media/` și setează asocierea revizuită conform ghidului. Sunt necesare ambele aprobări.

## Pregătirea celor două depozite

MAGNUM deține organizația, impune autentificarea în doi pași, păstrează recuperarea conturilor și acordă acces individual revocabil. Ambele depozite sunt private, cu ramura implicită `main`.

- `magnum-website-dev` conține integral acest proiect, inclusiv `.github`, teste și documentație. Protejați `main` împotriva scrierii directe, ștergerii și rescrierii. Doar aplicația de promovare poate avansa ramura după controalele prevăzute. Rezervați `claude/issue-*` aplicației de propuneri. Nu acordați excepții conturilor de dezvoltator sau Claude pentru `main`. Aplicați reguli și asupra modificărilor workflow-urilor și mediilor.
- `magnum-website-prod` pornește cu un singur commit gol pe `main`, fără README sau alte fișiere. Protejați `main`, `candidates/*` și `releases/*`. Scrie doar aplicația de promovare. Dezactivați Actions în depozitul de producție. Istoricul publicat conține instantanee aprobate și metadate de lansare.
- Activați doar mediile necesare în dev. Restricționați `proposals`, `preview`, `production` și `backup` la ramura protejată `main`. Păstrați secretele exclusiv la nivelul mediului corespunzător. Nu permiteți unor joburi propuse să folosească runnerul privat de backup. Limitați grupul la workflow-ul de backup autorizat. Configurați notificări la eșec și monitorizarea rulărilor programate.
- Opriți conturile neutilizate, revocați accesul la echipe, aplicații și servicii și actualizați concomitent listele de identificatori din GitHub și gateway. Verificați respingerea unei cereri și a unei aprobări de la un fost utilizator. Expirați tokenurile și rotiți credențialele expuse.

| Unde | Configurație |
| --- | --- |
| Variabile dev | `MAGNUM_GATEWAY` origine HTTPS fără cale sau port, `PREVIEW_DOMAIN` sufix DNS fără protocol |
| `proposals` | `MAGNUM_REQUESTER_IDS` identificatori numerici GitHub separați prin virgulă |
| `production` | `MAGNUM_APPROVER_IDS` unul sau doi, `DEVELOPER_IDS` listă disjunctă de dezvoltatori, `PROMOTION_APP_ID`, `SITE_URL`, `REGISTRY_IMAGE` fără tag, `REGISTRY_USER`, opțional `PUBLIC_CF_ANALYTICS_TOKEN` |
| Secrete `production` | `PROMOTION_APP_PRIVATE_KEY` și `REGISTRY_PASSWORD`. Aplicația de promovare este instalată doar în cele două depozite, cu scriere de conținut și workflow-uri. |
| `backup` | Aplicație separată numai pentru citire, destinație și inventar conform [RECOVERY.md](RECOVERY.md). |

## Gateway și identitatea serviciilor

Pe infrastructura aprobată porniți trei procese distincte Node.js 24 cu utilizatori de sistem și montări separate. În fața lor puneți un proxy TLS cu limitare de trafic și de dimensiune a mesajelor. Fiecare proces ascultă exclusiv pe `127.0.0.1` și propriul `GATEWAY_PORT`. Nu publicați direct aceste porturi. Ruta externă, comanda și identitatea trebuie să corespundă.

| POST | Comandă | Mediu și configurare privată |
| --- | --- | --- |
| `/v1/proposal` | `node ops/gateway.mjs proposal` | `proposals`, `MAGNUM_REQUESTER_IDS`, `PROPOSAL_BOT_ID` numeric al botului, `DEV_TOKEN_FILE`, `CLAUDE_MODEL`, `ANTHROPIC_KEY_FILE`, opțional accesul PDF de mai sus |
| `/v1/preview` | `node ops/gateway.mjs preview` | `preview`, `PREVIEW_DOMAIN`, `DEV_TOKEN_FILE` distinct, `PREVIEW_ARTIFACT_HOSTS`, opțional `PREVIEW_PYTHON`, `PROVIDER_COMMAND` pentru spațiul de test |
| `/v1/deploy` | `node ops/gateway.mjs deploy` | `production`, `MAGNUM_APPROVER_IDS`, `DEVELOPER_IDS`, `SITE_URL`, `REGISTRY_IMAGE`, `PROVIDER_COMMAND` pentru producție |

Fiecare instanță primește `MAGNUM_REPOSITORY` în forma `organizație/magnum-website-dev`, `MAGNUM_REPOSITORY_ID`, `MAGNUM_OWNER_ID` și `MAGNUM_GATEWAY`. Serviciul verifică semnătura și intervalul tokenului [GitHub OIDC](https://docs.github.com/en/actions/reference/security/oidc), publicul, identificatorii, vizibilitatea, mediul, workflow-ul, evenimentul, ramura principală, SHA-ul și rularea. Un token se folosește o singură dată în proces. Pentru restart sau mai multe replici furnizorul trebuie să prevină reluarea operației printr-un registru persistent de idempotență. Nu transformați o cerere respinsă în succes.

`DEV_TOKEN_FILE` conține un token de instalare GitHub App reînnoit în afara serviciului, montat numai pentru citire. În `proposal` autorizați conținut, Issues și PR-uri pentru dev cu permisiuni de scriere, fără drepturi de administrare, workflow-uri, DNS sau acces la prod. În `preview` autorizați numai citirea Actions și PR-urilor pentru verificarea metadatelor și citirea artefactului aprobat. Restricționați scrierea pe ramuri prin regulile GitHub. Este necesar ca evenimentele create de aplicația de propuneri să pornească Preview. Verificați în organizația țintă identitatea autorului și a committerului bot. Adaptorul pentru Claude folosește [Messages API](https://platform.claude.com/docs/en/api/messages/create), un model compatibil cu instrumente structurate și, opțional, PDF. Configurați cheile în seiful MAGNUM, limitele de consum și politicile de prelucrare înaintea activării.

## Contractul pentru furnizor

`PROVIDER_COMMAND` este calea absolută spre executabilul operatorului sau un modul `.mjs`. Se pornește fără shell, fără argumente de la utilizator, cu directorul curent `/` și numai un `PATH` fix. Lansați-l pe Linux într-un cont dedicat. Datele de autentificare platformei rămân sub controlul furnizorului, în identitatea serviciului sau în fișiere separate de proiect. Nu ajung în instanța de previzualizare. Un apel primește un singur obiect JSON la stdin. La succes trebuie să termine cu cod 0 și un singur obiect JSON la stdout. Limita de ieșire este 64 KiB. Erorile, expirarea timpului, răspunsul incomplet și neconcordanța identificatorilor opresc procesul. Nu includeți date sensibile în stdout sau stderr.

Câmpuri comune pentru intrare sunt `action`, `repository`, `run`, `sha` și `url`. SHA este versiunea sursă solicitată. `image` identifică exact o imagine OCI prin `@sha256:…`. Pentru reîncercări identificați operația prin depozit, rulare, acțiune și versiune. Preveniți scrierile concurente și acceptați revenirea compensatorie în aceeași rulare.

| Acțiune | Câmpuri suplimentare | Răspuns obligatoriu | Termen |
| --- | --- | --- | --- |
| `preview` | `pr`, `artifact` identificatori numerici, `digest` SHA-256 al artefactului GitHub, în hexazecimal, și `sourceDirectory` temporar din gateway | `url`, `sha`, `digest` identice cu intrarea | 140 s |
| `deploy` | `image` | `sha`, `image` și `originTls: true` | 40 s |
| `rollback` | `image` dintr-o lansare istorică | `sha`, `image` și `originTls: true` | 40 s |
| `withdraw` | `image` care trebuie dezactivată | `sha`, `image` și `inactive: true` după verificarea dezactivării | 40 s |

### Operația preview

1. Urmați [procedura de pregătire a arhivei](PREVIEW.md). Gateway-ul verifică metadatele și digestul, pregătește fișierele printr-un proces separat cu Python 3.10+ și nu lansează codul primit. Configurați lista exactă de gazde de descărcare autorizate.
2. Furnizorul primește prin stdin și calea absolută temporară `sourceDirectory`. Copiați datele verificate în mediul de test separat înainte de a răspunde. Calea este disponibilă numai până la încheierea comenzii. Nu rulați codul sau instalarea pachetelor în gateway.
3. Folosiți un mediu efemer fără acces la producție, metadate cloud, socket Docker, secrete, SMTP sau PostgreSQL. Instalați dependențele de runtime cu `npm ci --ignore-scripts --omit=dev` într-un mediu izolat, cu acces limitat la registrul aprobat. Instanța finală rulează fără privilegii, cu sistem de fișiere numai pentru citire, limite de resurse și fără acces de rețea la servicii interne. Rulează `node server/index.mjs` din pachetul propus cu `SITE_MODE=preview`, `SITE_URL=<url>`, `RELEASE_SHA=<sha>`, `HOST=0.0.0.0` și `PORT=4321`. Păstrați Host și Origin corecte.
4. Expuneți numai `https://<sha>.<PREVIEW_DOMAIN>` prin TLS și protecție de acces. Permiteți verificările CI de la o origine controlată, fără redirecționare de autentificare. Nu reutilizați o adresă pentru altă versiune. Evitați cookie-uri partajate cu producția. Curățați instanțele după închidere sau expirare. Artefactul GitHub se păstrează șapte zile.
5. Răspundeți după ce versiunea servește traficul. CI verifică `/healthz`, pagina română și antetul `X-Robots-Tag`, apoi `/api/challenge` cu `mode=preview` și `no-store`. Un test eșuat sau o schimbare de SHA blochează linkul. Pentru recepție, schimbați controlat un răspuns de test al API-ului și confirmați pe adresa externă că rulează chiar serverul propus.

### Publicare și revenire

Înainte de activare se verifică PR-ul intern, prezența unei previzualizări valide pentru aceeași bază și același SHA, toate comentariile de decizie și diferențele de fișiere. După aprobări se depune candidatul în prod. Imaginea se construiește din acel instantaneu. După build se verifică din nou deciziile și ramurile. Furnizorul confirmă digestul activ și TLS la origine. CI verifică din exterior versiunea, antetele și pagina principală. Abia apoi actualizează atomic ramura prod și eticheta și recitește ramura. În timpul comutării poate exista un interval scurt în care Git și traficul diferă.

Dacă scrierea Git eșuează, se recitește `prod/main`. Dacă scrierea este deja confirmată, nu se inversează. Dacă ramura a rămas neschimbată, furnizorul reactivează versiunea precedentă. La prima instalare `withdraw` trebuie să lase site-ul nepublicat, eventual cu pagina de mentenanță anterioară. Dezactivați exclusiv versiunea și digestul indicate. Refuzați să suprascrieți o altă versiune activă. O ramură necunoscută, Git indisponibil, dezactivarea nereușită sau sincronizarea finală eșuată a `dev/main` necesită reconciliere manuală înaintea altei lansări. Verificați `/healthz`, digestul real, `prod/main`, eticheta, `dev/main` și eventualele ramuri `candidates/*` rămase. Nu ștergeți datele și nu forțați istoricul.

Pentru revenire, aprobatorul deschide **Actions → Release → Run workflow**, selectează `main` și introduce la `revision` SHA-ul sursă dintr-o lansare reușită `releases/<sha>`. Se verifică apartenența la istoricul prod. Nu se reconstruiește imaginea și nu se restaurează baza de date. Păstrați toate imaginile asociate etichetelor de lansare și compatibilitatea cu schema actuală. Politica registrului trebuie confirmată de MAGNUM. Rezumatul rulării raportează `rollbackTiming.elapsedMs` și `withinMinute` de la crearea rulării GitHub până la verificarea Git după activare. Include timpul de așteptare în GitHub. Pragul de 60 de secunde se măsoară la recepție. Nu este demonstrat de testul local.

## Probă locală fără conturi externe

Din directorul proiectului, cu Node.js 24, rulați următoarea comandă.

```sh
node --test tests/ops-policy.test.mjs tests/ops-proposal.test.mjs tests/ops-pipeline.test.mjs
```

Testele folosesc răspunsuri HTTP simulate pentru GitHub și Claude și includ o cerere în română, clarificare, răspuns, PR și corectură pe același PR, un PDF sintetic, verificări OIDC, răspunsuri greșite, o primă lansare cu Git indisponibil la scriere și revenirea la o versiune anterioară. Pentru PDF se simulează permisiunea montării numai pentru citire. Pe un sistem Windows care refuză crearea legăturilor, verificarea acestora folosește metadate sintetice și anunță limitarea.

`ops/provider-demo.mjs` este un simulator de protocol, fără rețea, registru sau operațiuni de infrastructură. Testul îl pornește ca proces separat. Pentru proba manuală pe Linux sau PowerShell, transmiteți aceeași cerere fictivă prin stdin.

```sh
echo '{"action":"deploy","repository":"example/magnum-website-dev","run":13,"sha":"2222222222222222222222222222222222222222","url":"https://site.example.invalid","image":"registry.example.invalid/robotics@sha256:5555555555555555555555555555555555555555555555555555555555555555"}' | node ops/provider-demo.mjs
```

Rezultatul conține `demo: true` și simulează confirmarea digestului și a TLS. Înlocuiți `deploy` cu `withdraw` pentru răspunsul `inactive: true`. Un alt domeniu sau depozit este respins. Nu configurați simulatorul ca serviciu real.

## Lista MAGNUM pentru recepție

- [ ] Confirmați dreptul de proprietate, cele două depozite, 2FA, mediile protejate, separarea aplicațiilor și revocarea unui utilizator. Notați identificatorii publici ai serviciilor și responsabilul pentru fiecare, fără credențiale.
- [ ] Aprobați procesarea de către Claude, modelul, bugetul și sursele. Furnizați identitățile și un document de test aprobat. Verificați refuzul unui utilizator neautorizat.
- [ ] Activați gateway-urile, certificatele și comenzile reale ale furnizorului. Documentați zona DNS, protecția adreselor de test și politica de păstrare a imaginilor.
- [ ] Cereți o propunere, o corecție și o schimbare de structură. Păstrați numerele cererilor, PR-urilor, rulărilor și SHA-urilor. Arătați că testul eșuat, aprobarea veche și lipsa dezvoltatorului blochează lansarea.
- [ ] Verificați două lansări, retragerea controlată la prima instalare, revenirea cronometrată, păstrarea unei solicitări fictive, copia după lansare și restaurarea conform ghidului de recuperare. Semnați rezultatele împreună cu MAGNUM.
