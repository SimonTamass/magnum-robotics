"""Képek bekötése az oldalba. Futtatás: python scripts/kepek.py
Forrás: kepek-chatgpt/<név>.png. Ami onnan még hiányzik, azt a kepek-ideiglenes/ pótolja.
Kimenet: public/img/*.webp és src/data/media.json. A robotokat egységes méretre és talpvonalra igazítja."""
import json
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

root = Path(__file__).resolve().parent.parent
out = root / 'public/img'
out.mkdir(parents=True, exist_ok=True)
SIZES = {'hero-desktop': (1200, 1800, 2400), 'hero-mobil': (780, 1200), 'lume': (900, 1600, 2400), 'scena': (900, 1500, 2200),
         'card': (400, 800, 1200), 'detaliu': (320, 700, 1200), 'video': (800, 1600), 'robot': (320, 640, 1000)}

def key_background(im):
    """Egyszínű háttér levágása a képszéltől befelé, ha a képnek nincs átlátszósága."""
    small = im.convert('RGB'); a = np.asarray(small).astype(int); h, w = a.shape[:2]
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    near = np.abs(a - bg).max(-1) < 26
    seen = np.zeros((h, w), bool); queue = deque()
    for x in range(w): queue += [(0, x), (h - 1, x)]
    for y in range(h): queue += [(y, 0), (y, w - 1)]
    while queue:
        y, x = queue.popleft()
        if 0 <= y < h and 0 <= x < w and near[y, x] and not seen[y, x]:
            seen[y, x] = True
            queue += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    alpha = Image.fromarray(np.where(seen, 0, 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    r = im.convert('RGBA'); r.putalpha(alpha)
    return r

def cutout(im):
    im = im.convert('RGBA')
    if np.asarray(im)[..., 3].min() > 250:
        im = key_background(im)
    # az árnyékot az oldal rajzolja, a képben csak a tárgy marad
    alpha = im.getchannel('A')
    solid = alpha.point(lambda v: 255 if v > 225 else 0).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5))
    im.putalpha(Image.fromarray((np.asarray(alpha).astype(int) * (np.asarray(solid) > 0)).astype('uint8')))
    box = im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
    im = im.crop(box)
    k = min(900 / im.height, 920 / im.width)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    page = Image.new('RGBA', (1000, 1000), (0, 0, 0, 0))
    page.alpha_composite(im, ((1000 - im.width) // 2, 950 - im.height))
    page.info['part'] = im.width / 1000
    return page

final = {p.stem: p for p in (root / 'kepek-chatgpt').glob('*.png')}
temp = {p.stem: p for p in (root / 'kepek-ideiglenes').glob('*.png')}
info, total, faces = {}, 0, {}
for old in out.glob('*.webp'):
    old.unlink()
def convert(name):
    im = Image.open(final.get(name) or temp[name])
    robot = name.startswith('robot-')
    im = cutout(im) if robot else im.convert('RGB')
    wanted = SIZES.get(name) or SIZES[name.split('-')[0]]
    widths, size = sorted({min(w, im.width) for w in wanted}), 0
    for w in widths:
        f = out / f'{name}-{w}.webp'
        im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(f, quality=84, method=4)
        size += f.stat().st_size
    return name, {'w': im.width, 'h': im.height, 'widths': widths, 'temp': name not in final, **({'part': im.info['part']} if robot else {})}, size  # part: a tárgy szélessége a négyzetes képen belül

with ThreadPoolExecutor(6) as pool:
    for name, data, size in pool.map(convert, sorted({*final, *temp} - {'00-robotok', 'robotok'})):
        info[name] = data; total += size
        marks = (final.get(name) or temp[name]).with_suffix('.json')
        if marks.exists():
            faces[name] = json.loads(marks.read_text(encoding='utf8'))
(root / 'src/data/media.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf8')
# A nyitóképeken a szemeket az oldal rajzolja. Végleges képnél a helyüket a kepek-chatgpt/<név>.json adja; nélküle nincs élő szem.
(root / 'src/data/ochi.json').write_text(json.dumps(faces) + '\n', encoding='utf8')
print(len(info), 'kép,', round(total / 1e6, 2), 'MB. Végleges:', len([1 for v in info.values() if not v['temp']]), '· ideiglenes:', len([1 for v in info.values() if v['temp']]))
