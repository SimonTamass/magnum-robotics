"""A képlista egyetlen forrása. Futtatás: python keszit.py
Kimenet: index.html (másológombokkal) és KEPLISTA.md (egyben csatolható a ChatGPT-hez)."""
from html import escape
from pathlib import Path

here = Path(__file__).resolve().parent

STYLE = (
    "Style: photorealistic high-end product visualisation, like a premium industrial-design campaign photo. Real materials, "
    "physically correct light and reflections, crisp focus, natural contrast. "
    "Colour palette is strict: near-black #0B0B0B, pure amber yellow #FDBE02 (a clean yellow, never orange, never gold), white #FFFFFF, neutral greys. "
)
NEVER = (
    "Do not add: text, letters, numbers, logos, brand names, watermarks, user-interface words, holograms, HUD graphics, blue or purple neon, lens flares, "
    "smoke, sparks, people, hands or extra robots."
)
SAME = "Use the attached robot sheet as the exact reference. Keep every robot identical to it: same shapes, proportions, materials, screens and colours. "

FAMILY = "One design family: glossy white rounded shells, matte black structural parts, thin glowing amber-yellow light lines. "
R = {
    'livrare': "DELIVERY ROBOT: a tall slim cabinet on wheels, about 120 cm high. White rounded outer frame, open matte-black interior with four black shelves, each shelf edge lit by a thin amber line, one vertical amber light line on each front edge. On top a separate black rounded-rectangle screen head, slightly tilted, showing only two white vertical rounded eyes and one short amber line below them. White rounded base with a black ring and an amber light bar. On the shelves: two white coffee cups on saucers, a white box with an amber ribbon, folded white towels.",
    'transport': "TRANSPORT PLATFORM: a low flat rectangular mobile platform, about 30 cm high and 90 cm long. White rounded shell, flat matte-black loading surface, a black ring and an amber light line all the way round, no screen, no handle. It carries three stacked storage crates: two amber-yellow crates with black lids and one black crate.",
    'curatenie': "CLEANING ROBOT: a compact floor scrubber, about 90 cm high, body shaped like a soft white bell with rounded edges, glossy white shell. A small black screen on the upper front with two white vertical rounded eyes and one short amber line. A black tubular handle at the back. At floor level a black bumper, an amber light bar and two round amber brushes at the front corners.",
    'asistenta': "GUIDE ROBOT: a portrait touch screen on a slim column, about 140 cm high. The screen is a black rounded rectangle with a thin white frame, showing two white vertical rounded eyes at the top and a two-by-two grid of blank rounded tiles below, one amber and three dark grey, with no words on them. Slim tapered matte-black column with one vertical amber light line. Round white base with a black ring and an amber glow underneath.",
    'inspectie': "INSPECTION ROBOT: a small four-wheeled platform, about 100 cm high in total. White rounded chassis with an amber light line, four chunky matte-black wheels, a slim vertical matte-black mast, and on top a white rounded camera head with one large black glass lens surrounded by a thin amber ring.",
    'componente': "DISTANCE SENSOR: a small optical sensor module, about 8 cm wide. Matte-black rounded-cube housing with two round dark glass lenses side by side on the front, a thin amber ring around one lens, a small amber status light, a white side panel, fixed on a simple brushed-metal L-shaped bracket.",
}
WAVE = "a sculptural wall made of vertical amber-yellow slats whose heights form one smooth rising and falling wave"
CABLE = "a glowing amber-yellow heating cable embedded in the floor, laid in long parallel serpentine loops like underfloor heating"

def cut(key, extra=''):
    return (
        f"Create a square 1:1 product cut-out image of ONE single object. {SAME}\n\n{R[key]}\n\n"
        "Camera: eye level, 70 mm lens, object turned about 25 degrees so that its front and its right side are both visible. "
        f"The whole object is visible, centred, upright, and fills about 85 percent of the image height{extra}, with empty margin on every side. "
        "Soft neutral white studio light from the upper left, clean highlights, no colour cast.\n\n"
        "Background: fully transparent PNG. No floor, no cast shadow, no reflection, no backdrop, no glow around the object.\n\n" + STYLE + NEVER)

