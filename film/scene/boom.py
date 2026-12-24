# The kitchen bursts, hangs like an exploded drawing, and is swept into orbit round the cube.
# blender -b kitchen.blend -P boom.py -- build            -> boom.blend
# blender -b boom.blend    -P boom.py -- render 0-285-1|0,45,66 scale spp dir
import bpy, math, os, random, sys, time
import numpy as np
from mathutils import Matrix, Vector, Quaternion
A = sys.argv[sys.argv.index('--') + 1:]; HERE = os.path.dirname(os.path.abspath(__file__)); pi = math.pi
FPS, N, TB = 30, 285, 66
if A[0] == 'render':
    sc = bpy.context.scene; k, spp, out = float(A[2]), int(A[3]), A[4]; FL = [f for q in A[1].split(',') for f in ((lambda a, b, st=1: range(int(a), int(b) + 1, int(st)))(*q.split('-')) if '-' in q else [int(q)])]
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    c = sc.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .025 if spp < 300 else .01; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 7; c.diffuse_bounces = 3; c.glossy_bounces = 4; c.transmission_bounces = 7; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = .5
    r = sc.render; r.engine = 'CYCLES'; r.use_persistent_data = True; r.use_motion_blur = '--sharp' not in A; r.motion_blur_shutter = .45; r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1200, int(k * 100)
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'DWAA'; os.makedirs(out, exist_ok=True)
    for f in FL:
        p = os.path.abspath(f'{out}/{f:04d}.exr')
        if os.path.exists(p): continue
        t = time.time(); sc.frame_set(f); r.filepath = p; bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time() - t, 1), flush=True)
    sys.exit()

t00 = time.time(); R = random.Random(5); NR = np.random.default_rng(5); sc = bpy.context.scene; COL = sc.collection
def rgb(h, k=1.):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) * k for i in (1, 3, 5)) + (1,)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
sss = lambda x, a, b: (lambda t: t ** 3 * (t * (6 * t - 15) + 10))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
# Space set axes: x right, y up, z towards the camera. The root sits where the cube ends up.
C = np.array([4.7, 3.9, 2.0]); O = np.array([4.9, 3.9, .9]); q2 = math.sqrt(.5)
RM = np.array([[q2, 0, q2], [q2, 0, -q2], [0, 1, 0]])  # columns are the root's axes in world space
toR = lambda p: (np.asarray(p) - C) @ RM; toW = lambda p: np.asarray(p) @ RM.T + C
root = bpy.data.objects.new('root', None); COL.objects.link(root); root.matrix_world = Matrix.Translation(C) @ Matrix(RM.tolist()).to_4x4()
def put(o, parent=None):
    COL.objects.link(o); o.parent = parent or root; return o
def empty(n, parent=None): return put(bpy.data.objects.new(n, None), parent)
FR = np.arange(0, N + 2)
def anim(ob, chans, frames, idt='OBJECT'):
    act = bpy.data.actions.new(ob.name); sl = act.slots.new(id_type=idt, name=ob.name); cb = act.layers.new('l').strips.new(type='KEYFRAME').channelbag(sl, ensure=True)
    for (path, i), v in chans.items():
        fc = cb.fcurves.new(path, index=i); n = len(frames); fc.keyframe_points.add(n); co = np.empty(n * 2, 'f4'); co[::2] = frames; co[1::2] = v
        fc.keyframe_points.foreach_set('co', co); fc.keyframe_points.foreach_set('interpolation', np.ones(n, 'i4')); fc.update()
    ad = ob.animation_data_create(); ad.action = act; ad.action_slot = sl
def vis(ob, on, off=None):  # shown from frame `on` until `off`
    for f, h in ((0, on > 0), (on, False)) + (((off, True),) if off is not None else ()):
        ob.hide_render = h; ob.keyframe_insert('hide_render', frame=f)

# ================= take the kitchen apart =================
src = [o for o in bpy.data.objects if o.type in ('MESH', 'FONT') and not o.name.startswith('gnd')]
dg = bpy.context.evaluated_depsgraph_get(); V, LV, LT, PM, ED, SM = [], [], [], [], [], []; mats = []; nv = 0
for o in src:
    me = o.data if o.type == 'MESH' else bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    if not len(me.polygons): continue
    v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); m = np.array(o.matrix_world); v = v @ m[:3, :3].T + m[:3, 3]
    lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); lt = np.empty(len(me.polygons), 'i4'); me.polygons.foreach_get('loop_total', lt); e = np.empty(len(me.edges) * 2, 'i4'); me.edges.foreach_get('vertices', e)
    mt = me.materials[0]
    if mt not in mats: mats.append(mt)
    V.append(v); LV.append(lv + nv); LT.append(lt); ED.append(e.reshape(-1, 2) + nv); PM.append(np.full(len(lt), mats.index(mt))); nv += len(v)
V, LV, LT, PM, ED = map(np.concatenate, (V, LV, LT, PM, ED)); LS = np.r_[0, np.cumsum(LT)[:-1]]
L = np.arange(nv)
while True:
    m = np.minimum(L[ED[:, 0]], L[ED[:, 1]]); L2 = L.copy(); np.minimum.at(L2, ED[:, 0], m); np.minimum.at(L2, ED[:, 1], m); L2 = L2[L2]
    if (L2 == L).all(): break
    L = L2
_, comp = np.unique(L, return_inverse=True); nc = comp.max() + 1
lo = np.full((nc, 3), 1e9); hi = -lo; np.minimum.at(lo, comp, V); np.maximum.at(hi, comp, V); cen = (lo + hi) / 2; dim = hi - lo; diag = np.linalg.norm(dim, axis=1)
pc = comp[LV[LS]]; cm = np.zeros(nc, int); cm[pc] = PM; mn = [m.name for m in mats]; cn = np.array([mn[i] for i in cm])
x, y, z = cen.T
print('components', nc, round(time.time() - t00, 1))
struct = np.isin(cn, ['wall', 'grout', 'Sr', 'Sb']) | (dim.max(1) > 5)
REG = [('robot', (3.75, .7, 0), (5.3, 2.38, 2.2)), ('cat', (.95, 2.9, 0), (1.8, 3.8, .62)), ('gpu', (7.1, 1.4, 1.062), (8.3, 2.15, 1.3)), ('laptop', (3.62, 3.4, 1.03), (4.62, 4.4, 1.56)),
       ('r1', (0, 5.5, 0), (.95, 6.66, 2.8)), ('r2', (0, 4.4, 0), (.95, 5.5, 2.8)), ('r3', (0, 3.3, 0), (.95, 4.4, 2.8)), ('r4', (.9, 6.95, 0), (2.06, 8, 2.4)),
       ('cables', (0, 3.1, 2.75), (1, 7.1, 4)), ('pantry', (0, .3, .03), (.72, 3.1, 3.2)), ('pass', (1.4, .5, 0), (2.4, 2.8, 2.2)), ('stove', (2.1, 6.9, 0), (4.62, 7.96, 1.99)), ('hood', (2, 6.8, 2), (4.7, 8.3, 5)),
       ('count1', (4.6, 6.9, 0), (6.33, 7.95, 1.6)), ('count2', (6.33, 6.9, 0), (9, 7.95, 1.46)), ('window', (6.4, 7.6, 1.46), (8.9, 8.03, 3.5)), ('mugs', (4.7, 7.6, 1.8), (6.42, 7.97, 3.1)), ('board', (.3, 7.88, 2.61), (2.06, 8, 4)),
       ('island', (3, 3.2, .05), (6.8, 4.6, 1.6)), ('pend1', (3.4, 3.6, 2.4), (4, 4.2, 4.69)), ('pend2', (4.6, 3.6, 2.4), (5.2, 4.2, 4.69)), ('pend3', (5.8, 3.6, 2.4), (6.4, 4.2, 4.69)), ('stool1', (3.3, 2.45, 0), (3.9, 3.05, .8)), ('stool2', (4.4, 2.45, 0), (5, 3.05, .8)), ('stool3', (5.5, 2.45, 0), (6.1, 3.05, .8)),
       ('grill', (7, 1.2, 0), (8.9, 2.3, 1.15)), ('crates', (8, 3.8, 0), (8.95, 5.4, .8)), ('sign', (0, .5, 3.2), (.1, 3, 3.9)), ('open', (5, 7.85, 3.2), (6.2, 8, 3.7))]
