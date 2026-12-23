# MAGNUM Robotics · OrionStar
Material de lucru pentru catalogul în limba română. Verificare la 23 decembrie 2026.

Cele patru fișe au fost redactate din pagini publice. Nu reprezintă o ofertă comercială și nu sunt fișierele originale menționate de furnizor. Un model în catalogul OrionStar nu confirmă distribuția sa de către MAGNUM.

## Ce verificăm cu furnizorul

| Fișă | Identificare | Întrebarea principală |
| --- | --- | --- |
| [LuckiBot](https://en.orionstar.com/lucki.html) | Nume explicit în mesaj | Ce versiune, câte tăvi și ce documentație corespund unității livrate? |
| [CleaniBot M1](https://en.orionstar.com/cleanibot-m1.html) | Interpretare probabilă a codului M1 | Sunt incluse stația de încărcare și funcțiile de alimentare și golire a apei? |
| [GreetingBot AD](https://en.orionstar.com/greetingbot-ad.html) | Posibil model pentru întâmpinare | Este acesta modelul AD? Sunt active dialogul și interfața în română? |
| [CarryBot AD150](https://en.orionstar.com/carrybot.html) | Posibil model pentru transport industrial | Este vorba despre platforma cu tăvi antistatice? Care este sarcina permisă pe nivel? |

Confirmați ce înseamnă AD înainte de a selecta imaginile. În fișa AD150 se folosesc numai datele coloanei AD150. Imaginile de fabrică din pagina comună ilustrează familia CarryBot. Cele două variante AD sunt propuneri separate.

### De ce lipsesc unele specificații

| Sursa LuckiBot | Masă | Dimensiuni în mm | Autonomie | Încărcare |
| --- | --- | --- | --- | --- |
| [Pagina produsului](https://en.orionstar.com/lucki.html) | 39 kg | 530 × 500 × 1 320 | 10 h în deplasare tipică | 4,5 h cu robotul oprit |
| [Documentație tehnică din 2023](https://doc.orionstar.com/en/more/orionstar-robot-specifications/) | 37 kg | 530 × 500 × 1 320 | 10–14 h în funcție de utilizare | 3,5 h |
| [Broșură din 2023, p. 2](https://www.lotsofbots.com/media/robots/assets/LuckiBot_Brochure-23.08.04_final.pdf#page=2) | 37 kg | 526 × 493 × 1 320 | 10–14 h în funcție de utilizare | 3,5 h |

Broșura în engleză găzduită de Lots of Bots are șase pagini. Se păstrează pentru comparație. Solicitați exemplarul față/verso și codul comercial de la furnizor. Pentru GreetingBot AD, prezentarea indică un culoar de 60 cm, iar tabelul tehnic 60–65 cm. Verificați dimensiunea pe traseul real. Pentru M1, durata spălării cu perii diferă de durata ștergerii prafului.

## Fișiere și integrare

- Fiecare folder de model include un `product.json` în structura unui element din `website/src/data/catalog.json`. Toate modelele au `published: false` și `featured: false`. Categoria și aplicațiile sunt propuneri editoriale. Pentru GreetingBot AD, aplicația comercială rămâne deschisă.
- `sources.json` indică sursa tehnică, sursa fiecărei imagini, întrebările rămase și linkurile video disponibile. `media.json` conține doar imaginile noi, cu descrieri în română, `manufacturerImage: true` și `concept: true`.
- În arhiva locală MAGNUM-OrionStar.zip, deschideți `index.html` după extragere. Imaginile sursă sunt în `originale/`, variantele WebP în `img/`, iar broșura istorică în `referinte/`. În Git păstrăm numai fișele, registrul de imagini, sursele și această notă.
- După selecție, adăugați numai fișele confirmate la lista existentă de produse. Combinați înregistrările media corespunzătoare cu registrul existent și copiați numai variantele lor WebP în `website/public/img/`. Nu înlocuiți fișierele integrale ale catalogului. Verificați relațiile cu aplicațiile, ghidul, căutarea, comparația și formularele.
- Acordul menționat privește materialele furnizate pentru site-ul MAGNUM. Confirmați în scris fișierele și utilizările acoperite, inclusiv adaptările, înainte de publicare. Nu publicați documentele de lucru. Videoclipurile sunt doar linkuri de documentare. Pregătiți subtitrări și transcriere în română înainte de integrare.
- Din `website/` rulați `npm run validate` și testați previzualizarea înainte de aprobarea fiecărei fișe.

## Mesaj pentru furnizor

Bună! Ne puteți trimite pachetul Web original, cu fișierul product.json și linkul oficial pentru fiecare model, imaginile aprobate și ambele fețe ale broșurii LuckiBot? Vă rugăm să confirmați ce modele va oferi MAGNUM, inclusiv denumirile complete pentru AD și M1, numărul de tăvi la LuckiBot, stațiile și accesoriile incluse, funcțiile disponibile în română și fișele tehnice ale configurațiilor livrate. Pentru fiecare material, vă rugăm să confirmați dacă îl putem publica pe site, inclusiv în format WebP redimensionat sau ca PDF descărcabil. Mulțumim!
