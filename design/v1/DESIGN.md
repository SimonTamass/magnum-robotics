# MAGNUM ROBOTICS · Design v1

Első változat, véleményezésre. Nyisd meg: [START.html](START.html). Az eredeti drótváz érintetlen.

## Az ötlet

A robot egy épületben, egy útvonalon dolgozik. Ez a design egyetlen motívuma: **alaprajz és útvonal**. A renderelt jeleneteken a padlóra rajzolt terven állnak a robotok, a felületen ugyanez a vonal viszi végig a látogatót a menün, a morzsán, a lépéseken és a záró gombig.

| Döntés | Miért |
|---|---|
| Azuritkék mint egyetlen márkaszín | A voronețiek kékje: román kötődés, és jól elválik a szürke-fekete robotikai oldalaktól. Minden kattintható elem ilyen. |
| Okker csak a pillanatnyi helynél | Menüpont, morzsa, első lépés, robot státuszfénye. Ha máshol is megjelenne, elveszítené a jelentését. |
| Hubot Sans + Mona Sans | Műszaki karakterű címsor, jól olvasható szöveg, teljes román és magyar ékezetkészlet, szabad licenc (OFL). |
| Saját 3D koncepciórenderek | Egységes fény és kameraállás minden terméknél, valódi gyártó termékének utánzása nélkül. Mindenhol „Randare de concept” felirattal. |
| 4 px sarok, alig árnyék, nincs díszítő színátmenet | A pontosságot a rács, a vonal és a tipográfia adja. |
| Feliratok HTML-ben, nem a képen | A magyar és angol változathoz nem kell új kép. |

## Hol mit kell módosítani

| Mit | Hol |
|---|---|
| Színek, betűk, térközök, rács | `src/styles/tokens.css` |
| Gombok, listák, közös osztályok | `src/styles/base.css` |
| Szűrők · űrlap | `src/styles/filters.css` · `src/styles/form.css` |
| Komponensek | `src/components/` |
| Képek hozzárendelése termékhez, alkalmazáshoz | `src/data/media.ts` |
| Termékek, szövegek | az eredeti `src/data/catalog.json` és `site.ts`, másolat nincs |
| 3D jelenetek | `render/set.py`, majd `python scripts/kepek.py <png-mappa>` |

Minden állapot egy helyen látszik: `/sistem/` (gombok, hover, fókusz, szűrők, betöltés, üres lista, űrlaphiba, siker, mobilmenü, cookie-panel).

Futtatás ebből a mappából: `npm run dev`, illetve `npm run build` (ez frissíti az `elozetes/` mappát is).

## Rács

| Szélesség | Hasáb | Margó / köz |
|---|---|---|
| 1120 px-től | 12 | 48 / 24 |
| 720–1119 px | 8 | 32 / 20 |
| 719 px-ig | 4 | 20 / 16 |

## Mozgás

Hover alatt a robot kicsit előregördül a padlóvonalon, a „Cum lucrăm” útvonala görgetéskor rajzolódik ki, a mobilmenü 0,2 mp alatt nyílik. Csökkentett mozgás beállításnál mindegyik kikapcsol, és semmi nem indul rejtve.

## Ellenőrzés (2026-12-22)

- 31 oldal 320, 390, 720, 834, 1024, 1120 és 1440 px-en: nincs vízszintes túllógás, halott link, alt nélküli kép vagy címke nélküli mező; a sima hátterű szövegek kontrasztja legalább 4,5:1 (nagy szövegnél 3:1).
- 37 működési próba: keresés ékezet nélkül, szűrők és URL, galéria, a három termékgomb előtöltése, négy megkereséstípus, űrlaphiba és siker, mobilmenü, cookie-panel.
- Nem készült próba valódi telefonon, képernyőolvasóval, illetve Safari és Firefox böngészőben.

## Módosítási napló

| Kör | Dátum | Kérés | Állapot |
|---|---|---|---|
| v1 | 2026-12-22 | Első változat | Véleményezésre vár |
| 1. kör | | | |
| 2. kör | | | |
