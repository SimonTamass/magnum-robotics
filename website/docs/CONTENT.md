# Cum actualizăm catalogul MAGNUM ROBOTICS

Pentru cereri în limbaj natural, corecții, PDF și aprobare, consultă [ghidul editorului](EDITOR.md).

Modelele din [registrul de surse](CATALOG-SOURCES.md) sunt referințe tehnice pentru previzualizare. Pentru fiecare robot, MAGNUM verifică oferta, fișa tehnică, denumirea, fotografiile și drepturile de publicare. Păstrează documentele de lucru și fișierele confidențiale în afara directorului `public/`.

## Pagini editoriale și produse în lucru

În `src/data/content.json` lista `pages` generează pagini la `/ro/<slug>/`. Fiecare conține `slug`, `title`, `lead`, `sections` cu una până la 30 de perechi `heading` și `text`, plus `published`. Adresele rezervate și dublurile sunt respinse. Pagina activă apare în subsol și în sitemap. Poate primi un titlu și o descriere SEO proprii. Un produs cu `slug`, `name` și `published: false` este suficient pentru o schiță. Nu folosi înlocuitori neverificați pentru a face o fișă să pară completă.

În `contact.hints` se află indicațiile de completare pentru `oferta`, `demonstratie`, `proiect` și `contact`. Păstrează toate cele patru chei. Câmpurile colectate, consimțământul, trimiterea și destinatarul rămân protejate.

## Cereri pentru editor

Poți cere modificarea în română. Include sursa, ce anume se schimbă și ce trebuie să rămână ascuns.

> Adaugă robotul din fișa atașată în „Livrare și transport”, la „Roboți cu tăvi”. Leagă-l de Hoteluri. Lasă SKU și EAN ascunse. Nu publica încă produsul. Arată-mi ce valori lipsesc sau se contrazic.

> Ascunde EAN pentru toate produsele din Componente. Verifică și galeriile, PDF-urile și metadatele. Trimite-mi propunerea și linkul de previzualizare pentru aprobare.

Cere o previzualizare separată. Dacă sursele diferă, confirmă valoarea cu persoana responsabilă. Modificările trec prin verificări automate și aprobarea MAGNUM. Schimbările de cod sau structură necesită și revizia dezvoltatorului.

## Fișiere și ordinea de afișare

| Unde | Ce se editează |
| --- | --- |
| `src/data/catalog.json` | `categories`, `products`, `applications`, `services` și relațiile dintre ele |
| `src/data/media.json` | Identificatorii imaginilor, dimensiunile, textele alternative și marcajul de concept |
| `public/img/` | Variante WebP pregătite pentru web |
| `public/media/` | Doar PDF-uri, fișiere video MP4 și subtitrări VTT asociate produselor publicate |
| `src/data/content.json`, `navigation.json`, `seo.json` | Texte de pagină, întrebări pentru servicii, navigare, metadate și redirecționări |

Ordinea din fiecare listă JSON stabilește ordinea publică. Identificatorul `slug` trebuie să fie unic în lista respectivă, cu litere mici latine fără diacritice, cifre și cratime între cuvinte. Păstrează identificatorii la redenumire. Dacă schimbi unul, actualizează legăturile, metadatele și redirecționarea de la adresa veche. Identificatorul `categorie` este rezervat în lista de produse.

### Categorii, aplicații și servicii

- O categorie are `slug`, `name`, `description` și `image`. Poți adăuga `subcategories` cu `name` și `slug`, o regulă `visibility` și o pictogramă `icon`. Pictogramele disponibile sunt `livrare`, `curatenie`, `asistenta`, `inspectie`, `componente` și `toate`. Ultima este folosită implicit.
- Pentru mutarea unui produs modifică `category` și actualizează sau elimină `subcategory`. Adresa produsului rămâne aceeași. Legătura către subcategorie folosește ruta categoriei și parametrul `?subcategorie=tavi`.
- O aplicație are `slug`, `name`, `summary`, `problem`, o listă `benefits` și `scene`. Aceasta include identificatorii `card` și `wide` pentru fotografii. Opțional, `labels` conține etichete cu `text`, coordonatele procentuale `x` și `y`, precum și `side` pentru aliniere laterală. Verifică amplasarea pe telefon. Adaugă identificatorul aplicației în `applications` la fiecare produs relevant. Relația se folosește și în sens invers.
- Un serviciu are `slug`, `name`, `summary` și `enabled`. Folosește `false` pentru dezactivare. Întrebările specifice se află în `content.json` la `serviceQuestions`.

