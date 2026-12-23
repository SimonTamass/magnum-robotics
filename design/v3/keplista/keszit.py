"""A v3 képlista egyetlen forrása. Futtatás: python keszit.py
Kimenet: index.html (másológombokkal), KEPLISTA.md és a vazlat-*.png kompozíciós minták."""
from html import escape
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
sketch = here.parent / 'kepek-ideiglenes'

STYLE = ("Style: photorealistic high-end advertising photograph of physical products in a real built set, like a campaign by a leading industrial-design studio. Matte painted plaster, "
         "physically correct light, soft bounce light in the colour of the set on the white robots, fine natural texture, crisp focus. ")
NEVER = ("Do not add: text, letters, numbers, logos, brand names, watermarks, user-interface words, holograms, neon, lens flares, smoke, sparks, people, hands, extra robots, yellow or gold accents.")
SAME = "Use the attached robot sheet (robotok.png) as the exact reference. Keep every robot identical to it: same shapes, proportions, materials, screens and vermilion accents. "
EYES = "The black screens show only two white vertical pill-shaped eyes and a short vermilion line. "

R = {
    'livrare': "DELIVERY ROBOT: tall slim white cabinet on a round-cornered base, open black interior with shelves, thin vermilion light lines, a separate black rounded screen head on top; on the shelves two white cups, a white box with a vermilion ribbon, folded white towels.",
    'transport': "TRANSPORT PLATFORM: low white mobile platform with a black loading surface and a vermilion light line, carrying three stacked crates: vermilion, black, vermilion, all with black lids.",
    'curatenie': "CLEANING ROBOT: compact white bell-shaped floor scrubber with a small black screen, a black tubular handle and two round vermilion brushes at floor level.",
    'asistenta': "GUIDE ROBOT: portrait black touch screen in a white frame on a slim tapered black column with a vermilion light line, round white base; on the screen four blank rounded tiles, one vermilion and three grey.",
    'inspectie': "INSPECTION ROBOT: small white four-wheeled platform with chunky black wheels, a black mast and a white camera head with one large lens in a vermilion ring.",
    'componente': "DISTANCE SENSOR: small black rounded-cube module with two round glass lenses, one with a vermilion ring, a white side panel, on a brushed-metal L-shaped bracket.",
}
C = {'rosu': ('vermilion red', '#DC3417', 'dark oxblood #8A1208'), 'laguna': ('deep lagoon teal', '#0B6B73', 'very dark teal #043A41'),
     'pruna': ('rich plum', '#74214F', 'very dark plum #3B0A28'), 'noapte': ('night blue', '#1B3558', 'almost black navy #0A182C'),
     'piersica': ('warm peach', '#FFBFA8', 'deeper coral #EE8F72')}
def sett(c, doors='one tall doorway'):
    n, h, d = C[c]
    return (f"Setting: a monochrome studio set. Wall, floor and everything built is painted in one single colour, {n} {h}; only light and shadow change its tone. In the wall there is {doors} with a perfectly semicircular top, "
            f"thick wall edges and a {d} interior. The floor is satin, with soft reflections. A soft diagonal patch of sunlight falls on the wall from the upper left. ")

