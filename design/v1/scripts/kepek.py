"""A render/set.py PNG-kimenetéből webes képek: public/img/*.webp és src/data/media.json.
Futtatás: python scripts/kepek.py <png-mappa>"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

src, root = Path(sys.argv[1]), Path(__file__).resolve().parent.parent
out = root / 'public/img'
out.mkdir(parents=True, exist_ok=True)
sizes = {'hero': (1200, 1800, 2400), 'hero-mobil': (780, 1170), 'video': (800, 1600), 'detaliu': (320, 700, 1400)}

def clean_shadow(im):
    """Kivágott robotnál az árnyék puhán elfogy a képszél előtt, és azurit tónust kap."""
    a = np.asarray(im.convert('RGBA')).astype(float)
    h, w = a.shape[:2]
    alpha = a[..., 3] / 255
    shade = alpha < .97
    x = np.minimum(np.arange(w), w - 1 - np.arange(w)) / w
    y = (h - 1 - np.arange(h)) / h
    fade = np.clip(x / .24, 0, 1)[None, :] ** 1.5 * np.clip(y / .10, 0, 1)[:, None]
    # a robot széle (élsimítás) világos vagy telített; az árnyék tiszta fekete
    black = a[..., :3].max(-1) < 40
    soft = np.clip((alpha - .10) / .90, 0, 1) * fade
    a[..., 3] = np.where(shade & black, soft * 255 * .9, a[..., 3])
    a[..., :3] = np.where((shade & black)[..., None], (11, 26, 68), a[..., :3])
    return Image.fromarray(a.round().astype('uint8'), 'RGBA')

info = {}
for f in sorted(src.glob('*.png')):
    im = Image.open(f)
    name = f.stem
    im = clean_shadow(im) if name.startswith('robot-') else im.convert('RGB')
    widths = sizes.get(name) or ((320, 640, 1000) if name.startswith('robot-') else (320, 800, 1200) if name.startswith('card-') else (900, 1350, 1800))
    for w in widths:
        r = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
        r.save(out / f'{name}-{w}.webp', quality=84, method=6)
    info[name] = {'w': im.width, 'h': im.height, 'widths': list(widths)}
(root / 'src/data/media.json').write_text(json.dumps(info, indent=2) + '\n', encoding='utf8')
print(len(info), 'kép,', round(sum(p.stat().st_size for p in out.glob('*.webp')) / 1e6, 2), 'MB')
