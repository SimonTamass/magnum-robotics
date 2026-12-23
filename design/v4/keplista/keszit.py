"""A v4 képlista egyetlen forrása. Futtatás: python keszit.py
Kimenet: index.html (másológombokkal) és KEPLISTA.md. A 21 korábbi fekete–sárga kép marad, itt csak a kiegészítés van."""
from html import escape
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
sketch = here / 'nincs'

SAME = ("Two pictures are attached. robotok.png is the exact reference for the robots: keep shapes, proportions, materials, screens and yellow accents identical. "
        "minta-hero.png is the finished hero of the same campaign: match its set, light, colour, lens and level of detail so that the new picture clearly belongs to the same series. ")
SET = ("Setting: a dark showroom. Matte graphite plaster walls (#1B1C1F to #121315), satin dark floor with soft warm reflections. The only colour is a warm signal yellow (#FDBE02) "
       "glowing evenly inside tall doorways with perfectly semicircular tops and thick wall edges. ")
STYLE = ("Style: photorealistic high-end advertising photograph of physical products in a real built set, like a campaign by a leading industrial-design studio. "
         "Physically correct light, fine natural texture, crisp focus, clean blacks without banding. ")
NEVER = ("Do not add: text, letters, numbers, logos, brand names, watermarks, user-interface words, holograms, neon tubes, lens flares, smoke, sparks, people, hands, extra robots, or any accent colour other than yellow.")
DELIVERY = "DELIVERY ROBOT: tall slim white cabinet on a round-cornered base, open black interior with shelves, thin yellow light lines, a separate black rounded screen head on top; on the shelves two white cups, a white box with a yellow ribbon, folded white towels."
GUIDE = "GUIDE ROBOT: portrait black touch screen in a white frame on a slim tapered black column with a yellow light line, round white base; on the screen four blank rounded tiles, one yellow and three grey, and two white pill-shaped eyes above them."
CLEAN = "CLEANING ROBOT: compact white bell-shaped floor scrubber with a small black screen, a black tubular handle and two round yellow brushes at floor level."

