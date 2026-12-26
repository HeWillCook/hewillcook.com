# blender -b boom.blend -P counter.py -- <output frames> <scale> <spp> <dir>
# The film with a new start: the site's flat net folds into a cube on the kitchen counter, the camera eases back, the cube grows out of hand, bang.
# Output frame n is film frame n - K, so the blast (film frame 66) is output frame K + 66.
import os, sys
K = 126; HERE = os.path.dirname(os.path.abspath(__file__))
code = open(os.path.join(HERE, 'dogfilm.py')).read().replace("PM[min(f, len(PM) - 1)]", "PM[min(f + K, len(PM) - 1)]").replace("PM[f][3]", "PM[f + K][3]").replace("'pose.f32'", "'pose-counter.f32'")
exec(compile(code[:code.index("act = pose\n")], 'dogfilm.py', 'exec'))
sc = bpy.context.scene; bpy.context.view_layer.update(); D_ = bpy.data.objects; root = D_['root']; cube = D_['cube']; sc.frame_start = -K
SC = 4.; FS_ = range(-K, 68); cl = lambda x, a=0., b=1.: min(max(x, a), b)
ez = lambda x, a, b: (lambda t: t ** 3 * (t * (6 * t - 15) + 10))(cl((x - a) / (b - a)))
back = lambda x, a, b, o=1.4: (lambda t: 1 + (o + 1) * (t - 1) ** 3 + o * (t - 1) ** 2)(cl((x - a) / (b - a)))  # arrives with a small overshoot
# ---- clear a space on the counter ----
sc.frame_set(0); ZT = 1.03; gone = []
for o in list(D_):
    if o.type == 'MESH' and o.name.startswith('p_') and 'struct' not in o.name:
        bb = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]); a, b = bb.min(0), bb.max(0)
        if a[2] > .9 and a[2] < 1.2 and b[0] > 3 and a[0] < 6.8 and b[1] > 3.2 and a[1] < 4.6:
            hit = b[0] > 4.72 and a[0] < 5.82 and b[1] > 3.5 and a[1] < 4.34 and b[2] - a[2] < .9 and b[0] - a[0] < 1.5
            print('ON COUNTER', o.name, a.round(2), b.round(2), 'cleared' if hit else '')
            if hit: gone.append(o)
        if abs(b[2] - 1.06) < .06 and b[0] - a[0] > 3: ZT = float(b[2]); print('counter top', ZT)
