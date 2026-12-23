# Manual de operare și transfer · MAGNUM ROBOTICS

Proceduri de lucru pentru administratorul MAGNUM și prestatorul desemnat. Parametrii operaționali care depind de conturi se completează la recepție în [inventar](INVENTORY.md). Exemplele nu reprezintă infrastructură deja activă. Nu introduceți chei în repository, în formularul de predare sau în conversațiile cu asistentul.

## Arhitectura

1. Editorul autorizat transmite o cerere. Gateway-ul de propuneri poate prelucra textul și documentele aprobate și deschide un PR în mediul de dezvoltare. O propunere poate fi creată și fără Claude. [Ghidul editorului](EDITOR.md) și [contractul tehnic](PIPELINE.md) descriu condițiile și limita de fișiere.
2. Un candidat construit în izolare trece prin testele automate. Mediul de test folosește un hostname separat, versiune fixă și mod preview fără date reale. Numele de domeniu al previzualizării include SHA-ul întreg. Verificați accesul înainte de trimiterea adresei.
3. Deciziile oamenilor se leagă de același SHA. Jobul de promovare pregătește versiunea aprobată în repo-ul prod, imaginea OCI, schimbarea pe server și verificarea TLS/healthz. După instalare se finalizează referința live. Urmăriți separat orice eșec de sincronizare.
4. Traficul trece prin Cloudflare și TLS la origine. Procesul Node servește HTML Astro, imagini și API. GET /healthz verifică versiunea și disponibilitatea, GET /api/challenge livrează provocarea și POST /api/inquiries verifică și stochează solicitarea. Domeniul și portul Host trebuie să corespundă exact originii SITE_URL. Proxy-ul de încredere controlează X-Real-IP. Nu publicați portul intern direct.
5. În producție PostgreSQL păstrează înregistrările protejate și coada pentru cele două notificări. Lucrătorul SMTP procesează coada. Exportul, monitorizarea, ștergerea aprobată și restaurarea au roluri separate. Consultați [RECOVERY.md](RECOVERY.md).

## 1. Instalare și verificarea unei propuneri

- Folosiți un checkout curat de dezvoltare, Node 24, Git, npm ci și Chromium disponibil pentru Playwright. Configurați numai secrete de test, într-un mediu separat. Pentru verificarea locală rulați npm run verify. Pentru Firefox și WebKit folosiți versiunile compatibile cu Playwright și PLAYWRIGHT_ENGINE=firefox sau webkit la npm run test:browser. Pentru alt port local folosiți BROWSER_TEST_PORT.
- npm run readiness listează condițiile de conținut pentru prima predare. Oprirea la documente, texte, domeniu sau materiale demonstrative trebuie investigată. Această listă nu înlocuiește evaluarea umană și nu impune un număr minim de produse după prima predare.
- Verificați diferențele, sursele datelor și imaginilor, fișierele publice și vizibilitatea. Modul preview trebuie să fie neindexabil. Comparați SHA din PR, link, rezultat și verificarea aplicației. Nu acceptați diferențe neverificate ale codului de server. Confirmați starea testelor cu aprobatorul.
- Înainte de activarea producției folosiți scenariile din [ACCEPTANCE.md](ACCEPTANCE.md). Nu utilizați publicarea manuală de pe laptop ca înlocuitor al procesului GitHub.

## 2. Publicare și remedierea unui eșec

1. Notați versiunea curentă și imaginea ei, cea vizată, propunerea, fereastra de lansare, aprobatorul și persoana de gardă. Confirmați că imaginea precedentă este încă disponibilă și că există o copie de siguranță recuperabilă. La prima lansare pregătiți pagina de indisponibilitate și operația de retragere.
2. Verificați toate aprobările din [PIPELINE.md](PIPELINE.md). Un comentariu revocat sau o modificare ulterioară a codului invalidează decizia veche. Așteptați finalizarea automatizării. Păstrați ID-ul rulării și rezultatul exact al operațiilor pe depozite, imagine, DNS/TLS și aplicație.
3. Comparați identificatorul sursei din chitanța live cu cel din /healthz și cu eticheta imaginii. Verificați pagina de intrare, un produs, un formular cu destinatari autorizați, confirmarea și notificarea, apoi /robots.txt și /sitemap.xml. Acceptați copia de după lansare doar după confirmarea obiectului și a sumei sale.
4. La eșecul Git după o instalare, recitiți referința prod și starea furnizorului înainte de orice reluare. Dacă instalarea precedentă este confirmată sau candidatul a fost retras, notați rezultatul. Dacă starea este ambiguă, opriți promovările suplimentare, limitați traficul la ultima versiune verificată, implicați administratorul și reconciliați starea cu jurnalul. Nu forțați istoricul.
5. La un eșec de backup după publicare verificați distinct site-ul live. Refaceți operația de backup prin workflow-ul dedicat și probați descărcarea. Nu deduceți că site-ul a revenit automat din cauza copiei nereușite.