ITEMS = [
    dict(group='1. Ezzel kezdd: ez zárja a legtöbb oldalt', file='cap-robot.png', ratio='3:2', attach='robotok.png + minta-hero.png', zone=(0, 0, 48, 100),
         use='Záró sáv és az űrlapok melletti arc. A robot az egérmutatót követi a szemével.',
         good=['a fej nagy, majdnem szemből látszik', 'a képernyő teljesen fekete, szem és száj nélkül: a szemeket az oldal rajzolja rá', 'a bal fele üres, sötét fal'],
         prompt=f"Create a landscape 3:2 close-up photograph. {SAME}\n\n{SET}\n\n{DELIVERY}\n\nShow only the upper part of the delivery robot: the black rounded screen head and the top of the white cabinet with the first shelf and its two cups. It stands in the right half of the picture. The screen head is about one third of the picture width and is turned almost straight to the camera, as if the robot had just looked up at the viewer. Behind it, slightly out of focus, one glowing yellow doorway, so that a warm rim of light runs along the edges of the white body.\n\n"
         "IMPORTANT: the screen is switched off: plain glossy black with only a very soft reflection. No eyes, no mouth, no line. The front face of the screen must be fully visible and in perfect focus.\n\nComposition: camera at the height of the screen, 85 mm lens, straight verticals. The left 48 percent is empty dark wall for a headline. The robot's body is cut off by the lower edge of the picture; keep 12 percent free space above the head.\n\n" + STYLE + NEVER),
    dict(group='2. Aloldalak nyitóképei', file='lume-aplicatii.png', ratio='3:2', attach='robotok.png + minta-hero.png', zone=(0, 15, 40, 70),
         use='Az „Aplicații” oldal nyitóképe: a három terület három kapun át látszik.',
         good=['három egyforma kapu, mindegyik mögött más valódi hely', 'a robot épp átlép az egyik kapun', 'a bal 40% üres'],
         prompt=f"Create a landscape 3:2 photograph. {SAME}\n\nSetting: the same dark graphite showroom wall and satin floor, but this time the three tall doorways with semicircular tops are open, with a thin glowing yellow inner edge, and through each doorway the viewer looks into a different real place with natural depth and daylight: left doorway, the lobby of a contemporary hotel with warm oak floor and a reception desk; middle doorway, the bright hall of a modern private clinic with pale walls and light wood; right doorway, a tidy warehouse aisle with high racks and plain cardboard boxes.\n\n{DELIVERY}\nExactly one robot: the delivery robot is just driving out of the middle doorway towards the camera, daylight behind it, its screen shows two white vertical pill-shaped eyes.\n\n"
         "Composition: the three doorways stand in the right 60 percent, all fully visible. The left 40 percent is empty graphite wall and floor for a headline. Keep everything important inside the middle 74 percent of the image height.\n\n" + STYLE + NEVER + " No medical symbols, no signs in the rooms."),
    dict(file='lume-servicii.png', ratio='3:2', attach='robotok.png + minta-hero.png', zone=(0, 15, 45, 70),
         use='A „Soluții & servicii” oldal nyitóképe: beüzemelés, karbantartás.',
         good=['a robot szervizállványon áll', 'rendezett szerszámok, nincs ember', 'a bal 45% üres'],
         prompt=f"Create a landscape 3:2 photograph. {SAME}\n\n{SET}\n\n{CLEAN}\nExactly one robot: the cleaning robot stands on a low round graphite service platform in front of one glowing yellow doorway. One white side panel has been taken off and leans neatly against the platform; behind it clean, orderly black components and yellow cables are visible. Next to it a black trolley with a few hand tools lying in precise rows in a yellow tray, and one spare yellow brush.\n\n"
         "The mood is a precise, calm workshop, not a repair mess. Composition: the subject stands in the right half, the left 45 percent is empty wall and floor for a headline. Keep the subject inside the middle 72 percent of the image height.\n\n" + STYLE + NEVER),
    dict(file='atelier.png', ratio='2:3', attach='robotok.png + minta-hero.png', zone=None,
         use='„Despre noi”: hangulatkép, amíg a valódi csapatfotó megérkezik.',
         good=['műhely, ahol épp összeállítanak egy robotot', 'nincs ember és nincs felirat'],
         prompt=f"Create a portrait 2:3 photograph. {SAME}\n\nSetting: a small assembly studio of a robotics company in the same dark graphite and yellow world: a long black workbench under one large round lamp, graphite wall with one glowing yellow doorway with a semicircular top in the background.\n\n{GUIDE}\nOn the bench lie, in a precise layout like an exploded view, the parts of a guide robot: the white round base, the black tapered column, the white screen frame and the dark screen. Next to them a finished guide robot stands on the floor with its two eyes on, as if it watched the work.\n\n"
         "Composition: portrait, camera at bench height, the finished robot on the right, the bench coming in from the left. Keep the upper 15 percent calm.\n\n" + STYLE + NEVER),
    dict(group='3. A bemutatáshoz, promózáshoz', file='afis.png', ratio='2:3', attach='robotok.png + minta-hero.png', zone=(0, 0, 100, 27),
         use='Plakát, story és közösségi poszt alapja. A felirat felülre kerül.',
         good=['egyetlen robot, szemből, pontosan középen', 'egy hatalmas sárga kapu', 'a felső 27% üres'],
         prompt=f"Create a portrait 2:3 poster photograph. {SAME}\n\n{SET}\n\n{DELIVERY}\nExactly one robot, the delivery robot, photographed straight from the front, perfectly centred, small in front of one single monumental glowing yellow doorway with a semicircular top. The doorway takes up about 60 percent of the picture width. The light from the doorway falls towards the camera across the floor and draws the long shadow of the robot. The screen shows two white vertical pill-shaped eyes.\n\n"
         "Composition: strict symmetry, very graphic, recognisable as a small thumbnail. The upper 27 percent is empty dark wall for a headline.\n\n" + STYLE + NEVER),
    dict(file='banner.png', ratio='3:2', attach='robotok.png + minta-hero.png', zone=(0, 0, 100, 30),
         use='Szélesvásznú csapatkép: LinkedIn-borító, prezentáció, a link megosztási képe.',
         good=['mind a hat eszköz egy sorban, takarás nélkül', 'a felső és az alsó 15% levágható'],
         prompt=f"Create a landscape 3:2 line-up photograph. {SAME}\n\n{SET}\n\nAll six products from robotok.png stand in one straight line across the whole width, evenly spaced, none covering another, in correct relative scale, each one in front of its own glowing yellow doorway: delivery robot, transport platform with crates, cleaning robot, guide robot, inspection robot, and the distance sensor on a graphite plinth.\n\n"
         "Composition: camera straight on, 50 mm lens, strictly horizontal floor line, 5 percent free space at both ends. The top 15 percent and the bottom 15 percent will be cropped for wide banners.\n\n" + STYLE + NEVER),
]

