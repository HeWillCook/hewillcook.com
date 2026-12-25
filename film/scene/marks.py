# One small 3D scene for each mark on the timeline: something standing on the site's keys, lit in the site's blue. Each gets one accent, red or blue, on top of its real colors.
# blender -b -P marks.py -- <names|all> <width> <samples> <out>
import bpy, bmesh, math, os, random, sys, time
from mathutils import Vector, Matrix, Euler
A = sys.argv[sys.argv.index('--') + 1:]
HERE = os.path.dirname(os.path.abspath(__file__)); pi = math.pi
OUT = os.path.join(HERE, A[3]); os.makedirs(OUT, exist_ok=True)

def rgb(h, k=1.):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) * k for i in (1, 3, 5)) + (1,)

def mat(color='#888888', rough=.45, metal=0., emit=0., image=None, coat=0., bump=None):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if emit: b.inputs['Emission Color'].default_value = rgb(color); b.inputs['Emission Strength'].default_value = emit
    if image:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HERE, 'tex', image)); t.extension = 'EXTEND'
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if emit: nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    if bump:  # (kind, scale, strength)
        n = nt.nodes.new('ShaderNodeTexNoise' if bump[0] == 'noise' else 'ShaderNodeTexWave'); n.inputs['Scale'].default_value = bump[1]
        c = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['UV' if bump[0] == 'twist' else 'Object'], n.inputs['Vector'])
        if bump[0] == 'twist': n.bands_direction = 'DIAGONAL'
        u = nt.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump[2]; u.inputs['Distance'].default_value = .05
        nt.links.new(n.outputs[0], u.inputs['Height']); nt.links.new(u.outputs[0], b.inputs['Normal'])
    return m

COL = None
def add(name, data, loc=(0, 0, 0), rot=(0, 0, 0), m=None, parent=None):
    o = bpy.data.objects.new(name, data); COL.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: data.materials.append(m)
    if parent: o.parent = parent
    return o
def group(loc=(0, 0, 0), rot=(0, 0, 0), scale=1., parent=None):
    o = add('g', None, loc, rot, parent=parent); o.scale = (scale,) * 3; return o
def soft(o, w, n=3):
    if w:
        b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = n; b.limit_method = 'ANGLE'; b.angle_limit = .6
    for p in o.data.polygons: p.use_smooth = True
    e = o.modifiers.new('e', 'WEIGHTED_NORMAL'); e.keep_sharp = True
    return o