WHOLE = {'robot', 'cat', 'gpu', 'laptop', 'pend1', 'pend2', 'pend3', 'stool1', 'stool2', 'stool3'}
reg = np.full(nc, -1); loose = np.isin(cn, ['tile', 'tile2', 'f1', 'f2'])
for i, (_, a, b) in enumerate(REG): reg[(reg < 0) & ~struct & ~loose & (cen >= np.array(a) - 1e-3).all(1) & (cen <= np.array(b) + 1e-3).all(1)] = i
par = np.arange(nc)
def find(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for i, (nm, _, _) in enumerate(REG):
    I = np.where(reg == i)[0]
    if not len(I): print('EMPTY', nm); continue
    if nm in WHOLE: par[I] = I[0]; continue
    if nm[0] == 'r':  # servers keep their lights and cables
        S = I[(dim[I].max(1) > .8) & (dim[I, 2] < .5)]
        for j in I:
            if j not in S and dim[j, 2] < 1: par[j] = S[np.argmin(abs(z[S] - z[j]))]
        continue
    ov = lambda j, K, e: K[((lo[K] - e < hi[j]) & (hi[K] + e > lo[j])).all(1)]
    small = I[diag[I] < .8]; big = I[diag[I] >= .8]
    for j in small:
        if diag[j] < .22 or dim[j].min() < .012:
            K = ov(j, big, .015)
            if len(K): par[j] = K[np.argmin(diag[K])]; continue
        for k in ov(j, small, .006):
            a, b = find(j), find(k)
            if a != b and a not in big and b not in big: par[a] = b
    for j in big:
        if dim[j].min() < .012 and cn[j] != 'wood':
            K = ov(j, big, .02); K = K[diag[K] > diag[j]]
            if len(K): par[j] = K[np.argmin(diag[K])]
pid = np.array([find(i) for i in range(nc)])
regn = np.array([REG[i][0] if i >= 0 else 'misc' for i in reg]); regn[struct] = 'struct'; regn[np.isin(cn, ['tile', 'tile2'])] = 'tile'; regn[np.isin(cn, ['f1', 'f2'])] = 'floor'

# procedural textures must travel with their piece
for m in mats:
    nt = m.node_tree
    for l in list(nt.links):
        if l.from_node.type == 'NEW_GEOMETRY' and l.from_socket.name == 'Position':
            a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'rest'; nt.links.new(a.outputs['Vector'], l.to_socket)
def mesh(name, v, faces_lv, faces_lt, mi, mm, rest=None, sharp=35):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, 'f4').ravel()); me.loops.add(len(faces_lv)); me.loops.foreach_set('vertex_index', np.asarray(faces_lv, 'i4'))
    me.polygons.add(len(faces_lt)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(faces_lt)[:-1]].astype('i4')); me.update(calc_edges=True)
    for m in mm: me.materials.append(m)
    if len(mm) > 1: me.polygons.foreach_set('material_index', np.asarray(mi, 'i4'))
    if rest is not None: me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(rest, 'f4').ravel())
    if sharp: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(sharp))
    return me
P = []  # name, centre, size, object
def piece(vv, lv, lt, mi, name):
    um, mi = np.unique(mi, return_inverse=True); c = (vv.min(0) + vv.max(0)) / 2
    o = bpy.data.objects.new('p_' + name, mesh(name, vv - c, lv, lt, mi, [mats[i] for i in um], vv)); COL.objects.link(o); P.append((name, c, np.linalg.norm(vv.max(0) - vv.min(0)), o)); return o
vp = pid[comp]; fp = pid[pc]; vo = np.argsort(vp, kind='stable'); fo = np.argsort(fp, kind='stable'); vs, fs = vp[vo], fp[fo]; remap = np.empty(nv, 'i4')
for p in np.unique(pid):
    if struct[p]: continue
    vi = vo[np.searchsorted(vs, p):np.searchsorted(vs, p, 'right')]; fi = fo[np.searchsorted(fs, p):np.searchsorted(fs, p, 'right')]; remap[vi] = np.arange(len(vi)); lt = LT[fi]
    li = np.repeat(LS[fi] - np.r_[0, np.cumsum(lt)[:-1]], lt) + np.arange(lt.sum()); piece(V[vi], remap[LV[li]], lt, PM[fi], regn[p])
# the shell: intact until the blast, then cracked into plates
SI = np.where(struct)[0]; keep = np.isin(comp, SI); fk = np.isin(pc, SI); vi = np.where(keep)[0]; remap[vi] = np.arange(len(vi)); lt = LT[fk]; ls = LS[fk]
li = np.repeat(ls - np.r_[0, np.cumsum(lt)[:-1]], lt) + np.arange(lt.sum()); shell = bpy.data.objects.new('shell', mesh('shell', V[vi], remap[LV[li]], lt, PM[fk], mats, V[vi])); COL.objects.link(shell); vis(shell, 0, TB)
def clip(poly, a, b):  # keep the side of the bisector nearest a
    n = b - a; d = (b @ b - a @ a) / 2; out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]; u, w = p @ n - d, q @ n - d
        if u <= 0: out.append(p)
        if u * w < 0: out.append(p + (q - p) * u / (u - w))
    return out