ROOMS = {
    'hoteluri': ("a modern boutique hotel lobby: warm oak plank floor, a dark graphite back wall with " + WAVE + ", a black reception desk with a white top in front of it, small round pendant lamps, light armchairs, one amber armchair, green plants, large windows with soft morning light",
                 "The delivery robot drives across the lobby in the foreground. The guide robot stands next to the reception desk, further back."),
    'clinici': ("the bright entrance hall of a modern private clinic: pale polished floor, white walls with a light-wood lower panel, white doors with narrow windows, a light-wood reception desk with an amber accent, a few simple waiting chairs, plants, large windows, calm daylight. No medical symbols, no signs",
                "The guide robot stands in the foreground facing the camera. The delivery robot, its shelves holding only plain white boxes and folded white towels, drives along the corridor further back."),
    'logistica': ("a tidy modern warehouse aisle: tall black racking with amber-yellow beams, plain cardboard boxes without any print, dark polished concrete floor with amber-yellow lane lines, a bright loading door far in the background, clean white ceiling light strips",
                  "The transport platform with its crates drives towards the camera in the foreground. The inspection robot stands further back in the aisle."),
}
def scene(key, portrait):
    room, cast = ROOMS[key]
    if portrait:
        comp = ("Composition: portrait 2:3. The main robot stands in the middle of the picture, its full body visible, its base at about 60 percent of the image height from the top. "
                "The bottom 30 percent of the picture shows only calm, empty floor, because a text panel will cover it.")
    else:
        comp = ("Composition: landscape 3:2, camera at about 120 cm height, wide but undistorted. The left 45 percent of the picture shows only calm architecture and floor, with no robot in it, because a text panel will cover it. "
                "Both robots stand completely inside the right half, fully visible, not cropped. Keep 10 percent free space above the taller robot.")
    return (f"Create a photorealistic interior photograph. {SAME}\n\nPlace: {room}. A thin glowing amber line in the floor marks the route of the robots.\n\n{cast}\n\n"
            f"{R['asistenta'] if key != 'logistica' else R['transport']}\n{R['livrare'] if key != 'logistica' else R['inspectie']}\n\n{comp}\n\n" + STYLE + NEVER)

def detail(key, what):
    return (f"Create a square 1:1 close-up product photograph. {SAME}\n\n{R[key]}\n\nShow only this part, filling most of the picture: {what}\n\n"
            f"Setting: a dark studio with a near-black background; far behind, strongly blurred, {WAVE}. Shallow depth of field, the subject itself perfectly sharp. "
            "White surfaces stay neutral white, with a soft amber reflection from below.\n\n" + STYLE + NEVER)

