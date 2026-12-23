# MAGNUM ROBOTICS · Grafit és sárga

A kiválasztott arculat a V3 kapus elrendezése a korábbi fekete–sárga színvilággal. A továbbfejlesztés kiindulópontja a `design/v3-sarga` mappa. A korábbi változatokat és a világos színpróbát külön kezeld.

## Megnyitás

- [A kattintható főoldal](elozetes/index.html) helyi fájlként megnyitható. A hivatkozások, képek és betűkészletek az `elozetes` mappán belül maradnak.
- [Magyar arculati útmutató](elozetes/sistem/index.html)
- [A 21 eredeti kép](kepek-attekinto.html)
- A `kepernyok` mappa asztali és mobil képernyőképeket tartalmaz.

## Arculat és képek

A grafit alapszín #121315. A kapuk és az elsődleges gomb sárgája #FDBE02. A termékek burkolata fehér. A szöveghez Mona Sans betűtípust használunk. A főoldalon a katalógus, a termékoldalon az ajánlatkérés az elsődleges művelet. A meglévő V3 témakulcsokat a `src/styles/tokens.css` rendeli hozzá az új palettához.

A 21 PNG és a két nyitóképhez tartozó koordináták a `kepek-chatgpt` mappában vannak. A robotok arcának helye a nyitóképeken üres. A szemeket a `Home.astro` rajzolja, a mozgást a `Site.astro` kezeli. Képcsere után az azonos nevű JSON fájlt is ellenőrizd. Az x és az y a kép megfelelő tengelyének százaléka, a szélesség és magasság a kép szélességéhez viszonyított százalék, az elfordulás fokban értendő.

## Fejlesztés

A forrás az eredeti projektben a közös `src/data` katalógusra támaszkodik. A projekt gyökerében telepített függőségekkel, a `design/v3-sarga` mappából futtasd a parancsokat.

- `npm run media` frissíti a WebP fájlokat és a képek adatait a PNG vagy a szemkoordináták változása után. A hat korábban elkészült áttetsző termék a `public/img/robot-*.webp` fájlokban marad.
- `npm run dev` indítja a fejlesztői nézetet.
- `npm run build` ellenőrzi a katalógust, elkészíti a statikus oldalt és a hordozható előnézetet.
- A `?instrumente` paraméterrel megjelenik az oldalválasztó és a rács.

## Bemutató és élesítés

A képek koncepcióillusztrációk. A termékadatok és az űrlapok bemutatóként szolgálnak. A kérés elküldése szimuláció, az oldal nem továbbít adatokat. Élesítéshez a MAGNUM jóváhagyott termékadatai, fotói, arculati jele, kapcsolati adatai és jogi szövegei szükségesek. A bemutatkozáshoz valódi csapatfotót használj. A képen addig az arculati jel látható.