### Fișa de produs

Exemplul minim folosește imaginea de concept existentă. Înlocuiește conținutul cu date aprobate înainte de publicare.

```json
{
  "slug": "model-de-test",
  "name": "Model de test",
  "category": "livrare",
  "type": "Robot de serviciu",
  "summary": "Text pentru verificarea paginii.",
  "image": "robot-livrare",
  "published": false,
  "featured": false
}
```

- `published` controlează pagina, căutarea, recomandările, selectarea în formular și includerea în sitemap. `featured` adaugă un produs publicat în secțiunea de pe prima pagină. Pentru a-l scoate de acolo, schimbă doar `featured`.
- `description` permite un text mai lung. `features`, `benefits`, `variants`, `accessories` și `configurations` sunt liste de texte. `specs` este o listă de obiecte cu `label` și `value`. Câmpurile opționale se pot omite. Nu folosi caracterul `|` în tip sau funcționalități.
- Scrie modelul în `name` și marca în `optional.brand`. Câmpul opțional `manufacturerUrl` trimite la pagina HTTPS a modelului, fără parametri de urmărire. Fișa afișează legătura numai când marca este vizibilă. Căutarea include etichetele și valorile specificațiilor publice. Notează explicit condițiile de măsurare.
- Pentru imagini provenite de la producător, adaugă `manufacturerImage: true` în `src/data/media.json` și înregistrează sursa în registru. Marcajul schimbă legenda galeriei. Păstrează `concept: true` până la aprobarea imaginii pentru publicare.
- Identificatorii se introduc numai în `optional`. Pentru `brand`, `sku`, `internalCode` și `gtin` folosește forma `{"visible":false,"value":""}`. Pentru `installation`, `languages`, `compatibility` și `availability` folosește `{"confirmed":false,"value":""}`. Schimbă valoarea logică în `true` numai după confirmare. Păstrează GTIN ca text, inclusiv zerourile de la început.
- Regula de prudență implementată pentru categorii și subcategorii este că orice interdicție prevalează. De exemplu, `"visibility":{"gtin":false}` pe categorie ascunde codul pentru toate produsele, inclusiv cele din subcategorii. Permisiunea la nivel de categorie nu poate activa o valoare ascunsă de produs.
- Nu repeta valorile restricționate în descrieri, specificații libere, texte alternative, nume de fișiere, metadate sau materiale descărcabile. Aceste materiale se verifică separat.

## Fotografii, galerie și fișiere

1. Pregătește un fișier local JPEG, PNG sau WebP static, cu lățime de minimum 320 px, în afara public/. Exemplu pentru operator sau Claude Code, după verificarea sursei și a drepturilor de utilizare.

   ```sh
   npm run media -- "../materiale/foto.png" model-fata "Modelul văzut din față"
   ```

   Comanda produce lățimi responsive de 320, 480, 800, 1200, 1600 px în limita sursei și varianta de lățime originală. Respectă orientarea, elimină metadatele și actualizează automat media.json. Imaginea este marcată implicit drept concept. Verifică manual că nu conține elemente confidențiale. Nu procesa în public/ documente sau imagini private.
2. Folosește `--replace` numai pentru înlocuirea explicită a unui ID după verificarea tuturor utilizărilor. Opțiunea `--cutout` cere imagine pătrată cu transparență. `--approved` se folosește numai pentru o imagine reală, după aprobarea consemnată. Imaginea înlocuită nu moștenește pozițiile ochilor de pe imaginea veche. Verifică și marcajele tehnice pe galerie. Lucrează într-o ramură de dezvoltare și rulează `npm run validate` după import.
3. Folosește identificatorul în `image` pentru produs sau categorie, în `scene` pentru aplicație ori în galeria produsului. Fiecare imagine trebuie să descrie modelul corect. Pentru prima pagină păstrează identificatorii `hero` și `hero-mobil`, care prezintă același subiect.
4. Adaugă la nevoie o listă `gallery` de obiecte cu `image` și `label`, câte unul pentru fiecare vedere suplimentară. Nu repeta fotografia principală. Controlul galeriei apare doar când există mai multe imagini.