ITEMS = [
    dict(group='1. A robotcsalád. Ezzel kezdd, minden más erre épül', file='00-robotok.png', ratio='3:2', fmt='fekvő 3:2', zone=None,
         use='Nem kerül ki az oldalra. Ezt a képet kell minden további prompthoz csatolni, ettől lesznek egyformák a robotok.',
         good=['mind a hat eszköz teljes egészében látszik, sorban, egymást nem takarják', 'a sárga tiszta sárga, nem narancs', 'sehol nincs felirat vagy logó'],
         prompt="Create a landscape 3:2 character sheet of a fictional family of service robots. The attached pictures show the intended style; follow their shapes and materials closely.\n\n" + FAMILY +
         "Show exactly six objects side by side in one row, on one common ground line, in correct relative scale, fully visible and not overlapping, all turned about 25 degrees the same way, in this order from left to right:\n\n1. " +
         "\n2. ".join([R['livrare']]) + "\n2. " + R['transport'] + "\n3. " + R['curatenie'] + "\n4. " + R['asistenta'] + "\n5. " + R['inspectie'] + "\n6. " + R['componente'] + " Show the sensor enlarged on a small white plinth.\n\n"
         "Background: seamless plain light grey studio, soft even light, only small contact shadows.\n\n" + STYLE + NEVER),

    dict(group='2. Főoldal', file='hero-desktop.png', ratio='3:2', fmt='fekvő 3:2', zone=(0, 12, 45, 72),
         use='A nyitókép asztali gépen. Teljes szélességű, ez adja az első benyomást.',
         good=['a kép bal 45%-a szinte teljesen fekete és üres', 'mindhárom robot egészben látszik a jobb oldalon', 'a sárga kábel párhuzamos hurkokban fut a padlóban, a fal íve hullám'],
         prompt=f"Create a cinematic landscape 3:2 hero image for the home page of a robotics company. {SAME}The other attached picture shows the mood and the composition I want; make it more realistic, richer and more detailed.\n\n"
         f"Setting: a large dark studio with a near-black background and a polished black floor with soft reflections. On the right, {WAVE}; the wave starts low near the middle of the picture and rises to the top right. In the floor, {CABLE}; the loops run from the foreground into the depth and are the main light source near the ground.\n\n"
         f"Exactly three robots stand among the loops in the right half: the delivery robot in front, the guide robot behind it a little to the right, the cleaning robot at the far right in front.\n{R['livrare']}\n{R['asistenta']}\n{R['curatenie']}\n\n"
         "Composition: camera at about 110 cm height, 45 mm lens. The left 45 percent of the picture is almost pure black (#0B0B0B) and empty, because a large headline will be placed there; only one single cable may enter it at the bottom edge. All robots are fully visible, with at least 6 percent free space to the right edge and 12 percent above the tallest robot. The top 10 percent of the picture stays dark.\n\n" + STYLE + NEVER),
    dict(file='hero-mobil.png', ratio='2:3', fmt='álló 2:3', zone=(0, 4, 100, 42),
         use='Ugyanez a jelenet telefonra. A címsor a felső, fekete részre kerül.',
         good=['a felső 45% fekete és üres', 'a három robot egymás mellett, egészben elfér', 'ugyanaz a hangulat, mint a hero-desktop képen'],
         prompt=f"Create the portrait 2:3 mobile version of the attached hero image. {SAME}Same dark studio, same amber slat wave, same glowing cable loops in the polished black floor, same light.\n\n"
         "Exactly three robots: the delivery robot on the left, the guide robot in the middle slightly further back, the cleaning robot on the right.\n\n"
         "Composition: the top 45 percent of the picture is almost pure black (#0B0B0B) and empty, because the headline will be placed there; the crest of the slat wave stays below that line. The robots stand in the lower half, all three fully visible, with at least 5 percent free space on the left and right. Glowing cable loops fill the floor in the foreground.\n\n" + STYLE + NEVER),
    dict(file='cta-kabel.png', ratio='3:2', fmt='fekvő 3:2', zone=(0, 20, 50, 60),
         use='A lap alján az ajánlatkérő sáv háttere, minden oldalon.',
         good=['a bal fele sötét és nyugodt', 'a robot a jobb szélen egészben látszik', 'felülnézetből jól olvasható a kábel rajza'],
         prompt=f"Create a landscape 3:2 background image. {SAME}\n\nA high three-quarter view from above onto a polished near-black floor. In the floor, {CABLE}, running diagonally through the picture with evenly spaced, perfectly smooth curves.\n\n"
         f"One single robot, the delivery robot, stands on the cable in the right quarter of the picture, seen from above at an angle, fully visible.\n{R['livrare']}\n\n"
         "Composition: the light of the cable fades out towards the left, so the left half of the picture is almost black (#0B0B0B) and calm enough for white text. The main subject sits inside the middle 60 percent of the height, because the top and bottom will be cropped.\n\n" + STYLE + NEVER),
]
names = {'livrare': 'Livrare', 'transport': 'Transport', 'curatenie': 'Curățenie', 'asistenta': 'Asistență', 'inspectie': 'Inspecție', 'componente': 'Componente'}
for i, key in enumerate(R):
    ITEMS.append(dict(group='3. Robotok kivágva, átlátszó háttérrel' if i == 0 else None, file=f'robot-{key}.png', ratio='1:1', fmt='négyzet 1:1', zone=None,
        use=f'{names[key]}: termékkártya, kategóriapanel, kategóriaoldal nyitóképe, termékoldal. Sárga, fekete és szürke háttéren is megjelenik.',
        good=['a háttér átlátszó, nincs alatta padló vagy árnyék', 'a teljes robot látszik, semmi nincs levágva', 'pontosan olyan, mint a 00-robotok képen'],
        prompt=cut(key, ', or about 85 percent of the image width if it is wider than tall' if key in ('transport', 'componente') else '')))
