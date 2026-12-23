"""MAGNUM ROBOTICS · design/v2 · jelenetek. A közös készlet a kit.py-ban van."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

# ---------- közös díszlet: tükröződő fekete padló, izzó fűtőkábel, hullámfal ----------
def black_floor():
    def build(n, l, b):
        tc = n.new('ShaderNodeTexCoord')
        noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 1.6; noise.inputs['Detail'].default_value = 6
        l.new(tc.outputs['Object'], noise.inputs['Vector'])
        ramp = n.new('ShaderNodeMapRange'); ramp.inputs['To Min'].default_value = .16; ramp.inputs['To Max'].default_value = .34
        l.new(noise.outputs['Fac'], ramp.inputs['Value']); l.new(ramp.outputs['Result'], b.inputs['Roughness'])
        b.inputs['Base Color'].default_value = lin('#0C0C0D')
        b.inputs['Specular IOR Level'].default_value = .6
    M['negru'] = textured('negru', build)
    s = 40
    return finish(mesh('floor', [(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [(0, 1, 2, 3)], False), 'negru')

def wave_wall(x0, x1, y0, n, amp=.7, top=2.15, rise=.32):
    """A Magnum hullámsávja térben: sárga lamellák, bal oldalt a padlóból emelkednek ki."""
    for i in range(n):
        u = i / (n - 1)
        x = x0 + (x1 - x0) * u
        y = y0 + amp * math.sin(2 * math.pi * (u * 1.35 + .02)) + .2 * math.sin(2 * math.pi * (u * 3.1 + .3))
        k = min(1, u / rise)
        k = k * k * (3 - 2 * k)
        h = .05 + k * (top + .42 * math.sin(2 * math.pi * (u * 1.5 + .52)) + .12 * math.sin(2 * math.pi * (u * 3.2)))
        pill((x1 - x0) / n * .56, .46, h, .012, 'galben_fal', empty((x, y, 0), 0), e=.008, es=2)

def hero(kind='desktop', lit=True, only_robots=False):
    M['cablu'] = glow('cablu', '#FFC21A', 1.3, 6) if lit else mat('cablu', '#6E5108', .4)
    M['galben_fal'] = mat('galben_fal', '#FFCC00', .65)
    black_floor()
    wave_wall(-.55, 7.6, 3.3, 92)
    xs = [-.75 + i * .36 for i in range(16)]
    loops = serpentine(xs, lambda i: -2.05 + .42 * math.sin(i * .62 + .5), lambda i: 1.95 + .2 * math.sin(i * .8))
    feed = rounded([(-7.5, -.5), (-4.0, -.75), (-2.4, -2.2), (-1.3, -2.9), (-.75, -2.2), loops[0]], .8)
    line = feed[:-1] + loops
    cable(line, .015)
    decor = [o for o in scene.objects]
    robot('livrare', (.24, -.80), -16, 1.08)
    robot('asistenta', (1.18, .30), -10, 1.18)
    robot('curatenie', (1.62, -.98), -30, 1.02)
    # semleges fehér fény, hogy a sárga sárga, a fehér fehér maradjon
    kulcs = area((-3.2, -5.6, 3.4), (1.1, -.6, .7), 2.0, 330 if lit else 150)
    kulcs.visible_glossy = False
    area((5.4, -3.0, 2.6), (1.8, -.6, .7), .7, 130 if lit else 60, sy=3)
    area((-1.4, .9, 2.6), (.6, -.7, .9), .5, 70 if lit else 45, sy=2.4).visible_glossy = False
    area((2.6, .3, 6.2), (2.6, 3.6, .7), 9, 200 if lit else 48, '#FFFFFF', sy=1.2)
    hat = area((2.2, 2.4, 3.8), (1.5, -.5, .9), 3.2, 150 if lit else 60, '#FFFFFF', sy=.8)
    hat.visible_glossy = False
    world('#9A9A9A', .05)
    if kind == 'desktop':
        look((-.75, -7.2, 1.18), (.02, 0, .87), 52)
        setup(16 / 9.4, only_robots)
    else:
        look((.82, -8.4, 1.42), (.98, 0, .90), 74)
        setup(390 / 430, only_robots)
    if only_robots:
        for o in decor:
            o.visible_camera = False
    print('CABLU', kind, json.dumps(project([(x, y, .02) for x, y in line], 3)))
    shoot()

# ---------- valósághű terek ----------
import random

def oak_floor(size=(16, 16)):
    def build(n, l, b):
        tc, mp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
        l.new(tc.outputs['Object'], mp.inputs['Vector'])
        br = n.new('ShaderNodeTexBrick')
        br.offset, br.offset_frequency = .37, 2
        for key, v in (('Color1', lin('#AD8A66')), ('Color2', lin('#C7A680')), ('Mortar', lin('#5B3F28')), ('Scale', 1), ('Mortar Size', .0022), ('Bias', 0), ('Brick Width', 1.7), ('Row Height', .17)):
            br.inputs[key].default_value = v
        l.new(mp.outputs['Vector'], br.inputs['Vector'])
        st = n.new('ShaderNodeMapping'); st.inputs['Scale'].default_value = (1.4, 26, 1)
        l.new(tc.outputs['Object'], st.inputs['Vector'])
        gr = n.new('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 2.2; gr.inputs['Detail'].default_value = 8; gr.inputs['Distortion'].default_value = .6
        l.new(st.outputs['Vector'], gr.inputs['Vector'])
        mx = n.new('ShaderNodeMix'); mx.data_type, mx.blend_type = 'RGBA', 'SOFT_LIGHT'
        mx.inputs['Factor'].default_value = .75
        l.new(br.outputs['Color'], mx.inputs[6]); l.new(gr.outputs['Color'], mx.inputs[7])
        l.new(mx.outputs[2], b.inputs['Base Color'])
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .12; bp.inputs['Distance'].default_value = .002
        l.new(gr.outputs['Fac'], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = .30
        b.inputs['Coat Weight'].default_value = .25
    M['tolgy_padlo'] = textured('tolgy_padlo', build)
    w, d = size
    return finish(mesh('padlo', [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(0, 1, 2, 3)], False), 'tolgy_padlo')

def flat_floor(color, rough=(.18, .38), size=(30, 60), scale=1.2, spread=.25):
    def build(n, l, b):
        tc = n.new('ShaderNodeTexCoord')
        no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8
        l.new(tc.outputs['Object'], no.inputs['Vector'])
        r = n.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = rough
        l.new(no.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], b.inputs['Roughness'])
        c = lin(color)
        ramp = n.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .3, .7
        ramp.color_ramp.elements[0].color = (*[v * (1 - spread) for v in c[:3]], 1)
        ramp.color_ramp.elements[1].color = (*[min(1, v * (1 + spread)) for v in c[:3]], 1)
        l.new(no.outputs['Fac'], ramp.inputs['Fac']); l.new(ramp.outputs['Color'], b.inputs['Base Color'])
    M['padlo'] = textured('padlo', build)
    w, d = size
    return finish(mesh('padlo', [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(0, 1, 2, 3)], False), 'padlo')

def box(x0, y0, z0, x1, y1, z1, m, e=.004):
    return pill(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), .003, m, None, ((x0 + x1) / 2, (y0 + y1) / 2, min(z0, z1)), e=e, es=2)

def kinds():
    M.update(
        fal=mat('fal', '#ECEAE4', .8), fal_s=mat('fal_s', '#1B1B1C', .6), mennyezet=mat('mennyezet', '#F4F3EF', .9),
        tolgy=mat('tolgy', '#C6A27A', .5), dio=mat('dio', '#6B4A30', .5), keret=mat('keret', '#111112', .4),
        level=mat('level', '#2F6B35', .45, coat=.2), level2=mat('level2', '#4B8A3F', .5), fold=mat('fold', '#2A2119', .9),
        textil=mat('textil', '#8C8A86', .95), textil_v=mat('textil_v', '#D8D5CE', .95), textil_g=mat('textil_g', '#F2B100', .9),
        szonyeg=mat('szonyeg', '#D9D5CC', 1), gomb=glow('gomb', '#FFE3AE', 1.15, 5), sav=glow('sav', '#FFF4DF', 1.2, 4.5),
        uveg=mat('uveg', '#F4FAFA', .02, trans=1), karton=mat('karton', '#B88A58', .85), karton2=mat('karton2', '#A5794A', .85),
        cablu=glow('cablu', '#FFC21A', 1.3, 4.5), galben_fal=mat('galben_fal', '#FFC600', .6))

def plant(x, y, h=1.5, seed=1, pot='keret', leaves=46):
    rnd = random.Random(seed)
    cyl(.20, .42, pot, None, (x, y, 0), e=.03)
    cyl(.18, .01, 'fold', None, (x, y, .415), e=.002)
    n, vs, fs = 9, [], []
    for i in range(n + 1):
        t = i / n
        w = .085 * math.sin(math.pi * t ** .75) + .002
        z = .10 * math.sin(math.pi * t * .85) - .10 * t * t
        vs += [(-w, t * .52, z - w * .35), (0, t * .52, z), (w, t * .52, z - w * .35)]
    for i in range(n):
        a = i * 3
        fs += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    me = {}
    for m in ('level', 'level2'):
        ob = finish(mesh('level', vs, fs), m, None, (0, 0, -50))
        me[m] = ob.data
    for i in range(leaves):
        o = bpy.data.objects.new('level', me['level' if rnd.random() < .65 else 'level2'])
        scene.collection.objects.link(o)
        t = rnd.random()
        a = i * 2.39996 + rnd.uniform(-.3, .3)
        r = .03 + .05 * (1 - t)
        o.location = (x + r * math.cos(a), y + r * math.sin(a), .45 + t * (h - .75))
        o.rotation_euler = (math.radians(68 - 62 * (1 - t) + rnd.uniform(-14, 14)), rnd.uniform(-.25, .25), a - math.pi / 2)
        k = rnd.uniform(.75, 1.25)
        o.scale = (k, k, k)
    for k in range(3):
        tube([(x + .03 * k - .03, y, .4), (x + .02 * k, y + .02 * k, .4 + (h - .6) * .5), (x, y - .02, h - .35)], .010, 'dio')

def armchair(x, y, rot, m='textil_g', s=1):
    g = empty((x, y, 0), rot, s)
    for a in (45, 135, 225, 315):
        cyl(.014, .20, 'keret', g, (.26 * math.cos(math.radians(a)), .26 * math.sin(math.radians(a)), 0))
    pill(.72, .70, .20, .16, m, g, (0, 0, .19), e=.07)
    pill(.60, .56, .12, .14, m, g, (0, -.05, .36), e=.055)
    n = 26
    rs = []
    for z, k in ((.24, 1.0), (.50, 1.02), (.70, 1.0), (.78, .96)):
        rs.append((z, k))
    vs, fs = [], []
    for z, k in rs:
        for i in range(n + 1):
            a = math.radians(-18 + 216 * i / n)
            drop = .20 * (abs(i / n - .5) * 2) ** 2.2 if z > .4 else 0
            for rr in (.42, .31):
                vs.append((rr * k * math.cos(a), rr * k * math.sin(a), z - drop))
    row = (n + 1) * 2
    for j in range(len(rs) - 1):
        for i in range(n):
            a = j * row + i * 2
            fs += [(a, a + 2, a + 2 + row, a + row), (a + 3, a + 1, a + 1 + row, a + 3 + row)]
    top = (len(rs) - 1) * row
    for i in range(n):
        fs.append((top + i * 2, top + i * 2 + 2, top + i * 2 + 3, top + i * 2 + 1))
    for j in range(len(rs) - 1):
        a, b = j * row, j * row + n * 2
        fs += [(a + 1, a, a + row, a + 1 + row), (b, b + 1, b + 1 + row, b + row)]
    ob = finish(mesh('hat', vs, fs), m, g)
    ob.modifiers.clear()
    sub = ob.modifiers.new('s', 'SUBSURF'); sub.levels = sub.render_levels = 2

def round_table(x, y, r=.34, h=.42, top='dio'):
    cyl(r, .03, top, None, (x, y, h), e=.012)
    cyl(.03, h, 'keret', None, (x, y, 0))
    cyl(r * .62, .02, 'keret', None, (x, y, 0), e=.006)

def globe(x, y, z, r=.13, top=3.4):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=40, ring_count=24, location=(x, y, z))
    o = bpy.context.object
    o.data.materials.append(M['gomb'])
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    cyl(.004, top - z - r, 'keret', None, (x, y, z + r), e=.001)
    cyl(.035, .05, 'keret', None, (x, y, z + r - .01), e=.008)

def window_wall(x, y0, y1, h, step=1.35):
    """Osztott üvegfal az x síkban."""
    n = round((y1 - y0) / step)
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n
        box(x - .04, y - .03, 0, x + .04, y + .03, h, 'keret')
    for z in (0, h * .72, h - .06):
        box(x - .04, y0, z, x + .04, y1, z + .06, 'keret')

def oak_slats(x0, x1, y, h, step=.085, m='tolgy', z=0):
    n = int((x1 - x0) / step)
    for i in range(n):
        box(x0 + i * step, y - .025, z, x0 + i * step + .045, y + .025, z + h, m, e=.003)

def hoteluri():
    kinds()
    oak_floor()
    H = 3.3
    box(-4.6, 4.6, 0, 6.2, 4.75, H, 'fal_s'); box(6.0, -7, 0, 6.15, 4.7, H, 'fal')
    box(-4.8, -7, H, 6.2, 4.8, H + .1, 'mennyezet')
    window_wall(-4.4, -6.6, 4.6, H)
    oak_slats(-4.3, -1.2, 4.55, H, .11, 'dio')
    wave_wall(-1.1, 5.4, 4.05, 74, amp=.16, top=1.95, rise=.42)
    # recepció
    pill(3.5, .78, 1.04, .30, 'fal_s', None, (2.35, 2.75, .03), e=.02)
    pill(3.62, .90, .05, .34, 'shell', None, (2.35, 2.75, 1.07), e=.016)
    pill(3.46, .75, .02, .29, 'sav', None, (2.35, 2.75, .012), e=.004)
    for i in range(33):
        box(.72 + i * .1, 2.345, .10, .76 + i * .1, 2.375, 1.0, 'keret', e=.002)
    pill(.46, .03, .28, .01, 'keret', None, (3.05, 2.72, 1.24), e=.008); cyl(.015, .12, 'steel', None, (3.05, 2.74, 1.12)); cyl(.08, .01, 'steel', None, (3.05, 2.74, 1.12))
    cyl(.055, .17, 'shell', None, (1.05, 2.72, 1.12), e=.02)
    for i, (x, z) in enumerate(((1.35, 2.25), (2.05, 2.45), (2.75, 2.2), (3.45, 2.4))):
        globe(x, 2.6, z, (.13, .17, .12, .15)[i], H)
    for y in (-3.6, -.4):
        box(-3.4, y, H - .012, 5.4, y + .07, H - .002, 'sav')
    # lounge
    cyl(1.45, .014, 'szonyeg', None, (-2.45, .75, .001), e=.005)
    armchair(-3.15, 1.15, 62, 'textil_g', 1.05); armchair(-1.85, 1.65, -22, 'textil_v', 1.05); armchair(-2.75, -.25, 150, 'textil', 1.05)
    round_table(-2.35, .72)
    cyl(.05, .13, 'shell', None, (-2.42, .70, .45), e=.02)
    plant(-3.75, 3.0, 2.1, 3); plant(5.2, 3.5, 1.9, 7, 'shell'); plant(-3.9, -1.6, 1.5, 5, 'shell')
    # lift
    box(5.93, -.6, 0, 6.02, 1.3, 2.35, 'keret'); box(5.90, -.45, 0, 5.94, .34, 2.2, 'steel'); box(5.90, .36, 0, 5.94, 1.15, 2.2, 'steel')
    route = rounded([(-1.2, -7), (-1.2, -2.6), (.85, -2.0), (.85, 1.05), (4.6, 1.05), (4.6, -2.4), (8, -2.4)], .7)
    cable(route, .013, z=.004)
    robot('livrare', (.86, -1.10), -20, 1.05)
    robot('asistenta', (3.35, .70), 14, 1.05)
    sun((.80, .36, -.46), 9, .7)
    area((-4.9, -1, 2.2), (1, -.5, .6), 6, 330, '#EAF2FF', sy=3)
    area((1.5, -6.5, 3), (1.5, 0, .8), 5, 120, sy=2)
    area((2.4, .6, 3.1), (2.4, 4.0, .9), 5, 120, '#FFF1D6', sy=.4)
    world('#E6EEF5', .85)

def clinici():
    kinds()
    M['vinil'] = mat('vinil', '#DAD7D0', .2)
    flat_floor('#C9C7C1', (.10, .24), (30, 40), 2, .06)
    H = 3.0
    box(-3.4, -8, 0, -3.25, 9, H, 'fal'); box(3.55, -8, 0, 3.7, 1.2, H, 'fal'); box(3.55, 4.4, 0, 3.7, 9, H, 'fal')
    box(-3.5, -8, H, 7.1, 9.2, H + .1, 'mennyezet')
    for x in (-3.2, -1.5, .15, 1.8, 3.5):
        box(x - .035, 8.9, 0, x + .035, 9.0, H, 'keret')
    for z in (0, 2.2, H - .07):
        box(-3.3, 8.9, z, 3.6, 9.0, z + .07, 'keret')
    for y in range(-6, 9, 2):
        box(-.5, y, H - .012, .7, y + .10, H - .002, 'sav')
        lampa = area((.1, y, H - .05), (.1, y, 0), 2.6, 42, '#FFF8EC', sy=.8)
        lampa.visible_glossy = False
    wave_wall(3.5, -3.1, 8.3, 60, amp=.10, top=.95, rise=.5)
    # bal oldal: tölgy lambéria, ajtók, kapaszkodó
    for y in (-3.2, 1.0, 5.2):
        box(-3.27, y, 0, -3.21, y + 1.25, 2.25, 'tolgy'); box(-3.22, y + .10, .02, -3.18, y + 1.15, 2.16, 'shell'); box(-3.19, y + .72, 1.2, -3.17, y + .98, 1.9, 'glass'); cyl(.012, .26, 'steel', None, (-3.15, y + .22, .95))
    for a, b in ((-8, -3.3), (-1.85, .9), (2.35, 5.1), (6.55, 8.8)):
        box(-3.25, a, 0, -3.21, b, 1.05, 'tolgy'); box(-3.20, a, .92, -3.14, b, .98, 'galben')
    # jobb oldal: recepciófülke és várósor
    oak_slats(3.6, 6.8, 4.35, H, .10)
    box(3.6, 4.4, 0, 7, 4.5, H, 'fal'); box(6.9, 1.2, 0, 7, 4.4, H, 'fal')
    pill(2.5, .7, 1.02, .22, 'shell', None, (4.15, 2.8, .03), e=.02, rot=(0, 0, math.radians(90)))
    pill(2.62, .82, .045, .26, 'tolgy', None, (4.15, 2.8, 1.05), e=.014, rot=(0, 0, math.radians(90)))
    pill(2.46, .67, .02, .21, 'sav', None, (4.15, 2.8, .012), e=.004, rot=(0, 0, math.radians(90)))
    for z, y in ((2.1, 2.0), (2.25, 2.7), (2.05, 3.4)):
        globe(4.1, y, z, .12, H)
    for i, y in enumerate((-3.6, -2.75, -1.9, -1.05)):
        g = empty((3.05, y, 0), -90)
        pill(.62, .58, .10, .10, ('textil_g', 'textil', 'textil', 'textil_g')[i], g, (0, 0, .40), e=.04)
        pill(.62, .12, .46, .05, ('textil_g', 'textil', 'textil', 'textil_g')[i], g, (0, .26, .46), e=.04)
        for sx in (-.24, .24):
            cyl(.014, .41, 'steel', g, (sx, -.2, 0)); cyl(.014, .41, 'steel', g, (sx, .2, 0))
    plant(3.05, .55, 1.7, 11, 'keret'); plant(-2.75, 7.6, 1.9, 4, 'shell')
    route = rounded([(-.2, -9), (-.2, 1.5), (-1.7, 3.4), (-1.7, 12)], 1.1)
    cable(route, .013, z=.004)
    cable(rounded([(-.2, -.6), (.9, .9), (2.6, 2.6), (3.9, 2.6)], .8), .013, z=.004)
    robot('asistenta', (.95, -.35), -16, 1.08)
    robot('livrare', (-1.32, 2.65), 22, 1.05)
    area((6.4, 2.6, 2.7), (3, 2, .6), 2.4, 90)
    area((1.6, -6.4, 2.7), (.6, 0, .9), 2.4, 150, sy=1)
    area((-2.8, -2.2, 2.6), (.9, -.3, .9), .8, 34, sy=1.6)
    area((.1, 8.7, 1.6), (.1, 0, .6), 5.5, 260, '#F1F6FF', sy=2.4).visible_glossy = False
    world('#EAF1F7', 1.0)

def logistica():
    kinds()
    flat_floor('#4A4A4B', (.14, .42), (40, 80), .9, .28)
    M['oszlop'] = mat('oszlop', '#17181A', .45); M['gerenda'] = mat('gerenda', '#FDB400', .45); M['polc'] = mat('polc', '#8A8B8C', .6)
    M['zsugor'] = mat('zsugor', '#E8E9EA', .25, coat=.4)
    rnd = random.Random(4)
    boxes = {}
    def carton(x, y, z, w, d, h, m):
        o = pill(w, d, h, .008, m, None, (x, y, z), (0, 0, rnd.uniform(-.03, .03)), e=.006, es=1)
        pill(.055, d + .002, h + .002, .001, 'textil_v', None, (x, y, z - .001), e=.0005, es=1)
    def rack(side, y):
        x = side * 2.35
        L, D = 2.7, 1.05
        for yy in (y, y + L):
            for dx in (-D / 2, D / 2):
                box(x + dx - .045, yy - .045, 0, x + dx + .045, yy + .045, 6.2, 'oszlop')
        for lv, z in enumerate((.12, 1.62, 3.12, 4.62)):
            for dx in (-D / 2, D / 2):
                box(x + dx - .025, y, z, x + dx + .025, y + L, z + .12, 'gerenda')
            box(x - D / 2, y, z + .10, x + D / 2, y + L, z + .125, 'polc')
            for k in range(2):
                yy = y + .70 + k * 1.3
                if rnd.random() < .10:
                    continue
                box(x - .48, yy - .55, z + .125, x + .48, yy + .55, z + .245, 'karton2')
                t = rnd.random()
                if t < .28:
                    pill(.92, 1.06, rnd.uniform(.75, 1.05), .02, 'zsugor', None, (x, yy, z + .245), e=.02)
                else:
                    layers = rnd.choice((2, 2, 3))
                    for q in range(layers):
                        for a in (-.235, .235):
                            for b in (-.27, .27):
                                if q == layers - 1 and rnd.random() < .25:
                                    continue
                                carton(x + a, yy + b, z + .245 + q * .335, .45, .52, .33, 'karton' if rnd.random() < .7 else 'karton2')
    for i in range(9):
        rack(-1, -4.2 + i * 2.75); rack(1, -4.2 + i * 2.75)
    box(-9, 21.5, 0, 9, 21.7, 8, 'fal_s')
    box(-1.3, 21.4, 0, 1.3, 21.52, 3.4, 'zsugor')
    for i in range(9):
        box(-.07, -4 + i * 3, 6.6, .07, -2.2 + i * 3, 6.66, 'sav')
        area((0, -3.1 + i * 3, 6.5), (0, -3.1 + i * 3, 0), .5, 150, '#FFF3DC', sy=2)
    for sx in (-1, 1):
        box(sx * 1.62 - .045, -8, .0005, sx * 1.62 + .045, 21, .003, 'galben', e=.0004)
    route = rounded([(-.55, -9), (-.55, 1.2), (.62, 2.6), (.62, 21)], 1.0)
    cable(route, .014, z=.004)
    robot('transport', (-.52, -.55), -20, 1.12)
    robot('inspectie', (.66, 3.6), -14, 1.12)
    area((2.4, -5.6, 3.4), (-.3, -.4, .6), 1.6, 150)
    area((-1.9, 1.6, 1.8), (-.5, -.4, .7), .4, 40, sy=1.6)
    world('#AEB4BC', .10)

SCENES = dict(hoteluri=hoteluri, clinici=clinici, logistica=logistica)
VIEW = dict(
    hoteluri=dict(wide=((.35, -5.9, 1.42), (.62, 0, 1.16), 27), card=((-.05, -5.2, 1.36), (1.25, 0, 1.02), 40)),
    clinici=dict(wide=((-.15, -5.6, 1.45), (-.05, 0, 1.18), 27), card=((.45, -5.2, 1.36), (.30, 0, 1.02), 40)),
    logistica=dict(wide=((-.10, -5.4, 1.30), (-.18, 0, 1.22), 26), card=((.15, -5.4, 1.30), (-.08, 0, 1.14), 36)),
)

def scena(name, kind):
    SCENES[name]()
    loc, target, lens = VIEW[name][kind]
    look(loc, target, lens)
    render(16 / 9 if kind == 'wide' else 4 / 5, exposure=dict(hoteluri=-.15, clinici=-.62, logistica=.15)[name])

JOBS = {}
for k in ('desktop', 'mobil'):
    JOBS['hero-' + k] = lambda k=k: hero(k)
    JOBS['hero-' + k + '-rece'] = lambda k=k: hero(k, lit=False)
    JOBS['hero-' + k + '-roboti'] = lambda k=k: hero(k, only_robots=True)

def studio():
    f = finish(mesh('padlo', [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], False), 'clay')
    f.is_shadow_catcher = True
    area((-3.2, -3.6, 4.2), (0, 0, .5), 2.2, 215)
    area((3.4, -.4, 1.5), (0, 0, .6), .6, 46, sy=3)
    area((-2.6, 1.8, 2.0), (0, 0, .7), .5, 60, sy=3)
    area((1.6, 3.2, 3.8), (0, 0, .7), 2.6, 110)
    world('#F2F2F2', .34)

SIZE = dict(livrare=1, transport=1.16, curatenie=1.18, asistenta=.94, inspectie=1, componente=2.0)
TURN = dict(transport=-34, componente=-24)

def cutout(kind):
    studio()
    robot(kind, (0, 0), TURN.get(kind, -26), SIZE[kind])
    camera((0, 0, .62), 9, 8, 0, 185)          # azonos kamera és padlóvonal minden termékhez
    render(1.0, True)

def turntable(kind, n=36):
    """360 fokos nézet: a robot fordul, a fény és a kamera áll. A képkockákat a kepek.py fűzi egy lapba."""
    studio()
    g = robot(kind, (0, 0), 0, SIZE[kind])
    camera((0, 0, .62), 9, 8, 0, 185)
    setup(1.0, True)
    scene.render.use_persistent_data = True
    for i in range(n):
        g.rotation_euler[2] = math.radians(-26 - 360 * i / n)
        shoot(OUT.replace('.png', '-%02d.png' % i))

def dark_stage(route):
    M['cablu'] = glow('cablu', '#FFC21A', 1.3, 6)
    M['galben_fal'] = mat('galben_fal', '#FFCC00', .65)
    black_floor()
    cable(route, .015)
    world('#9A9A9A', .05)

def detaliu(part):
    dark_stage(serpentine([-2.4 + i * .36 for i in range(15)], lambda i: -1.5 + .3 * math.sin(i * .7), lambda i: 1.55))
    wave_wall(-4.2, 4.2, 3.0, 70, top=1.9, rise=.12)
    robot('livrare', (0, 0), -24, 1)
    area((-2.4, -3.4, 2.8), (0, 0, .8), 1.6, 120).visible_glossy = False
    area((2.6, -1.6, 1.8), (0, 0, .8), .5, 50, sy=2)
    area((0, .4, 5.4), (0, 3.1, .8), 9, 270, sy=1)
    if part == 'cap':
        look((-1.05, -2.35, 1.42), (.02, -.02, 1.06), 82, dof=(2.45, 1.1))
    else:
        look((-.98, -2.05, .42), (-.02, -.10, .25), 78, dof=(2.16, 1.0))
    render(1.0)

def video():
    dark_stage(rounded([(-9, 1.4), (-2.2, 1.4), (-.4, -.1), (2.4, -.1), (4.0, 1.4), (9, 1.4)], .9))
    wave_wall(-7, 7, 4.6, 120, top=1.7, rise=.05)
    robot('livrare', (.55, -.12), 36, 1)
    area((-2.4, -4.4, 3.2), (.4, 0, .8), 1.8, 170).visible_glossy = False
    area((3.6, -.6, 2.0), (.4, 0, .8), .5, 60, sy=2)
    area((0, 1.2, 6.4), (0, 4.8, .8), 13, 460, sy=1)
    look((-1.6, -5.6, .72), (.42, 0, .80), 60, dof=(5.9, .9))
    render(16 / 9)

def bucle(mobile=False):
    """Záró felület: fűtőszőnyeg felülről, egyetlen úton lévő robottal."""
    xs = [-7.2 + i * .52 for i in range(29)]
    dark_stage(serpentine(xs, lambda i: -1.75 + .5 * math.sin(i * .42), lambda i: 2.6 + .5 * math.sin(i * .5 + 1)))
    robot('curatenie' if mobile else 'livrare', (1.86 if not mobile else .3, -.6), -26, 1.15)
    area((-2.4, -3.4, 5.2), (1.6, -.4, .6), 1.6, 180).visible_glossy = False
    area((4.6, 1.6, 3.2), (1.8, -.4, .6), .6, 90, sy=2).visible_glossy = False
    if mobile:
        look((.3, -5.6, 5.6), (.3, -.25, 0), 50); render(1.0)
    else:
        look((0, -6.4, 5.4), (0, .05, 0), 46); render(2.5)

for k in ROBOT:
    JOBS['robot-' + k] = lambda k=k: cutout(k)
JOBS.update({'forog-livrare': lambda: turntable('livrare'), 'detaliu-cap': lambda: detaliu('cap'), 'detaliu-baza': lambda: detaliu('baza'),
             'video': video, 'bucle': bucle, 'bucle-mobil': lambda: bucle(True)})
for k in SCENES:
    JOBS['scena-' + k] = lambda k=k: scena(k, 'wide')
    JOBS['card-' + k] = lambda k=k: scena(k, 'card')

if __name__ == '__main__':
    JOBS[JOB]()
