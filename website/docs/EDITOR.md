# Ghidul editorului MAGNUM

## Direct în conversație

Deschide dosarul editorial separat în Claude Code, Codex sau alt asistent autorizat. [Instrucțiunile din pachet](../ops/editor-chat/README.md) explică și varianta prin atașamente. Nu ai nevoie de consolă, acces la site sau cont de administrare. Spune ce dorești în română.

> Pregătește pagina „Prima demonstrație în depozit” pentru previzualizarea site-ului. Scrie două secțiuni despre traseu și opriri. Propune titlul pentru Google și adaugă „Demonstrații” în meniu.

> Păstrează adresa paginii. Scurtează introducerea și folosește un exemplu de transport între recepție și rafturi. În formularul de demonstrație cere detalii despre obstacole.

> Adaugă un produs nou ca schiță. Numele de probă este Demo Sprint. Voi trimite fișa și imaginea mai târziu. Spune-mi ce date mai sunt necesare.

Asistentul pregătește `propunere.json`. Deschide `previzualizare.html` din pachetul original și alege fișierul. Vezi o machetă și diferențele. Corectează în același fir. Trimite doar JSON-ul pe canalul privat aprobat pentru verificarea și previzualizarea site-ului complet. O schiță nu apare pe site. Cere includerea în site după ce ai confirmat conținutul. Orice modificare rămâne o propunere până la decizia pe ultima versiune verificată.

## Ștergerea unui produs

Poți cere în chat ștergerea unui model din catalog. Folosește o propunere separată și verifică numele, pagina actuală și redirecționarea. Dacă ai mai multe modele cu același nume, precizează adresa. În integrarea privată, autorul poate scrie într-un Issue gol sau într-un comentariu nou pe propria cerere, înainte de crearea unui PR, un singur mesaj ca în exemplul fictiv de mai jos.

> @claude Șterge produsul Demo Sprint

Când denumirea apare de mai multe ori, scrie și identificatorul, de exemplu `@claude șterge produsul demo-sprint "Demo Sprint"`. În acest caz serviciul verifică direct cererea și catalogul. Nu combină ștergerea cu alte modificări. Dacă ai ales alt model, închide propunerea și deschide o cerere nouă.

După aprobare și lansare, fișa dispare din catalog, căutare, comparații, selecția din formular și harta site-ului. Adresa veche duce la lista de roboți. Imaginile partajate și solicitările înregistrate anterior rămân intacte. Pentru retragerea materialelor atașate este necesară verificarea operatorului.

## Prin GitHub Issues după conectarea serviciilor MAGNUM

Site-ul public funcționează independent de Claude. [PIPELINE.md](PIPELINE.md) descrie configurarea privată și activarea la MAGNUM. Nu deschide cereri interne în proiectul demonstrativ public.

1. Intră cu propriul cont autorizat în repository-ul privat de dezvoltare, deschide Issues și alege cererea pentru Claude. Scrie în română. Menționează @claude, pagina sau adresa exactă, textul dorit, ce rămâne neschimbat, sursa informației și criteriul de verificare. Nu pune în discuție date de clienți, baze de date, secrete sau parole.
2. Pentru clarificare răspunde în același fir cu un comentariu nou care începe cu `@claude `. Dacă există deja o propunere, răspunde în acea propunere. Așteaptă noul rezumat și verificările. Nu edita un comentariu vechi pentru a lua o decizie nouă.
3. Deschide previzualizarea asociată ultimei versiuni. Verifică mai întâi pe telefon și apoi pe desktop datele, textul, legăturile, spațierea, formularul și materialele. În preview trimite exclusiv date fictive. O pagină neindexată poate fi accesată de cine are adresa dacă lipsește controlul de acces.
4. Dacă este nevoie de corecții, scrie ce nu corespunde și ce rezultat trebuie obținut. Nu aproba o versiune veche. Dacă testul eșuează, cere rezolvarea erorii în aceeași propunere.
5. Pentru conținut simplu, după verificări și prevederile de la prima publicare, este suficient aprobatorul MAGNUM. Pentru cod, aspect, structură, dependențe sau securitate, dezvoltatorul desemnat adaugă mai întâi comentariul exact `/tehnic SHA`. Aprobatorul adaugă separat `/publica SHA`. Copiază identificatorul complet de 40 de caractere din ultimul mesaj verificat. Cuvântul SHA din exemplu este un substituent. Nu adăuga alte cuvinte în comentariul de aprobare.
6. Pentru retragerea unei decizii înainte de publicare folosește un comentariu nou `/revoca SHA`. Dacă site-ul a fost deja publicat, solicită revenirea din [OPERATIONS.md](OPERATIONS.md). După o lansare cere rezultatul verificării și al copiei de siguranță.
7. Persoana care cere o modificare poate fi și aprobator MAGNUM pentru conținut. Nu poate suplini o revizie tehnică distinctă. Dacă ai dubii privind materialele, oprește propunerea și cere sursa lipsă.