hu = {'hoteluri': 'Hoteluri', 'clinici': 'Clinici', 'logistica': 'Logistică'}
for i, key in enumerate(ROOMS):
    ITEMS.append(dict(group='4. Alkalmazási területek' if i == 0 else None, file=f'scena-{key}.png', ratio='3:2', fmt='fekvő 3:2', zone=(0, 0, 45, 100),
        use=f'{hu[key]}: az alkalmazási oldal teljes szélességű nyitóképe. A bal oldalát ferde fekete szövegpanel takarja.',
        good=['a bal 45%-ban nincs robot', 'mindkét robot egészben látszik jobb oldalt', 'nincs felirat, tábla, ember'], prompt=scene(key, False)))
    ITEMS.append(dict(file=f'card-{key}.png', ratio='2:3', fmt='álló 2:3', zone=(0, 70, 100, 30),
        use=f'{hu[key]}: kártya a főoldalon, az alkalmazások listájában és a termékoldal galériájában.',
        good=['az alsó 30% üres padló', 'a fő robot középen, egészben', 'ugyanaz a helyiség, mint a fekvő képen'],
        prompt='Same room, same light and same furniture as in the attached landscape picture, seen from a slightly different position.\n\n' + scene(key, True)))
details = [
    ('livrare', 'the black screen head and the top two shelves with the coffee cups and the box, seen slightly from the left.'),
    ('transport', 'one front corner of the platform with the amber light line, the black loading surface and the lower edge of an amber crate.'),
    ('curatenie', 'the front at floor level: the two round amber brushes, the black bumper and the amber light bar on a clean wet-looking black floor.'),
    ('asistenta', 'the touch screen seen from the side at an angle, with the eyes and the four blank tiles, and the top of the black column.'),
    ('inspectie', 'the white camera head with its large glass lens and amber ring, and the top of the black mast.'),
    ('componente', 'the two glass lenses, the amber ring and the edge of the metal bracket, as a macro shot.'),
]
for i, (key, what) in enumerate(details):
    ITEMS.append(dict(group='5. Termékgaléria, közeli képek (ráér a végén)' if i == 0 else None, file=f'detaliu-{key}.png', ratio='1:1', fmt='négyzet 1:1', zone=None,
        use=f'{names[key]}: a termékoldal galériájának második képe.', good=['a leírt részlet éles és kitölti a képet', 'sötét háttér, elmosott sárga hullám'], prompt=detail(key, what)))
ITEMS.append(dict(file='video.png', ratio='3:2', fmt='fekvő 3:2', zone=(38, 34, 24, 32),
    use='A termékoldal videóhelyének borítóképe. Középen lejátszás gomb lesz rajta.', good=['a robot a bal vagy a jobb harmadban van, nem középen', 'érződik a mozgás'],
    prompt=f"Create a landscape 3:2 image that looks like a still frame from a product film. {SAME}\n\n{R['livrare']}\n\nThe robot drives from left to right along {CABLE} on a polished black floor and has just reached the right third of the picture. Behind it {WAVE}, softly blurred by the camera movement; the robot itself is sharp. "
    "Keep the centre of the picture calm, because a play button will be placed there.\n\n" + STYLE + NEVER))

for i, item in enumerate(ITEMS):
    item['n'] = i
total = len(ITEMS)

