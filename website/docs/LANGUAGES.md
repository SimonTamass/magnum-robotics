# Limbi și traduceri

Site-ul pornește în română. Versiunile maghiară și engleză preiau aceleași șabloane pentru pagina principală, catalog, categorii, produse, aplicații, servicii, prezentare, contact și paginile legale. Fiecare traducere se publică separat, împreună cu versiunea aprobată a site-ului.

## Publicarea unei traduceri aprobate

1. În `src/i18n/pages.json`, adaugă o înregistrare cu `locale` (`hu` sau `en`), `source` (adresa românească, inclusiv slash-urile), `slug` (calea localizată fără slash la capete), `published`, `title` și `description`. Pentru pagina principală, `slug: ""` produce `/hu/` sau `/en/`. Pentru o pagină interioară poți folosi o cale precum `robots/delivery`.
2. Adaugă textele verificate în dicționarul limbii din `src/i18n/content.json`. Cheia este textul românesc exact din datele paginii, inclusiv diacriticele și eventualele rânduri noi. Valoarea este textul aprobat în limba respectivă. Păstrează valorile tehnice care trebuie să rămână identice asociind aceeași valoare. Numele de produs, categorii, aplicații și funcții pot fi folosite și în navigare, formulare sau filtre, chiar dacă pagina lor nu a fost încă tradusă.
3. Opțional, înregistrează un `lead` pentru introducerea paginii. La paginile legale, `lead` și lista aprobată de `sections` cu `heading` și `text` sunt necesare. Titlul din zona principală de pe prima pagină se traduce din cheia care corespunde lui `home.title`; câmpul `title` din înregistrare este titlul documentului.
4. Verifică sursele, legăturile și textele alternative ale imaginilor. Activarea unei pagini cu text de conținut lipsă oprește construirea site-ului și indică valoarea românească necesară. După o modificare a textului original, actualizează și cheia corespunzătoare din traducere. Etichetele generale ale interfeței se află în `src/i18n/ui.json` și `src/i18n/messages.json`.
5. Folosește `published: false` pe durata reviziei și `true` când MAGNUM aprobă traducerea. Rulează verificările și examinează previzualizarea înainte de acceptarea publicării. Un produs sau un serviciu retras în română își pierde și paginile traduse. Dacă versiunea unei destinații lipsește, legătura duce la pagina românească.

Schimbarea limbii păstrează selecția publică a formularului și filtrele compatibile. Catalogul afișează etichete și permite căutare în limba paginii. Identificatorii de produs și parametrii de filtrare rămân cei din datele sursă, astfel încât precompletarea, căutarea și stocarea să folosească aceleași înregistrări. Formularul, verificarea anti-spam și rezultatul trimiterii afișează textul limbii paginii. Mesajele e-mail automate folosesc șabloanele existente ale serviciului.

O fișă localizată folosește aceleași reguli de vizibilitate pentru marcă, coduri și valori confirmate. Nu adăuga identificatori în câmpurile de text sau în traducerile lor. Fișierele tehnice partajate și pista de subtitrare românească se verifică separat de textul paginii.

Construcția verifică limba documentului, URL-ul canonic, perechile `hreflang` și produsele din datele structurate. Selectorul oferă doar variante publicate. Româna rămâne `x-default`, iar harta site-ului include toate paginile generate. Pagina de eroare are răspuns HTTP 404 și nu primește URL canonic.

## Probe locale

Datele din `src/i18n/examples.json` și `src/i18n/example-copy.json` sunt exemple locale. Nu le copia în datele de publicare. Pentru a le verifica, pornește din directorul `website` cu Node.js și dependențele instalate.

```powershell
$env:SITE_MODE = 'local'
$env:SITE_URL = 'http://127.0.0.1:4588'
$env:I18N_EXAMPLES = '1'
npm run build
node --test tests/i18n.test.mjs
node tests/i18n-demo.mjs
Remove-Item Env:I18N_EXAMPLES
npm run build
```

Proba din browser folosește o bază temporară și e-mailuri locale de test. Verifică pagini în ambele limbi, legături, filtre, precompletare, solicitări, SEO și răspunsul 404. Exemplele sunt refuzate de construcțiile de previzualizare și de producție. După probă, ultima comandă regenerează varianta obișnuită.