## 3. Revenire la o versiune publicată

Aprobatorul identifică o versiune anterioară reușită și compatibilă cu schema curentă. În Actions, Release, Run workflow pe main, introduce în revision SHA-ul complet al versiunii acceptate. Urmăriți timpul de la cerere până la prima confirmare a versiunii corecte pe /healthz, TLS și paginile critice. Verificați și extern cache-ul, formularele, păstrarea unei solicitări de control înregistrate după versiunea aleasă și copia de după revenire. Dacă durata depășește minutul din ofertă, înregistrați abaterea și cauza. Cronometrul local al unui test simulat nu dovedește termenul real.

Revenirea schimbă aplicația. Nu înlocuiți baza de date a solicitărilor. Pentru pierdere de date treceți la restaurarea izolată din RECOVERY.md. Nu utilizați credențialele vechiului prestator pentru recuperare.

## 4. Cont nou, retragere și transfer către alt prestator

- Adăugare. Proprietarul MAGNUM confirmă identitatea și rolul, verifică 2FA, invită contul individual și atribuie accesul minim din INVENTORY.md. Notați ID-ul numeric, actualizați listele autorizate din Actions și gateway-uri în mod coordonat, apoi efectuați o probă permisă și una interzisă. Nu acordați dezvoltatorului rol de aprobator MAGNUM.
- Retragere. Suspendați rolul și listele de aprobare înainte de următoarea rulare, opriți sesiunile și cererile încă neînchise, eliminați contul din echipă, GitHub, infrastructură, gateway-uri, depozit de documente, servicii de e-mail, analiză și arhive. Revocați tokenurile, cheile SSH și permisiunile individuale. Înlocuiți secretele cunoscute de persoană, cu plan separat pentru cheile de citire istorică. Probați că accesul refuzat nu afectează proprietarul.
- Dezvoltator nou. Desemnați mai întâi un înlocuitor cu drepturi limitate. Predați sursele, istoricul, proiectele editabile, inventarul fără valori secrete, lista licențelor și instrucțiunile. Cereți construirea unui checkout curat, o propunere cu preview și o restaurare independentă. Retrageți accesul vechi și consemnați decizia beneficiarului. Pentru o plecare neplanificată suspendarea este imediată.

## 5. Mutarea în alt mediu UE

1. Confirmați proprietarul contractului, regiunea, posibilitatea de export, planul de revenire și fereastra de mentenanță. Păstrați mediul vechi activ până la confirmarea transferului. Pregătiți imaginea la digest, accesul la registry și configurarea furnizorului.
2. Creați o rețea nouă, origine cu TLS și reînnoire automată, PostgreSQL, roluri, secrete din seif, documente private, SMTP și backup. Restaurați o copie verificată într-o țintă nouă conform RECOVERY.md. Blocați livrarea în timpul probei. Niciun lucrător duplicat nu trebuie să expedieze e-mail din copie.
3. Porniți imaginea ca utilizator neprivilegiat cu variabilele corespunzătoare. În preview testați fără date reale. În producție păstrați originea SITE_URL egală cu cea din build. Dacă se schimbă domeniul, reconstruiți aceeași sursă cu noua configurație și refaceți aprobarea. Verificați conexiunea, antetele, CTA, testul HTTP, formularul, arhivarea și restaurarea.
4. Controlați scrierile în timpul sincronizării finale. Reconciliați ID-urile solicitărilor și notificărilor, comutați rutarea și validați domeniul public. La eșec întoarceți rutarea către ținta sănătoasă după reconcilierea cererilor apărute între timp. Închideți vechiul mediu doar după acord, export și verificarea retenției. Durata, pierderea de date acceptabilă și criteriile de oprire se stabilesc înainte de mutare.