STEPS = [
    ('Új beszélgetés', 'Csatold a három referenciaképet (referinta-1-stilus, referinta-2-hotel, referinta-3-depozit), és futtasd a 00-robotok promptot.'),
    ('Fogadd el a robotcsaládot', 'Addig javíttasd, amíg a hat robot tetszik. Ez a kép dönt el mindent, itt érdemes időt hagyni rá.'),
    ('Mehet a többi, sorban', 'Minden prompthoz csatold a 00-robotok képet. A hero-desktophoz a referinta-1-stilus képet is, a hero-mobilhoz a kész hero-desktopot, a card-… képekhez a kész scena-… képet.'),
    ('Mentés', 'A legnagyobb elérhető méretben, PNG-ben, a megadott fájlnévvel, a design/v2/kepek-chatgpt mappába.'),
]
NOTES = [
    'Ha a kivágott robotnál nem ad átlátszó hátteret, kérj egyszínű középszürkét (#808080), azt levágom.',
    'Ha a kért képarány nem jön ki, a hasonló is jó. A robot ne legyen levágva, és maradjon meg a szöveg helye.',
    'Ha valamelyik robot eltér: „Keep the robot exactly as in the attached sheet, change nothing else.”',
    'Logót ne generáltass. Ahhoz a MAGNUM eredeti vektoros fájlja kell.',
    'A „Despre noi” oldalra valódi csapatfotó kell a MAGNUM-tól, generált kép ott félrevezető lenne.',
]

# ---------- markdown ----------
md = ['# MAGNUM ROBOTICS · képlista', '', f'{total} kép. Az első tizenhat kell az oldalakhoz, az utolsó hét a galériához.', '', '## Menete', '']
md += [f'{i + 1}. **{a}.** {b}' for i, (a, b) in enumerate(STEPS)] + ['', '## Jó tudni', ''] + ['- ' + n for n in NOTES]
for it in ITEMS:
    if it.get('group'):
        md += ['', '## ' + it['group']]
    md += ['', f"### {it['file']} · {it['fmt']}", '', it['use'], '', 'Akkor jó, ha: ' + '; '.join(it['good']) + '.', '', '```text', it['prompt'], '```']
(here / 'KEPLISTA.md').write_text('\n'.join(md) + '\n', encoding='utf8')

# ---------- html ----------
def frame(it):
    w, h = {'3:2': (150, 100), '2:3': (80, 120), '1:1': (104, 104)}[it['ratio']]
    z = it['zone']
    inner = f'<i style="left:{z[0]}%;top:{z[1]}%;width:{z[2]}%;height:{z[3]}%"></i>' if z else ''
    return f'<div class="frame" style="width:{w}px;height:{h}px" role="img" aria-label="Képarány {it["fmt"]}{", csíkozva a szabadon hagyandó rész" if z else ""}">{inner}<b>{it["ratio"]}</b></div>'

rows = []
for it in ITEMS:
    if it.get('group'):
        rows.append(f'<h2>{escape(it["group"])}</h2>')
    rows.append(f'''<article id="k{it['n']}">
  <div class="meta">{frame(it)}<div><h3>{escape(it['file'])}</h3><p>{escape(it['use'])}</p><ul>{''.join(f'<li>{escape(g)}</li>' for g in it['good'])}</ul></div></div>
  <div class="prompt"><pre id="p{it['n']}" tabindex="0">{escape(it['prompt'])}</pre><button type="button" data-copy="p{it['n']}">Prompt másolása</button></div>
</article>''')

