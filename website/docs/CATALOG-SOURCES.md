# Modele de referință pentru catalogul V4

Cele cinci modele de roboți și senzorul ilustrează tipurile de produse analizate de MAGNUM Robotics. Nu există încă o confirmare privind distribuția, stocul, prețurile sau posibilitatea de a organiza demonstrații pentru aceste modele. Catalogul rămâne în modul de previzualizare.

## Surse tehnice și imagini

Prima coloană duce la pagina producătorului. Fișele locale folosesc adresele existente. Imaginile sunt versiuni WebP pregătite pentru previzualizare locală. Înainte de publicare, se verifică dreptul de utilizare și se aprobă individual fiecare imagine.

Seria MAGNUM Studio cuprinde șase imagini de produs pe fundal transparent (`robot-studio-*`), șase prim-planuri (`detaliu-studio-*`) și șase imagini pentru antetele catalogului și ale categoriilor (`lume-studio-*`). Sunt randări generate cu ajutorul AI pe baza materialelor de referință. Detaliile constructive, accesoriile, încărcăturile și proporțiile relative pot diferi de modelul comercial. Pentru verificarea acestora folosește documentația producătorului.

În fiecare galerie, primele două imagini sunt randări de concept. Următoarele sunt materialele producătorilor din tabel, identificate în `media.json` prin `manufacturerImage: true`. Toate păstrează `concept: true` în previzualizare.

Pentru aplicații, imaginile verticale `card-studio-*` apar în liste și pe telefon, iar variantele orizontale `scena-studio-*` ilustrează același spațiu pe ecrane mari. Aceste randări combină decorurile inițiale cu modelele din catalog. În hotel și clinică apar BellaBot și GreetingBot Mini, iar în depozit apar T300 Standard și Spot. Scenele sunt ilustrative și nu documentează instalări la clienți.

| Model și sursă tehnică | Fișă locală | Specificații | Imagini originale |
| --- | --- | ---: | --- |
| [PUDU BellaBot](https://www.pudurobotics.com/en/products/bellabot) | [robot-de-livrare](http://127.0.0.1:4321/ro/roboti/robot-de-livrare/) | 10 | [robot-bellabot](https://cdn.pudutech.com/parameters_robot_6f725d9adf.png) · [detaliu-bellabot](https://cdn.pudutech.com/1_b2dded868b.webp) · [tavi-bellabot](https://cdn.pudutech.com/_d939cf225e.png) |
| [PUDU T300 Standard](https://www.pudurobotics.com/en/products/pudut300) | [platforma-de-transport](http://127.0.0.1:4321/ro/roboti/platforma-de-transport/) | 10 | [robot-t300](https://cdn.pudutech.com/official-website/pudut300/tab_PUDUT300Standard.png) · [detaliu-t300](https://cdn.pudutech.com/official-website/pudut300/Power-assist.webp) · [t300-fata](https://cdn.pudutech.com/official-website/pudut300/parameters_robot.png) |
| [PUDU CC1 Pro](https://www.pudurobotics.com/en/products/cc1-pro) | [robot-de-curatenie](http://127.0.0.1:4321/ro/roboti/robot-de-curatenie/) | 11 | [robot-cc1-pro](https://cdn.pudutech.com/nav_product_cc1_Pro_7de75f36ae.png) · [detaliu-cc1-pro](https://cdn.pudutech.com/official-website/product/CC1Pro/S12-1.webp) · [statie-cc1-pro](https://cdn.pudutech.com/official-website/product/CC1Pro/S14.webp) |
| [OrionStar GreetingBot Mini](https://en.orionstar.com/mini.html) | [robot-de-ghidare](http://127.0.0.1:4321/ro/roboti/robot-de-ghidare/) | 9 | [robot-greetingbot-mini](https://en.orionstar.com/static/demo/img/robot/mini/32.png) · [detaliu-greetingbot-mini](https://www.orionstar.com/res/orics/down/ow001_20220714_4185ef9db7c2f185178b7e713f82937e.png) · [profil-greetingbot-mini](https://en.orionstar.com/static/demo/img/robot/mini/6.png) |
| [Boston Dynamics Spot](https://bostondynamics.com/products/spot/) | [robot-de-inspectie](http://127.0.0.1:4321/ro/roboti/robot-de-inspectie/) | 9 | [robot-spot](https://bostondynamics.com/wp-content/uploads/2020/10/spot-dock.pdf#page=1) · [detaliu-spot](https://bostondynamics.com/wp-content/uploads/2023/06/spot-section.png) · [spot-inspectie](https://bostondynamics.com/wp-content/uploads/2023/07/autonomous-rounds-automotive-manufacturing1-min.jpg) |
| [Benewake TFmini-S](https://ai.benewake.com/en/products/tfmini-s/) | [senzor-de-proximitate](http://127.0.0.1:4321/ro/roboti/senzor-de-proximitate/) | 9 | [robot-tfmini-s](https://ai.benewake.com/uploads/images/b642a319-9b64-40b4-b116-2ef8b0db208b.png) |

## Observații pentru verificarea ofertei

- **BellaBot** este modelul de bază. [Prezentarea tăvilor](https://www.pudurobotics.com/ads/bellabot/en) confirmă patru tăvi de câte 10 kg. Autonomia de 13 ore este măsurată fără încărcătură. Am omis viteza minimă și durata încărcării din cauza diferențelor dintre materialele producătorului.
- **T300 Standard** este varianta WTID01 din tabelul producătorului. Datele versiunii Lifting nu se aplică. Cele 2 ore de încărcare sunt pentru intervalul 0–90%. Producătorul descrie și [transportul în hoteluri](https://www.pudurobotics.com/en/solutions/hospitality).
- **CC1 Pro** folosește o perie cilindrică. Randamentul mai mare se referă la intervenții punctuale. Stația pentru schimbarea apei este opțională.
- **GreetingBot Mini** poate însoți vizitatorii. Rezoluția camerei diferă între pagina de produs și [documentația tehnică](https://doc.orionstar.com/en/more/orionstar-robot-specifications/), așa că am omis-o. Limbile acceptate se verifică pentru configurația livrată.
- **Spot** apare pe stația opțională [Spot Dock](https://bostondynamics.com/wp-content/uploads/2020/10/spot-dock.pdf). Am omis masa robotului cu baterie. Pagina de produs indică 33,8 kg, iar [fișa PDF, pagina 2](https://bostondynamics.com/wp-content/uploads/2020/10/spot-specifications.pdf#page=2) indică 32,7 kg. Camera termică este un echipament suplimentar.
- **TFmini-S** măsoară într-o singură direcție. Distanța maximă depinde de reflectivitate. [Fișa tehnică și desenul de montaj](https://ai.benewake.com/en/resources/technical-documents/tfmini-s-datasheet/) nu confirmă gradul IP din pagina de produs. Am omis acest câmp. Nu se presupune compatibilitatea cu roboții din catalog.

La alegerea furnizorului, se verifică versiunea oferită pentru piața locală, accesoriile incluse, condițiile de măsurare, drepturile asupra imaginilor și condițiile de livrare. Înlocuiți informațiile de referință numai pe baza fișei fiecărei versiuni confirmate.