ITEMS = [
    dict(group='1. Nyitókép. Ezzel kezdd, ez adja az egész oldal hangulatát', file='hero-desktop.png', ratio='3:2', attach='robotok.png + vazlat-hero-desktop.png', zone=(0, 8, 45, 78),
         use='A főoldal nyitóképe asztali gépen, teljes szélességben.',
         good=['a fal, a padló és a kapuk egyetlen vörös család', 'a bal 45% üres fal', 'a képernyők teljesen feketék, szem nélkül: a szemeket az oldal rajzolja rá, mert mozognak'],
         prompt=f"Create a landscape 3:2 hero photograph for the home page of a robotics company. {SAME}The second attached picture is my layout sketch: keep its composition and colours, but turn it into a real photographed set with real depth, light and materials.\n\n"
         + sett('rosu', 'a pair of identical tall doorways side by side') + "The two doorways together look like the letter m cut into the wall.\n\n"
         f"Exactly three robots in the right half: the delivery robot has just stepped out of the left doorway, the guide robot stands in front of the right doorway, the cleaning robot is at the far right, closest to the camera.\n{R['livrare']}\n{R['asistenta']}\n{R['curatenie']}\n\n"
         "IMPORTANT exception to the sheet: the black screens of the delivery robot and the cleaning robot, and the top part of the guide robot's screen, are switched off: plain glossy black, no eyes, no line.\n\n"
         "Composition: camera at 110 cm height, 50 mm lens, straight verticals. The left 45 percent of the picture is empty wall and floor, because a large white headline will be placed there. All robots fully visible, at least 4 percent free space on the right, 15 percent above the tallest robot.\n\n" + STYLE + NEVER),
    dict(file='hero-mobil.png', ratio='2:3', attach='robotok.png + a kész hero-desktop.png + vazlat-hero-mobil.png', zone=(0, 3, 100, 42),
         use='Ugyanez telefonra. A címsor a felső részre kerül.',
         good=['a felső 45% üres vörös fal', 'mindhárom robot egészben, alul', 'a képernyők itt is feketék, szem nélkül'],
         prompt=f"Create the portrait 2:3 mobile version of the attached hero photograph. {SAME}Same vermilion set, same light, same two doorways with semicircular tops, same three robots. Follow the attached sketch for the layout.\n\n"
         "Composition: the top 45 percent is empty vermilion wall for a headline. The two doorways and the three robots fill the lower half: delivery robot on the left, guide robot on the right, cleaning robot in front of it. All fully visible, at least 5 percent free space on both sides.\n\n"
         "The black screens are switched off: plain glossy black, no eyes, no line.\n\n" + STYLE + NEVER),
]
worlds = [('livrare', 'rosu', 'Exactly two robots: the delivery robot in front of the doorway and the transport platform to its right, closer to the camera.', ['livrare', 'transport'], 'Livrare și transport'),
          ('curatenie', 'laguna', 'Exactly one robot: the cleaning robot in front of the doorway. Behind it the satin floor shows one clean, slightly wet, shiny track.', ['curatenie'], 'Curățenie'),
          ('asistenta', 'pruna', 'Exactly one robot: the guide robot in front of the doorway, its screen turned slightly to the left, as if it greeted a visitor.', ['asistenta'], 'Asistență și orientare'),
          ('inspectie', 'noapte', 'Exactly one robot: the inspection robot in front of the doorway, its camera looking to the left.', ['inspectie'], 'Inspecție'),
          ('componente', 'piersica', 'Exactly one object: the distance sensor, shown large, standing on a low round plinth of the same colour in front of the doorway.', ['componente'], 'Componente')]
for i, (key, c, cast, rs, name) in enumerate(worlds):
    ITEMS.append(dict(group='2. Az öt színvilág. Minden iránynak saját színe van' if i == 0 else None, file=f'lume-{key}.png', ratio='3:2', attach=f'robotok.png + a kész hero-desktop.png + vazlat-lume-{key}.png', zone=(0, 15, 52, 70),
        use=f'{name}: a kategóriaoldal nyitóképe.', good=[f'minden egyszínű: {C[c][1]}', 'a bal fele üres', 'a robot egészben, a kép középső 70%-ában'],
        prompt=f"Create a landscape 3:2 campaign photograph in the same series as the attached red hero picture: same set architecture, same light, different colour. {SAME}Follow the attached sketch for layout and colour.\n\n" + sett(c) + f"\n\n{cast}\n" + '\n'.join(R[r] for r in rs) + '\n' + ('' if key in ('inspectie', 'componente') else EYES) +
        "\n\nComposition: the subject stands in the right 40 percent. The left half is empty wall and floor for a headline. Keep the whole subject inside the middle 70 percent of the image height, because top and bottom will be cropped.\n\n" + STYLE + NEVER))