html = f'''<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>MAGNUM ROBOTICS · képlista</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap">
<style>
*{{box-sizing:border-box}} body{{margin:0;font:400 16px/1.6 Poppins,"Segoe UI",sans-serif;color:#141414;background:#fff}}
:focus-visible{{outline:3px solid #141414;outline-offset:3px}}
.wrap{{width:min(1120px,100% - 40px);margin-inline:auto}}
header{{background:#0b0b0b;color:#fff;padding:56px 0 48px;border-bottom:6px solid #fdbe02;--f:#fdbe02}} header :focus-visible{{outline-color:#fdbe02}}
h1{{margin:0;font-weight:600;font-size:clamp(32px,5vw,52px);line-height:1.08;letter-spacing:-.03em}} h1 span{{color:#fdbe02}}
header p{{max-width:60ch;color:#d0d0d0}}
ol{{list-style:none;counter-reset:s;padding:0;margin:32px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:24px}}
ol li{{counter-increment:s;color:#d0d0d0;font-size:15px}} ol b{{display:block;color:#fff;font-weight:600;font-size:17px}} ol b::before{{content:counter(s) ". ";color:#fdbe02}}
.refs{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;padding:40px 0 8px}} .refs a{{color:inherit;font-weight:500;font-size:15px}} .refs img{{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:12px;margin-bottom:8px}}
.notes{{padding:24px 28px;background:#f2f2f2;border-radius:16px;margin:28px 0 0}} .notes ul{{margin:0;padding-left:20px}} .notes li{{margin:6px 0}}
h2{{font-weight:600;font-size:30px;letter-spacing:-.02em;margin:64px 0 8px}}
article{{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:32px;padding:28px 0;border-top:1px solid #d9d9d9}}
.meta{{display:grid;grid-template-columns:150px minmax(0,1fr);gap:20px;align-items:start}} h3{{margin:0 0 6px;font-weight:600;font-size:18px;overflow-wrap:anywhere}} .meta p{{margin:0;font-size:15px;color:#4a4f54}} .meta ul{{margin:10px 0 0;padding-left:18px;font-size:14.5px;line-height:1.5}} .meta li{{margin:4px 0}}
.frame{{position:relative;background:#fdbe02;border-radius:6px;overflow:hidden}} .frame i{{position:absolute;background:repeating-linear-gradient(135deg,#0b0b0b 0 5px,#383838 5px 10px)}} .frame b{{position:absolute;right:6px;bottom:4px;font-size:13px;font-weight:600;background:#fdbe02;padding:0 4px;border-radius:3px}}
.prompt{{position:relative;min-width:0;align-self:start}} pre{{margin:0;height:232px;overflow:auto;white-space:pre-wrap;font:400 13.5px/1.55 Consolas,monospace;background:#141414;color:#f2f2f2;padding:20px 20px 72px;border-radius:14px}}
button{{position:absolute;right:16px;bottom:16px;min-height:44px;padding:0 20px;border:0;border-radius:22px;background:#fdbe02;color:#0b0b0b;font:600 15px Poppins,"Segoe UI",sans-serif;cursor:pointer}} button:hover{{background:#fff}} button.done{{background:#fff}}
footer{{padding:56px 0;color:#4a4f54}}
@media(max-width:860px){{article{{grid-template-columns:minmax(0,1fr);gap:18px}}}} @media(max-width:480px){{.meta{{grid-template-columns:1fr}} pre{{height:200px}}}}
</style></head><body>
<header><div class="wrap"><h1>Képlista <span>ChatGPT-hez</span></h1>
<p>{total} kép, mindegyikhez kész angol prompt. A sorrend számít: az első kép rögzíti a robotokat, a többi ahhoz igazodik. A vázlatokon a csíkos rész marad üresen a szövegnek vagy a gombnak.</p>
<ol>{''.join(f'<li><b>{escape(a)}</b>{escape(b)}</li>' for a, b in STEPS)}</ol></div></header>
<main class="wrap">
<div class="refs"><a href="referinta-1-stilus.png" download><img src="referinta-1-stilus.png" alt="Fekete stúdió három robottal, sárga hullámfallal">referinta-1-stilus.png</a><a href="referinta-2-hotel.png" download><img src="referinta-2-hotel.png" alt="Szállodai előtér két robottal">referinta-2-hotel.png</a><a href="referinta-3-depozit.png" download><img src="referinta-3-depozit.png" alt="Raktári folyosó szállító- és ellenőrző robottal">referinta-3-depozit.png</a></div>
<div class="notes"><ul>{''.join(f'<li>{escape(n)}</li>' for n in NOTES)}</ul></div>
{''.join(rows)}
</main><footer class="wrap">A robotok kitalált koncepciók. Az oldalon „Randare de concept” jelölést kapnak, amíg a MAGNUM valódi termékfotói meg nem érkeznek.</footer>
<script>
document.addEventListener('click', async e => {{
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const pre = document.getElementById(b.dataset.copy);
  try {{ await navigator.clipboard.writeText(pre.textContent); }}
  catch {{ const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); }}
  b.textContent = 'Másolva'; b.classList.add('done'); setTimeout(() => {{ b.textContent = 'Prompt másolása'; b.classList.remove('done'); }}, 1800);
}});
</script></body></html>'''
(here / 'index.html').write_text(html, encoding='utf8')
print(total, 'kép')
for it in ITEMS:
    print(it['n'], it['file'], it['fmt'], len(it['prompt']))
