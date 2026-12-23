# MAGNUM ROBOTICS · Specificații de pagini V4

Baza este oferta HexaLab 358/24.11.2026, în special §4, §5.5 și §8.2. Lista finală a câmpurilor din cerințele beneficiarului rămâne de confirmat. Numele de produse și imaginile actuale sunt demonstrative. Identificatorii F corespund planului intern.

## Cadru comun · F01, F18–F20

- În România, pagina de intrare este /ro/. Antetul conține sigla, Acasă, Roboți, Aplicații, Soluții & servicii, Despre noi, Contact și acțiunea principală „Solicită ofertă”. Pe mobil meniul se deschide din buton. Escape îl închide. Tab și Shift+Tab trebuie să păstreze un focus vizibil. Legătura de salt duce la conținut.
- Când există produse publicate, lupa din antet deschide căutarea în întregul catalog. Enter sau „Caută” afișează rezultatele în catalog, iar Escape închide câmpul și readuce focusul pe lupă.
- Subsolul conține categoriile, paginile, documentele legale și redeschiderea opțiunilor pentru măsurare. În paginile unui produs, acțiunea antetului și oferta din subsol păstrează produsul.
- Câmpurile la nivel de site sunt în src/data/navigation.json, content.json și seo.json. Categoria, produsul, aplicația și serviciul sunt în catalog.json. ID-urile de imagine și descrierile lor sunt în media.json. O schimbare de adresă necesită actualizarea legăturilor, a traducerilor și a redirecționărilor.
- Fiecare pagină principală are un H1, titlu, descriere și adresă canonică. Rutele publicabile intră în sitemap. Pe mediile locale și de previzualizare se cere noindex. Se verifică lipsa prețurilor, comenzilor, mesajelor automate de stoc și plăților.
- În lipsa unei traduceri aprobate, navigarea poate reveni explicit la pagina română. Nu afișa o pagină demonstrativă într-o limbă suplimentară la lansare. Verifică alternanțele, limbajul documentului și traseul până la formular.
- Criterii vizuale comune la 320, 390, 720, 834, 1024, 1120 și 1440 px. Fără suprapuneri ori derulare laterală, imagini proporționale, focus vizibil, fără dependență de hover. Oprește mișcarea când utilizatorul o cere. Verificările automate trebuie completate cu tastatură, zoom, cititor de ecran și dispozitive reale.

## Acasă · /ro/ · F02

Scopul este selectarea sarcinii de automatizat și cererea de ofertă. Home.astro citește home.title, lead, directions, domains și featured. RobotLineup.astro afișează primele patru produse vizibile pe desktop și mobil. Pagina include cele două acțiuni, direcțiile, aplicațiile, produsele publicate evidențiate, pașii „Cum lucrăm” și acțiunea finală.

Probă. Primul buton deschide oferta, al doilea catalogul. Verifică legăturile celor trei direcții și celor trei aplicații de lansare. Un produs neevidențiat rămâne căutabil. Unul nepublicat nu apare. În lipsa produselor evidențiate dispare secțiunea. La schimbarea imaginilor verifică pozițiile animațiilor.

## Catalog și categorie · F03, F07–F08, F12–F14

- /ro/roboti/ permite căutare după denumire sau funcție, filtru de categorie, tip, domeniu și funcționalitate. Cardul conține imagine, nume, rezumat, categorie, detalii și ofertă. Ordinea urmează fișierul. Verifică că termenul fără diacritice găsește forma cu diacritice.
- /ro/roboti/categorie/{slug}/ fixează categoria și prezintă descrierea ei, comenzile către celelalte direcții și, când există, subcategoriile. Date minime pentru categorie sunt name, slug, description, image. Nu introduce etichete hardcodate pentru noi modele.
- Catalog.astro combină filtrele prin intersecție. Verifică lista completă, un rezultat, zero rezultate cu resetare, eliminarea individuală a unui filtru, reîncărcarea și revenirea din fișă. O categorie goală sau catalogul gol are mesaj și cale spre discuția de proiect. Nu afișa formulare de filtrare fără rezultate publicabile.

## Alegerea unui model în interfața română

- În antet, căutarea arată sugestii din catalogul public. Săgeata în jos mută focusul la prima sugestie. Enter în câmp deschide rezultatele complete. Aceleași reguli de căutare se aplică în lista de produse. Verifică „robot de curățenie”, „ospatar”, „mop” și „150 kg”.
- Pe /ro/ghid/, alegerea domeniului păstrează doar activitățile asociate prin catalog. O sarcină selectează un model și afișează datele din fișă și criteriile de verificare. Demonstrația preia produsul și domeniul. Dacă domeniul nu are produse, rămâne opțiunea de a discuta proiectul.
- Pe /ro/compara/, coloanele prezintă două modele distincte. Linkul copiat reține doar identificatorii publici ai modelelor. Specificațiile cu etichete identice se compară pe același rând. Restul apar separat. Verifică tipărirea și preluarea ambelor nume în mesaj. Textul deja editat de vizitator se păstrează la schimbarea produsului.
- În pagina unei aplicații, valorile din calculator sunt exemple. Durata lunară în minute este produsul dintre activitățile pe zi, durata în minute și numărul de zile. Butonul din formular adaugă rezultatul în mesaj doar la cererea vizitatorului. Calculul nu estimează economii sau randament.
- Paginile serviciilor deschid tipul potrivit de cerere. Parametrul serviciu trebuie să corespundă unui serviciu activ pentru a introduce numele lui în mesaj. Niciun text liber din adresă nu se copiază în formular.
- Textele noi se întrețin în src/data/advice.ts și src/components/Questions.astro. La schimbarea unui model, revizuiește descrierea activității, cuvintele de căutare, scenariul de test și ilustrațiile. După build rulează și npm run test:journeys.

