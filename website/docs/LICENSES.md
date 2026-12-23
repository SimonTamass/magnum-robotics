# Componente terțe și materiale

Inventar generat din package-lock.json cu npm run licenses. Fiecare locație blocată apare separat, inclusiv variantele pentru alte platforme.

Total 448 intrări, dintre care 15 pentru dependențele de execuție și 433 pentru construire sau verificare. Câmpul opțional marchează și pachetele dependente de platformă. Catalogul în format JSON este în dependencies.json.

## Elemente care se verifică separat

- Interfața publică folosește Mona Sans Variable. Păstrați public/fonts/Mona-Sans-OFL.txt lângă fișierele derivate. Pachetele de construire pot genera JavaScript sau alte fișiere publice. Examinați și artefactele efective.
- Verificați separat imaginile și permisiunile pentru fotografii, video, broșuri, design și siglă. Predarea lucrărilor personalizate se consemnează de părțile îndreptățite.
- Licențele instrumentelor externe, imaginii de bază OCI, pachetelor de sistem și serviciilor utilizate se inventariază la alegerea furnizorului. Pentru imaginea finală păstrați digestul și inventarul componentelor sale.
- Etichetele din lock nu echivalează cu o aprobare juridică. Condiția din ofertă privind licențele permisive trebuie clarificată pentru OFL, MPL, LGPL și orice excepție înainte de acceptare. Nu schimbați licența unui fișier fără acordul titularului.

## Rezumatul etichetelor de licență

| Licență declarată | Înregistrări |
|---|---:|
| MIT | 345 |
| Apache-2.0 | 29 |
| ISC | 17 |
| MPL-2.0 | 14 |
| LGPL-3.0-or-later | 10 |
| BSD-3-Clause | 9 |
| BSD-2-Clause | 9 |
| BlueOak-1.0.0 | 4 |
| Apache-2.0 AND LGPL-3.0-or-later | 3 |
| OFL-1.1 | 2 |
| CC0-1.0 | 2 |
| Apache-2.0 AND LGPL-3.0-or-later AND MIT | 1 |
| MIT-0 | 1 |
| 0BSD | 1 |
| (MIT OR CC0-1.0) | 1 |

## Dependențe de execuție și instrumente directe

| Pachet | Versiune | Rol | Licență |
|---|---|---|---|
| @astrojs/check | 0.9.12 | build și test | MIT |
| @axe-core/playwright | 4.14.1 | build și test | MPL-2.0 |
| @fontsource-variable/hubot-sans | 5.3.1 | build și test | OFL-1.1 |
| @fontsource-variable/mona-sans | 5.3.1 | build și test | OFL-1.1 |
| @types/node | 24.19.5 | build și test | MIT |
| astro | 7.5.3 | build și test | MIT |
| lighthouse | 13.9.1 | build și test | Apache-2.0 |
| nodemailer | 11.0.2 | runtime | MIT-0 |
| parse5 | 8.1.1 | build și test | MIT |
| pg | 8.23.1 | runtime | MIT |
| pg-cloudflare | 1.4.1 | runtime, opțional | MIT |
| pg-connection-string | 2.14.1 | runtime | MIT |
| pg-int8 | 1.0.1 | runtime | ISC |
| pg-pool | 3.14.0 | runtime | MIT |
| pg-protocol | 1.16.1 | runtime | MIT |
| pg-types | 2.2.0 | runtime | MIT |
| pgpass | 1.0.5 | runtime | MIT |
| playwright | 1.66.1 | build și test | Apache-2.0 |
| postgres-array | 2.0.0 | runtime | MIT |
| postgres-bytea | 1.0.1 | runtime | MIT |
| postgres-date | 1.0.7 | runtime | MIT |
| postgres-interval | 1.2.0 | runtime | MIT |
| sharp | 0.35.6 | build și test | Apache-2.0 |
| split2 | 4.2.0 | runtime | ISC |
| typescript | 5.9.3 | build și test | Apache-2.0 |
| xtend | 4.0.2 | runtime | MIT |
