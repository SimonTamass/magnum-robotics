"""MAGNUM ROBOTICS · design/v1 · koncepció-renderek.

Semleges, gyártóhoz nem köthető robotformák egy padlóra rajzolt alaprajzon.
Futtatás:  blender -b --factory-startup --python set.py -- <job> <kimenet.png> [szélesség] [minta]
Jobok: lásd JOBS a fájl végén.
"""
import bpy, bmesh, math, sys, json
from mathutils import Vector, Euler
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

def mat(name, color, rough=.4, metal=0, coat=0, emit=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = lin(color)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .15
    if emit:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = emit
    return m

AZUR, OCRU = '#1B45A6', '#F0A81C'
M = dict(
    shell=mat('shell', '#F1F3F3', .36, coat=.25),
    shell2=mat('shell2', '#D5DBDF', .42),
    glass=mat('glass', '#0A1024', .07, coat=.6),
    dark=mat('dark', '#1B2230', .5),
    rubber=mat('rubber', '#12151B', .75),
    steel=mat('steel', '#AEB6BD', .28, metal=1),
    azur=mat('azur', AZUR, .38, coat=.2),
    azur_l=mat('azur_l', '#5C84D6', .45),
    ocru=mat('ocru', OCRU, .4, emit=2.2),
    ocru_p=mat('ocru_p', OCRU, .5),
    ui=mat('ui', '#BFD2FA', .4, emit=1.1),
    clay=mat('clay', '#F4F5F3', .62),
    clay2=mat('clay2', '#DDE2E3', .62),
    floor_a=mat('floor_a', '#163C96', .5),
    line_a=mat('line_a', '#AFC5F5', .6),
    line_w=mat('line_w', '#FFFFFF', .6),
    floor_l=mat('floor_l', '#CBD5DF', .5),
    line_l=mat('line_l', AZUR, .55),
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
    """Közös talp: sötét padlórés, alsó héj, szenzorsáv, felső héj."""
    pill(w * .9, d * .9, .05, r * .9, 'rubber', p, (0, 0, .006), e=.006)
    b = h * band
    pill(w, d, b - .035, r, 'shell', p, (0, 0, .035), e=.014)
    pill(w * .972, d * .972, .03, r * .97, 'glass', p, (0, 0, b - .004), e=.002)
    pill(w, d, h - b - .022, r, 'shell', p, (0, 0, b + .022), e=.02)

def screen(p, w, h, t, r, loc, tilt, frame='shell', ui=None):
    """Döntött kijelző; loc = az alsó él közepe."""
    g = empty(loc)
    g.parent = p
    g.rotation_euler = (math.radians(-tilt), 0, 0)
    pill(w, h, t, r, frame, g, (0, t / 2, h / 2), (math.radians(90), 0, 0), e=t * .42)
    pill(w - .026, h - .026, .006, max(r - .012, .004), 'glass', g, (0, -t / 2 + .003, h / 2), (math.radians(90), 0, 0), e=.002)
    for (x, z, uw, uh, m) in ui or []:
        pill(uw, uh, .002, min(uw, uh) * .28, m, g, (x, -t / 2 - .0035, z), (math.radians(90), 0, 0), e=.0006)
    return g

def livrare(p, lids=False):
    base(p, .50, .56, .22, .17)
    for s in (-1, 1):
        pill(.034, .34, .86, .016, 'shell', p, (s * .222, .02, .205), e=.012)
    pill(.41, .03, .84, .012, 'shell2', p, (0, .172, .205), e=.006)
    for z in (.33, .56, .79):
        pill(.425, .37, .02, .035, 'dark', p, (0, -.012, z), e=.006)
        pill(.395, .34, .012, .03, 'azur', p, (0, -.012, z + .0165), e=.004)
    pill(.478, .36, .055, .06, 'shell', p, (0, .015, 1.045), e=.022)
    screen(p, .36, .205, .045, .05, (0, .0, 1.105), 16,
           ui=[(-.085, .118, .10, .016, 'ui'), (-.055, .086, .16, .016, 'ui'), (.115, .102, .044, .044, 'ocru')])
    pill(.12, .012, .012, .005, 'ocru', p, (0, -.283, .165), e=.003)

def transport(p, load=True):
    base(p, .66, .92, .25, .11)
    pill(.60, .86, .02, .07, 'dark', p, (0, 0, .25), e=.006)
    pill(.14, .012, .012, .005, 'ocru', p, (0, -.463, .19), e=.003)
    if load:
        def tote(x, y, z, w, d, h, m, rot=0):
            g = empty((x, y, z), rot)
            g.parent = p
            pill(w, d, h, .025, m, g, e=.008, taper=1.04)
            pill(w * 1.09, d * 1.09, .03, .03, 'shell2' if m == 'azur' else 'azur', g, (0, 0, h - .004), e=.007)
            pill(.13, .012, .03, .005, 'glass', g, (0, -d / 2 * 1.02, h * .62), e=.003)
        tote(0, -.2, .27, .50, .34, .26, 'azur')
        tote(0, .2, .27, .50, .34, .26, 'shell')
        tote(-.01, .16, .556, .46, .32, .20, 'azur', 4)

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
    pill(.648, .808, .034, .168, 'glass', p, (0, 0, .20), e=.004)
    pill(.36, .30, .014, .06, 'azur', p, (0, .13, .681), e=.005)
    screen(p, .22, .15, .03, .03, (0, -.06, .665), 34, ui=[(-.03, .085, .09, .013, 'ui'), (.06, .072, .034, .034, 'ocru')])
    for s in (-1, 1):
        cyl(.115, .03, 'azur_l', p, (s * .30, -.36, .012))
        cyl(.05, .05, 'dark', p, (s * .30, -.36, .03))
    tube([(-.22, .36, .55), (-.22, .47, .72), (-.20, .50, .80), (0, .505, .815), (.20, .50, .80), (.22, .47, .72), (.22, .36, .55)], .014, 'dark', p)
    pill(.14, .012, .012, .005, 'ocru', p, (0, -.401, .155), e=.003)

def asistenta(p):
    base(p, .46, .46, .17, .2299)
    rs = []
    for z, w, d, r, oy in [(.16, .26, .22, .10, .02), (.18, .225, .18, .085, .025), (.24, .20, .145, .07, .03), (.45, .185, .12, .058, .034),
                           (.78, .175, .105, .05, .036), (.93, .175, .10, .048, .036), (.95, .16, .09, .04, .036)]:
        rs.append(ring(w, d, r, z, 0, oy))
    loft(rs, 'shell', p)
    pill(.05, .012, .50, .006, 'azur', p, (0, -.026, .32), e=.003)
    screen(p, .44, .60, .05, .055, (0, -.045, .80), 17,
           ui=[(-.07, .50, .22, .022, 'ui'), (-.105, .455, .15, .016, 'ui'),
               (-.095, .32, .15, .15, 'azur'), (.095, .32, .15, .15, 'azur'),
               (-.095, .135, .15, .15, 'azur'), (.095, .135, .15, .15, 'ocru')])
    pill(.12, .012, .012, .005, 'ocru', p, (0, -.232, .13), e=.003)

def inspectie(p):
    for sx in (-1, 1):
        for y in (-.22, .22):
            cyl(.105, .085, 'rubber', p, (sx * .235 - .0425 if sx > 0 else sx * .235 - .0425, y, .105), (0, math.radians(90), 0), e=.016)
            cyl(.05, .09, 'steel', p, (sx * .235 - .045, y, .105), (0, math.radians(90), 0), e=.004)
    pill(.36, .66, .13, .07, 'shell', p, (0, 0, .085), e=.02)
    pill(.352, .652, .026, .068, 'glass', p, (0, 0, .205), e=.002)
    pill(.36, .66, .05, .07, 'shell', p, (0, 0, .228), e=.018)
    pill(.20, .20, .03, .05, 'dark', p, (0, .10, .275), e=.008)
    cyl(.030, .46, 'shell', p, (0, .10, .30))
    cyl(.020, .38, 'steel', p, (0, .10, .74))
    cyl(.036, .03, 'azur', p, (0, .10, .745))
    pill(.10, .10, .05, .03, 'dark', p, (0, .10, 1.10), e=.01)
    for s in (-1, 1):
        pill(.018, .07, .15, .008, 'shell2', p, (s * .098, .10, 1.13), e=.006)
    pill(.20, .012, .02, .004, 'shell2', p, (0, .10, 1.13), e=.004)
    pill(.165, .17, .145, .055, 'shell', p, (0, .09, 1.155), e=.03)
    cyl(.054, .03, 'dark', p, (0, .02, 1.228), (math.radians(90), 0, 0))
    cyl(.043, .034, 'glass', p, (0, .02, 1.228), (math.radians(90), 0, 0), e=.012)
    pill(.03, .008, .008, .003, 'ocru', p, (0, .004, 1.168), e=.002)
    pill(.12, .012, .012, .005, 'ocru', p, (0, -.332, .165), e=.003)

def componente(p):
    pill(.40, .30, .035, .03, 'steel', p, (0, .02, 0), e=.006)
    for s in (-1, 1):
        pill(.035, .20, .33, .012, 'steel', p, (s * .182, .04, .02), e=.006)
        cyl(.032, .02, 'dark', p, (s * .2 - (.0 if s > 0 else .02), .02, .27), (0, math.radians(90), 0), e=.004)
        cyl(.022, .012, 'steel', p, (s * .155, -.09, .034), e=.003)
    pill(.325, .30, .33, .06, 'shell', p, (0, .02, .105), e=.03)
    pill(.329, .304, .05, .062, 'azur', p, (0, .02, .155), e=.004)
    cyl(.108, .03, 'dark', p, (0, -.115, .315), (math.radians(90), 0, 0), e=.008)
    cyl(.090, .038, 'glass', p, (0, -.115, .315), (math.radians(90), 0, 0), e=.03)
    cyl(.046, .042, 'azur', p, (0, -.1145, .315), (math.radians(90), 0, 0), e=.012)
    cyl(.012, .012, 'ocru', p, (.118, -.127, .405), (math.radians(90), 0, 0), e=.004)
    cyl(.028, .05, 'dark', p, (.06, .19, .22), (math.radians(-90), 0, 0))
    tube([(.06, .22, .22), (.06, .36, .22), (.09, .42, .10), (.20, .42, .012), (.27, .32, .012), (.30, .22, .012)], .013, 'dark', p)

ROBOT = dict(livrare=livrare, transport=transport, curatenie=curatenie, asistenta=asistenta, inspectie=inspectie, componente=componente)

def robot(kind, loc=(0, 0), rot=0, s=1, **kw):
    g = empty((loc[0], loc[1], 0), rot, s)
    ROBOT[kind](g, **kw)
    return g

# ---------- alaprajz ----------
def bar(x1, y1, x2, y2, m, t=.03, h=.004, z=0):
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy)
    g = empty(((x1 + x2) / 2, (y1 + y2) / 2, z), math.degrees(math.atan2(dy, dx)))
    return pill(L + t, t, h, .0008, m, g, e=min(.0006, h * .2), es=1)

def wall(x1, y1, x2, y2, m='clay', t=.10, h=.16):
    dx, dy = x2 - x1, y2 - y1
    g = empty(((x1 + x2) / 2, (y1 + y2) / 2, 0), math.degrees(math.atan2(dy, dx)))
    return pill(math.hypot(dx, dy) + t, t, h, .002, m, g, e=.004, es=2)

def arc(cx, cy, r, a0, a1, m, t=.014, h=.004, n=40):
    vs, fs = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        for rr in (r - t / 2, r + t / 2):
            vs.append((cx + rr * math.cos(a), cy + rr * math.sin(a), h))
    for i in range(n):
        fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    return finish(mesh('arc', vs, fs, False), m)

def path(points, m, t=.05, r=.35, h=.006):
    """Lekerekített sarkú útvonal a padlón."""
    P = [Vector(p) for p in points]
    line = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = (a - b).normalized(), (c - b).normalized()
        s, e = b + u * r, b + v * r
        for i in range(13):
            q = i / 12
            line.append(s * (1 - q) ** 2 + b * 2 * q * (1 - q) + e * q * q)
    line.append(P[-1])
    vs, fs = [], []
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        nrm = Vector((-d.y, d.x)) * t / 2
        vs += [(p.x + nrm.x, p.y + nrm.y, h), (p.x - nrm.x, p.y - nrm.y, h)]
    for i in range(len(line) - 1):
        fs.append((2 * i + 1, 2 * i + 3, 2 * i + 2, 2 * i))
    return finish(mesh('path', vs, fs, False), m)

def stop(x, y, m='line_l', r=.13, inner='line_w', z=.007):
    cyl(r, .004, m, None, (x, y, z), e=.001)
    cyl(r * .52, .004, inner, None, (x, y, z + .003), e=.001)

def door(x, y, r, a0, a1, m):
    a = math.radians(a1)
    bar(x, y, x + r * math.cos(a), y + r * math.sin(a), m, .02)
    arc(x, y, r, a0, a1, m)

def floor(m, size=60):
    return finish(mesh('floor', [(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)], False), m)

# ---------- fény, kamera, render ----------
def area(loc, target, size, power, color='#FFFFFF', sy=None):
    li = bpy.data.lights.new('a', 'AREA')
    li.shape, li.size, li.size_y, li.energy = 'RECTANGLE', size, sy or size, power
    li.color = lin(color)[:3]
    ob = bpy.data.objects.new('a', li)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def world(color, strength):
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = lin(color), strength

def camera(target, dist, elev, azim, lens, shift=(0, 0)):
    c = bpy.data.cameras.new('c')
    ob = bpy.data.objects.new('c', c)
    scene.collection.objects.link(ob)
    e, a = math.radians(elev), math.radians(azim)
    t = Vector(target)
    ob.location = t + dist * Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    ob.rotation_euler = (t - ob.location).to_track_quat('-Z', 'Y').to_euler()
    c.lens, c.shift_x, c.shift_y, c.clip_end = lens, *shift, 200
    scene.camera = ob
    return ob

def render(aspect, transparent=False, exposure=0):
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
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces = 6, 4, 4
    r.film_transparent = transparent
    r.resolution_x, r.resolution_y, r.resolution_percentage = WIDTH, round(WIDTH / aspect), 100
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.exposure = exposure
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    r.filepath = OUT
    bpy.ops.render.render(write_still=True)

def project(points):
    """HTML-feliratok helye százalékban: a szöveg nem kerül a képbe, így fordítható."""
    bpy.context.view_layer.update()
    out = {}
    for k, p in points.items():
        v = world_to_camera_view(scene, scene.camera, Vector(p))
        out[k] = [round(v.x * 100, 2), round((1 - v.y) * 100, 2)]
    print('LABELS', JOB, json.dumps(out, ensure_ascii=False))

# ---------- jobok ----------
def matte_screen():
    """A fényes kijelzőt a felületi lámpák kiszürkítenék."""
    glass = M['glass'].node_tree.nodes['Principled BSDF']
    for key, value in (('Roughness', .5), ('Coat Weight', 0), ('Specular IOR Level', .08)):
        glass.inputs[key].default_value = value

def cutout(kind):
    matte_screen()
    f = floor('clay')
    f.is_shadow_catcher = True
    size = dict(livrare=1, transport=1.16, curatenie=1.18, asistenta=.94, inspectie=1, componente=2.0)[kind]
    robot(kind, (0, 0), dict(transport=-34, componente=-24).get(kind, -28), size)
    # azonos kamera és padlóvonal minden termékhez (a talp a kép 86%-ánál)
    camera((0, 0, .62), 9, 9, 0, 185)
    area((-3.4, -3.2, 4.4), (0, 0, .5), 2.6, 205)
    area((3.6, -.6, 1.6), (0, 0, .6), .8, 26, sy=3)
    area((1.8, 3.2, 3.8), (0, 0, .7), 2.6, 95)
    world('#DCE6F6', .40)
    render(1.0, True)

def hero(mobile=False):
    matte_screen()
    floor('floor_a')
    w, t = 'line_w', 'line_a'
    # Asztali képen a bal oldali fal nyitott, hogy ne keresztezze a címsort és a gombokat.
    left = [(-.72, -.75, -.72, 3.1)] if mobile else []
    for (a, b, c, d) in left + [(-.72, -6, -.72, -1.75), (-.72, 3.1, 7, 3.1),
                         (.86, 3.1, .86, 2.45), (.86, 1.55, .86, 1.45), (.86, 1.45, 2.35, 1.45), (3.2, 1.45, 7, 1.45),
                         (2.55, 1.45, 2.55, .75), (2.55, -.2, 2.55, -1.9), (-.72, -1.9, -.2, -1.9), (.86, -1.9, 7, -1.9)]:
        bar(a, b, c, d, w, .042)
    left = [(-.84, -.75, -.84, 3.22)] if mobile else []
    for (a, b, c, d) in left + [(-.84, -6, -.84, -1.75), (-.84, 3.22, 7, 3.22)]:
        bar(a, b, c, d, t, .012)
    door(-.72, -1.75, 1.0, 90, 0, t)
    door(.86, 2.45, .9, 270, 360, t)
    door(2.55, -.2, .95, 90, 180, t)
    door(-.2, -1.9, 1.06, 0, -90, t)
    path([(.33, -8), (.33, .98), (1.52, .98)], w, .05, .3)
    path([(.33, -6), (.33, -.78), (1.5, -.78)], w, .05, .3)
    stop(.33, -1.32, w, .095, 'ocru_p')
    robot('livrare', (.33, .02), -16)
    robot('asistenta', (1.62, .98), -14)
    robot('curatenie', (1.58, -.78), -22)
    area((-4, -4.2, 6), (.8, 0, .3), 3.4, 430)
    area((5.5, 1.5, 3), (1, 0, .5), 1.6, 120, sy=3)
    area((0, 6, 5), (1, 0, .5), 4, 190)
    world('#D6E2FF', .36)
    if mobile:
        camera((.98, .05, .50), 13.5, 23, 13, 150)
        render(1.0)
    else:
        camera((-.12, .0, .52), 13.5, 20, 13, 108)
        render(1.9)

def light_scene():
    floor('floor_l')
    area((-5, -5, 7.5), (0, 0, .2), 2.8, 700)
    area((6, -1, 4.5), (0, 0, .4), 2, 90)
    area((0, 7, 5), (0, 0, .4), 5, 260)
    world('#D6E2F6', .32)

def chair(x, y, rot, m='clay'):
    g = empty((x, y, 0), rot)
    pill(.42, .42, .05, .08, m, g, (0, 0, .42), e=.018)
    pill(.42, .05, .40, .02, m, g, (0, .20, .46), e=.018)
    pill(.30, .30, .42, .03, 'clay2', g, (0, 0, 0), e=.01)

def table(x, y, r=.45):
    cyl(r, .04, 'clay', None, (x, y, .70), e=.015)
    cyl(.04, .70, 'clay2', None, (x, y, 0))
    cyl(.24, .025, 'clay2', None, (x, y, 0))

def desk(x, y, w, d, rot=0, h=1.0, top='azur'):
    g = empty((x, y, 0), rot)
    pill(w, d, h, .06, 'clay', g, e=.012)
    pill(w + .08, d + .08, .045, .08, top, g, (0, 0, h), e=.012)

def hoteluri():
    light_scene()
    for w in [(-3.6, 2.7, 3.9, 2.7), (-3.6, 2.7, -3.6, -.1), (-3.6, -1.2, -3.6, -2.5), (-3.6, -2.5, -.2, -2.5), (.9, -2.5, 3.9, -2.5), (3.9, 2.7, 3.9, -2.5),
              (-1.35, 2.7, -1.35, 1.75), (-1.35, .8, -1.35, .55), (-3.6, .55, -1.35, .55), (1.25, 2.7, 1.25, 1.05), (1.25, .05, 1.25, -.75), (1.25, -1.75, 1.25, -2.5)]:
        wall(*w)
    door(-1.35, 1.75, .92, 270, 180, 'line_l'); door(1.25, .05, .98, 90, 0, 'line_l'); door(-.2, -2.5, 1.0, 0, -90, 'line_l')
    path([(-2.6, 1.28), (-.55, 1.28), (-.55, -.2), (.4, -.2), (.4, .55), (2.45, .55)], 'line_l', .06, .3)
    stop(-2.6, 1.28, inner='line_w'); stop(2.45, .55, inner='ocru_p')
    # bucătărie
    desk(-2.6, 2.3, 1.7, .5, 0, .9); desk(-3.25, 1.55, .5, .9, 0, .9, 'clay2')
    # recepție
    desk(.1, 2.05, 1.5, .5, 0, 1.05)
    chair(-2.9, -.45, 20, 'azur_l'); chair(-2.9, -1.6, 160, 'azur_l'); table(-2.95, -1.02, .32)
    # sală
    for (x, y) in [(2.2, 1.85), (3.2, 1.35), (2.3, -.75), (3.2, -1.55)]:
        table(x, y, .36)
        for a in (30, 150, 270):
            chair(x + .56 * math.cos(math.radians(a)), y + .56 * math.sin(math.radians(a)), a - 90)
    robot('livrare', (.4, -.02), -30, 1.05)
    robot('asistenta', (-1.0, -1.35), -20, 1.05)

def clinici():
    light_scene()
    for w in [(-3.8, 2.6, 3.8, 2.6), (-3.8, 2.6, -3.8, -2.5), (-3.8, -2.5, -.6, -2.5), (.6, -2.5, 3.8, -2.5), (3.8, 2.6, 3.8, -2.5),
              (-1.4, 2.6, -1.4, .55), (-3.8, .55, -2.9, .55), (-1.95, .55, -1.4, .55), (1.15, 2.6, 1.15, .55), (1.15, .55, 1.7, .55), (2.65, .55, 3.8, .55),
              (1.6, -2.5, 1.6, -1.7), (1.6, -.85, 1.6, -.6), (1.6, -.6, 3.8, -.6)]:
        wall(*w)
    door(-2.9, .55, .95, 0, 90, 'line_l'); door(2.65, .55, .95, 180, 90, 'line_l'); door(1.6, -.85, .85, 270, 360, 'line_l')
    path([(0, -3.6), (0, -.02), (-2.43, -.02), (-2.43, 1.15)], 'line_l', .06, .3)
    path([(0, -.02), (2.17, -.02), (2.17, 1.0)], 'line_l', .06, .3)
    stop(0, -1.9, inner='line_w'); stop(-2.43, 1.15, inner='ocru_p'); stop(2.17, 1.0, inner='line_w')
    def bed(x, y, rot):
        g = empty((x, y, 0), rot)
        pill(.72, 1.75, .12, .08, 'clay', g, (0, 0, .52), e=.03)
        pill(.6, 1.5, .5, .04, 'clay2', g, (0, 0, 0), e=.01)
        pill(.5, .32, .09, .08, 'azur_l', g, (0, .62, .64), e=.04)
    bed(-3.2, 1.75, 0); bed(3.2, 1.75, 0)
    desk(-1.85, 2.2, .5, .5, 0, .85, 'clay2'); desk(1.6, 2.2, .5, .5, 0, .85, 'clay2')
    desk(-.12, 1.85, 1.5, .5, 0, 1.05)
    for y in (-.95, -1.5, -2.05):
        chair(-3.35, y, 90, 'azur_l')
    desk(2.75, -2.1, 1.7, .5, 0, .9, 'clay2')
    robot('asistenta', (-.78, -.5), -22, 1.08)
    robot('livrare', (1.05, -.02), -34, 1.02)

def logistica():
    light_scene()
    for w in [(-4.2, 2.9, 4.2, 2.9), (-4.2, 2.9, -4.2, .1), (-4.2, -1.5, -4.2, -2.6), (-4.2, -2.6, 4.2, -2.6), (4.2, 2.9, 4.2, -2.6)]:
        wall(*w)
    def rack(x, y, L=2.3, seed=0):
        for sx in (-L / 2, 0, L / 2):
            for sy in (-.28, .28):
                pill(.05, .05, 1.55, .008, 'azur', None, (x + sx, y + sy, 0), e=.004)
        for k, z in enumerate((.12, .62, 1.12)):
            pill(L + .06, .62, .04, .01, 'clay2', None, (x, y, z), e=.004)
            for i in range(4):
                if (i * 7 + k * 5 + seed) % 6 == 0:
                    continue
                w = .40 + .06 * ((i + k + seed) % 3)
                h = .24 + .05 * ((i * 3 + k + seed) % 3)
                pill(w, .44, h, .012, ('clay', 'clay', 'azur_l')[(i + 2 * k + seed) % 3], None, (x - L / 2 + .3 + i * .56, y, z + .04), e=.008)
    rack(-1.9, 2.15, seed=1); rack(1.3, 2.15, seed=3); rack(1.3, .25, seed=4)
    path([(-6, -.7), (-2.6, -.7), (-2.6, 1.15), (3.3, 1.15), (3.3, -1.35), (.2, -1.35)], 'line_l', .06, .35)
    stop(-3.4, -.7, inner='line_w'); stop(3.3, .2, inner='ocru_p')
    for (x, y, h) in [(-3.6, -2.1, .3), (-3.0, -2.1, .42), (-3.55, 2.3, .36)]:
        pill(.5, .5, h, .012, 'clay', None, (x, y, 0), e=.008)
    robot('transport', (-.75, -1.05), -62, 1.05)
    robot('inspectie', (-1.45, 1.05), -70, 1.02)

SCENES = dict(hoteluri=hoteluri, clinici=clinici, logistica=logistica)
LABELS = dict(
    hoteluri={'bucatarie': (-2.6, 1.28, 0), 'receptie': (.1, 1.55, 0), 'sala': (2.45, .55, 0)},
    clinici={'receptie': (-.12, 1.4, 0), 'cabinet1': (-2.43, 1.15, 0), 'cabinet2': (2.17, 1.0, 0)},
    logistica={'receptie': (-3.4, -.7, 0), 'raft': (3.3, .2, 0), 'expediere': (.2, -1.35, 0)},
)

def scena(name, card=False):
    SCENES[name]()
    if card:
        t, lens = dict(hoteluri=((.02, -.18, .5), 146), clinici=((.12, -.12, .45), 142), logistica=((-1.05, .15, .5), 140))[name]
        camera(t, 17, 31, -20, lens)
        render(4 / 3)
    else:
        camera((.15, -.05, .25), 17, 38, -20, 78)
        project(LABELS[name])
        render(1.5)

def video():
    hoteluri()
    cam = camera((.62, .05, .62), 9, 13, -30, 105)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance, cam.data.dof.aperture_fstop = 8.6, .5
    render(16 / 9)

def detaliu():
    floor('floor_l')
    robot('livrare', (0, 0), -32)
    area((-3.4, -3.2, 4.4), (0, 0, .6), 2.6, 230)
    area((3.4, -1.2, 2.2), (0, 0, .8), .8, 30, sy=3)
    area((1, 3.4, 3), (0, 0, .7), 2.4, 160)
    world('#DCE6F6', .38)
    camera((-.02, -.05, .93), 4.2, 20, 4, 122)
    render(1.25)

JOBS = {'hero': hero, 'hero-mobil': lambda: hero(True), 'detaliu': detaliu,
        **{'robot-' + k: (lambda k=k: cutout(k)) for k in ROBOT},
        'video': video,
        **{'scena-' + k: (lambda k=k: scena(k)) for k in SCENES},
        **{'card-' + k: (lambda k=k: scena(k, True)) for k in SCENES}}
JOBS[JOB]()
