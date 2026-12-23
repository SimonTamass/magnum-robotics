"""MAGNUM ROBOTICS · design/v2 · közös 3D készlet: anyagok, robotok, fény, kamera.

Semleges, gyártóhoz nem köthető robotformák a Magnum fekete–sárga–fehér színeivel.
Futtatás:  blender -b --factory-startup --python jelenetek.py -- <job> <kimenet.png> [szélesség] [minta]
"""
import bpy, math, sys, json
from mathutils import Vector, Euler, Matrix
from bpy_extras.object_utils import world_to_camera_view

args = sys.argv[sys.argv.index('--') + 1:]
JOB, OUT = args[0], args[1]
WIDTH = int(args[2]) if len(args) > 2 else 800
SPP = int(args[3]) if len(args) > 3 else 64

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- anyagok ----------
def lin(hexa):
    h = hexa.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return (*out, 1)

def mat(name, color, rough=.4, metal=0, coat=0, emit=0, spec=.5, alpha=None, trans=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = lin(color)
    for key, value in (('Base Color', c), ('Roughness', rough), ('Metallic', metal), ('Coat Weight', coat), ('Coat Roughness', .12),
                       ('Specular IOR Level', spec), ('Transmission Weight', trans)):
        b.inputs[key].default_value = value
    if emit:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = emit
    return m

def glow(name, color, seen, cast):
    """Izzó anyag: a kamera a márkaszínt látja (seen), a környezet az erősebb fényt kapja (cast)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, em, lp, mr = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'), n.new('ShaderNodeLightPath'), n.new('ShaderNodeMapRange')
    em.inputs['Color'].default_value = lin(color)
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = cast, seen
    l.new(lp.outputs['Is Camera Ray'], mr.inputs['Value'])
    l.new(mr.outputs['Result'], em.inputs['Strength'])
    l.new(em.outputs['Emission'], out.inputs['Surface'])
    return m

def textured(name, build):
    """Eljárásos anyag: a build(nodes, links, bsdf) köti be a színt, az érdességet és a domborzatot."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    build(t.nodes, t.links, t.nodes['Principled BSDF'])
    return m

GALBEN = '#FDBE02'
M = dict(
    shell=mat('shell', '#F3F3F0', .3, coat=.35),
    shell2=mat('shell2', '#C9CAC8', .42),
    glass=mat('glass', '#050506', .5, spec=.08),
    piano=mat('piano', '#0A0A0B', .12, coat=.6),
    dark=mat('dark', '#1A1B1D', .42, coat=.15),
    rubber=mat('rubber', '#0E0E0F', .75),
    steel=mat('steel', '#B4B6B8', .26, metal=1),
    galben=mat('galben', GALBEN, .34, coat=.3),
    led=glow('led', '#FFC21A', 1.25, 7),
    ui=mat('ui', '#F4F4F2', .5, emit=1.0),
    ui_g=glow('ui_g', '#FFC21A', 1.1, 1.5),
    ui_d=mat('ui_d', '#2C2D30', .5, emit=.5),
    clay=mat('clay', '#F1F0EC', .6),
    clay2=mat('clay2', '#D3D2CD', .6),
)

# ---------- geometria ----------
def finish(ob, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    ob.data.materials.append(M[m])
    ob.location = loc
    ob.rotation_euler = Euler(rot)
    if parent:
        ob.parent = parent
    return ob

def mesh(name, verts, faces, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        w = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
    return ob

def ring(w, d, r, z, ox=0, oy=0, n=14):
    r = min(r, w / 2 - 1e-4, d / 2 - 1e-4)
    pts = []
    for k, (cx, cy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1):
            a = math.pi / 2 * (k + i / n)
            pts.append((ox + cx * (w / 2 - r) + r * math.cos(a), oy + cy * (d / 2 - r) + r * math.sin(a), z))
    return pts

def loft(rings, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = [tuple(reversed(range(n)))]
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return finish(mesh('loft', verts, faces), m, parent, loc, rot)

def pill(w, d, h, r, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), e=.01, taper=1.0, shift=0, es=6):
    """Lekerekített hasáb. loc = az alj közepe; e = élsugár; taper = felső méretarány."""
    rs = []
    for i in range(es + 1):
        a = math.pi / 2 * i / es
        k = e * (1 - math.sin(a))
        rs.append(ring(w - 2 * k, d - 2 * k, max(r - k, .001), e * (1 - math.cos(a))))
    tw, td = w * taper, d * taper
    for i in range(es + 1):
        a = math.pi / 2 * i / es
        k = e * (1 - math.cos(a))
        rs.append(ring(tw - 2 * k, td - 2 * k, max(r * taper - k, .001), h - e + e * math.sin(a), 0, shift))
    return loft(rs, m, parent, loc, rot)

def cyl(r, h, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), e=.004):
    return pill(2 * r, 2 * r, h, r, m, parent, loc, rot, e)

def empty(loc=(0, 0, 0), rot=0, s=1):
    o = bpy.data.objects.new('grp', None)
    scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.scale = loc, (0, 0, math.radians(rot)), (s, s, s)
    return o

def tube(points, r, m, parent=None):
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r, 6
    sp = cu.splines.new('NURBS')
    sp.points.add(len(points) - 1)
    for p, c in zip(sp.points, points):
        p.co = (*c, 1)
    sp.use_endpoint_u, sp.order_u = True, 4
    ob = bpy.data.objects.new('tube', cu)
    scene.collection.objects.link(ob)
    return finish(ob, m, parent)

# ---------- robotcsalád (előre = -Y) ----------
def base(p, w, d, h, r, band=.55):
    """Közös talp: sötét padlórés, izzó alsó él, alsó héj, szenzorsáv, felső héj."""
    pill(w * .88, d * .88, .05, r * .9, 'rubber', p, (0, 0, .004), e=.006)
    pill(w * .955, d * .955, .012, r * .955, 'led', p, (0, 0, .030), e=.003)
    b = h * band
    pill(w, d, b - .040, r, 'shell', p, (0, 0, .040), e=.013)
    pill(w * .966, d * .966, .034, r * .966, 'piano', p, (0, 0, b - .004), e=.002)
    pill(w, d, h - b - .026, r, 'shell', p, (0, 0, b + .026), e=.02)

def screen(p, w, h, t, r, loc, tilt, frame='dark', ui=None):
    """Döntött kijelző; loc = az alsó él közepe."""
    g = empty(loc)
    g.parent = p
    g.rotation_euler = (math.radians(-tilt), 0, 0)
    pill(w, h, t, r, frame, g, (0, t / 2, h / 2), (math.radians(90), 0, 0), e=t * .42)
    pill(w - .018, h - .018, .006, max(r - .009, .004), 'glass', g, (0, -t / 2 + .003, h / 2), (math.radians(90), 0, 0), e=.002)
    for (x, z, uw, uh, m) in ui or []:
        pill(uw, uh, .002, min(uw, uh) * .28, m, g, (x, -t / 2 - .0035, z), (math.radians(90), 0, 0), e=.0006)
    return g

def eyes(z, x=.052, r=.030):
    return [(-x, z, r, r * 1.7, 'ui'), (x, z, r, r * 1.7, 'ui')]

def livrare(p, items=True):
    base(p, .50, .56, .22, .17)
    for s in (-1, 1):
        pill(.040, .37, .87, .018, 'shell', p, (s * .223, .015, .205), e=.013)
        pill(.006, .33, .83, .003, 'dark', p, (s * .2015, .015, .225), e=.001)
        pill(.010, .006, .80, .003, 'led', p, (s * .223, -.171, .235), e=.001)
    pill(.41, .03, .85, .012, 'dark', p, (0, .180, .205), e=.006)
    for k, z in enumerate((.33, .56, .79)):
        pill(.418, .375, .020, .035, 'dark', p, (0, -.012, z), e=.006)
        pill(.400, .355, .010, .03, 'galben', p, (0, -.012, z + .0165), e=.003)
        pill(.372, .327, .004, .025, 'dark', p, (0, -.012, z + .0245), e=.001)
    if items:
        for (x, y, w, d, h) in [(-.085, -.02, .17, .22, .045), (-.085, -.02, .165, .215, .042)]:
            pill(w, d, h, .02, 'shell', p, (x, y, .3585 + (.047 if h < .045 else 0)), e=.016)
        cyl(.034, .125, 'piano', p, (.085, -.05, .3585), e=.012); cyl(.014, .05, 'galben', p, (.085, -.05, .4835), e=.004)
        cyl(.034, .125, 'piano', p, (.10, .07, .3585), e=.012); cyl(.014, .05, 'galben', p, (.10, .07, .4835), e=.004)
        pill(.24, .21, .085, .02, 'shell', p, (-.045, 0, .5885), e=.006)
        pill(.05, .213, .087, .002, 'galben', p, (-.045, 0, .5885), e=.001)
        cyl(.095, .012, 'shell', p, (-.075, -.02, .8185), e=.005); cyl(.040, .060, 'shell', p, (-.075, -.02, .829), e=.012)
        cyl(.095, .012, 'shell', p, (.105, .02, .8185), e=.005); cyl(.040, .060, 'shell', p, (.105, .02, .829), e=.012)
    pill(.484, .385, .055, .065, 'shell', p, (0, .010, 1.055), e=.022)
    pill(.10, .10, .035, .049, 'piano', p, (0, .08, 1.104), e=.012)
    screen(p, .36, .215, .046, .05, (0, -.02, 1.112), 14, ui=eyes(.118) + [(0, .052, .10, .010, 'ui_g')])
    pill(.20, .012, .014, .006, 'led', p, (0, -.281, .172), e=.003)

def transport(p, load=True):
    base(p, .66, .92, .25, .11)
    pill(.60, .86, .02, .07, 'dark', p, (0, 0, .25), e=.006)
    pill(.30, .012, .014, .006, 'led', p, (0, -.461, .195), e=.003)
    for s in (-1, 1):
        pill(.012, .5, .014, .005, 'led', p, (s * .331, 0, .195), e=.003)
    if load:
        def tote(x, y, z, w, d, h, m, lid, rot=0):
            g = empty((x, y, z), rot)
            g.parent = p
            pill(w, d, h, .025, m, g, e=.008, taper=1.04)
            pill(w * 1.09, d * 1.09, .03, .03, lid, g, (0, 0, h - .004), e=.007)
            pill(.13, .012, .03, .005, 'rubber', g, (0, -d / 2 * 1.02, h * .62), e=.003)
            for k in (-.36, .36):
                pill(.016, .010, h * .8, .004, m, g, (w * k, -d / 2 * 1.02, h * .08), e=.003)
        tote(0, -.2, .27, .50, .34, .26, 'galben', 'dark')
        tote(0, .2, .27, .50, .34, .26, 'dark', 'galben')
        tote(-.01, .16, .556, .46, .32, .20, 'galben', 'dark', 4)

def curatenie(p):
    pill(.66, .74, .05, .12, 'rubber', p, (0, .0, .012), e=.01)
    pill(.70, .36, .085, .10, 'dark', p, (0, -.23, .03), e=.02)
    rs = []
    prof = [(.075, .60, .76, .15, 0), (.085, .625, .785, .16, 0), (.11, .64, .80, .165, 0), (.24, .64, .80, .165, 0),
            (.34, .635, .775, .165, .01), (.44, .62, .72, .165, .035), (.53, .60, .65, .165, .066), (.60, .57, .58, .16, .092),
            (.64, .545, .54, .15, .106), (.665, .515, .505, .14, .113), (.68, .47, .46, .12, .118), (.684, .43, .42, .10, .12)]
    for z, w, d, r, oy in prof:
        rs.append(ring(w, d, r, z, 0, oy))
    loft(rs, 'shell', p)
    pill(.648, .808, .040, .168, 'piano', p, (0, 0, .20), e=.004)
    pill(.36, .30, .014, .06, 'dark', p, (0, .13, .681), e=.005)
    pill(.30, .24, .012, .05, 'galben', p, (0, .13, .690), e=.004)
    screen(p, .24, .16, .03, .03, (0, -.07, .660), 34, ui=eyes(.088, .040, .022) + [(0, .040, .07, .008, 'ui_g')])
    for s in (-1, 1):
        cyl(.125, .03, 'galben', p, (s * .30, -.37, .010))
        cyl(.05, .05, 'dark', p, (s * .30, -.37, .03))
    tube([(-.22, .36, .55), (-.22, .47, .72), (-.20, .50, .80), (0, .505, .815), (.20, .50, .80), (.22, .47, .72), (.22, .36, .55)], .015, 'dark', p)
    pill(.34, .012, .014, .006, 'led', p, (0, -.401, .150), e=.003)

def asistenta(p):
    base(p, .46, .46, .17, .2299)
    rs = []
    for z, w, d, r, oy in [(.16, .26, .22, .10, .02), (.18, .225, .18, .085, .025), (.24, .20, .145, .07, .03), (.45, .185, .12, .058, .034),
                           (.78, .175, .105, .05, .036), (.93, .175, .10, .048, .036), (.95, .16, .09, .04, .036)]:
        rs.append(ring(w, d, r, z, 0, oy))
    loft(rs, 'dark', p)
    pill(.014, .010, .54, .004, 'led', p, (0, -.026, .29), e=.002)
    screen(p, .44, .62, .05, .055, (0, -.045, .80), 17, frame='shell',
           ui=eyes(.505, .058, .034) + [(0, .425, .36, .004, 'ui_d'),
               (-.095, .315, .165, .15, 'ui_g'), (.095, .315, .165, .15, 'ui_d'),
               (-.095, .135, .165, .15, 'ui_d'), (.095, .135, .165, .15, 'ui_d'),
               (-.13, .275, .07, .010, 'glass'), (.06, .275, .07, .010, 'ui'), (-.13, .095, .07, .010, 'ui'), (.06, .095, .07, .010, 'ui')])
    pill(.16, .012, .014, .006, 'led', p, (0, -.231, .13), e=.003)

def inspectie(p):
    for sx in (-1, 1):
        for y in (-.22, .22):
            cyl(.105, .085, 'rubber', p, (sx * .235 - .0425, y, .105), (0, math.radians(90), 0), e=.016)
            cyl(.05, .09, 'galben', p, (sx * .235 - .045, y, .105), (0, math.radians(90), 0), e=.004)
    pill(.36, .66, .13, .07, 'shell', p, (0, 0, .085), e=.02)
    pill(.352, .652, .026, .068, 'piano', p, (0, 0, .205), e=.002)
    pill(.36, .66, .05, .07, 'shell', p, (0, 0, .228), e=.018)
    pill(.26, .30, .012, .05, 'dark', p, (0, -.14, .276), e=.004)
    pill(.20, .20, .03, .05, 'dark', p, (0, .10, .275), e=.008)
    cyl(.030, .46, 'dark', p, (0, .10, .30))
    cyl(.020, .38, 'steel', p, (0, .10, .74))
    cyl(.036, .03, 'galben', p, (0, .10, .745))
    pill(.10, .10, .05, .03, 'dark', p, (0, .10, 1.10), e=.01)
    for s in (-1, 1):
        pill(.018, .07, .15, .008, 'dark', p, (s * .098, .10, 1.13), e=.006)
    pill(.20, .012, .02, .004, 'dark', p, (0, .10, 1.13), e=.004)
    pill(.165, .17, .145, .055, 'shell', p, (0, .09, 1.155), e=.03)
    cyl(.058, .03, 'dark', p, (0, .02, 1.228), (math.radians(90), 0, 0))
    cyl(.049, .032, 'led', p, (0, .02, 1.228), (math.radians(90), 0, 0), e=.002)
    cyl(.043, .036, 'piano', p, (0, .02, 1.228), (math.radians(90), 0, 0), e=.012)
    pill(.20, .012, .014, .006, 'led', p, (0, -.331, .165), e=.003)

def componente(p):
    pill(.40, .30, .035, .03, 'dark', p, (0, .02, 0), e=.006)
    for s in (-1, 1):
        pill(.035, .20, .33, .012, 'dark', p, (s * .182, .04, .02), e=.006)
        cyl(.032, .02, 'galben', p, (s * .2 - (.0 if s > 0 else .02), .02, .27), (0, math.radians(90), 0), e=.004)
        cyl(.022, .012, 'steel', p, (s * .155, -.09, .034), e=.003)
    pill(.325, .30, .33, .06, 'shell', p, (0, .02, .105), e=.03)
    pill(.329, .304, .05, .062, 'galben', p, (0, .02, .155), e=.004)
    cyl(.108, .03, 'dark', p, (0, -.115, .315), (math.radians(90), 0, 0), e=.008)
    cyl(.096, .034, 'led', p, (0, -.115, .315), (math.radians(90), 0, 0), e=.002)
    cyl(.088, .040, 'piano', p, (0, -.115, .315), (math.radians(90), 0, 0), e=.03)
    cyl(.042, .044, 'dark', p, (0, -.1145, .315), (math.radians(90), 0, 0), e=.012)
    cyl(.012, .012, 'led', p, (.118, -.127, .405), (math.radians(90), 0, 0), e=.004)
    cyl(.028, .05, 'dark', p, (.06, .19, .22), (math.radians(-90), 0, 0))
    tube([(.06, .22, .22), (.06, .36, .22), (.09, .42, .10), (.20, .42, .012), (.27, .32, .012), (.30, .22, .012)], .013, 'galben', p)

ROBOT = dict(livrare=livrare, transport=transport, curatenie=curatenie, asistenta=asistenta, inspectie=inspectie, componente=componente)

def robot(kind, loc=(0, 0), rot=0, s=1, **kw):
    g = empty((loc[0], loc[1], 0), rot, s)
    ROBOT[kind](g, **kw)
    return g

# ---------- a fűtőkábel ----------
def cable(points, r=.016, m='cablu', z=.006):
    """Pontosan a megadott pontokon futó cső. A pontok a padló síkjában vannak."""
    cu = bpy.data.curves.new('cablu', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r, 5
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for q, c in zip(sp.points, points):
        q.co = (c[0], c[1], z, 1)
    ob = bpy.data.objects.new('cablu', cu)
    scene.collection.objects.link(ob)
    ob.data.materials.append(M[m])
    return ob

def rounded(points, r=.35, n=14):
    """Töröttvonal lekerekített sarkokkal."""
    P = [Vector(p) for p in points]
    line = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = (a - b), (c - b)
        q = min(r, u.length * .499, v.length * .499)
        s, e = b + u.normalized() * q, b + v.normalized() * q
        for i in range(n + 1):
            k = i / n
            line.append(s * (1 - k) ** 2 + b * 2 * k * (1 - k) + e * k * k)
    line.append(P[-1])
    return [tuple(p) for p in line]

def serpentine(xs, near, far, n=18):
    """Fűtőszőnyeg-hurkok: a szomszédos szálakat félkörök kötik össze. near(i), far(i) = a fordulók y helye."""
    pts, up = [], True
    for i, x in enumerate(xs):
        a, b = near(i), far(i)
        pts += [(x, a), (x, b)] if up else [(x, b), (x, a)]
        if i + 1 < len(xs):
            r, cx = (xs[i + 1] - x) / 2, (xs[i + 1] + x) / 2
            yy = b if up else a
            y2 = far(i + 1) if up else near(i + 1)
            for k in range(1, n):
                t = math.pi * k / n
                pts.append((cx - r * math.cos(t), yy + (y2 - yy) * (1 - math.cos(t)) / 2 + (r if up else -r) * math.sin(t)))
        up = not up
    return pts

# ---------- fény, kamera, render ----------
def area(loc, target, size, power, color='#FFFFFF', sy=None):
    li = bpy.data.lights.new('a', 'AREA')
    li.shape, li.size, li.size_y, li.energy = 'RECTANGLE', size, sy or size, power
    li.color = lin(color)[:3]
    ob = bpy.data.objects.new('a', li)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = False
    return ob

def sun(direction, power, angle=1.0, color='#FFE9C4'):
    li = bpy.data.lights.new('s', 'SUN')
    li.energy, li.angle, li.color = power, math.radians(angle), lin(color)[:3]
    ob = bpy.data.objects.new('s', li)
    scene.collection.objects.link(ob)
    ob.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()

def world(color, strength):
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin(color), strength

def look(loc, target, lens, shift=(0, 0), dof=None):
    c = bpy.data.cameras.new('c')
    ob = bpy.data.objects.new('c', c)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    c.lens, c.shift_x, c.shift_y, c.clip_end = lens, *shift, 200
    if dof:
        c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, dof[0], dof[1]
    scene.camera = ob
    return ob

def camera(target, dist, elev, azim, lens, shift=(0, 0)):
    e, a = math.radians(elev), math.radians(azim)
    return look(Vector(target) + dist * Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))), target, lens, shift)