nshell = len(P)
for j in SI:
    ax = int(np.argmin(dim[j])); u, w = [i for i in range(3) if i != ax]; l, h, d = lo[j], hi[j], dim[j]
    if max(d[u], d[w]) / min(d[u], d[w]) > 7:
        lg = u if d[u] > d[w] else w; cuts = np.r_[l[lg], np.sort(NR.uniform(l[lg], h[lg], max(2, int(d[lg] / .8)))), h[lg]]; cells = []
        for a, b in zip(cuts, cuts[1:]):
            r = {u: (l[u], h[u]), w: (l[w], h[w])}; r[lg] = (a, b); cells.append([np.array(p) for p in ((r[u][0], r[w][0]), (r[u][1], r[w][0]), (r[u][1], r[w][1]), (r[u][0], r[w][1]))])
    else:
        g = 1.05 if d[ax] > .1 else 1.3; nx, ny = max(1, round(d[u] / g)), max(1, round(d[w] / g))
        S = np.array([(l[u] + (a + R.uniform(.12, .88)) * d[u] / nx, l[w] + (b + R.uniform(.12, .88)) * d[w] / ny) for a in range(nx) for b in range(ny)]); cells = []
        for s in S:
            c = [np.array(p) for p in ((l[u], l[w]), (h[u], l[w]), (h[u], h[w]), (l[u], h[w]))]
            for t in S:
                if t is not s and np.abs(t - s).max() < 4 * g and len(c): c = clip(c, s, t)
            if len(c) > 2: cells.append(c)
    for c in cells:
        n = len(c); v = np.zeros((2 * n, 3)); v[:n, u] = v[n:, u] = [p[0] for p in c]; v[:n, w] = v[n:, w] = [p[1] for p in c]; v[:n, ax] = l[ax]; v[n:, ax] = h[ax]
        F = [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        if ax == 1: F = [f[::-1] for f in F]
        if (v.max(0) - v.min(0)).min() <= 0: continue
        vis(piece(v, sum(F, []), [len(f) for f in F], np.full(len(F), cm[j]), 'struct'), TB)
for o in src: bpy.data.objects.remove(o)
print('pieces', len(P), 'plates', len(P) - nshell, round(time.time() - t00, 1))

# ================= choreography =================
names = np.array([p[0] for p in P]); H0 = np.array([p[1] for p in P]); size = np.array([p[2] for p in P]); n = len(P); T = FR / FPS; tb = TB / FPS
isS, isT, isF = names == 'struct', names == 'tile', names == 'floor'; prop = ~(isS | isT | isF); rnd = lambda a=0., b=1.: NR.uniform(a, b, n)
gc = H0.copy()
for g in set(names[prop]): gc[names == g] = H0[names == g].mean(0)
k = np.where(prop, 1.62, np.where(isT, rnd(1.75, 2.3), np.where(isF, rnd(1.5, 1.62), rnd(2.9, 4.2))))[:, None]
hang = O + (gc - O) * k + (H0 - gc) * np.where(prop, 1.75, 1)[:, None] + NR.normal(0, 1, (n, 3)) * np.where(prop, .07, np.where(isT, .3, np.where(isF, .1, .3)))[:, None]
hang[isF, 2] = np.where(NR.random(isF.sum()) < .13, NR.uniform(-.5, 4, isF.sum()), -1.9 + NR.normal(0, .22, isF.sum()) - .05 * np.linalg.norm(H0[isF, :2] - O[:2], axis=1) ** 1.5); hang[isS & (H0[:, 2] < 0), 2] -= rnd(2, 7)[isS & (H0[:, 2] < 0)]; hang[prop, 2] += .9
isl = names == 'island'; hang[isl] = H0[isl] + (H0[isl] - gc[isl]) * 1.1 + np.array([1.5, -1.5, -2.6]) + NR.normal(0, .15, (isl.sum(), 3)); d = hang - C; r = np.linalg.norm(d, axis=1); hang = C + d * np.maximum(1, 4.5 / np.maximum(r, .3))[:, None]
# the ring's own plane, tilted against the planet
tilt = np.array((Matrix.Rotation(-.2, 3, 'Z') @ Matrix.Rotation(.34, 3, 'X')))
cyl = lambda p: (lambda q: (np.hypot(q[..., 0], q[..., 2]), np.arctan2(q[..., 2], q[..., 0]), q[..., 1]))(toR(p) @ tilt)
uncyl = lambda a, b, c: toW(np.stack([a * np.cos(b), c, a * np.sin(b)], -1) @ tilt.T)
r0, a0, y0 = cyl(hang); swirl = rnd(1.1, 2.1); r1 = np.where(prop, rnd(7.4, 13.5) + size * 1.5, np.where(isS, rnd(26, 60), 7.6 + 17 * NR.random(n) ** 1.4)); y1 = NR.normal(0, 1, n) * np.where(prop, .42, .5) * (r1 / 11); swirl = 1.75 + (swirl - 1.6) * .5; a1 = a0 - swirl
big = size > 1.7; a1[big] = NR.uniform(-pi * .95, -pi * .05, big.sum()); a1 = a0 - ((a0 - a1) % (2 * pi)); r1[big & prop] += 3
sh_ = np.where(isS, .5, 1.)[:, None]; R2 = np.random.default_rng(11); gone = (isT | isF) & (R2.random(n) < .36); s1 = np.where(isS | gone, 0., np.where(isT | isF, rnd(.3, .75), 1.))
q_ = toR(uncyl(r1, a1 - .02 * 4, y1)); sc_x, sc_y = q_[:, 0] * 14.9 / np.maximum(14.9 - q_[:, 2], 1), q_[:, 1] * 14.9 / np.maximum(14.9 - q_[:, 2], 1)
for bx, by, rx, ry in ((-5.45, 2.7, 1.35, 1.25), (-4.95, -3.2, 1.3, .9), (5.75, 1.9, 1.35, 1.7)): s1[(np.abs(sc_x - bx) < rx + size * .4) & (np.abs(sc_y - by) < ry + size * .4)] = 0
delay = np.linalg.norm(H0 - O, axis=1) * .016; tt = T[None, :] - tb - delay[:, None]; tau = np.maximum(tt, 0)
u = (1 - np.exp(-tau * 4.6)) * .84 + .085 * tau; pos = H0[:, None] + (hang - H0)[:, None] * u[..., None]
s = np.clip((T - tb + .95) / .95, 0, 1); shake = (np.where(T < tb, s ** 2.5, 0))[None, :, None] * np.where(isS, 0, 1)[:, None, None]
ph = NR.uniform(0, 6.28, (n, 1, 3)); fr = NR.uniform(38, 60, (n, 1, 3)); pos = pos + shake * (.016 * np.sin(T[None, :, None] * fr + ph) + np.array([0, 0, .05]) * rnd(.1, 1)[:, None, None] * (H0[:, 2] > .05)[:, None, None])
off = rnd(-.45, .45)[:, None]; w = sss(T[None, :] - off, tb + 2.0, tb + 5.1); rr, aa, yy = cyl(pos); aa = a0[:, None] + (aa - a0[:, None] + pi) % (2 * pi) - pi; e = w ** .8
AA = aa + (a1 - a0)[:, None] * w - .02 * np.maximum(T - tb - 3, 0)[None, :]; pos2 = uncyl(rr + (r1[:, None] - rr) * e, AA, yy + (y1[:, None] - yy) * e); W = (w > 0)[..., None]; pos = np.where(W, pos2, pos)
ang = rnd(-1, 1)[:, None] * np.where(prop, .22, .9)[:, None] * (1 - np.exp(-tau * 3)) + rnd(-1, 1)[:, None] * (np.where(prop, 2.2, 5)[:, None] * w + np.where(prop, .1, .5)[:, None] * tau); axis = NR.normal(0, 1, (n, 3)); axis /= np.linalg.norm(axis, axis=1)[:, None]
scl = (1 + (s1[:, None] - 1) * ss(w, .15, .95)) * (1 + (sh_ - 1) * ss(tau, 0, .7))
# the ones worth recognising stay close to the cube
STAR = {'robot': ((5.35, 1.75, 1.0), (.15, .2, 1), -.30), 'cat': ((-5.0, 2.45, 1.2), (.1, .1, 1), .5), 'gpu': ((-4.2, -2.7, 2.2), (1, .2, .1), .9), 'laptop': ((3.5, 3.55, -1.5), (.3, .1, 1), .35)}
for i, nm in enumerate(names):
    if nm in STAR:
        tgt, ax_, an = STAR[nm]; tg = np.array(tgt) + .09 * np.stack([np.sin(T * .7 + i), np.sin(T * .9 + 2 * i), 0 * T], 1); hs = toR(pos[i]) if 0 else None
        u_ = u[i][:, None]; base = H0[i] + (hang[i] - H0[i]) * u_; ww = sss(T, tb + 1.6, tb + 4.9)[:, None]; mid = toR(base); arc = np.stack([0 * T, .8 * np.sin(pi * ww[:, 0]), 2.2 * np.sin(pi * ww[:, 0])], 1)
        pos[i] = np.where((T < tb)[:, None], pos[i], toW(mid * (1 - ww) + tg * ww + arc)); axis[i] = np.array(ax_) / np.linalg.norm(ax_); ang[i] = an * (.35 * (1 - np.exp(-tau[i] * 2)) + .65 * ww[:, 0]) + (ww[:, 0] * 2 * pi if nm in ('gpu',) else 0) + .05 * np.sin(T * .8 + i); scl[i] = 1 + (.45 if nm == 'cat' else .12) * ww[:, 0]
kf = np.r_[0, np.arange(36, TB, 1), np.arange(TB, TB + 24, 1), np.arange(TB + 24, N + 2, 3), N + 1]; kf = np.unique(kf)
for i, (_, c, _, o) in enumerate(P):
    o.rotation_mode = 'AXIS_ANGLE'; o.rotation_axis_angle = (0, *axis[i]); ch = {('location', j): pos[i, kf, j] for j in range(3)}; ch[('rotation_axis_angle', 0)] = ang[i, kf]
    for j in range(3): ch[('rotation_axis_angle', j + 1)] = np.full(len(kf), axis[i, j])
    if abs(scl[i] - 1).max() > .01:
        for j in range(3): ch[('scale', j)] = np.maximum(scl[i, kf], 1e-4)
    keepvis = o.animation_data is not None
    if keepvis: o.animation_data_clear()
    anim(o, ch | ({('hide_render', 0): (kf < TB).astype(float)} if keepvis else {}), kf)
print('animated', round(time.time() - t00, 1))

# ================= space set, with more detail =================
def mat(name, color='#808080', metal=0., rough=.4, emit=None, power=0., **kw):
    m = bpy.data.materials.new('s_' + name); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); I = b.inputs
    I['Base Color'].default_value = rgb(color); I['Metallic'].default_value = metal; I['Roughness'].default_value = rough
    if emit: I['Emission Color'].default_value = rgb(emit); I['Emission Strength'].default_value = power
    for a, v in kw.items(): I[a.replace('_', ' ')].default_value = v
    return m, b