ITEMS.append(dict(file='lume-toate.png', ratio='3:2', attach='robotok.png + a kész hero-desktop.png + vazlat-lume-toate.png', zone=(0, 15, 44, 70), use='A teljes katalógus nyitóképe, mind az öt robottal.',
    good=['mind az öt robot egészben látszik, alig takarják egymást', 'barackszínű díszlet három kapuval'],
    prompt=f"Create a landscape 3:2 group photograph in the same series as the attached red hero picture. {SAME}Follow the attached sketch for layout and colour.\n\n" + sett('piersica', 'a row of three identical tall doorways') +
    "\n\nExactly five robots stand together in the right 56 percent like a team: delivery robot, transport platform, guide robot, cleaning robot, inspection robot, in correct relative scale.\n" + '\n'.join(R[r] for r in ('livrare', 'transport', 'asistenta', 'curatenie', 'inspectie')) + '\n' + EYES +
    "\n\nComposition: the left 44 percent is empty wall and floor for a headline. Keep all robots inside the middle 70 percent of the image height.\n\n" + STYLE + NEVER))

ROOMS = {
    'hoteluri': ("the lobby of a contemporary boutique hotel. The back wall is matte plum plaster (#74214F) with two tall doorways with semicircular tops; plum velvet armchairs, a reception desk in plum lacquer with a pale stone top, warm oak floor, large windows with soft morning light, one big green plant",
                 "The delivery robot drives across the lobby in the foreground; the guide robot stands next to the reception desk further back.", ['livrare', 'asistenta'], 'Hoteluri'),
    'clinici': ("the entrance hall of a modern private clinic. Walls and doors in deep lagoon teal (#0B6B73) up to shoulder height, clean white above, a corridor opening with a semicircular top, pale terrazzo floor, light-wood reception desk, two simple waiting chairs in teal, calm daylight. No medical symbols, no signs",
                "The guide robot stands in the foreground facing the camera; the delivery robot with plain white boxes drives along the corridor further back.", ['asistenta', 'livrare'], 'Clinici'),
    'logistica': ("a very tidy modern warehouse aisle. Tall racking painted night blue (#1B3558), plain unprinted cardboard boxes and a few vermilion crates, polished pale concrete floor with vermilion lane lines, bright daylight from a loading door far in the background",
                  "The transport platform with its crates drives towards the camera in the foreground; the inspection robot stands further back.", ['transport', 'inspectie'], 'Logistică'),
}
for i, (key, (room, cast, rs, name)) in enumerate(ROOMS.items()):
    base = f"Place: {room}.\n\n{cast}\n" + '\n'.join(R[r] for r in rs) + '\n' + EYES + '\n\n'
    ITEMS.append(dict(group='3. Valódi helyszínek, ugyanezekkel a színekkel' if i == 0 else None, file=f'scena-{key}.png', ratio='3:2', attach='robotok.png', zone=(0, 0, 40, 100), use=f'{name}: az alkalmazási oldal nyitóképe, és a főoldal kinyíló panelje.',
        good=['a bal 40%-ban nincs robot', 'mindkét robot egészben látszik jobb oldalt', 'nincs felirat, tábla, ember'],
        prompt=f"Create a landscape 3:2 photorealistic interior photograph. {SAME}\n\n{base}Composition: camera at 120 cm height, straight verticals. The left 40 percent shows only calm architecture and floor, because a colour panel will cover it. Both robots fully visible inside the right 60 percent. The main robot stands near 65 percent of the image width.\n\n" + STYLE + NEVER))
    ITEMS.append(dict(file=f'card-{key}.png', ratio='2:3', attach=f'robotok.png + a kész scena-{key}.png', zone=(0, 0, 100, 26), use=f'{name}: kapu alakú kép telefonon és a termékgalériában.',
        good=['a fő robot középen, egészben', 'a felső sarkokban semmi fontos: ott a kép íves'],
        prompt=f"Same room, same light and same furniture as in the attached landscape picture, seen from a slightly different position. Portrait 2:3. {SAME}\n\n{base}Composition: the main robot stands exactly on the vertical centre axis, fully visible, its base at about 85 percent of the image height. The picture will be cropped to a doorway shape with a semicircular top, so keep the upper corners unimportant.\n\n" + STYLE + NEVER))
D = [('livrare', 'rosu', 'the black screen head and the top two shelves with the cups and the box.'), ('transport', 'rosu', 'one front corner of the platform with the vermilion light line and the lower edge of a vermilion crate.'),
     ('curatenie', 'laguna', 'the front at floor level: the two round vermilion brushes and the black bumper on a wet, shiny floor.'), ('asistenta', 'pruna', 'the touch screen seen at an angle, with the eyes and the four blank tiles, and the top of the black column.'),
     ('inspectie', 'noapte', 'the white camera head with its large glass lens and vermilion ring.'), ('componente', 'piersica', 'the two glass lenses, the vermilion ring and the edge of the metal bracket, as a macro shot.')]
