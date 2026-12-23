"""Ideiglenes képek a v3-hoz, amíg a ChatGPT-képek megérkeznek.
Forrás: ../v2/kepek-chatgpt (a megrendelő ChatGPT-képei). A sárga részek cinóberre váltanak, a robotok színes díszletbe kerülnek.
Kimenet: kepek-ideiglenes/*.png. A kepek-chatgpt/ azonos nevű képe mindig elsőbbséget kap."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
root = Path(__file__).resolve().parent.parent
src, out = root.parent / 'v2/kepek-chatgpt', root / 'kepek-ideiglenes'
out.mkdir(exist_ok=True)
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
# fal, kapu mélye, padló, fény
LUMI = {'rosu': ('#dc3417', '#8a1208', '#c02a10', '#ff7a58'), 'laguna': ('#0b6b73', '#043a41', '#095a61', '#3fa7ac'),
        'pruna': ('#74214f', '#3b0a28', '#611a42', '#b4588a'), 'noapte': ('#1b3558', '#0a182c', '#152b49', '#4d74a8'),
        'piersica': ('#ffbfa8', '#ee8f72', '#f9ad93', '#ffe3d8')}
num = lambda v: round(float(v), 3)
step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)

def recolor(im, scene=False):
    a = np.asarray(im.convert('RGBA')).astype(float) / 255
    c = a[..., :3]; mx, mn = c.max(-1), c.min(-1); d = np.where(mx - mn == 0, 1e-6, mx - mn)
    s = (mx - mn) / np.maximum(mx, 1e-6)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    if scene: w = step(h, 33, 38) * (1 - step(h, 58, 66)) * step(s, .58, .74)
    else: w = step(h, 22, 30) * (1 - step(h, 66, 80)) * step(s, .05, .2)
    v2 = mx * (1 - .1 * s); s2 = np.minimum(1, s * .94); h2 = 11 / 60
    lo = v2 * (1 - s2); mid = v2 * (1 - s2 * (1 - h2))
    n = np.stack([v2, mid, lo], -1)
    a[..., :3] = c * (1 - w[..., None]) + n * w[..., None]
    return Image.fromarray((a * 255).round().astype('uint8'), 'RGBA')

# hol keressük a képernyőn a két fehér szemet (a robot befoglaló téglalapjának arányában)
FACE = {'livrare': (.1, 0, .95, .15), 'asistenta': (.1, 0, 1, .13), 'curatenie': (.25, .08, .62, .3)}

def eyes(im, name):
    """Megkeresi és feketére festi a két szemet és a szájvonalat; a szemek helyét arányban adja vissza."""
    a = np.asarray(im).copy(); H, W = a.shape[:2]; x0, y0, x1, y1 = (round(v * k) for v, k in zip(FACE[name], (W, H, W, H)))
    box = a[y0:y1, x0:x1].astype(int)
    lab, n = ndimage.label((box[..., :3].min(-1) > 120) & (box[..., 3] > 200))
    dark = ndimage.uniform_filter((box[..., :3].max(-1) < 60).astype(float), 41)
    found = []
    for k in range(1, n + 1):
        ys, xs = np.nonzero(lab == k)
        w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
        if len(xs) < 60 or h < w * 1.3 or h > (y1 - y0) * .6 or dark[ys, xs].mean() < .35: continue
        cx, cy = xs.mean(), ys.mean(); q = np.cov(np.stack([xs - cx, ys - cy])); vx, vy = np.linalg.eigh(q)[1][:, 1]
        found.append(dict(x=(cx + x0) / W, y=(cy + y0) / H, h=4 * np.sqrt(np.linalg.eigh(q)[0][1]) * .97 / W, w=4 * np.sqrt(np.linalg.eigh(q)[0][0]) * .95 / W, r=np.degrees(np.arctan2(vx * np.sign(vy), abs(vy))) * -1, n=len(xs)))
    found = sorted(sorted(found, key=lambda f: -f['n'])[:2], key=lambda f: f['x'])
    ink = np.median(box[(box[..., :3].max(-1) < 50) & (box[..., 3] > 200)][:, :3], axis=0)
    # csak a szemek és az alattuk lévő szájvonal környékén fest, a képernyő kerete érintetlen marad
    ex = [f['x'] * W - x0 for f in found]; ey = [f['y'] * H - y0 for f in found]; eh = found[0]['h'] * W
    yy, xx = np.mgrid[0:box.shape[0], 0:box.shape[1]]
    near = (xx > min(ex) - eh * .6) & (xx < max(ex) + eh * .6) & (yy > min(ey) - eh * .85) & (yy < max(ey) + eh * (.75 if name == 'asistenta' else 1.75))
    mouth = ndimage.gaussian_filter(ndimage.binary_dilation((box[..., :3].max(-1) > 45) & near, iterations=5).astype(float), 1.2)[..., None]
    keep = box[..., :3] * (1 - mouth) + ink * mouth
    a[y0:y1, x0:x1, :3] = keep
    return Image.fromarray(a, 'RGBA'), found

def cut(name, h, blank=False):
    im = recolor(Image.open(src / f'robot-{name}.png'))
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    if blank and name in FACE:
        im, found = eyes(im, name); im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
        return im, found
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)

def mask(size, draw, blur=0):
    m = Image.new('L', size, 0); draw(ImageDraw.Draw(m))
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)) if blur else m).astype(float)[..., None] / 255

def scene(name, lume, size, floor, doors, robots, light=(.05, .3), live=False):
    """doors: (x, y, szélesség) arányban; robots: (név, x közép, talp y, magasság) arányban."""
    W, H = size; wall, deep, ground, glow = (rgb(c) for c in LUMI[lume])
    yy, xx = np.mgrid[0:H, 0:W]; u, v = xx / W, yy / H
    lit = np.exp(-(((u - .62) / .55) ** 2 + ((v - .1) / .7) ** 2))[..., None]
    px = wall * (.86 + .2 * lit)
    # ferde fényfolt a falon
    x0, x1 = light
    beam = mask(size, lambda d: d.polygon([(W * x0, 0), (W * x1, 0), (W * (x1 + .2), H * floor), (W * (x0 + .2), H * floor)], fill=255), H * .012)
    px = px + (glow - px) * beam * .2
    fl = H * floor
    t = np.clip((yy - fl) / (H - fl), 0, 1)[..., None]
    f = ground * (.8 + .34 * t)
    px = np.where((yy >= fl)[..., None], f, px)
    for x, y, w in doors:
        X, Y, D = W * x, H * y, W * w; r = D / 2; j = D * .09
        shape = lambda d, dx=0, i=0: d.rounded_rectangle([X + i + dx, Y + i, X + D - i, fl + r], radius=r - i, fill=255)
        cutf = (yy < fl)[..., None]
        m0 = mask(size, lambda d: shape(d), 1) * cutf
        px = px * (1 - m0) + (wall * .8 + glow * .28) * m0           # a fal vastagsága a fényes oldalon
        m1 = mask(size, lambda d: d.rounded_rectangle([X + j, Y + j * .8, X + D, fl + r], radius=r - j * .5, fill=255), 1) * cutf * m0
        inside = deep * (.72 + .7 * np.clip((yy - Y) / (fl - Y), 0, 1)[..., None] ** 2)
        px = px * (1 - m1) + inside * m1
        # a kapu tükröződése a padlón
        refl = mask(size, lambda d: d.rectangle([X + j, fl, X + D, H], fill=255), 14) * (1 - t) ** 1.6 * .6
        px = px * (1 - refl) + deep * refl
    px = px + np.random.default_rng(3).normal(0, 1.1, (H, W, 1))
    im = Image.fromarray(np.clip(px, 0, 255).astype('uint8')).convert('RGBA')
    marks = []
    for who, x, y, h in robots:
        r = cut(who, round(H * h), live)
        if live:
            r, found = r
            marks.append([dict(x=num((W * x - r.width / 2 + f['x'] * r.width) / W * 100), y=num((H * y - r.height + f['y'] * r.height) / H * 100), w=num(f['w'] * r.width / W * 100), h=num(f['h'] * r.width / W * 100), r=num(f['r'])) for f in found])
        X, Y = round(W * x - r.width / 2), round(H * y - r.height)
        fade = Image.fromarray((np.linspace(.3, 0, r.height) ** 1.3 * 255 * np.ones((r.width, 1))).T.astype('uint8'))
        m = r.transpose(Image.FLIP_TOP_BOTTOM); al = np.asarray(m.getchannel('A')).astype(float) * np.asarray(fade) / 255
        m.putalpha(Image.fromarray(al.astype('uint8'))); im.alpha_composite(m.filter(ImageFilter.GaussianBlur(3)).crop((0, 0, r.width, max(1, min(r.height, H - round(H * y) + 6)))), (max(0, X), round(H * y) - 6))
        for k, al, b in ((1.2, .34, .022), (.86, .72, .007)):
            sh = mask(size, lambda d: d.ellipse([W * x - r.width * k / 2, H * y - r.width * .1 * k, W * x + r.width * k / 2, H * y + r.width * .055 * k], fill=255), H * b)[..., 0]
            layer = np.zeros((H, W, 4), 'uint8'); layer[..., :3] = (deep * .35).astype('uint8'); layer[..., 3] = (sh * al * 255).astype('uint8')
            im.alpha_composite(Image.fromarray(layer))
        # a díszlet színe visszaverődik a robot alján és a szélein
        a = np.asarray(r).astype(float); q = np.linspace(0, 1, r.height)[:, None, None] ** 2.2 * .34 + .05
        a[..., :3] = a[..., :3] * (1 - q) + a[..., :3] * (glow / 255) * q
        im.alpha_composite(Image.fromarray(a.astype('uint8'), 'RGBA'), (max(0, X), Y), (max(0, -X), 0))
    im.convert('RGB').save(out / f'{name}.png'); print(name, size)
    if live: (out / f'{name}.json').write_text(json.dumps(marks), encoding='utf8'); print(marks)

if __name__ == '__main__':
    only = sys.argv[1:]
    jobs = {
      'hero-desktop': lambda: scene('hero-desktop', 'rosu', (2400, 1500), .74, [(.475, .13, .2), (.72, .13, .2)],
            [('asistenta', .822, .8, .57), ('livrare', .585, .87, .66), ('curatenie', .905, .95, .42)], (.02, .2), True),
      'hero-mobil': lambda: scene('hero-mobil', 'rosu', (1200, 1800), .85, [(.09, .47, .38), (.53, .47, .38)],
            [('asistenta', .72, .885, .31), ('livrare', .3, .92, .36), ('curatenie', .77, .965, .2)], (.0, .3), True),
      'video': lambda: scene('video', 'rosu', (2400, 1600), .72, [(.12, .16, .24)], [('livrare', .74, .88, .68)], (.3, .5)),
      'lume-livrare': lambda: scene('lume-livrare', 'rosu', (2400, 1600), .68, [(.6, .2, .2)], [('livrare', .665, .775, .55), ('transport', .855, .81, .36)]),
      'lume-curatenie': lambda: scene('lume-curatenie', 'laguna', (2400, 1600), .68, [(.66, .2, .2)], [('curatenie', .77, .8, .52)]),
      'lume-asistenta': lambda: scene('lume-asistenta', 'pruna', (2400, 1600), .68, [(.66, .2, .2)], [('asistenta', .762, .785, .57)]),
      'lume-inspectie': lambda: scene('lume-inspectie', 'noapte', (2400, 1600), .68, [(.66, .2, .2)], [('inspectie', .77, .79, .56)]),
      'lume-componente': lambda: scene('lume-componente', 'piersica', (2400, 1600), .68, [(.66, .2, .2)], [('componente', .765, .775, .43)]),
      'lume-toate': lambda: scene('lume-toate', 'piersica', (2400, 1600), .68, [(.47, .28, .15), (.645, .28, .15), (.82, .28, .15)],
            [('asistenta', .725, .735, .43), ('inspectie', .9, .75, .4), ('livrare', .55, .775, .455), ('transport', .655, .815, .205), ('curatenie', .815, .82, .26)]),
    }
    for k, f in jobs.items():
        if not only or k in only: f()
    if not only or 'rest' in only:
        recolor(Image.open(src / '00-robotok.png')).convert('RGB').save(root / 'keplista/robotok.png')
        for p in src.glob('robot-*.png'): recolor(Image.open(p)).save(out / p.name)
        for p in src.glob('detaliu-*.png'): recolor(Image.open(p)).convert('RGB').save(out / p.name)
        for p in [*src.glob('scena-*.png'), *src.glob('card-*.png')]: recolor(Image.open(p), True).convert('RGB').save(out / p.name)