def box(size, loc=(0, 0, 0), m=None, bevel=.04, rot=(0, 0, 0), parent=None, taper=1.):
    me = bpy.data.meshes.new('box'); x, y, z = (s / 2 for s in size)
    v = [(sx * x * (taper if sz > 0 else 1), sy * y * (taper if sz > 0 else 1), sz * z) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    me.from_pydata(v, [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); me.update()
    return soft(add('box', me, loc, rot, m, parent), bevel)
def turn(profile, loc=(0, 0, 0), m=None, rot=(0, 0, 0), parent=None, n=64, sharp=.7):
    """A shape spun round z. `profile` is (radius, height), from the bottom up."""
    v, f, k = [], [], len(profile)
    for i in range(n):
        a = 2 * pi * i / n
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(n):
        for j in range(k - 1): a, b = i * k + j, (i + 1) % n * k + j; f.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new('turn'); me.from_pydata(v, [], f)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = add('turn', me, loc, rot, m, parent)
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=sharp)
    return o
def rod(r, h, loc=(0, 0, 0), m=None, bevel=.03, rot=(0, 0, 0), parent=None, n=48):
    c = min(bevel, r * .9, h / 2)
    return turn([(0, 0), (r - c, 0), (r, c), (r, h - c), (r - c, h), (0, h)], loc, m, rot, parent, n)
def ball(r, loc=(0, 0, 0), m=None, parent=None, squash=1.):
    return turn([(r * math.sin(pi * i / 24), -r * squash * math.cos(pi * i / 24)) for i in range(25)], loc, m, parent=parent, sharp=3)
def tube(points, r, m=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, closed=False, flat=None, smooth=True):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.resolution_u = 14
    s = c.splines.new('BEZIER' if smooth else 'POLY'); pts = s.bezier_points if smooth else s.points; pts.add(len(points) - 1)
    for p, q in zip(pts, points):
        p.co = q if smooth else (*q, 1)
        if smooth: p.handle_left_type = p.handle_right_type = 'AUTO'
    s.use_cyclic_u = closed
    if flat: c.extrude = flat; c.bevel_depth = r
    else: c.bevel_depth = r; c.bevel_resolution = 6
    c.use_fill_caps = True
    return add('tube', c, loc, rot, m, parent)
def text(s, size, loc, m, deep=.03, rot=(0, 0, 0), parent=None, bevel=.006):
    c = bpy.data.curves.new('text', 'FONT'); c.body = s; c.size = size; c.extrude = deep; c.bevel_depth = bevel; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    try: c.font = bpy.data.fonts.load(os.path.join(HERE, 'tex', 'font.ttf'))
    except Exception: pass
    return add('text', c, loc, rot, m, parent)
def screen(w, h, image, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, glow=1.):
    """A picture that gives off light, facing -y."""
    me = bpy.data.meshes.new('screen'); me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    u = me.uv_layers.new(); [setattr(u.data[i], 'uv', q) for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]
    return add('screen', me, loc, rot, mat('#000000', .25, emit=glow, image=image), parent)
def light(kind, loc, at, power, color, size=2.):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = rgb(color)[:3]
    if kind == 'AREA': l.size = size
    else: l.shadow_soft_size = size
    return add('l', l, loc, (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler())

BLUE, RED = '#3f7dff', '#e84438'
def base(seed, flat=2.6, look=(0, 0, 1.45), eye=(0, -12.4, 6.0), lens=58):
    global COL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; COL = sc.collection; R = random.Random(seed)
    w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = rgb('#1b2638'); w.node_tree.nodes['Background'].inputs[1].default_value = .5
    # The keys. Those under the object are level; the rest lie as they do on the site
    plain = [mat(c, r, coat=.25) for c, r in (('#242a35', .42), ('#1d222c', .5), ('#2c3340', .36))]; own = [mat(BLUE, .4, coat=.3)] * 5 + [mat(RED, .4, coat=.3)]
    lamp = mat('#6ea0ff', .3, emit=5.)
    for i in range(-15, 16):
        for j in range(-7, 24):
            x, y = i * 1.02, j * 1.02; d = math.hypot(x, y * 1.1)
            z = 0. if d < flat else -(.06 + .5 * R.random()) * min(1, (d - flat) / 1.6) + (.9 * max(0, d - 7) * .12)
            m = R.choice(own if d > flat and R.random() < .11 else plain)
            box((.94, .94, .9), (x, y, z - .45), m, .07, taper=.93)
            if d > flat and R.random() < .05: ball(.07, (x, y, z + .02), lamp)
    cam = bpy.data.cameras.new('c'); cam.lens = lens; cam.dof.use_dof = True; cam.dof.focus_distance = (Vector(eye) - Vector(look)).length; cam.dof.aperture_fstop = 1.6
    sc.camera = add('c', cam, eye, (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler())
    light('AREA', (-5.5, -5, 8), (0, 0, 1), 1150, '#e6eeff', 3.2)
    light('AREA', (6.5, 3.5, 4.5), (0, 0, 1.2), 1100, BLUE, 2.6)
    light('AREA', (-6, 5, 3), (0, 0, 1.5), 420, BLUE, 2.2)
    light('AREA', (2, -9, 2.5), (0, 0, 1.4), 260, '#ffeedd', 4)
    return R

# ---- The things ----
def high_school(c):
    g = group((0, .1, 0), (0, 0, -.3)); shell = mat('#c9c2b2', .55, bump=('noise', 60, .05)); dark = mat('#14161b', .4)
    box((3.5, 2.5, .5), (0, .3, .27), shell, .1, parent=g); box((3.3, 2.1, 2.75), (0, .3, 1.95), shell, .16, parent=g)
    box((2.75, .12, 2.05), (0, -.76, 2.08), dark, .12, parent=g); screen(2.45, 1.8, 'hello.png', (0, -.83, 2.08), parent=g, glow=2.4)
    box((.9, .06, .07), (.85, -.97, .33), dark, .02, parent=g); box((.16, .06, .1), (-1.35, -.97, .33), mat(c, .3, emit=4), .02, parent=g)
    k = group((0, -2.0, .16), (.09, 0, 0), parent=g); box((3.3, 1.15, .2), (0, 0, 0), shell, .06, parent=k); cap = mat('#e6e0d2', .5); pop = mat(c, .45)
    for r in range(4):
        for i in range(13):
            if r == 3 and 3 <= i <= 9: continue
            box((.205, .2, .14), (-1.41 + i * .235, .38 - r * .245, .15), pop if (r, i) in ((0, 0), (2, 12)) else cap, .03, parent=k, taper=.86)
    box((1.62, .2, .14), (0, .38 - 3 * .245, .15), cap, .03, parent=k, taper=.97)
def tree(x, y, s, m, trunk):
    rod(.13 * s, .7 * s, (x, y, 0), trunk)
    for i in range(4):
        r, z = (1.05 - i * .22) * s, (.5 + i * .62) * s
        turn([(0, z), (r, z), (r * .93, z + .1 * s), (r * .32, z + .82 * s), (0, z + 1.05 * s)], (x, y, 0), m, n=11, sharp=.2)
def camp(c):
    pine = mat('#2f6b45', .8, bump=('noise', 14, .5)); wood = mat('#6b4a30', .8, bump=('noise', 9, .4)); cloth = mat(c, .75, bump=('noise', 40, .08)); inside = mat('#5a2a14', .9)
    for x, y, s in ((-2.9, 1.7, 1.25), (-1.75, 2.9, 1.5), (2.7, 2.4, 1.4), (3.7, 1.0, 1.0)): tree(x, y, s, pine, wood)
    g = group((-.75, .5, 0), (0, 0, .2)); W, D, H = 1.65, 1.5, 2.15
    me = bpy.data.meshes.new('tent'); me.from_pydata([(-W, -D, 0), (0, -D, H), (W, -D, 0), (-W, D, 0), (0, D, H), (W, D, 0)], [], [(0, 3, 4, 1), (1, 4, 5, 2), (3, 5, 4)])
    o = add('tent', me, m=cloth, parent=g); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .06
    me = bpy.data.meshes.new('in'); me.from_pydata([(-W * .97, D * .6, .02), (0, D * .6, H * .97), (W * .97, D * .6, .02)], [], [(0, 1, 2)]); add('in', me, m=inside, parent=g)
    for s in (-1, 1):  # the flaps, pulled aside
        me = bpy.data.meshes.new('flap'); me.from_pydata([(s * W, -D, 0), (0, -D, H), (s * .5, -D - .1, .7), (s * .95, -D - .22, 0)], [], [(0, 1, 2, 3)]); o = add('flap', me, m=cloth, parent=g); o.modifiers.new('s', 'SOLIDIFY').thickness = .04
    tube([(0, -D - .25, H + .02), (0, D + .1, H + .02)], .05, wood, parent=g); light('POINT', (-.75, .1, .8), (0, 0, 0), 190, '#ffb464', .3)
    f = group((1.75, -1.35, 0)); flame = [mat('#ff8a2a', emit=7), mat('#ffd070', emit=16)]
    for i in range(5):
        a = i * 2 * pi / 5; tube([(.62 * math.cos(a), .62 * math.sin(a), .1), (-.12 * math.cos(a), -.12 * math.sin(a), .42)], .1, wood, parent=f)
    for i in range(9): ball(.15, (.82 * math.cos(i * .7), .82 * math.sin(i * .7), .06), mat('#59606b', .8), f, .75)
    for r, h, m, x in ((.3, 1.15, flame[0], 0), (.17, .75, flame[1], .03), (.17, .7, flame[0], -.22), (.14, .6, flame[0], .22)):
        turn([(0, .12), (r * .8, .22), (r, .38), (r * .62, .38 + h * .4), (r * .2, .38 + h * .75), (0, .38 + h)], (x, 0, 0), m, parent=f, sharp=3)
    light('POINT', (1.75, -1.5, 1.0), (0, 0, 0), 260, '#ff9a48', .25)
def books(c):
    page = mat('#e9e1cd', .8, bump=('wave', 30, .3)); z = 0
    gold = mat('#d9ab4e', .32, .9)
    for w, d, h, col, a, x in ((4.0, 2.9, .62, '#1c3f77', .06, 0), (3.6, 2.6, .5, c, -.13, .1), (3.7, 2.6, .66, '#e7e2d6', .1, -.12), (3.2, 2.3, .46, '#2a2f3a', -.24, .1)):
        g = group((x, .3, z), (0, 0, a)); m = mat(col, .5, bump=('noise', 90, .08))
        box((w - .16, d - .14, h - .16), (.02, .03, h / 2), page, .01, parent=g)
        for q in (.04, h - .04): box((w, d, .08), (0, 0, q), m, .025, parent=g)
        box((w, .09, h), (0, -d / 2, h / 2), m, .035, parent=g)
        for s in (-1, 1): box((.05, .012, h * .8), (s * w * .36, -d / 2 - .048, h / 2), gold, .003, parent=g)
        box((w * .34, .012, h * .2), (0, -d / 2 - .048, h / 2), gold, .003, parent=g)
        z += h + .005
    mug = group((-.35, .25, z)); clay = mat('#e8ecf2', .25, coat=.6)
    turn([(0, 0), (.46, 0), (.52, .05), (.54, 1.05), (.5, 1.08), (.46, 1.04), (.45, .84), (0, .84)], m=clay, parent=mug); rod(.45, .02, (0, 0, .83), mat('#2a1509', .12), parent=mug, bevel=.005)
    tube([(.5, 0, .85), (.85, 0, .8), (.88, 0, .4), (.52, 0, .25)], .075, clay, parent=mug)
    p = group((.85, -.25, z + .09), (0, pi / 2, -.5)); rod(.085, 1.5, (0, 0, -.6), mat('#f0b429', .4), .005, parent=p, n=6)
    turn([(.085, .9), (.025, 1.1), (0, 1.16)], m=mat('#e8cfa6', .7), parent=p, n=24); rod(.09, .14, (0, 0, -.74), mat('#b9bec7', .3, 1), parent=p); rod(.08, .13, (0, 0, -.87), mat('#e58a8a', .7), parent=p)
def theta_xi(c):
    black = mat('#15181e', .5, bump=('noise', 70, .05)); lid = mat('#f2c318', .45); wood = mat('#c79a62', .7, bump=('noise', 12, .2)); tag = mat('#f0eee6', .7)
    s = group((.95, 1.35, 0), (0, 0, -.16)); bw, bd, bh = 1.65, 1.5, .92
    for x in (-bw - .06, 0 - .0, bw + .06): box((.12, 1.6, 3.15), (x, 0, 1.575), wood, .02, parent=s)
    for r in range(3):
        z = .1 + r * 1.06; box((bw * 2 + .2, 1.6, .1), (0, 0, z - .03), wood, .015, parent=s)
        for k in (-1, 1):
            x = k * (bw / 2 + .03); box((bw - .2, bd - .1, bh - .24), (x, -.05, z + .4), black, .07, parent=s, taper=1.07); box((bw - .06, bd, .12), (x, -.05, z + .82), lid, .04, parent=s); box((.5, .02, .26), (x, -.86, z + .44), tag, .01, parent=s)
    m = group((-1.35, -1.3, 0), scale=1.12); steel = mat('#d5dce8', .28, .9); dark = mat('#59616f', .35, .7)
    turn([(0, 0), (.85, 0), (.88, .05), (.84, .12), (.2, .2), (0, .2)], m=dark, parent=m); rod(.055, 2.45, (0, 0, .15), steel, parent=m); rod(.1, .3, (0, 0, 1.5), dark, parent=m)
    h = group((0, 0, 2.62), (.75, 0, -.35), 1.25, m); turn([(0, -.75), (.12, -.75), (.15, -.7), (.24, .2), (.25, .28), (0, .28)], m=dark, parent=h); rod(.33, .14, (0, 0, .26), mat(c, .3, .6), parent=h)
    ball(.36, (0, 0, .62), mat('#6a7383', .5, .8), h)
    for i in range(14): a = pi * i / 14; tube([(.375 * math.cos(a) * math.cos(t), .375 * math.sin(a) * math.cos(t), .62 + .375 * math.sin(t)) for t in [2 * pi * j / 16 for j in range(16)]], .011, steel, parent=h, closed=True)
    for z in range(-5, 6): r = math.sqrt(.375 ** 2 - (z * .062) ** 2); tube([(r * math.cos(t), r * math.sin(t), .62 + z * .062) for t in [2 * pi * j / 12 for j in range(12)]], .011, steel, parent=h, closed=True)
def chip(c):
    g = group((0, .2, .75), (.42, 0, -.42)); board = mat('#10231f', .45, coat=.5); gold = mat('#e2b45a', .25, 1); body = mat('#15181e', .38, .2); glow = mat(c, .3, emit=6)
    box((4.9, 4.0, .16), (0, 0, 0), board, .04, parent=g); box((2.3, 2.3, .34), (0, 0, .29), body, .06, parent=g); box((1.95, 1.95, .02), (0, 0, .47), mat('#23272f', .3, .6), .005, parent=g)
    text('C', 1.55, (0, -.03, .49), glow, .02, parent=g); ball(.05, (-.82, .82, .475), gold, g, .3)
    for i in range(12):
        q = -1.02 + i * 2.04 / 11
        for s in (-1, 1):
            for r in (0, pi / 2):
                e = group(rot=(0, 0, r), parent=g); box((.09, .34, .05), (q, s * 1.28, .16), gold, .012, parent=e); box((.09, .05, .16), (q, s * 1.15, .22), gold, .012, parent=e)
    R = random.Random(4); trace = mat(c, .4, emit=1.3); via = mat('#e2b45a', .3, 1)
    for i in range(12):
        q = -1.02 + i * 2.04 / 11
        for s in (-1, 1):
            if True:
                b = q * 1.7; e = 1.5 + (1.02 - abs(q)) * .5
                tube([(s * 1.45, q, .085), (s * e, q, .085), (s * (e + abs(b - q)), b, .085), (s * 2.32, b, .085)], .018, trace, parent=g, smooth=False)
            if R.random() < .8: tube([(q, s * 1.45, .085), (q, s * (1.6 + .22 * R.random()), .085)], .018, trace, parent=g, smooth=False); rod(.05, .03, (q, s * 1.84, .075), via, .005, parent=g, n=16)
    for x, y in ((-2.1, 1.65), (2.1, 1.65), (-2.1, -1.65), (2.1, -1.65)): rod(.13, .05, (x, y, .07), gold, parent=g)
    for x, y, r in ((-1.72, -1.7, 0), (-1.35, -1.7, 0), (1.5, 1.7, 0)): box((.2, .32, .12), (x, y, .13), mat('#8d6f4c', .5), .02, parent=g); [box((.21, .07, .13), (x, y + s * .14, .13), mat('#c9ced6', .3, 1), .01, parent=g) for s in (-1, 1)]
def phone(image, loc, rot, s=1.):
    g = group(loc, rot, s); box((1.86, .2, 3.72), (0, 0, 1.86), mat('#1b1e26', .28, .85), .1, parent=g); box((1.78, .02, 3.64), (0, -.1, 1.86), mat('#050608', .15), .01, parent=g)
    screen(1.66, 3.50, image, (0, -.115, 1.86), parent=g, glow=.95); rod(.045, .012, (0, -.112, 3.48), mat('#000000', .1), .003, (pi / 2, 0, 0), g); box((.03, .1, .5), (.94, 0, 2.5), mat('#3a404c', .3, .9), .01, parent=g)
def campusfix(c):
    phone('phone1.png', (-1.02, .35, .02), (-.16, 0, .2), 1.02); phone('phone2.png', (1.12, -.1, .02), (-.16, 0, -.17), 1.02)
def laptop(image, loc=(0, 0, 0), rot=(0, 0, 0), s=1., glow=1.):
    g = group(loc, rot, s); alu = mat('#9aa3b1', .32, .9); dark = mat('#0d0f13', .5)
    box((4.5, 3.0, .16), (0, 0, .1), alu, .06, parent=g); box((3.95, 1.35, .012), (0, .52, .182), dark, .005, parent=g); box((1.5, .95, .012), (0, -.9, .182), mat('#8791a0', .35, .85), .005, parent=g)
    for r in range(5):
        for i in range(14):
            if r == 4 and 4 <= i <= 9: continue
            box((.24, .22, .05), (-1.79 + i * .275, 1.05 - r * .265, .2), dark, .02, parent=g)
    box((1.6, .22, .05), (0, 1.05 - 4 * .265, .2), dark, .02, parent=g)
    l = group((0, 1.5, .2), (-.28, 0, 0), parent=g); box((4.5, .12, 2.9), (0, 0, 1.45), alu, .05, parent=l); box((4.36, .02, 2.76), (0, -.06, 1.46), dark, .01, parent=l); screen(4.14, 2.58, image, (0, -.075, 1.48), parent=l, glow=glow)
def ruf(c): laptop('ruf.png', (0, -.35, 0), (0, 0, .3), .98, 1.5)
def ropes(c):
    rope = mat('#f3e9d6', .75, bump=('noise', 55, .8)); red = mat('#e8b23c', .7); alloy = mat(c, .25, .55, coat=.5); steel = mat('#c4ccd8', .2, 1)
    def cord(p, r, **k): tube(p, r, rope, **k)
    x0 = .75; coil = [(x0 + 1.55 * math.cos(t * .5) * (1 - .011 * t), .9 + 1.3 * math.sin(t * .5) * (1 - .011 * t), .16 + .02 * t) for t in range(50)]
    cord(coil + [(x0 - .2, .5, 1.25), (.32, .3, 1.5), (.12, .12, 1.78), (.02, -.1, 1.9), (-.08, -.32, 1.72), (-.12, -.5, 1.1), (-.05, -.75, .4), (.4, -1.3, .16), (1.5, -1.75, .15), (2.7, -1.5, .15), (3.4, -2.2, .12)], .15)
    g = group((0, -.1, 2.7), (0, 0, .28), 1.0)
    tube([(-.5, 0, -.75), (-.66, 0, .5), (-.3, 0, 1.15), (.3, 0, 1.15), (.7, 0, .62), (.52, 0, -.25), (.32, 0, -.85), (-.1, 0, -1.08)], .125, alloy, parent=g, closed=True)
    tube([(.63, 0, .5), (.38, 0, -.7)], .135, steel, parent=g); a = Vector((.63, 0, .5)); b = Vector((.38, 0, -.7)); d = b - a
    q = d.to_track_quat('Z', 'Y').to_euler(); rod(.19, .66, a + d * .2, steel, .03, q, g); [rod(.2, .025, a + d * (.25 + .06 * i), mat('#7d8794', .3, 1), .005, q, g) for i in range(7)]
    tube([(-.1, -.17, 5.5), (-.06, -.17, 2.2), (0, -.17, 1.25), (0, 0, .98), (0, .17, 1.25), (-.06, .17, 2.2), (-.1, .17, 5.5)], .03, red, parent=g, flat=.13)
    h = group((-2.15, -.9, .02), (.1, -.1, .5), 1.0); shell = mat('#eef1f5', .3, coat=.6); turn([(1.02, 0), (1.05, .08), (1.03, .4), (.86, .82), (.5, 1.1), (0, 1.2)], m=shell, parent=h, sharp=3); turn([(1.0, -.01), (1.16, .02), (1.16, .09), (1.02, .13)], m=mat(c, .4), parent=h)
    for s in (-1, 0, 1): tube([(s * .36, -.98 + abs(s) * .05, .42), (s * .34, -.68, .94), (s * .28, 0, 1.2 - abs(s) * .05), (s * .34, .68, .94)], .045, mat(c, .4), parent=h)
def netcard(c):
    g = group((0, .25, .06), (-.2, 0, .38), 1.0); board = mat('#2368ae', .4, coat=.6); gold = mat('#e2b45a', .25, 1); steel = mat('#b9c1cd', .28, 1); dark = mat('#14171d', .45); glow = mat(c, .3, emit=9)
    box((4.6, .12, 2.7), (.15, 0, 1.75), board, .02, parent=g); box((2.6, .12, .4), (-.3, 0, .25), board, .02, parent=g)
    for i in range(24): box((.07, .135, .32), (-1.5 + i * .104, 0, .24), gold, .005, parent=g)
    box((.07, .9, 3.3), (2.5, -.25, 1.85), steel, .015, parent=g); box((.95, .72, .72), (2.02, -.4, 1.5), steel, .03, parent=g)
    box((.03, .52, .46), (2.55, -.4, 1.5), dark, .005, parent=g)
    box((1.25, .16, 1.25), (-.2, -.12, 1.85), dark, .03, parent=g); text('E1000', .3, (-.2, -.21, 1.87), mat('#dfe6ef', .5), .003, (pi / 2, 0, 0), g, .001)
    for i in range(10):
        q = -.74 + i * .12
        for s in (-1, 1): box((.05, .08, .16), (q + .34 - .0, -.1, 1.85 + s * .7), steel, .008, parent=g); box((.16, .08, .05), (-.2 + s * .7, -.1, 1.31 + i * .12), steel, .008, parent=g)
    for x, z, w, h in ((-1.55, 2.55, .7, .4), (-1.55, 1.95, .7, .4), (1.05, 2.6, .5, .5)): box((w, .14, h), (x, -.11, z), dark, .02, parent=g)
    for x, z in ((-1.8, 1.15), (-1.45, 1.15), (.95, .95), (1.25, .95)): rod(.13, .34, (x, -.05, z), mat('#2c5f9e', .35, .4), parent=g, rot=(pi / 2, 0, 0)); rod(.12, .01, (x, -.39, z), steel, .002, (pi / 2, 0, 0), g)
    for z in (2.35, 2.12): ball(.075, (2.1, -.12, z), glow, g)
    R = random.Random(3); tr = mat(c, .4, emit=.8)
    for i in range(9): z = 1.42 + i * .1; tube([(.55, -.07, z), (.9 + .05 * i, -.07, z), (1.05 + .05 * i, -.07, z - .12), (1.5, -.07, z - .12)], .013, tr, parent=g, smooth=False)
    jack = mat('#dfe5ee', .2, coat=.5); cable = mat(c, .45)
    m = g.matrix_basis @ Matrix.Translation((2.62, -.4, 1.5)); p = m.translation; x = (m.to_3x3() @ Vector((1, 0, 0))).normalized()
    j = group((3.05, -.4, 1.5), parent=g); box((.62, .46, .4), (0, 0, 0), jack, .04, parent=j)
    tube([(3.2, -.4, 1.5), (3.7, -.5, 1.42), (4.1, -1.2, .7), (3.3, -2.3, .16), (1.4, -2.4, .13), (-.6, -2.0, .13), (-2.4, -2.5, .13), (-5, -2.2, -.1)], .11, cable, parent=g)
def padlock(c):
    g = group((.1, .1, 0), (0, 0, .34), .87); body = mat('#66738a', .34, .75); trim = mat(c, .3, .7); steel = mat('#cdd5e0', .16, 1); glow = mat(c, .3, emit=10)
    box((2.9, 1.15, 2.3), (0, 0, 1.17), body, .2, parent=g); box((2.94, 1.19, .16), (0, 0, .5), trim, .05, parent=g); box((2.94, 1.19, .16), (0, 0, 1.84), trim, .05, parent=g)
    rod(.36, .06, (0, -.56, 1.17), steel, .02, (pi / 2, 0, 0), g); rod(.13, .05, (0, -.6, 1.25), glow, .01, (pi / 2, 0, 0), g); box((.12, .05, .32), (0, -.625, 1.07), glow, .01, parent=g)
    s = group((-.85, 0, 2.62), (0, 0, -.62), parent=g); tube([(0, 0, -.6), (0, 0, .9), (.25, 0, 1.6), (.85, 0, 1.92), (1.45, 0, 1.6), (1.7, 0, .9), (1.7, 0, .55)], .2, steel, parent=s)
    for i, (x, y, a) in enumerate(((-2.1, -1.5, .5), (2.35, -1.1, -.5))):
        k = group((x, y, .1), (0, 0, a), .8); m = (mat('#e2b45a', .25, 1), steel)[i]
        turn([(.22, -.05), (.46, -.05), (.5, 0), (.46, .05), (.22, .05), (.22, -.05)], m=m, parent=k); box((1.2, .16, .09), (.98, 0, 0), m, .02, parent=k)
        for q, h in ((1.05, .2), (1.25, .3), (1.45, .17)): box((.1, h, .08), (q, -h / 2, 0), m, .015, parent=k)
def ai(c):
    g = group((-.1, .5, 0), (0, 0, .24)); dark = mat('#191c23', .35, .5); box((4.7, .22, 3.05), (0, 0, 2.35), dark, .08, parent=g); screen(4.48, 2.8, 'pixle.png', (0, -.125, 2.36), parent=g, glow=1.05)
    box((.5, .16, 1.3), (0, .22, .75), dark, .05, parent=g); box((2.0, 1.2, .1), (0, .15, .06), dark, .04, parent=g)
    R = random.Random(12); pal = ['#f9c078', '#ee8a70', '#c25a6d', '#86456b', '#fdeec4', '#30566e', c]
    for i in range(46):  # the picture comes off the screen
        t = i / 46; x = 1.75 + 1.5 * t + R.uniform(-.55, .3) * (1 - t * .3); s = .19 - .09 * t
        box((s,) * 3, (x, -.35 - 1.5 * t + R.uniform(-.25, .25), 1.3 + 2.7 * t + R.uniform(-.75, .35)), mat(R.choice(pal), .5, emit=.75), .012, (R.uniform(-.7, .7) * t,) * 3, g)
def rocket(c):
    g = group((-.2, .1, 1.62), (.05, .26, 0), .8); white = mat('#eef2f7', .28, coat=.6); own = mat(c, .3, coat=.6); steel = mat('#9aa5b5', .25, 1)
    turn([(.42, 0), (.62, .3), (.78, .95), (.8, 1.5), (.7, 2.15)], m=white, parent=g, sharp=3); turn([(.703, 2.14), (.55, 2.6), (.3, 3.0), (.1, 3.2), (0, 3.24)], m=own, parent=g, sharp=3); turn([(.72, 2.08), (.735, 2.1), (.725, 2.19), (.69, 2.2)], m=steel, parent=g)
    turn([(0, -.3), (.36, -.32), (.42, -.26), (.32, .05), (0, .05)], m=mat('#2b303a', .3, .9), parent=g)
    rod(.33, .12, (0, -.7, 1.5), steel, .05, (pi / 2, 0, 0), g); rod(.23, .02, (0, -.81, 1.5), mat('#9fd8ff', .05, emit=1.4), .005, (pi / 2, 0, 0), g)
    for i in range(3):
        a = i * 2 * pi / 3 + .52; me = bpy.data.meshes.new('fin'); me.from_pydata([(.5, 0, .05), (.72, 0, .95), (1.25, 0, .25), (1.32, 0, -.45), (1.12, 0, -.4)], [], [(0, 4, 3, 2, 1)])
        o = add('fin', me, rot=(0, 0, a), m=own, parent=g); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .12; q.offset = 0; soft(o, .04)
    turn([(0, -2.0), (.14, -1.4), (.33, -.65), (.3, -.3), (0, -.28)], m=mat('#ffb347', emit=9), parent=g, sharp=3); turn([(0, -1.4), (.1, -.95), (.19, -.5), (.16, -.29), (0, -.28)], m=mat('#fff1c4', emit=26), parent=g, sharp=3)
    light('POINT', (-.6, -.5, .9), (0, 0, 0), 420, '#ffae52', .25)
    R = random.Random(7); puff = mat('#dfe5ee', .95)
    for i in range(30): a = i * 2.4; r = .45 + 1.75 * (i / 30) ** .8; s = R.uniform(.26, .5) * (1.1 - .4 * i / 30); ball(s, (-.5 + r * math.cos(a), r * math.sin(a) * .85, s * .55), puff)
    star = mat('#ffffff', emit=8)
    for i in range(16): ball(R.uniform(.02, .05), (R.uniform(-4, 4), R.uniform(3, 7), R.uniform(2.8, 6.0)), star)
def badge(c):
    g = group((.05, .1, .22), (-.12, 0, -.2), 1.1); box((2.3, .09, 3.15), (0, 0, 1.58), mat('#f3f5f8', .35, coat=.5), .07, parent=g); screen(2.2, 3.03, 'badge.png', (0, -.05, 1.58), parent=g, glow=.12)
    box((.62, .02, .1), (0, -.052, 2.98), mat('#12151b', .5), .02, parent=g); steel = mat('#c4ccd8', .2, 1); strap = mat(c, .7, bump=('noise', 80, .2))
    box((.34, .05, .5), (0, -.07, 3.16), mat('#dfe5ee', .3), .03, parent=g); tube([(0, -.07, 3.36), (.12, -.07, 3.5), (0, -.07, 3.66), (-.12, -.07, 3.5)], .035, steel, parent=g, closed=True)
    for q in (-1, 1): tube([(0, -.05, 3.6), (q * .2, .05, 4.1), (q * .75, .3, 5.4), (q * 1.3, .6, 7.5)], .014, strap, parent=g, flat=.14)
def graduation(c):
    g = group((-.1, .25, .42), (.24, -.1, .3), 1.12); cloth = mat('#1a2233', .75, bump=('noise', 120, .1)); gold = mat('#e9b949', .4, .35); thread = mat('#f0c558', .6, bump=('wave', 60, .4))
    turn([(1.12, 0), (1.18, .05), (1.14, .9), (1.0, 1.0), (0, 1.02)], m=cloth, parent=g); turn([(1.17, .0), (1.2, .04), (1.19, .14), (1.17, .16)], m=gold, parent=g)
    box((3.5, 3.5, .1), (0, 0, 1.08), cloth, .03, (0, 0, .5), g); rod(.14, .09, (0, 0, 1.12), gold, parent=g)
    tube([(0, 0, 1.19), (.7, -.62, 1.19), (1.28, -1.12, 1.17), (1.42, -1.27, 1.0), (1.43, -1.3, .5)], .035, thread, parent=g)
    t = group((1.43, -1.3, .5), parent=g); ball(.12, (0, 0, 0), gold, t); rod(.1, .1, (0, 0, -.18), gold, parent=t)
    for i in range(26): a = i * 2.4; r = .085 * math.sqrt(i / 26); tube([(r * math.cos(a), r * math.sin(a), -.15), (r * 1.5 * math.cos(a), r * 1.5 * math.sin(a), -.5), (r * 1.9 * math.cos(a), r * 1.9 * math.sin(a), -.86)], .014, thread, parent=t)
    d = group((1.35, -1.75, .33), (0, pi / 2, .2)); paper = mat('#f1e9d6', .75)
    turn([(.3, -1.25), (.32, -1.25), (.32, 1.25), (.3, 1.25), (.26, 1.24), (.26, -1.24), (.3, -1.25)], m=paper, parent=d); turn([(.2, -1.22), (.22, -1.22), (.22, 1.22), (.2, 1.22), (.2, -1.22)], m=paper, parent=d); rod(.34, .22, (0, 0, -.11), mat('#c8372d', .5), .01, parent=d); ball(.13, (0, -.34, 0), mat('#c8372d', .4), d, .8)

MARKS = {
    'high-school': (high_school, RED), 'camp': (camp, RED), 'georgia-tech': (books, RED), 'theta-xi': (theta_xi, RED), 'c': (chip, '#5c94ff'),
    'campusfix': (campusfix, BLUE), 'ruf-house': (ruf, BLUE), 'ropes': (ropes, RED), 'xv6': (netcard, RED), 'security': (padlock, BLUE),
    'ai': (ai, BLUE), 'now': (rocket, RED), 'internship': (badge, RED), 'graduation': (graduation, RED),
}
for n, name in enumerate(MARKS):
    if A[0] != 'all' and name not in A[0].split(','): continue
    t = time.time(); make, accent = MARKS[name]
    try:
        base(20 + n); make(accent)
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAILED', name, flush=True); continue
    sc = bpy.context.scene; r = sc.render; r.engine = 'CYCLES'; c = sc.cycles
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = int(A[2]); c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.sample_clamp_indirect = 6; c.max_bounces = 7
    r.resolution_x = int(A[1]); r.resolution_y = int(A[1]) * 3 // 4; r.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Punchy', 'AgX - Medium High Contrast'):
        try: sc.view_settings.look = look; break
        except TypeError: pass
    r.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('DONE', name, round(time.time() - t, 1), flush=True)