for i, (key, c, what) in enumerate(D):
    ITEMS.append(dict(group='4. Termékgaléria, közeli képek (ráér a végén)' if i == 0 else None, file=f'detaliu-{key}.png', ratio='1:1', attach='robotok.png', zone=None, use='A termékoldal galériájának második képe.',
        good=['a leírt részlet éles és kitölti a képet', f'a háttér egyszínű: {C[c][1]}'],
        prompt=f"Create a square 1:1 close-up product photograph. {SAME}\n\n{R[key]}\n{EYES if key in ('livrare', 'asistenta') else ''}\nShow only this part, filling most of the picture: {what}\n\nBackground: a plain matte {C[c][0]} {C[c][1]} studio wall, softly lit, with nothing on it. Soft {C[c][0]} bounce light on the white surfaces, shallow depth of field, the subject perfectly sharp.\n\n" + STYLE + NEVER))
ITEMS.append(dict(file='video.png', ratio='3:2', attach='robotok.png + a kész hero-desktop.png', zone=(38, 34, 24, 32), use='A termékvideó borítóképe. Középen lejátszás gomb lesz.', good=['a robot a jobb harmadban van', 'érződik a mozgás'],
    prompt=f"Create a landscape 3:2 image that looks like a still frame from a product film. {SAME}\n\n" + sett('rosu') + f"\n\n{R['livrare']}\n{EYES}\nThe robot drives from left to right and has just reached the right third of the picture. The wall behind it is slightly blurred by the camera movement, the robot itself is sharp. Keep the centre calm, because a play button will be placed there.\n\n" + STYLE + NEVER))

for i, it in enumerate(ITEMS): it['n'] = i + 1
total = len(ITEMS)
for it in ITEMS:
    f = sketch / it['file']
    if it['file'].startswith(('hero', 'lume')) and f.exists():
        im = Image.open(f).convert('RGB'); im.thumbnail((1200, 1200)); im.save(here / ('vazlat-' + it['file']))
FMT = {'3:2': 'fekvő 3:2', '2:3': 'álló 2:3', '1:1': 'négyzet 1:1'}
STEPS = [('Robotlap csatolása', 'A robotok.png mindig menjen a prompt mellé. Ettől marad egyforma mind a hat robot.'),
         ('Először a nyitókép', 'Addig javíttasd, amíg tetszik. A többi színvilág ennek a fényét és díszletét követi.'),
         ('Utána sorban', 'Minden promptnál ott áll, mit kell még csatolni. A vázlat csak elrendezés és szín.'),
         ('Mentés', 'PNG, a legnagyobb méretben, a megadott fájlnévvel a design/v3/kepek-chatgpt mappába.')]
NOTES = ['A kivágott robotokat nem kell újra generálni: a korábbi képeidet átszíneztem, tökéletesek.', 'Ha a kért képarány nem jön ki, a hasonló is jó. A robot ne legyen levágva, és maradjon meg a szöveg helye.',
         'Ha valamelyik robot eltér: „Keep the robot exactly as in the attached sheet, change nothing else.”', 'A „Despre noi” oldalra valódi csapatfotó kell a MAGNUM-tól, generált kép ott félrevezető lenne.']