def nodes(t):
    def nn(k, **kw):
        x = t.nodes.new(k)
        for a, v in kw.items(): setattr(x, a, v)
        return x
    def ma(op, a, b=None, c=None):
        x = nn('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: t.links.new(v, x.inputs[i])
        return x.outputs[0]
    return nn, t.links.new, ma
def worn(m, b, lo_, hi_, scale=3.):  # smudges and brushed wear in the reflections
    nn, L, ma = nodes(m.node_tree); co = nn('ShaderNodeTexCoord'); x = nn('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = 9; x.inputs['Roughness'].default_value = .68; L(co.outputs['Object'], x.inputs['Vector'])
    mr = nn('ShaderNodeMapRange'); L(x.outputs[0], mr.inputs[0]); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .7; mr.inputs[3].default_value = lo_; mr.inputs[4].default_value = hi_; L(mr.outputs[0], b.inputs['Roughness'])
class Geo:
    def __init__(s): s.v, s.f, s.m, s.n = [], [], [], 0; s.mats = []
    def add(s, m, v, f):
        if m not in s.mats: s.mats.append(m)
        s.v.append(np.asarray(v, float)); s.f += [[i + s.n for i in q] for q in f]; s.m += [s.mats.index(m)] * len(f); s.n += len(v)
    def box(s, m, c, d, b=.006):
        h = np.array(d, float) / 2; b = min(b, h.min() * .8); v, idx = [], {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for ax in range(3):
                        p = h * (sx, sy, sz); q = p.copy()
                        for a in range(3):
                            if a != ax: q[a] -= b * (sx, sy, sz)[a]
                        idx[sx, sy, sz, ax] = len(v); v.append(q)
        F = []; S = (-1, 1)
        for ax in range(3):
            a, c2 = [i for i in range(3) if i != ax]
            for sg in S:
                def k(p, q, ax=ax, a=a, c2=c2, sg=sg, w=None): t = [0, 0, 0]; t[ax] = sg; t[a] = p; t[c2] = q; return idx[(*t, ax if w is None else w)]
                F.append([k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)])
        for ax in range(3):
            a, c2 = [i for i in range(3) if i != ax]
            for p in S:
                for q in S:
                    def g(e, w): t = [0, 0, 0]; t[ax] = e; t[a] = p; t[c2] = q; return idx[(*t, w)]
                    F.append([g(-1, a), g(1, a), g(1, c2), g(-1, c2)])
        for sx in S:
            for sy in S:
                for sz in S: F.append([idx[sx, sy, sz, i] for i in range(3)])
        v = np.array(v); out = []
        for f in F:
            q = v[f]; nrm = np.cross(q[1] - q[0], q[2] - q[1]); out.append(f if nrm @ q.mean(0) > 0 else f[::-1])
        s.add(m, v + np.array(c, float), out)
    def cyl(s, m, c, r, h, ax=2, k=16):
        a = np.arange(k) * 2 * pi / k; b = min(r, h) * .15; pr = [(r - b, -h / 2), (r, -h / 2 + b), (r, h / 2 - b), (r - b, h / 2)]; v = np.array([(q * math.cos(t), q * math.sin(t), zz) for q, zz in pr for t in a])
        f = [[i * k + j, i * k + (j + 1) % k, i * k + k + (j + 1) % k, i * k + k + j] for i in range(3) for j in range(k)] + [list(range(k))[::-1], [3 * k + j for j in range(k)]]
        v = v[:, {2: [0, 1, 2], 0: [2, 0, 1], 1: [1, 2, 0]}[ax]]; s.add(m, v + np.array(c, float), f)
    def arc(s, m, r0, r1, y0, y1, a, q, k=14, b=.02):
        b = min(b, (r1 - r0) * .3, (y1 - y0) * .3); pr = [(r0 + b, y0), (r1 - b, y0), (r1, y0 + b), (r1, y1 - b), (r1 - b, y1), (r0 + b, y1), (r0, y1 - b), (r0, y0 + b)]; K = len(pr); v = []
        for i in range(k + 1):
            t = a - q + 2 * q * i / k; v += [(r * math.cos(t), yy, -r * math.sin(t)) for r, yy in pr]
        f = [[i * K + j, i * K + K + j, i * K + K + (j + 1) % K, i * K + (j + 1) % K] for i in range(k) for j in range(K)] + [list(range(K)), [k * K + j for j in range(K)][::-1]]
        v = np.array(v); cc = np.array([math.cos(a) * (r0 + r1) / 2, (y0 + y1) / 2, -math.sin(a) * (r0 + r1) / 2]); g = f[k // 2 * K]; qd = v[g]
        if np.cross(qd[1] - qd[0], qd[2] - qd[1]) @ (qd.mean(0) - cc) < 0: f = [x[::-1] for x in f]
        s.add(m, v, f)
    def build(s, name, parent, sharp=32):
        o = bpy.data.objects.new(name, mesh(name, np.concatenate(s.v), sum(s.f, []), [len(f) for f in s.f], s.m, s.mats, sharp=sharp)); return put(o, parent)
steel, b_ = mat('steel', '#9aa9ba', 1, .24); worn(steel, b_, .14, .42); dark, b_ = mat('dark', '#1b2129', .9, .38); worn(dark, b_, .28, .55, 5); black, _ = mat('black', '#07090c', .3, .45); pcb, b_ = mat('pcb', '#0d1f22', .1, .45); gold, _ = mat('gold', '#d3a24c', 1, .28); chip, _ = mat('chip', '#0c0e12', .1, .32); hot, b_ = mat('hot', '#57211b', 1, .3); worn(hot, b_, .2, .45)
E = {a: mat('e' + a, c, 0, .4, c, p)[0] for a, c, p in (('red', '#ff3a26', 9), ('blue', '#3f7dff', 9), ('cyan', '#68d0f0', 7), ('vio', '#9b8aff', 7), ('idle', '#a9c4e0', 1.1), ('pk', '#ff5a40', 14), ('trR', '#ff3a26', 3.2), ('trB', '#3f7dff', 3.2))}
S = 4.; U = S / 1200
PG = [[[70, 70, 1060, 477], [70, 560.25, 596.25, 569.75], [679.5, 560.25, 450.5, 245.125], [679.5, 818.625, 450.5, 311.375]], [[70, 70, 344.5, 344.5], [427.75, 70, 344.5, 344.5], [785.5, 70, 344.5, 344.5], [70, 427.75, 344.5, 344.5], [427.75, 427.75, 344.5, 344.5], [785.5, 427.75, 344.5, 344.5], [70, 785.5, 344.5, 344.5], [427.75, 785.5, 344.5, 344.5], [785.5, 785.5, 344.5, 344.5]], [[70, 70, 702.25, 1060], [785.5, 70, 344.5, 622.75], [785.5, 706, 344.5, 424]], [[70, 70, 424, 1060], [507.25, 70, 622.75, 609.5], [507.25, 692.75, 622.75, 437.25]], [[70, 70, 397.5, 530], [480.75, 70, 649.25, 410.75], [480.75, 494, 649.25, 298.125], [70, 613.25, 397.5, 516.75], [480.75, 805.375, 649.25, 324.625]]]
cube = empty('cube'); cube.rotation_mode = 'QUATERNION'; g = Geo(); g.box(dark, (0, 0, 0), (S - 1.1,) * 3, .05); hs = S / 2 - .1
for a in range(3):  # frame: rails, couplers and bolts
    for p in (-1, 1):
        for q in (-1, 1):
            c = [0, 0, 0]; c[(a + 1) % 3] = p * hs; c[(a + 2) % 3] = q * hs; dd = [.11] * 3; dd[a] = S - .5; g.box(steel, c, dd, .02)
            for t in np.linspace(-1.35, 1.35, 7):
                e_ = list(c); e_[a] = t; g.box(dark, e_, [.15 if i != a else .10 for i in range(3)], .012)
for p in (-1, 1):
    for q in (-1, 1):
        for t in (-1, 1):
            g.box(steel, (p * hs, q * hs, t * hs), (.27,) * 3, .035)
            for a in range(3): c = [p * hs, q * hs, t * hs]; c[a] += (p, q, t)[a] * .14; g.cyl(dark, c, .05, .03, a, 6)
g.build('frame', cube); g = Geo(); edge, eb = mat('edge', '#0b0d10', .4, .4, '#a9dcff', 1.)
for a in range(3):
    for p in (-1, 1):
        for q in (-1, 1): c = [0, 0, 0]; c[(a + 1) % 3] = p * 1.985; c[(a + 2) % 3] = q * 1.985; dd = [.05] * 3; dd[a] = S - .1; g.box(edge, c, dd, .012)
g.build('edges', cube)
for f_, v_ in ((0, 0), (TB, 0), (TB + 8, 26), (TB + 70, 20), (TB + 135, 0)): eb.inputs['Emission Strength'].default_value = v_; eb.inputs['Emission Strength'].keyframe_insert('default_value', frame=f_)
EU = [(0, 0), (0, pi / 2), (0, pi), (0, -pi / 2), (-pi / 2, 0), (pi / 2, 0)]; tiles = []
for f, (rx, ry) in enumerate(EU):
    F = empty(f'face{f}', cube); F.rotation_mode = 'QUATERNION'; F.rotation_quaternion = (Matrix.Rotation(rx, 3, 'X') @ Matrix.Rotation(ry, 3, 'Y')).to_quaternion(); g = Geo(); zc = S / 2 - (.42 if f < 5 else .17); bw = 1.8 if f == 5 else 1.5; g.box(pcb, (0, 0, zc + .01), (bw * 2, bw * 2, .02), .004)
    for _ in range(170):  # circuit board seen through the seams
        px, py = R.uniform(-1.7, 1.7) * bw / 2.1, R.uniform(-1.7, 1.7) * bw / 2.1; kx = R.random(); big_ = kx < .12; w_, h_ = (R.uniform(.2, .42),) * 2 if big_ else (R.uniform(.04, .16), R.uniform(.04, .12)); g.box(chip if kx < .7 else gold if kx < .85 else dark, (px, py, zc + .035), (w_, h_, R.uniform(.02, .06)), .004)
    for _ in range(46):
        px, py = R.uniform(-1.6, 1.6) * bw / 2.1, R.uniform(-1.6, 1.6) * bw / 2.1; l_ = R.uniform(.2, .7); hz = R.random() < .5; g.box(E['trR'] if (f % 2) ^ (R.random() < .25) else E['trB'], (px, py, zc + .024), (l_, .012, .006) if hz else (.012, l_, .006), 0.001)
    g.build('board', F)
    if f == 5: continue
    g = Geo()
    for (px, py, pw, ph_) in PG[f]:
        cx_, cy_, w2, h2, o_ = (px + pw / 2) * U - S / 2, S / 2 - (py + ph_ / 2) * U, pw * U / 2, ph_ * U / 2, 6.6 * U
        for sg in (-1, 1):
            for hz in (0, 1):
                L_ = 2 * (w2 if hz else h2); n_ = max(1, int(L_ / .62))
                for q_ in range(n_):
                    if R.random() < .34: continue
                    a0 = (q_ + .5) / n_ * L_ - L_ / 2; ln = L_ / n_ * .8; g.box(E['trB' if (f + hz) % 2 or R.random() < .3 else 'trR'], (cx_ + a0, cy_ + sg * (h2 + o_), S / 2 - .06) if hz else (cx_ + sg * (w2 + o_), cy_ + a0, S / 2 - .06), (ln, .012, .012) if hz else (.012, ln, .012), .002)
    g.build('seam', F)
    m, b = mat(f'screen{f}', '#04050a', 0, .1, '#ffffff', 1.5, Coat_Weight=.7, Coat_Roughness=.03); worn(m, b, .07, .2, 1.6); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HERE, f'face{f}.png')); t.interpolation = 'Cubic'; m.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    for (px, py, pw, ph_) in PG[f]:
        G_ = empty('tile', F); W_, H_ = pw * U, ph_ * U; g = Geo(); RW, TD = .034, .36
        for sg in (-1, 1):  # a hollow tray: bevelled rim, side walls, back
            g.box(steel, (sg * (W_ - RW) / 2, 0, -.02), (RW, H_, .066), .010); g.box(steel, (0, sg * (H_ - RW) / 2, -.02), (W_ - RW * 1.9, RW, .066), .010)
            g.box(dark, (sg * (W_ / 2 - .014), 0, -.05 - TD / 2), (.02, H_ - .02, TD - .04), .004); g.box(dark, (0, sg * (H_ / 2 - .014), -.05 - TD / 2), (W_ - .04, .02, TD - .04), .004)
            for t_ in np.arange(-H_ / 2 + .12, H_ / 2 - .08, .075): g.box(black, (sg * (W_ / 2 - .003), t_, -.15), (.006, .045, .10), .002)
            for t_ in np.arange(-W_ / 2 + .12, W_ / 2 - .08, .075): g.box(black, (t_, sg * (H_ / 2 - .003), -.15), (.045, .006, .10), .002)
            for sy in (-1, 1): g.cyl(dark, (sg * (W_ / 2 - .017), sy * (H_ / 2 - .017), .0135), .0095, .006, 2, 6); g.cyl(gold, (sg * (W_ / 2 - .16), sy * (H_ / 2 - .16), -TD - .06), .05, .04, 2, 6)
        g.box(black, (0, 0, -.03 - TD), (W_ - .03, H_ - .03, .03), .004)
        g.box(E[R.choice(('red', 'blue', 'cyan', 'vio'))], (W_ / 2 - .14, -H_ / 2 + .017, .0125), (.07, .007, .004), .001); g.build('tilebody', G_)
        me = bpy.data.meshes.new('scr'); a_, b2 = W_ / 2 - .032, H_ / 2 - .032; me.from_pydata([(-a_, -b2, 0), (a_, -b2, 0), (a_, b2, 0), (-a_, b2, 0)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(); i_ = .032 / U
        for li_, (ux, uy) in zip(range(4), ((px + i_, py + ph_ - i_), (px + pw - i_, py + ph_ - i_), (px + pw - i_, py + i_), (px + i_, py + i_))): uv.data[li_].uv = (ux / 1200, 1 - uy / 1200)
        me.materials.append(m); o = put(bpy.data.objects.new('scr', me), G_); o.location.z = .002; tiles.append((G_, (px + pw / 2) * U - S / 2, S / 2 - (py + ph_ / 2) * U, R.uniform(.05, .17), R.uniform(0, .5)))
grow = lambda t: (lambda x: 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2)(np.clip(t, 0, 1)); cs = .19 + .81 * grow((T - tb - .12) / 2.3); start = toR(np.array([4.9, 3.9, .55])); lift = sss(T, tb + .02, tb + 1.5)[:, None]; cp_ = start * (1 - lift)
yaw = -.62 + .12 * (T - 9.4) - 2 * pi * .62 * (1 - sss(T, tb + .5, tb + 4.6)); pit = .30 + .5 * (1 - sss(T, tb, tb + 3.6)); qs = [Matrix.Rotation(p, 3, 'X') @ Matrix.Rotation(y_, 3, 'Y') for p, y_ in zip(pit, yaw)]; qs = [m.to_quaternion() for m in qs]
for i in range(1, len(qs)):
    if qs[i].dot(qs[i - 1]) < 0: qs[i].negate()
qa = np.array([tuple(x) for x in qs]); ch = {('location', j): cp_[:, j] for j in range(3)} | {('scale', j): cs for j in range(3)} | {('rotation_quaternion', j): qa[:, j] for j in range(4)} | {('hide_render', 0): (T < tb - .02).astype(float)}; anim(cube, ch, FR)
def deep(o): return [o] + [y for c in o.children for y in deep(c)]
bpy.context.view_layer.update()
for G_, px, py, lf, dl in tiles:
    o1 = tb + 1.15 + dl * .6; o2 = tb + 2.35 + dl * 1.5; pop = sss(T, o1, o1 + .55) * (1 - sss(T, o2, o2 + .85)); zz = S / 2 + lf + pop * (1.5 + dl * 2.2); tw = pop * (dl - .25) * 1.4
    anim(G_, {('location', 0): px * (1 + .28 * pop), ('location', 1): py * (1 + .28 * pop), ('location', 2): zz, ('rotation_euler', 2): tw}, FR)
# ring: the network card's 16 slots
ring = empty('ring'); ring.rotation_euler = (.34, 0, -.2); fontm, _ = mat('ink', '#dfe8f2', .1, .5, '#dfe8f2', .35)
for i in range(16):
    a = i * pi / 8; on = i in (13, 14, 15, 0); g = Geo(); body = hot if on else steel; ec = E['red' if on else 'blue' if i == 12 else 'idle']; q = .168
    g.arc(dark, 4.90, 5.46, -.13, .0, a, q - .012); g.arc(body, 4.85, 5.52, -.02, .10, a, q, b=.025)
    for j in range(3): g.arc(dark, 4.93, 5.12, .098, .112, a + (j - 1) * .1, .043, 5, .006)
    g.arc(black, 5.22, 5.37, .095, .104, a, q * .88, 14, .003); g.arc(ec, 5.255, 5.335, .1, .125, a, q * .84, 14, .008)
    for j in range(17): g.arc(dark, 5.5, 5.585, -.10, .07, a - q * .86 + j * q * 1.72 / 16, .0028, 1, .002)
    for j in (-1, 1):
        for rr_ in (4.905, 5.45): aa_ = a + j * (q - .018); g.cyl(steel, (rr_ * math.cos(aa_), .108, -rr_ * math.sin(aa_)), .02, .02, 1, 6)
    for j in range(7): g.arc(ec if j < (6 if on else 2) else black, 4.838, 4.853, .02, .045, a - .09 + j * .03, .008, 1, .002)
    for yy_ in (-.07, .02): g.arc(dark if yy_ < 0 else gold, 5.08, 5.12, yy_ - .02, yy_ + .02, a + pi / 16, .034, 3, .01)
    Z = empty(f'slot{i}', ring); g.build('slot', Z)
    cu = bpy.data.curves.new('n', 'FONT'); cu.body = f'{i:02d}'; cu.size = .13; cu.extrude = .003; cu.align_x = cu.align_y = 'CENTER'; cu.materials.append(fontm); o = put(bpy.data.objects.new('n', cu), Z); an_ = a + .1; o.matrix_local = Matrix.Translation((5.025 * math.cos(an_), .116, -5.025 * math.sin(an_))) @ Matrix.Rotation(an_ + pi / 2, 4, 'Y') @ Matrix.Rotation(-pi / 2, 4, 'X')
    dl = tb + 2.5 + ((i * 5) % 16) * .085; w_ = 1 - sss(T, dl, dl + 1.5); dist = 15 * w_ + 0; sp = .055 * (T - 9.4) - 1.9 * w_
    anim(Z, {('location', 0): dist * np.cos(a + sp), ('location', 2): -dist * np.sin(a + sp), ('location', 1): 3.2 * w_ * math.sin(i * 2.4), ('rotation_euler', 1): sp, ('rotation_euler', 0): 1.6 * w_ * math.cos(i), ('scale', 0): np.where(T < dl - .05, 1e-4, 1), ('scale', 1): np.where(T < dl - .05, 1e-4, 1), ('scale', 2): np.where(T < dl - .05, 1e-4, 1)}, FR)
g = Geo(); g.box(E['pk'], (0, 0, 0), (.17, .15, .29), .03)
for a in range(3):
    dd = [.23, .21, .37]
    for p in (-1, 1):
        for q in (-1, 1): c = [0, 0, 0]; c[(a + 1) % 3] = p * dd[(a + 1) % 3] / 2; c[(a + 2) % 3] = q * dd[(a + 2) % 3] / 2; e_ = [.022] * 3; e_[a] = dd[a] + .02; g.box(steel, c, e_, .005)
pk = g.build('packet', ring); pa = -.62 - .8 * (T - 9.4); on = sss(T, tb + 4.4, tb + 4.9); anim(pk, {('location', 0): np.cos(pa) * 5.18, ('location', 1): .33 + 0 * T, ('location', 2): -np.sin(pa) * 5.18, ('rotation_euler', 1): np.unwrap(pa)} | {('scale', j): np.maximum(on, 1e-4) for j in range(3)}, FR)
# planet
def sphere(r, seg, m, name):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 5 // 8, radius=r); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); me.shade_smooth(); return bpy.data.objects.new(name, me)
sun = np.array([-.72, .5, .42]); sun /= np.linalg.norm(sun); sunw = RM @ sun
m, b = mat('planet', '#26313d', 0, .9, Specular_IOR_Level=.12); nn, L, ma = nodes(m.node_tree); co = nn('ShaderNodeTexCoord')
def noise(scale, det, dist=0., rough=.55, vec=None):
    x = nn('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = det; x.inputs['Roughness'].default_value = rough; x.inputs['Distortion'].default_value = dist; L(vec or co.outputs['Object'], x.inputs['Vector']); return x.outputs[0]
def mrange(v, a, b_, c=0., d=1.):
    x = nn('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); L(v, x.inputs[0])
    for i, q in enumerate((a, b_, c, d)): x.inputs[i + 1].default_value = q
    return x.outputs[0]
h = noise(.135, 9, .7, .55); fine = noise(1.1, 12, .3, .62); k_ = ma('MULTIPLY', h, 34); fr_ = ma('ABSOLUTE', ma('SUBTRACT', ma('FRACT', k_), .5)); line = mrange(fr_, .045, .012); major = mrange(ma('ABSOLUTE', ma('SUBTRACT', ma('FRACT', ma('DIVIDE', ma('ADD', k_, -.5), 5)), .5)), .47, .485)
hi_ = mrange(h, .575, .6); lo_ = mrange(h, .43, .41); ramp = nn('ShaderNodeValToRGB'); L(ma('ADD', h, ma('MULTIPLY', ma('SUBTRACT', fine, .5), .10)), ramp.inputs[0]); e = ramp.color_ramp.elements; e[0].position = .30; e[0].color = rgb('#0a121b'); e[1].position = .72; e[1].color = rgb('#6d7f92')
for p, c in ((.43, '#15202c'), (.47, '#2c3947'), (.58, '#465565')): e.new(p).color = rgb(c)
L(ramp.outputs[0], b.inputs['Base Color']); city = ma('MULTIPLY', mrange(noise(7, 3, 0, .8), .66, .74), mrange(noise(.5, 6, .5), .52, .62)); cc = nn('ShaderNodeCombineColor'); L(ma('ADD', ma('MULTIPLY', hi_, .9), .05), cc.inputs[0]); L(ma('ADD', ma('MULTIPLY', lo_, .22), .065), cc.inputs[1]); L(ma('ADD', ma('MULTIPLY', lo_, .95), .085), cc.inputs[2])
em1 = nn('ShaderNodeEmission'); L(cc.outputs[0], em1.inputs[0]); FD = nn('ShaderNodeMath', operation='MULTIPLY'); L(ma('MULTIPLY', line, ma('ADD', ma('MULTIPLY', ma('ADD', hi_, lo_), 1.9), .30)), FD.inputs[0]); L(FD.outputs[0], em1.inputs[1]); [(setattr(FD.inputs[1], 'default_value', v_), FD.inputs[1].keyframe_insert('default_value', frame=f_)) for f_, v_ in ((0, 0), (TB + 60, 0), (TB + 125, 1))]; em2 = nn('ShaderNodeEmission'); em2.inputs[0].default_value = rgb('#ffb066'); L(ma('MULTIPLY', city, 1.6), em2.inputs[1]); ad1, ad2 = nn('ShaderNodeAddShader'), nn('ShaderNodeAddShader'); L(b.outputs[0], ad1.inputs[0]); L(em1.outputs[0], ad1.inputs[1]); L(ad1.outputs[0], ad2.inputs[0]); L(em2.outputs[0], ad2.inputs[1]); L(ad2.outputs[0], next(x for x in m.node_tree.nodes if x.type == 'OUTPUT_MATERIAL').inputs[0])
bp = nn('ShaderNodeBump'); bp.inputs['Strength'].default_value = .8; bp.inputs['Distance'].default_value = .9; L(ma('ADD', ma('FLOOR', k_), ma('MULTIPLY', fine, 1.8)), bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
pl = put(sphere(33, 256, m, 'planet')); pl.location = (9, -37.5, -36); anim(pl, {('rotation_euler', 1): .02 * T, ('hide_render', 0): (T < tb - .001).astype(float)}, FR)
def shell_mat(name, col, st, pw, clouds=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return m, *nodes(t)
m, nn, L, ma = shell_mat('air', 0, 0, 0); geo = nn('ShaderNodeNewGeometry'); d1 = nn('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(geo.outputs['Normal'], d1.inputs[0]); L(geo.outputs['Incoming'], d1.inputs[1]); d2 = nn('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(geo.outputs['Normal'], d2.inputs[0]); d2.inputs[1].default_value = tuple(sunw)
cv = ma('ABSOLUTE', d1.outputs['Value']); edge = ma('MULTIPLY', ma('POWER', ma('MINIMUM', ma('MULTIPLY', cv, 3.4), 1), 1.8), ma('POWER', ma('SUBTRACT', 1, cv), 2.6)); em = nn('ShaderNodeEmission'); em.inputs[0].default_value = rgb('#3f86ff'); L(ma('MULTIPLY', ma('MULTIPLY', edge, ma('MAXIMUM', ma('ADD', d2.outputs['Value'], .3), 0)), 1.3), em.inputs[1]); tr = nn('ShaderNodeBsdfTransparent'); ad = nn('ShaderNodeAddShader'); L(em.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1]); mx = nn('ShaderNodeMixShader'); L(geo.outputs['Backfacing'], mx.inputs[0]); L(ad.outputs[0], mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); L(mx.outputs[0], nn('ShaderNodeOutputMaterial').inputs[0])
air = put(sphere(34.3, 256, m, 'air')); air.location = pl.location; air.visible_shadow = air.visible_glossy = False; vis(air, TB)
# shock wave, sparks and flour
m, nn, L, ma = shell_mat('shock', 0, 0, 0); lw = nn('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .22; em = nn('ShaderNodeEmission'); em.inputs[0].default_value = rgb('#ffd9b0'); oi = nn('ShaderNodeObjectInfo'); sep = nn('ShaderNodeSeparateColor'); L(oi.outputs['Color'], sep.inputs[0]); L(ma('MULTIPLY', ma('POWER', lw.outputs['Facing'], 3.5), sep.outputs[0]), em.inputs[1]); tr = nn('ShaderNodeBsdfTransparent'); ad = nn('ShaderNodeAddShader'); L(em.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1]); L(ad.outputs[0], nn('ShaderNodeOutputMaterial').inputs[0])
sh = sphere(1, 96, m, 'shock'); COL.objects.link(sh); sh.location = O; sh.visible_shadow = False; x_ = np.maximum(T - tb, 0); anim(sh, {('scale', j): .3 + 17 * (1 - np.exp(-x_ * 3.2)) for j in range(3)} | {('color', 0): 5 * np.exp(-x_ * 5.5), ('hide_render', 0): ((T < tb) | (T > tb + .9)).astype(float)}, FR)
spark, _ = mat('spark', '#ff9a40', 0, .5, '#ff8a30', 42); flour, _ = mat('flour', '#f3efe6', 0, .9); sm = [sphere(1, 8, q, 'dot').data for q in (spark, flour)]
for i in range(1100):
    fl = i % 3 != 0; dv = NR.normal(0, 1, 3); dv /= np.linalg.norm(dv); dv[2] = abs(dv[2]) * 1.1 - .15; v_ = NR.uniform(3, 13) if fl else NR.uniform(6, 19); life = NR.uniform(.5, 1.7) if not fl else 5; tq = np.maximum(T - tb, 0); pr_ = O + dv * .5 + dv * v_ * (1 - np.exp(-tq * 2.6))[:, None] * .8 + dv * .25 * tq[:, None]
    o = bpy.data.objects.new('dot', sm[fl]); COL.objects.link(o); sz = NR.uniform(.006, .022) if fl else NR.uniform(.008, .024); sc_ = np.maximum(sz * (1 - ss(tq, life * .4, life)), 1e-5); kk = np.unique(np.r_[0, np.arange(TB - 1, TB + 30), np.arange(TB + 30, N + 2, 6)]); anim(o, {('location', j): pr_[kk, j] for j in range(3)} | {('scale', j): sc_[kk] for j in range(3)} | {('hide_render', 0): ((T[kk] < tb) | (tq[kk] > life)).astype(float)}, kk)
# ================= light =================
for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
    e0 = o.data.energy; base = o.name.split('.')[0]
    for f in range(0, TB + 96, 2):
        t = f / FPS; fl = 1 - .55 * float(ss(t, tb - .8, tb)) * (.5 + .5 * math.sin(f * 2.4)); o.data.energy = e0 * fl * float(1 - ss(t, tb, tb + 2.9)); o.data.keyframe_insert('energy', frame=f)
def lamp(kind, color, frm, size_, keys, at=(0, 0, 0)):
    d = bpy.data.lights.new('s' + kind, kind); d.color = rgb(color)[:3]; gl = kind == 'SUN' or size_ == .25
    if kind == 'SUN': d.angle = .012
    elif kind == 'AREA': d.size = size_
    else: d.shadow_soft_size = size_
    o = put(bpy.data.objects.new('s' + kind, d)); o.visible_glossy = gl; zv = (Vector(frm) - Vector(at)).normalized(); xv = Vector((0, 1, 0)).cross(zv).normalized(); o.matrix_local = Matrix.Translation(frm) @ Matrix((xv, zv.cross(xv), zv)).transposed().to_4x4()
    for t, e_ in keys: d.energy = e_; d.keyframe_insert('energy', frame=round(t * FPS))
on = lambda p: ((0, 0), (tb, 0), (tb + 1.1, p)); lamp('SUN', '#fff0e2', tuple(sun * 30), 1, on(4.4)); lamp('AREA', '#4f8dff', (9, -3, 4), 5, on(420)); lamp('AREA', '#e84438', (-9, -4, -4), 4, on(320)); lamp('AREA', '#c8d8ee', (-3, 8, 9), 6, on(260))
hk = lambda p: ((0, 0), (tb, 0), (tb + .5, p), (tb + 2.4, p), (tb + 4.6, 0)); lamp('AREA', '#ffeedd', (-9, 13, 13), 8, hk(4000)); lamp('AREA', '#9fc0ff', (13, 7, 6), 7, hk(1700)); lamp('AREA', '#cfe0ff', (-7, 5, -3), 2.5, on(480), (-5.0, 2.8, 1.2))
lamp('POINT', '#7fd0ff', (-6.35, 4.2, -.4), .3, on(420)); lamp('POINT', '#ff8a6a', (-3.75, 2.0, -.6), .3, on(150)); lamp('POINT', '#dfeaff', (-5.85, 4.2, 4.2), .5, on(110))
lamp('POINT', '#ffb070', tuple(toR((4.9, 3.9, 1.25))), .25, ((0, 0), (tb - .9, 0), (tb - .25, 260), (tb - .04, 1500), (tb + .03, 16000), (tb + .2, 5200), (tb + .7, 700), (tb + 1.8, 0)))
def panel(w_, h_, frm, col, power):
    m = bpy.data.materials.new('panel'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e_ = t.nodes.new('ShaderNodeEmission'); e_.inputs[0].default_value = rgb(col); e_.inputs[1].default_value = power; t.links.new(e_.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); g = Geo(); g.box(m, (0, 0, 0), (w_, h_, .02), .001); o = g.build('panel', None, 0); zv = Vector(frm).normalized(); xv = Vector((0, 1, 0)).cross(zv).normalized(); o.matrix_local = Matrix.Translation(frm) @ Matrix((xv, zv.cross(xv), zv)).transposed().to_4x4(); o.visible_camera = o.visible_shadow = o.visible_diffuse = False; vis(o, TB + 6)
panel(16, 1.6, (-6, 13, 5), '#dbe8fa', 2.2); panel(1.6, 14, (-15, 4, 3), '#ffe6d4', 3.2); panel(14, 1.2, (4, 3, -16), '#ff7a66', 3)
g_ = next(o for o in bpy.data.objects if o.name.startswith('gnd')); vis(g_, 0, TB)
# sky: the dark studio before, the nebula after
w = sc.world; t = w.node_tree; nn, L, ma = nodes(t); old = next(x for x in t.nodes if x.type == 'BACKGROUND'); out = next(x for x in t.nodes if x.type == 'OUTPUT_WORLD'); tc = nn('ShaderNodeTexCoord'); vr = nn('ShaderNodeVectorRotate', rotation_type='Z_AXIS'); vr.inputs['Angle'].default_value = -pi / 4; L(tc.outputs['Generated'], vr.inputs['Vector']); VV = vr.outputs[0]
def nz(scale, det, dist, off_):
    a = nn('ShaderNodeVectorMath', operation='ADD'); L(VV, a.inputs[0]); a.inputs[1].default_value = off_; x = nn('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = det; x.inputs['Distortion'].default_value = dist; x.inputs['Roughness'].default_value = .6; L(a.outputs[0], x.inputs['Vector']); return x.outputs[0]
bd = nn('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(VV, bd.inputs[0]); bd.inputs[1].default_value = Vector((.40, -.25, .88)).normalized(); band = mrange(ma('ABSOLUTE', ma('SUBTRACT', bd.outputs['Value'], .12)), .02, .62, 1, 0); gas = ma('MULTIPLY', ma('MULTIPLY', mrange(nz(2.3, 14, 1.1, (3, 1, 5)), .42, .78), band), ma('SUBTRACT', 1.05, mrange(nz(4.4, 14, 1.6, (8, 2, 1)), .46, .66)))
hue = nn('ShaderNodeValToRGB'); L(nz(1.2, 3, .4, (1, 7, 2)), hue.inputs[0]); e = hue.color_ramp.elements; e[0].position = .36; e[0].color = rgb('#2a5fd8'); e[1].position = .64; e[1].color = rgb('#d8402f'); e.new(.5).color = rgb('#5a48b0')
def star(scale, sz, gate):
    v = nn('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = scale; L(VV, v.inputs['Vector']); sp = nn('ShaderNodeSeparateColor'); L(v.outputs['Color'], sp.inputs[0]); return ma('MULTIPLY', mrange(v.outputs['Distance'], 0, sz, 1, 0), ma('POWER', mrange(sp.outputs[0], gate, 1), 3))
st = ma('ADD', ma('MULTIPLY', star(120, .05, .45), 5), ma('MULTIPLY', star(260, .085, .25), 1.8)); b1, b2, b3 = (nn('ShaderNodeBackground') for _ in range(3)); L(hue.outputs[0], b1.inputs[0]); L(ma('MULTIPLY', gas, .62), b1.inputs[1]); b2.inputs[0].default_value = (1, .95, .9, 1); L(st, b2.inputs[1]); b3.inputs[0].default_value = (.0018, .0026, .005, 1)
a1_, a2_ = nn('ShaderNodeAddShader'), nn('ShaderNodeAddShader'); L(b1.outputs[0], a1_.inputs[0]); L(b2.outputs[0], a1_.inputs[1]); L(a1_.outputs[0], a2_.inputs[0]); L(b3.outputs[0], a2_.inputs[1]); mx = nn('ShaderNodeMixShader'); L(old.outputs[0], mx.inputs[1]); L(a2_.outputs[0], mx.inputs[2]); L(mx.outputs[0], out.inputs[0])
for f, v in ((0, 0), (TB - 1, 0), (TB, 1)): mx.inputs[0].default_value = v; mx.inputs[0].keyframe_insert('default_value', frame=f)
# ================= camera: a dolly zoom that starts almost flat =================
cam = sc.camera; cam.parent = root; cam.rotation_mode = 'QUATERNION'; cd = cam.data; cd.type = 'PERSP'; cd.shift_x = cd.shift_y = 0; cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24; cd.clip_start = .05; cd.clip_end = 2000
s_ = sss(T, tb + .15, tb + 5.6); el = np.radians(29.5) * (1 - s_) + math.radians(2.17) * s_; az = np.radians(-15) * np.sin(pi * s_); dist = np.exp(np.log(62 - 1.2 * T) * (1 - s_) + math.log(14.9) * s_); vh = (11.2 - .30 * np.minimum(T, tb)) * (1 - s_) + 8.546 * s_ + 8.2 * ss(T, tb + .02, tb + .85) * (1 - sss(T, tb + 1.7, tb + 5.2))
tgt0 = toR(np.array([4.35, 3.7, 1.35])); tg = tgt0[None] * (1 - s_)[:, None]; sk = .22 * np.exp(-np.maximum(T - tb, 0) * 3.4) * (T >= tb) + .02 * np.where(T < tb, s ** 3, 0); loc, rot = [], []
for i in range(len(T)):
    dv = np.array([math.sin(az[i]) * math.cos(el[i]), math.sin(el[i]), math.cos(az[i]) * math.cos(el[i])]); tgx = tg[i] + sk[i] * np.array([math.sin(i * 2.9), math.cos(i * 3.7), 0]); p = tgx + dv * dist[i]; zv = Vector(dv); xv = Vector((0, 1, 0)).cross(zv).normalized(); q = Matrix((xv, zv.cross(xv), zv)).transposed().to_quaternion(); loc.append(p); rot.append(tuple(q))
loc, rot = np.array(loc), np.array(rot)
for i in range(1, len(rot)):
    if rot[i] @ rot[i - 1] < 0: rot[i] *= -1
cam.matrix_parent_inverse.identity(); anim(cam, {('location', j): loc[:, j] for j in range(3)} | {('rotation_quaternion', j): rot[:, j] for j in range(4)}, FR); anim(cd, {('lens', 0): 12 / (vh / 2 / dist)}, FR, 'CAMERA')
sc.frame_start, sc.frame_end = 0, N; sc.render.fps = FPS; sc.view_settings.view_transform = 'Standard'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'boom.blend')); print('BUILT', len(bpy.data.objects), 'objects', round(time.time() - t00, 1), 's')