Dacă robotul a salvat modificarea, dar deschiderea propunerii a eșuat, scrie exact `@claude reia propunerea` în cererea originală. Dacă verificarea versiunii nu reușește, cere ajutor dezvoltatorului. Nu autoriza o versiune pe care nu ai văzut-o.

## Cereri pe care le poți adapta

Folosește exemplele numai după înlocuirea valorilor dintre paranteze. Pentru o schimbare care depășește lista de fișiere permisă automat, dezvoltatorul sau o sesiune Claude Code autorizată pregătește propunerea în același flux de control.

| Operațiune | Cerere |
|---|---|
| Robot din broșură | @claude Adaugă (model) în (categorie) din [brosura:robot-test]. Pregătește o fișă nepublicată. Folosește numai valori confirmate. Separă opțiunile de dotările standard. Listează ce lipsește înainte să legi PDF-ul public. |
| Corectarea unei fișe | @claude În aceeași propunere, înlocuiește doar textul de la (secțiunea) cu (textul). Nu modifica ordinea, datele tehnice sau titlul SEO. |
| Categorie nouă | @claude Adaugă (nume) după (categorie). Folosește imaginea înregistrată (id) și descrierea (text). Alocă (model) și verifică filtrele pe mobil. |
| Aplicație nouă | @claude Pregătește o pagină pentru (domeniu) folosind structura Hoteluri. Problema este (text), beneficiile sunt (listă). Leagă numai (modele), apoi verifică proiectul preselectat. |
| Identificatori | @claude Ascunde codul EAN pentru toate produsele din (categorie). Verifică inclusiv subcategoriile, căutarea, datele structurate și cere controlul broșurilor. |
| Serviciu | @claude Dezactivează închirierea fără să ștergi conținutul. Verifică meniurile, lista, pagina veche și harta site-ului. |
| Pagina principală | @claude Mută „Cum lucrăm” înainte de produsele evidențiate. Păstrează cele două acțiuni și ordinea pe telefon. Cere revizie tehnică. |
| Formular | @claude Pregătește propunerea pentru câmpul (nume), tipul (tip), obligatoriu (da/nu). Indică separat impactul asupra validării, e-mailului, exportului și păstrării. Nu publica până când dezvoltatorul a verificat toate componentele. |
| Tip nou de câmp | @claude Pregătește un câmp (nume) cu unitate (unitate), vizibil numai la confirmare. Cere actualizarea schemei, tabelului, traducerilor și testelor prin revizie tehnică. |
| Limbă nouă | @claude Pregătește activarea limbii maghiare pentru (adrese), cu traducerile aprobate din (sursă). Verifică selectorul, canonicele, filtrele, formularul și variantele de limbă. |
| SEO și mutare | @claude Pentru (URL) folosește titlul (titlu) și descrierea (text). Dacă se schimbă adresa, pregătește redirecționarea și verifică toate linkurile. |
| Înainte de lansare | @claude Compară versiunea curentă cu lista de predare. Arată ce nu este aprobat, paginile afectate și rezultatele testelor. Nu publica. |

## Materiale și erori

- Imaginile se prelucrează după [CONTENT.md](CONTENT.md). O broșură de intrare se pregătește separat de un operator autorizat, cu identificator, sumă de control și acces limitat. Doar o broșură autorizată pentru procesarea externă poate fi trimisă serviciului Claude. Documentul de intrare nu devine o descărcare publică. Nu trimite o adresă web în locul identificatorului.
- Schimbările cu PDF, MP4, subtitrare, traduceri, fișiere de cod, imagini care necesită schimbarea poziției ochilor sau configurații pot solicita verificare tehnică. Păstrează versiunea curentă până la verificare. Nu scoate restricțiile pentru a forța publicarea.
- Dacă nu apare o propunere, verifică numele contului, mențiunea, comentariul nou, existența unei cereri de clarificare și starea verificărilor. Trimite operatorului numărul solicitării și data, fără capturi cu informații private.
- În lipsa serviciului Claude, un dezvoltator poate actualiza fișierele și deschide un PR obișnuit. Revizia și aprobarea rămân obligatorii.