## Fișă de produs · /ro/roboti/{slug}/ · F09–F11

Scopul este înțelegerea produsului și transmiterea unei cereri corecte. O singură pagină dinamică deservește toate fișele. Sunt necesare name, slug, category, type, summary, image și indicatorii published și featured. Pentru un model bogat verifică descrierea, avantaje, aplicații, tabel, galerie, variante, accesorii, configurații, video cu subtitrări și transcriere, PDF revizuit. Secțiunile fără date trebuie să dispară.

Probă. „Solicită ofertă”, „Solicită demonstrație” și „Discută un proiect” păstrează produsul și selectează tipul potrivit. Încearcă toate imaginile și citirea PDF pe mobil. Orice interdicție pe produs, categorie sau subcategorie trebuie să ascundă identificatorul inclusiv în HTML, datele pentru căutare și JSON-LD. Folosește câmpurile controlate din CONTENT.md. Revizuiește manual textul, imaginile și atașamentele pentru identificatori repetați.

## Aplicații · F04

- /ro/aplicatii/ prezintă elementele applications în ordinea decisă de editor. Fiecare card are nume, rezumat, imagine și legătură.
- /ro/aplicatii/{slug}/ detaliază problema, beneficiile, scena, produsele care indică aplicația și formularul. Verifică scene.card, scene.wide, poziția etichetelor și textul alternativ. Tranziția spre formular trebuie să funcționeze cu tastatura și cu mișcarea redusă.
- Probă. Toate cele trei aplicații deschid tipul proiect cu aplicația selectată. Scoaterea unui produs din aplicație elimină legătura în ambele direcții. Nu publica recomandări inventate pentru o listă goală.

## Soluții și servicii · F05

/ro/servicii/ prezintă introducerea și serviciile active. /ro/servicii/{slug}/ dezvoltă numele, rezumatul, întrebările aplicabile și calea spre contact. Consultanța, demonstrațiile, instalarea, instruirea, service-ul și închirierea sunt pregătite. Întrebările sunt în content.serviceQuestions, după slug.

Probă. Schimbă enabled pe false în copia de lucru. Verifică dispariția din listă, a rutei, a linkurilor și a referințelor SEO. La reactivare verifică reapariția. Dacă există o redirecționare, verifică destinația separat.

## Despre noi și contact · F06, F15–F17

- /ro/despre-noi/ explică activitatea prin about.lead, body, photo și photoAlt. Folosește texte și materiale confirmate. Verifică lizibilitatea și calea spre contact.
- /ro/contact/ afișează contact.lead, email, phone, address, hours când sunt disponibile și formularul comun. Datele de contact au nevoie de verificare directă înainte de lansare.
- Formularul este disponibil și pe paginile de aplicație. Modelul actual cere nume, e-mail, mesaj și răspunsul la provocare. Compania, produsul și aplicația pot completa cererea. Oferta are quantity, demonstrația place, proiectul period, contactul subject. Acestea sunt câmpurile implementate, lista contractuală trebuie confirmată.
- Probă. Verifică starea inițială, preselectarea, eroarea lângă câmp, blocarea trimiterilor repetate, progresul, eșecul recuperabil și confirmarea. La eroare datele trebuie să rămână editabile. Mesajul și datele personale nu apar în adresă. În test local se folosesc adrese example.org. În preview nu se salvează și nu se livrează e-mail. Într-un mediu autorizat verifică înregistrarea, exportul și ambele livrări.

## Documente, consimțământ și erori · F06, F20

- /ro/confidentialitate/, /ro/cookie/ și /ro/date-legale/ folosesc denumirea, intro, updated, sections cu heading și text. Aprobarea este necesară pentru fiecare. Verifică data și versiunea, legăturile din subsol și butonul pentru preferințe. Solicită beneficiarului politica reală și contactele.
- Măsurarea rămâne dezactivată fără configurație. Testează acceptarea, refuzul, redeschiderea și retragerea inclusiv la eroare de stocare, apoi o nouă pagină. Nu include date de test în analiticele reale.
- Adresa inexistentă trebuie să răspundă cu 404, să ofere o cale de revenire și să nu intre în sitemap. Un slug care conține 404, de exemplu model-x404, rămâne indexabil în producție. Verifică redirecționările fără bucle și păstrarea parametrilor publici.