# ---- the net: linked copies of the real cube's sides, hinged along their shared edges ----
base = D_.new('net', None); sc.collection.objects.link(base); base.rotation_mode = 'QUATERNION'
H = SC / 2; HINGE = {0: None, 1: ((H, 0, H), 'Y', -1, 0), 2: ((H, 0, -H), 'Y', -1, 1), 3: ((-H, 0, H), 'Y', 1, 0), 4: ((0, H, H), 'X', 1, 0), 5: ((0, -H, H), 'X', -1, 0)}
arm = {}; ci = cube.matrix_world.inverted(); NET = []
def deep(o): return [o] + [y for c in o.children for y in deep(c)]
nedge = bpy.data.materials.new('nedge'); nedge.use_nodes = True; nb = next(x for x in nedge.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); nb.inputs['Base Color'].default_value = (.004, .005, .007, 1); nb.inputs['Emission Color'].default_value = (.40, .72, 1, 1)
steel = next(m for m in bpy.data.materials if m.name.startswith('steel')); under = bpy.data.materials.new('under'); under.use_nodes = True; next(x for x in under.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.008, .01, .014, 1)
def boxes(L, m, name, parent, mat4):
    v, f = [], []
    for c, d in L:
        n0 = len(v); v += [(c[0] + sx * d[0] / 2, c[1] + sy * d[1] / 2, c[2] + sz * d[2] / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
        f += [[n0 + i for i in q] for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); o = D_.new(name, me); sc.collection.objects.link(o); o.parent = parent; o.matrix_parent_inverse.identity(); o.matrix_basis = mat4
    if m is not nedge: b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 2
    NET.append(o); return o
EU = [(0, 0), (0, pi / 2), (0, pi), (0, -pi / 2), (-pi / 2, 0), (pi / 2, 0)]
for f in range(6):
    if HINGE[f] is None: piv, par = Vector((0, 0, 0)), base
    else: piv, par = Vector(HINGE[f][0]), arm[HINGE[f][3]]
    e = D_.new(f'hinge{f}', None); sc.collection.objects.link(e); e.parent = par; e['piv'] = piv; e.location = piv - Vector(par['piv'] if par is not base else (0, 0, 0)); e.rotation_mode = 'XYZ'; arm[f] = e
    off = Matrix.Translation(-piv)
    for o in deep(D_[f'face{f}']):
        if o.type not in ('MESH', 'FONT'): continue
        c = D_.new('net_' + o.name, o.data); sc.collection.objects.link(c); c.parent = e; c.matrix_parent_inverse.identity(); c.matrix_basis = off @ ci @ o.matrix_world; NET.append(c)
        for m_ in o.modifiers: pass
    R_ = off @ (Matrix.Rotation(EU[f][0], 4, 'X') @ Matrix.Rotation(EU[f][1], 4, 'Y')); rails, glow = [], []
    for s_ in (-1, 1): rails += [((s_ * (H - .10), 0, H - .10), (.11, SC - .22, .11)), ((0, s_ * (H - .10), H - .10), (SC - .22, .11, .11))]; glow += [((s_ * (H - .015), 0, H - .015), (.05, SC - .05, .05)), ((0, s_ * (H - .015), H - .015), (SC - .05, .05, .05))]
    boxes(rails, steel, f'netrail{f}', e, R_); boxes(glow, nedge, f'netglow{f}', e, R_); boxes([((0, 0, H - .47), (3.1, 3.1, .03))], under, f'netback{f}', e, R_)
# the lamps overhead would glare off glossy screens lying flat, so the net's are matt
matt = {}
for o in NET:
    for i_, sl_ in enumerate(o.material_slots):
        m_ = sl_.material
        if not m_ or m_.name.split('.')[0] not in {f's_screen{q_}' for q_ in range(6)}: continue
        if m_.name not in matt:
            c_ = m_.copy(); b_ = next(x for x in c_.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b_.inputs['Coat Weight'].default_value = 0; b_.inputs['Specular IOR Level'].default_value = .08
            for l_ in list(b_.inputs['Roughness'].links): c_.node_tree.links.remove(l_)
            b_.inputs['Roughness'].default_value = .6; matt[m_.name] = c_
        sl_.link = 'OBJECT'; sl_.material = matt[m_.name]
print('matt', list(matt))
assert len(matt) >= 5, 'the matt screens were not found'
# the kitchen's plain wood is a cloud up close, so the counter is planks: staggered boards, each with its own shade and grain
def planks():
    m = bpy.data.materials.new('planks'); m.use_nodes = True; t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    def nn(k, **kw):
        x = t.nodes.new(k)
        for a, v in kw.items(): setattr(x, a, v)
        return x
    def ma(op, *vs):
        x = nn('ShaderNodeMath', operation=op)
        for i, v in enumerate(vs):
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: t.links.new(v, x.inputs[i])
        return x.outputs[0]
    def xyz(x, y, z):
        c = nn('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            if isinstance(v, (int, float)): c.inputs[i].default_value = v
            else: t.links.new(v, c.inputs[i])
        return c.outputs[0]
    def noise(v, detail, rough=.6, warp=0.):
        n = nn('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = warp; t.links.new(v, n.inputs['Vector']); return n.outputs[0]
    def rand(v): n = nn('ShaderNodeTexWhiteNoise', noise_dimensions='3D'); t.links.new(v, n.inputs['Vector']); return n.outputs['Value']
    old = next(x for x in bpy.data.materials['wood'].node_tree.nodes if x.type == 'ATTRIBUTE'); at = nn('ShaderNodeAttribute', attribute_name=old.attribute_name, attribute_type=old.attribute_type); sp = nn('ShaderNodeSeparateXYZ'); t.links.new(at.outputs['Vector'], sp.inputs[0]); X, Y, Z = sp.outputs
    W, LEN = .0813, .92
    v = ma('DIVIDE', Y, W); row = ma('FLOOR', v); u = ma('ADD', ma('DIVIDE', X, LEN), ma('MULTIPLY', rand(xyz(row, 3.7, 0)), 7.3)); col = ma('FLOOR', u); one = rand(xyz(row, col, 1)); two = rand(xyz(row, col, 2))
    far = lambda q, size: ma('MULTIPLY', ma('SUBTRACT', .5, ma('ABSOLUTE', ma('SUBTRACT', ma('FRACT', q), .5))), size)  # distance to the nearest board edge
    seam = ma('MINIMUM', far(v, W), far(u, LEN)); gap = nn('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); t.links.new(seam, gap.inputs[0]); gap.inputs[1].default_value = .0004; gap.inputs[2].default_value = .0022
    shift = ma('MULTIPLY', one, 40)
    rings = noise(xyz(ma('ADD', ma('MULTIPLY', X, 1.5), shift), ma('MULTIPLY', Y, 24), ma('ADD', ma('MULTIPLY', Z, 24), shift)), 3, .5, .6)
    lines = ma('PINGPONG', ma('MULTIPLY', rings, 5.5), .5); fibre = noise(xyz(ma('ADD', ma('MULTIPLY', X, 9), shift), ma('MULTIPLY', Y, 420), ma('MULTIPLY', Z, 420)), 4, .65)
    k = ma('ADD', ma('ADD', ma('MULTIPLY', two, .46), ma('MULTIPLY', lines, .52)), ma('MULTIPLY', fibre, .34)); r = nn('ShaderNodeValToRGB'); t.links.new(k, r.inputs[0]); e = r.color_ramp.elements
    e[0].position = .10; e[0].color = (.060, .024, .0105, 1); e[1].position = 1.; e[1].color = (.250, .128, .062, 1); q = e.new(.55); q.color = (.140, .062, .027, 1)
    mx = nn('ShaderNodeMix', data_type='RGBA'); mx.inputs[6].default_value = (.012, .006, .003, 1); t.links.new(gap.outputs[0], mx.inputs[0]); t.links.new(r.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], b.inputs['Base Color'])
    t.links.new(ma('ADD', .40, ma('MULTIPLY', fibre, .22)), b.inputs['Roughness']); b.inputs['Specular IOR Level'].default_value = .35
    bp = nn('ShaderNodeBump'); bp.inputs['Distance'].default_value = .0012; bp.inputs['Strength'].default_value = .5; t.links.new(ma('ADD', gap.outputs[0], ma('MULTIPLY', fibre, .12)), bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal']); return m
WOOD = planks()
for o in D_:
    if o.type == 'MESH' and o.name.startswith('p_island'):
        for sl_ in o.material_slots:
            if sl_.material and sl_.material.name == 'wood': sl_.link = 'OBJECT'; sl_.material = WOOD; print('planks', o.name)
# the same lamps turned the net's frame white along its front edges, and washed out its underside
dull = {}
for o in NET:
    for sl_ in o.material_slots:
        m_ = sl_.material
        if not m_ or m_.name.split('.')[0] not in ('steel', 's_steel', 'under', 's_dark', 's_black', 's_chip', 's_pcb'): continue
        if m_.name not in dull:
            c_ = m_.copy(); b_ = next(x for x in c_.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
            for l_ in list(b_.inputs['Roughness'].links): c_.node_tree.links.remove(l_)
            b_.inputs['Roughness'].default_value = .62; b_.inputs['Specular IOR Level'].default_value = .12; b_.inputs['Coat Weight'].default_value = 0; b_.inputs['Metallic'].default_value = 0
            if not b_.inputs['Base Color'].links: b_.inputs['Base Color'].default_value = (*[v_ * (.06 if 'steel' in m_.name else 1) for v_ in b_.inputs['Base Color'].default_value[:3]], 1)
            dull[m_.name] = c_
        sl_.link = 'OBJECT'; sl_.material = dull[m_.name]
print('dull', list(dull))
nb.inputs['Roughness'].default_value = .62; nb.inputs['Specular IOR Level'].default_value = .12  # changed in place: its glow is animated
for o in D_:  # the laptop's palm rest burned out too
    if o.type != 'MESH' or not o.name.startswith('p_') or 'struct' in o.name: continue
    bb = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]); a, b = bb.min(0), bb.max(0)
    if a[0] < 3.1 or b[0] > 4.9 or a[1] < 3.2 or b[1] > 4.6 or a[2] < 1.0 or b[2] > 1.8: continue
    print('ON ISLAND', o.name, [x.material.name for x in o.material_slots if x.material], a.round(2), b.round(2))
    for sl_ in o.material_slots:
        if sl_.material and sl_.material.name in ('al', 'ch', 'steel'):
            c_ = sl_.material.copy(); b_ = next(x for x in c_.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
            for l_ in list(b_.inputs['Roughness'].links): c_.node_tree.links.remove(l_)
            b_.inputs['Roughness'].default_value = .55; b_.inputs['Base Color'].default_value = (*[v_ * .38 for v_ in b_.inputs['Base Color'].default_value[:3]], 1); sl_.link = 'OBJECT'; sl_.material = c_
# ---- how it moves. T is seconds; the blast is at tb ----
Qe = Matrix(RM.tolist()).to_quaternion() @ Quaternion([next(fc for fc in cube.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if fc.data_path == 'rotation_quaternion' and fc.array_index == i).evaluate(TB) for i in range(4)])
HOMEP = Vector((5.14, 3.93, ZT)); ENDP = Vector((5.2, 3.9, 1.62)); T0 = -K / FPS
FOLD = {3: T0 + .62, 4: T0 + .74, 5: T0 + .80, 1: T0 + .90}; HOP = T0 + 2.0  # when each side starts to rise; when it hops shut
def state(T):
    op = {f: (pi / 2) * (1 - (ez(T, a, a + .85) * .985 + .015 * back(T, a + .6, a + 1.05))) for f, a in FOLD.items()}
    sh = back(T, HOP + .10, HOP + .36, .8) if T > HOP + .1 else 0; op[2] = (pi - op[1]) * (1 - sh)
    hop = .33 * math.sin(pi * cl((T - HOP) / .56)) ** .8 if HOP < T < HOP + .56 else 0; land = HOP + .56; hop += .035 * abs(math.sin(pi * cl((T - land) / .2))) + .010 * abs(math.sin(pi * cl((T - land - .2) / .13)))
    s = .24
    for t0, a in ((-.25, .085), (.45, .10), (1.05, .145), (1.55, .19)): s += a * back(T, t0, t0 + .30, 3.2) if T > t0 else 0
    live_ = cl((T - land) / 1.2); amp = (.018 + .10 * ez(T, -.4, 1.9)) * live_
    for t0, k_ in ((-.25, .19), (.45, .12), (1.05, .10), (1.55, .10)): amp += k_ * math.exp(-(T - t0) * 5) if T > t0 else 0
    q = Quaternion((1, 0, 0), amp * math.sin(T * 17.3)) @ Quaternion((0, 1, 0), amp * math.sin(T * 21.7 + 1)) @ Quaternion((0, 0, 1), amp * .8 * math.sin(T * 9.1 + 2))
    w = ez(T, .75, tb); spin = Quaternion((0, 0, 1), -2 * pi * cl((T - .75) / (tb - .75)) ** 2.4)
    if HOP < T < land: q = q @ Quaternion((0, 1, 0), .22 * math.sin(pi * (T - HOP) / .56))
    qq = q @ Quaternion().slerp(Qe if Qe.w >= 0 else -Qe, w); qq = spin @ qq if w > 0 else q
    M = qq.to_matrix(); sup = sum(abs(M[2][i]) for i in range(3)) * s / 2 * 1.03
    rise = max(math.sin(op[f]) if False else math.cos(op[f]) for f in FOLD)  # 0 while flat, 1 when the sides hang straight down
    if T < land: z = ZT + .11 * s - s / 2 + s * rise + hop
    else: z = ZT + sup + hop
    lift = ez(T, .95, tb); p = HOMEP.lerp(ENDP, lift); p.z = max(z, z * (1 - lift) + ENDP.z * lift) + .02 * lift * math.sin(T * 13)
    if T < HOP: p.x += 0
    g = 0 if T < HOP + .3 else 5 * math.exp(-(T - HOP - .3) * 2.2) + 1.2 * live_ * (1 + .5 * math.sin(T * 14))
    for t0, a in ((-.25, 6), (.45, 10), (1.05, 16), (1.55, 24)): g += a * math.exp(-(T - t0) * 3.4) if T > t0 else 0
    return op, p, qq, s, g + 16 * ez(T, 1.6, tb)
lp_ = bpy.data.lights.new('netlight', 'POINT'); lp_.color = (.55, .78, 1); lp_.shadow_soft_size = .2; LO = D_.new('netlight', lp_); sc.collection.objects.link(LO); LO.visible_camera = False
prev = None
for f in FS_:
    T = f / FPS; op, p, q, s, g = state(min(T, tb))
    if prev and q.dot(prev) < 0: q.negate()
    prev = q.copy(); base.location = p; base.rotation_quaternion = q; base.scale = (s / SC,) * 3
    for c in ('location', 'rotation_quaternion', 'scale'): base.keyframe_insert(c, frame=f)
    for i, a in op.items(): j = 0 if HINGE[i][1] == 'X' else 1; r = [0, 0, 0]; r[j] = HINGE[i][2] * a; arm[i].rotation_euler = r; arm[i].keyframe_insert('rotation_euler', frame=f)
    e_ = nb.inputs['Emission Strength']; e_.default_value = g; e_.keyframe_insert('default_value', frame=f); LO.location = p + Vector((0, 0, s * .75 + .12)); LO.keyframe_insert('location', frame=f); lp_.energy = 1.1 * g; lp_.keyframe_insert('energy', frame=f)
# the real cube takes over at the blast and leaves from where this one hung
ST = toR(np.array(ENDP)); fcs = cube.animation_data.action.layers[0].strips[0].channelbags[0].fcurves
for fc in fcs:
    if fc.data_path == 'location':
        for kp in fc.keyframe_points: T = kp.co[0] / FPS; kp.co[1] = ST[fc.array_index] * (1 - ez(T, tb + .02, tb + 1.5))
        fc.update()
for o in D_:  # the old glow over the island was centred on an empty spot
    if o.type == 'LIGHT' and o.name.startswith('sPOINT') and o.data.shadow_soft_size == .25: o.location = Vector(toR(np.array([5.2, 3.9, 1.62])).tolist()); print('glow moved', o.name)
# ---- the five dots from the site: beads that wake up once the cube has shut and get swallowed one by one. Each one makes it swell; the last sets it off ----
def plain(name, col, rough, emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); c = (*[((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in [int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]], 1)
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = rough; b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = emit; return m, b, c[:3]
BR = .0165; BEADS = []; SWALLOW = (-.25, .45, 1.05, 1.55, tb - .06)
REST = ((.345, .235), (.475, .300), (.600, .215), (.700, .325), (.815, .250))  # from the middle of Home, in the counter's units
for i_, (col, (dx, dy)) in enumerate(zip(('#E84438', '#9BB4CE', '#4F8DFF', '#68C7E8', '#9B8AFF'), REST)):
    m_, b_, c_ = plain(f'bead{i_}', col, .12, .9); c_ = tuple(v ** 2.3 for v in c_); b_.inputs['Emission Color'].default_value = (*c_, 1); me = bpy.data.meshes.new('bead'); import bmesh; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=BR); bm.to_mesh(me); bm.free(); me.materials.append(m_); me.shade_smooth()
    o = D_.new(f'bead{i_}', me); sc.collection.objects.link(o); l_ = bpy.data.lights.new(f'beadlight{i_}', 'POINT'); l_.color = c_; l_.shadow_soft_size = .02; L_ = D_.new(f'beadlight{i_}', l_); sc.collection.objects.link(L_); L_.visible_camera = False; L_.visible_glossy = False
    rest = HOMEP + Vector((dx, dy, 0)); t1 = SWALLOW[i_]; t_up = HOP + .62 + .09 * i_; th0 = math.atan2(dy, dx); r0 = math.hypot(dx, dy)
    for f in FS_:
        T = f / FPS; _, p, _, s, _ = state(min(T, tb)); u = ez(T, t_up, min(t_up + 1.5, t1 - .05)); d = cl((T - (t1 - .34)) / .34); turn = 2 * pi * (.62 * max(T - t_up, 0) ** 1.35) * u
        r_ = (r0 * (1 - u) + (s * 1.02 + .13 + .022 * i_) * u) * (1 - d ** 2.2); hang = p.z + (.32 + .22 * math.sin(T * 2.3 + i_ * 1.9)) * s
        # they shiver on the counter as the cube shuts
        jig = .004 * math.sin(T * 31 + i_ * 2) * cl((T - HOP - .5) / .1) * (1 - u); q_ = Vector((p.x + r_ * math.cos(th0 + turn) + jig, p.y + r_ * math.sin(th0 + turn), (ZT + BR + abs(jig)) * (1 - u) + (hang * (1 - d) + p.z * d) * u))
        o.location = q_; L_.location = q_ + Vector((0, 0, .012)); big = 1 + 2.1 * u; o.scale = (big * (1 - .75 * d),) * 3; b_.inputs['Emission Strength'].default_value = .8 + 4.2 * u + 12 * d; l_.energy = .04 + 1.5 * u + 2.5 * d
        for w_, c in ((o, 'location'), (o, 'scale'), (L_, 'location')): w_.keyframe_insert(c, frame=f)
        b_.inputs['Emission Strength'].keyframe_insert('default_value', frame=f); l_.keyframe_insert('energy', frame=f)
    BEADS.append((o, L_, t1))
# ---- camera: straight down on the net, then out to the whole kitchen ----
cam = sc.camera; cd = cam.data; tg0 = toR(np.array([5.26, 3.90, ZT])); tg1 = toR(np.array([4.35, 3.7, 1.35])); loc, rot, lens, foc = [], [], [], []; CF = np.arange(-K, 68)
for f in CF:
    T = f / FPS; u = ez(T, T0 + 1.15, .55); u0 = cl((T - T0) / 2.4); vh = math.exp(math.log(1.16 + .05 * u0) * (1 - u) + math.log(11.2 - .30 * min(max(T, -3), tb)) * u); dist = math.exp(math.log(1.32) * (1 - u) + math.log(62 - 1.2 * max(T, -2)) * u)
    a = ez(T, T0 + .75, -.2); el = math.radians(84) * (1 - a) + math.radians(29.5) * a; az = math.radians(-45) * (1 - ez(T, T0 + .9, .3)); t_ = tg0 * (1 - u) + tg1 * u; s = min(max((T - tb + .95) / .95, 0), 1); sk = .02 * s ** 3
    dv = np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)]); p = t_ + sk * np.array([math.sin((f + 0) * 2.9), math.cos(f * 3.7), 0]) + dv * dist
    if f >= TB: loc.append(None); rot.append(None); lens.append(None); foc.append(dist); continue
    zv = Vector(dv); xv = Vector((0, 1, 0)).cross(zv).normalized(); q = Matrix((xv, zv.cross(xv), zv)).transposed().to_quaternion(); loc.append(p); rot.append(q); lens.append(12 / (vh / 2 / dist)); foc.append(dist)
def rekey(ad, path, i, vals):
    fc = next(x for x in ad.action.layers[0].strips[0].channelbags[0].fcurves if x.data_path == path and x.array_index == i)
    for f, v in zip(CF, vals):
        if v is not None: kp = fc.keyframe_points.insert(int(f), float(v), options={'FAST'}); kp.interpolation = 'LINEAR'
    fc.update()
q66 = [next(x for x in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if x.data_path == 'rotation_quaternion' and x.array_index == i).evaluate(TB) for i in range(4)]; pq = Quaternion(q66)
for i in range(len(rot) - 1, -1, -1):
    if rot[i] is None: continue
    if rot[i].dot(pq) < 0: rot[i].negate()
    pq = rot[i].copy()
for j in range(3): rekey(cam.animation_data, 'location', j, [None if v is None else v[j] for v in loc])
for j in range(4): rekey(cam.animation_data, 'rotation_quaternion', j, [None if v is None else v[j] for v in rot])
rekey(cd.animation_data, 'lens', 0, lens); cd.dof.use_dof = True
REAL = [o for o in deep(cube) if o.type != 'EMPTY']
def act(f):
    pose(f); b = f < TB
    for o in REAL: o.hide_render = b
    for o in NET: o.hide_render = not b
    LO.hide_render = not b
    for o, l, t1 in BEADS: o.hide_render = l.hide_render = f / FPS > t1
    for o in gone: o.hide_render = b
    cd.dof.focus_distance = foc[min(f + K, len(foc) - 1)]; cd.dof.aperture_fstop = 1.1 if f < 0 else 1.1 + f * .4
sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['render'] + A
src = open(os.path.join(HERE, 'boom.py')).read(); src = src[:src.index("t00 = time.time()")].replace('for f in FL:', 'for f in [q_ - K for q_ in FL]:').replace("{f:04d}.exr", "{f + K:04d}.exr").replace('sc.frame_set(f);', 'sc.frame_set(f); act(f);'); exec(compile(src, 'boom.py', 'exec'))