md = ['# MAGNUM ROBOTICS · képlista v3', '', f'{total} kép. Az első 14 kell az oldalakhoz, a többi a galériához.', '', '## Menete', ''] + [f'{i + 1}. **{a}.** {b}' for i, (a, b) in enumerate(STEPS)] + ['', '## Jó tudni', ''] + ['- ' + n for n in NOTES]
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
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>MAGNUM ROBOTICS · képlista v3</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap">
<style>
*{{box-sizing:border-box}} body{{margin:0;font:400 16px/1.6 "Mona Sans","Segoe UI",sans-serif;color:#1e0b18;background:#fff}} :focus-visible{{outline:3px solid #1e0b18;outline-offset:3px}}
.wrap{{width:min(1160px,100% - 40px);margin-inline:auto}} h1,h2,h3{{font-stretch:115%;line-height:1.1;letter-spacing:-.025em}}
header{{background:#dc3417;color:#fff;padding:64px 0 56px}} header :focus-visible{{outline-color:#fff}} h1{{margin:0;font-weight:700;font-size:clamp(34px,5.4vw,60px)}} header p{{max-width:60ch}}
ol{{list-style:none;padding:0;margin:36px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:24px;font-size:15px}} ol b{{display:block;font-size:17px}}
.sheet{{display:block;margin:40px 0 0;color:inherit;font-weight:600}} .sheet img{{display:block;width:100%;height:auto;aspect-ratio:3/1.35;object-fit:cover;object-position:50% 62%;border-radius:28px;margin-bottom:10px}}
.notes{{margin:32px 0 0;padding-left:20px}} .notes li{{margin:6px 0}} h2{{font-weight:700;font-size:30px;margin:72px 0 12px}}
article{{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:36px;padding:30px 0;border-top:1px solid #dccfd7}}
.meta{{display:grid;grid-template-columns:168px minmax(0,1fr);gap:22px;align-items:start}} h3{{margin:0 0 8px;font-weight:700;font-size:18px;overflow-wrap:anywhere}} .meta p{{margin:0 0 6px;font-size:15px}} .meta ul{{margin:8px 0 0;padding-left:18px;font-size:15px;line-height:1.5}}
.frame{{position:relative;background:#ffe1d6 center/cover;border-radius:12px;overflow:hidden}} .frame i{{position:absolute;border:2px dashed #fff;border-radius:8px;box-shadow:0 0 0 1px #1e0b1866}}
.prompt{{position:relative;min-width:0;align-self:start}} pre{{margin:0;height:250px;overflow:auto;white-space:pre-wrap;font:400 13.5px/1.55 Consolas,monospace;background:#1e0b18;color:#fbeef3;padding:22px 22px 80px;border-radius:22px}}
button{{position:absolute;right:16px;bottom:16px;min-height:46px;padding:0 22px;border:0;border-radius:23px;background:#fff;color:#1e0b18;font:600 15px "Mona Sans","Segoe UI",sans-serif;cursor:pointer}} button:hover,button.done{{background:#dc3417;color:#fff}}
footer{{padding:56px 0;color:#5e4756}} @media(max-width:900px){{article{{grid-template-columns:minmax(0,1fr);gap:18px}}}} @media(max-width:480px){{.meta{{grid-template-columns:1fr}} pre{{height:210px}}}}
</style></head><body>
<header><div class="wrap"><h1>Képlista a ChatGPT-hez</h1><p>{total} kép az új arculathoz, mindegyikhez kész angol prompt. A szaggatott keret a szövegnek vagy gombnak szabadon hagyandó hely.</p><ol>{''.join(f'<li><b>{escape(a)}</b>{escape(b)}</li>' for a, b in STEPS)}</ol></div></header>
<main class="wrap"><a class="sheet" href="robotok.png" download><img src="robotok.png" alt="A hat robot egymás mellett, cinóber részletekkel">robotok.png letöltése</a><ul class="notes">{''.join(f'<li>{escape(n)}</li>' for n in NOTES)}</ul>
{''.join(rows)}</main><footer class="wrap">A robotok kitalált koncepciók. Az oldalon „Randare de concept” jelölést kapnak, amíg a MAGNUM valódi termékfotói meg nem érkeznek.</footer>
<script>
document.addEventListener('click', async e => {{ const b = e.target.closest('[data-copy]'); if (!b) return; const pre = document.getElementById(b.dataset.copy);
  try {{ await navigator.clipboard.writeText(pre.textContent); }} catch {{ const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); }}
  b.textContent = 'Másolva'; b.classList.add('done'); setTimeout(() => {{ b.textContent = 'Prompt másolása'; b.classList.remove('done'); }}, 1800); }});
</script></body></html>'''
(here / 'index.html').write_text(html, encoding='utf8')
print(total, 'kép;', max(len(i['prompt']) for i in ITEMS), 'karakter a leghosszabb prompt')