for i, it in enumerate(ITEMS): it['n'] = i + 1
total = len(ITEMS)
for it in ITEMS:
    f = sketch / it['file']
    if it['file'].startswith(('hero', 'lume')) and f.exists():
        im = Image.open(f).convert('RGB'); im.thumbnail((1200, 1200)); im.save(here / ('vazlat-' + it['file']))
FMT = {'3:2': 'fekvő 3:2', '2:3': 'álló 2:3', '1:1': 'négyzet 1:1'}
STEPS = [('Két kép csatolása', 'A robotok.png és a minta-hero.png minden prompt mellé menjen.'),
         ('Először a cap-robot', 'Ez a legfontosabb. Addig javíttasd, amíg a képernyő teljesen üres.'),
         ('Mentés', 'PNG, a legnagyobb méretben, a megadott fájlnévvel a design/v4/kepek-chatgpt mappába.')]
NOTES = ['A korábbi 21 fekete–sárga kép marad, azokat nem kell újra elkészíteni.', 'Ha valamelyik robot eltér: „Keep the robot exactly as in the attached sheet, change nothing else.”',
         'Ha a kért képarány nem jön ki, a hasonló is jó. A robot ne legyen levágva, és maradjon meg a szöveg helye.', 'A „Despre noi” oldalra végül valódi csapatfotó kell a MAGNUM-tól.']
md = ['# MAGNUM ROBOTICS · képlista v4', '', f'{total} kiegészítő kép. Az első négy az oldalakhoz, az utolsó kettő a promózáshoz kell.', '', '## Menete', ''] + [f'{i + 1}. **{a}.** {b}' for i, (a, b) in enumerate(STEPS)] + ['', '## Jó tudni', ''] + ['- ' + n for n in NOTES]
for it in ITEMS:
    if it.get('group'): md += ['', '## ' + it['group']]
    md += ['', f"### {it['n']}. {it['file']} · {FMT[it['ratio']]}", '', it['use'] + ' Csatold: ' + it['attach'] + '.', '', 'Akkor jó, ha: ' + '; '.join(it['good']) + '.', '', '```text', it['prompt'], '```']
(here / 'KEPLISTA.md').write_text('\n'.join(md) + '\n', encoding='utf8')

def frame(it):
    w, h = {'3:2': (168, 112), '2:3': (88, 132), '1:1': (112, 112)}[it['ratio']]
    z = it['zone']; f = here / ('vazlat-' + it['file'])
    bg = f"background-image:url('{f.name}')" if f.exists() else ''
    inner = f'<i style="left:{z[0]}%;top:{z[1]}%;width:{z[2]}%;height:{z[3]}%"></i>' if z else ''
    return f'<div class="frame" style="width:{w}px;height:{h}px;{bg}" role="img" aria-label="{FMT[it["ratio"]]}{", kerettel a szabadon hagyandó rész" if z else ""}">{inner}</div>'