În V4, prima imagine din galerie cu prefixul `detaliu-` se folosește și lângă lista de avantaje. Antetul unei categorii folosește în ordine `lume-studio-<slug>`, `lume-<slug>` sau imaginea generală `lume-toate`. Catalogul folosește `lume-studio-toate` dacă există. Fișierele opționale `lume-aplicatii` și `lume-servicii` înlocuiesc grafica cu ochi de pe paginile de prezentare. Păstrează `concept: true` pentru randările demonstrative.

Rândurile titlului principal se separă opțional cu `\n` în `content.json`. La înlocuirea imaginilor `hero`, `hero-mobil` și `cap-robot`, verifică și poziția ochilor în `src/data/ochi.json`. Cheia pentru prima imagine este `hero-desktop`. Marcajele tehnice din `src/data/media.ts` preiau valorile din lista `specs`. La schimbarea unghiului de fotografiere, cere dezvoltatorului să verifice coordonatele înainte de aprobare.

```json
{
  "model-fata": {
    "w": 1000, "h": 750, "widths": [320, 640, 1000],
    "alt": "Descrierea fotografiei aprobate de MAGNUM.",
    "concept": false
  }
}
```

Pentru un material video include subtitrările în limba română și o transcriere care descrie și informațiile vizuale. Posterul este opțional. Câmpul `pdf.reviewed` se aprobă numai după verificarea manuală a fiecărei pagini, anexelor, numelui și metadatelor documentului. Următoarele căi ilustrează structura și necesită fișiere reale.

```json
{
  "video": {
    "src": "/media/model.mp4",
    "captions": "/media/model-ro.vtt",
    "transcript": "Transcriere și descriere a acțiunilor din film.",
    "poster": "model-fata"
  },
  "pdf": {
    "src": "/media/brosura-model.pdf",
    "reviewed": true
  }
}
```

Orice fișier din `public/` poate fi accesat direct. Când ascunzi un produs, retrage și anexele care nu mai aparțin altui produs publicat. Pentru fotografii care trebuie retrase, elimină și fișierele, referințele și înregistrările aferente. Pentru un produs ascuns care trebuie păstrat în surse, poți indica o imagine generică deja publică. Pentru documente sau imagini publicate anterior, cere și verificarea cache-ului CDN.

## Verificare înainte de aprobare

Rulează `npm run validate`, `npm run check`, `npm test` și `npm run build` din proiect. Pentru o verificare rapidă a catalogului folosește `node --test tests/catalog.test.mjs`.

- Verifică lista completă și combinații de filtre. De exemplu, în datele demonstrative `/ro/roboti/?q=curatare&domeniu=hoteluri` găsește „Curățare”. Reîncarcă pagina, folosește butonul Înapoi și testează resetarea în categorie.
- Încearcă fișa cu și fără date opționale. Parcurge imaginile cu tastele săgeată. Verifică pe mobil valorile lungi, redarea filmului, subtitrările, deschiderea PDF-ului și cele trei tipuri de cerere. Confirmă că formularul păstrează modelul corect.
- Caută identificatorii ascunși în sursa HTML, în datele structurate și în materialele publice. Verificările automate controlează câmpurile, relațiile, dimensiunile și antetele de fișiere. Revizia umană acoperă corectitudinea conținutului, drepturile, redarea și accesibilitatea materialelor.
- Pentru producție, înlocuiește mostrele și randările cu materialele aprobate. Setează `catalog.demo` la `false` numai după revizie. `SITE_MODE=production` respinge catalogul demonstrativ, exemplele marcate și imaginile de concept utilizate public. Această verificare completează celelalte condiții de lansare.