def setup(aspect, transparent=False, exposure=0, glare=0):
    r = scene.render
    r.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    cy = scene.cycles
    cy.device, cy.samples, cy.use_adaptive_sampling, cy.adaptive_threshold = 'GPU', SPP, True, .02
    cy.use_denoising, cy.denoiser = True, 'OPENIMAGEDENOISE'
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 7, 4, 4, 6
    cy.sample_clamp_indirect = 8
    r.film_transparent = transparent
    r.resolution_x, r.resolution_y, r.resolution_percentage = WIDTH, round(WIDTH / aspect), 100
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.exposure = exposure
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    if glare:
        scene.use_nodes = True
        t = scene.node_tree
        rl, comp = t.nodes['Render Layers'], t.nodes['Composite']
        g = t.nodes.new('CompositorNodeGlare')
        g.glare_type, g.quality, g.threshold, g.size, g.mix = 'BLOOM' if 'BLOOM' in g.bl_rna.properties['glare_type'].enum_items else 'FOG_GLOW', 'HIGH', 1.2, 7, glare
        t.links.new(rl.outputs['Image'], g.inputs[0])
        t.links.new(g.outputs[0], comp.inputs['Image'])

def shoot(path=None):
    scene.render.filepath = path or OUT
    bpy.ops.render.render(write_still=True)

def render(aspect, transparent=False, exposure=0, glare=0):
    setup(aspect, transparent, exposure, glare)
    shoot()

def project(points, step=1):
    """3D pontok helye a képen, a kép szélességének ezrelékében. Ebből lesz az SVG-útvonal."""
    bpy.context.view_layer.update()
    k = scene.render.resolution_y / scene.render.resolution_x
    out = []
    for q in points[::step]:
        v = world_to_camera_view(scene, scene.camera, Vector(q))
        out.append([round(v.x * 1000, 1), round((1 - v.y) * 1000 * k, 1)])
    return out