rows = []
for it in ITEMS:
    if it.get('group'): rows.append(f'<h2>{escape(it["group"])}</h2>')
    rows.append(f'''<article><div class="meta">{frame(it)}<div><h3>{it['n']}. {escape(it['file'])}</h3><p>{escape(it['use'])} {FMT[it['ratio']].capitalize()}.</p><p><b>Csatold:</b> {escape(it['attach'])}</p><ul>{''.join(f'<li>{escape(g)}</li>' for g in it['good'])}</ul></div></div>
<div class="prompt"><pre id="p{it['n']}" tabindex="0">{escape(it['prompt'])}</pre><button type="button" data-copy="p{it['n']}">Prompt másolása</button></div></article>''')
html = f'''<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>MAGNUM ROBOTICS · képlista v4</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap">
<style>
*{{box-sizing:border-box}} body{{margin:0;font:400 16px/1.6 "Mona Sans","Segoe UI",sans-serif;color:#161719;background:#fff}} :focus-visible{{outline:3px solid #161719;outline-offset:3px}}
.wrap{{width:min(1160px,100% - 40px);margin-inline:auto}} h1,h2,h3{{font-stretch:115%;line-height:1.1;letter-spacing:-.025em}}
header{{background:#121315;color:#fff;padding:64px 0 56px}} header :focus-visible{{outline-color:#fff}} h1{{margin:0;font-weight:700;font-size:clamp(34px,5.4vw,60px)}} header p{{max-width:60ch}}
ol{{list-style:none;padding:0;margin:36px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:24px;font-size:15px}} ol b{{display:block;font-size:17px}}
.sheet{{display:block;margin:40px 0 0;color:inherit;font-weight:600}} .sheet img{{display:block;width:100%;height:auto;aspect-ratio:3/1.35;object-fit:cover;object-position:50% 62%;border-radius:28px;margin-bottom:10px}}
.sheets{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:24px}} .notes{{margin:32px 0 0;padding-left:20px}} .notes li{{margin:6px 0}} h2{{font-weight:700;font-size:30px;margin:72px 0 12px}}
article{{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:36px;padding:30px 0;border-top:1px solid #dedfdf}}
.meta{{display:grid;grid-template-columns:168px minmax(0,1fr);gap:22px;align-items:start}} h3{{margin:0 0 8px;font-weight:700;font-size:18px;overflow-wrap:anywhere}} .meta p{{margin:0 0 6px;font-size:15px}} .meta ul{{margin:8px 0 0;padding-left:18px;font-size:15px;line-height:1.5}}
.frame{{position:relative;background:#e5e5e3 center/cover;border-radius:12px;overflow:hidden}} .frame i{{position:absolute;border:2px dashed #fff;border-radius:8px;box-shadow:0 0 0 1px #16171966}}
.prompt{{position:relative;min-width:0;align-self:start}} pre{{margin:0;height:250px;overflow:auto;white-space:pre-wrap;font:400 13.5px/1.55 Consolas,monospace;background:#161719;color:#f4f4f2;padding:22px 22px 80px;border-radius:22px}}
button{{position:absolute;right:16px;bottom:16px;min-height:46px;padding:0 22px;border:0;border-radius:23px;background:#fdbe02;color:#161719;font:600 15px "Mona Sans","Segoe UI",sans-serif;cursor:pointer}} button:hover,button.done{{background:#fff;color:#161719}}
footer{{padding:56px 0;color:#56595e}} @media(max-width:900px){{article{{grid-template-columns:minmax(0,1fr);gap:18px}}}} @media(max-width:480px){{.meta{{grid-template-columns:1fr}} pre{{height:210px}}}}
</style></head><body>
<header><div class="wrap"><h1>Hat új kép a ChatGPT-hez</h1><p>Kiegészítés a fekete–sárga arculathoz, mindegyikhez kész angol prompt. A szaggatott keret a szövegnek vagy gombnak szabadon hagyandó hely.</p><ol>{''.join(f'<li><b>{escape(a)}</b>{escape(b)}</li>' for a, b in STEPS)}</ol></div></header>
<main class="wrap"><div class="sheets"><a class="sheet" href="robotok.png" download><img src="robotok.png" alt="A hat robot egymás mellett, sárga részletekkel">robotok.png letöltése</a><a class="sheet" href="minta-hero.png" download><img src="minta-hero.png" alt="A kampány kész nyitóképe">minta-hero.png letöltése</a></div><ul class="notes">{''.join(f'<li>{escape(n)}</li>' for n in NOTES)}</ul>
{''.join(rows)}</main><footer class="wrap">A robotok kitalált koncepciók. Az oldalon „Randare de concept” jelölést kapnak, amíg a MAGNUM valódi termékfotói meg nem érkeznek.</footer>
<script>
document.addEventListener('click', async e => {{ const b = e.target.closest('[data-copy]'); if (!b) return; const pre = document.getElementById(b.dataset.copy);
  try {{ await navigator.clipboard.writeText(pre.textContent); }} catch {{ const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); }}
  b.textContent = 'Másolva'; b.classList.add('done'); setTimeout(() => {{ b.textContent = 'Prompt másolása'; b.classList.remove('done'); }}, 1800); }});
</script></body></html>'''
(here / 'index.html').write_text(html, encoding='utf8')
print(total, 'kép;', max(len(i['prompt']) for i in ITEMS), 'karakter a leghosszabb prompt')
