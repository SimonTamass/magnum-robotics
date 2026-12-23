# MAGNUM ROBOTICS · design v4 · fekete és sárga

A minta a `design/v3-sarga` változat. A v4 megtartja a színeit, a robotjait és a kapuit, és végigviszi őket az egész oldalon: a honlap egy sötét bemutatóterem, ahol felkapcsolódnak a fények.

## Döntések

| Mi | Miért |
|---|---|
| Sárga csak ott van, ahol fény, művelet vagy kiemelt szakasz van | Így a „Solicită ofertă” gomb minden oldalon azonnal megtalálható |
| Világító kapu minden robot mögött | Egy forma köti össze a logót, a nyitóképet, a kártyákat, a galériát és a lépéseket |
| Sötét, világos és sárga szakaszok váltakoznak | Görgetés közben mindig változik a háttér, a világos részek adják a pihenőt |
| Élő szemek a robotok képernyőjén | A látogatóra néznek, és az űrlapon az állapotot is mutatják (vár, hibás, kész) |
| Jelölések a termékoldal robotján | A legfontosabb adat a képen is látszik. A szöveg a katalógusból jön, a táblázatban is megvan |
| Az alkalmazásoldal kapuja görgetésre kinyílik | A látogató „belép” a hotelbe, klinikára vagy raktárba |
| Mona Sans, 104%-os szélesség, 675-ös vastagság a címekben | Minden román ékezetet tud, saját tárhelyről töltődik, OFL licencű |

A színek, betűk, térközök, képarányok, gomb- és űrlapállapotok, valamint a mozgások a [designrendszer-oldalon](elozetes/sistem/index.html) láthatók, élő mintákkal.

## Hol mit kell módosítani

- `src/styles/tokens.css`: színek, térközök, lekerekítések. A `w-grafit`, `w-carbune`, `w-gri`, `w-galben`, `w-alb` osztály egy egész szakasz színvilágát váltja.
- `src/data/media.ts`: melyik termékhez, irányhoz, alkalmazáshoz melyik kép tartozik, és hol vannak a jelölések.
- `src/components/`: `Poarta` (kapu), `Privire` (élő szemek), `Cap` (robotfej az űrlap mellett), `Steps`, `Callout`, `Gallery`, `ProductCard`, `ApplicationCards`, `Inquiry`.
- A termékek és szövegek a projekt közös `src/data/catalog.json` fájljából jönnek.

Képcsere: a PNG a `kepek-chatgpt` mappába kerül, utána `npm run media`, majd `npm run build`. A `cap-robot`, a `hero-desktop` és a `hero-mobil` mellé egy JSON is kell a szemek helyével.

## Ellenőrzés (2026. december 22.)

- 31 oldal 7 szélességen (320, 390, 720, 834, 1024, 1120, 1440): nincs oldalra lógó elem, halott link vagy 4,5:1 alatti szövegkontraszt. Mobilon a morzsamenü utolsó tagja szándékosan rövidül.
- 37 működési próba: szűrők, galéria, mobilmenü, négy megkereséstípus, előkitöltés, hibás, várakozó és sikeres űrlap, cookie-panel, billentyűzet.
- Csökkentett mozgásnál minden azonnal a végállapotában látszik.
- Nem próbáltuk: valódi telefon, képernyőolvasó, Safari, Firefox. A görgetésre induló mozgásokat csak Chrome-ban láttuk. Ahol a böngésző nem támogatja őket, a kész állókép marad.

## Változások

| Változat | Észrevétel | Mi lett belőle |
|---|---|---|
| v1 | „kezdetlegesnek jó, de ennél több kell” | Új, képekre épülő irány |
| v2 | A magnum-heating.ro arculata nem a robotikai cégé | Elvetve |
| v3 | „a piros egy kalap szar” | Elvetve |
| v3-sarga | „az marad mintának” | A v4 alapja, a mappája változatlan |
| v4 | „fekete sárgával, profira, menőre” | Ez a változat |

A v3-sarga főoldalán a katalógus volt a fő gomb. A v4-ben az eredeti kérés szerint mindenhol a „Solicită ofertă” az elsődleges.
