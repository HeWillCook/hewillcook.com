# blender -b boom.blend -P dogfilm.py -- <frames> <scale> <spp> <dir> : the film, with Will's dog instead of the cat
import bpy, math, os, sys, numpy as np
from mathutils import Matrix, Vector, Quaternion, Euler
HERE = os.path.dirname(os.path.abspath(__file__)); A = sys.argv[sys.argv.index('--') + 1:]; pi = math.pi; FPS, N, TB = 30, 285, 66; tb = TB / FPS
for o in list(bpy.data.objects):
    if o.name.startswith('p_cat'): print('gone', o.name); bpy.data.objects.remove(o)
C = np.array([4.7, 3.9, 2.0]); O = np.array([4.9, 3.9, .9]); q2 = math.sqrt(.5); RM = np.array([[q2, 0, q2], [q2, 0, -q2], [0, 1, 0]]); toR = lambda p: (np.asarray(p) - C) @ RM
sss = lambda x, a, b: (lambda t: t ** 3 * (t * (6 * t - 15) + 10))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
D = np.load(os.path.join(HERE, 'dog3d.npz')); lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4) ** 1.30 * 1.55
dog = bpy.data.objects.new('dog', None); bpy.context.scene.collection.objects.link(dog); dog.parent = bpy.data.objects['root']; dog.rotation_mode = 'QUATERNION'; OFF = np.array([0, .35, 1.9]); PM = np.fromfile(os.path.join(HERE, 'pose.f32'), 'f4').reshape(-1, 24, 4, 4).transpose(0, 1, 3, 2).astype('f8')
def mat(name, rough, coat=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; t.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .04; b.inputs['Specular IOR Level'].default_value = spec; return m
def solid(name, v, t, c, m):
    me = bpy.data.meshes.new(name); me.from_pydata((v + OFF).tolist(), [], t.tolist()); at = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[lin(c), np.ones(len(c))].astype('f4').ravel()); me.materials.append(m); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = dog; return o
nose = D['g'] > .3; PARTS = []; sk = solid('dogskin', D['v'], D['t'], D['c'] * .7, mat('dogskin', .75, 0, .25)); wet = mat('dognose', .32, .5); sk.data.materials.append(wet); sk.data.polygons.foreach_set('material_index', nose[D['t']].all(1).astype('i4'))
ey = solid('dogeyes', D['ev'], D['et'], D['ec'], mat('dogeyes', .15, 1.)); co = solid('dogcollar', D['cv'], D['ct'], D['cc'], mat('dogcollar', .8))
h = D['h'] + OFF.astype('f4'); n, k = h.shape[:2]; hc = bpy.data.hair_curves.new('dogfur'); hc.add_curves([k] * n); hc.attributes['position'].data.foreach_set('vector', h.astype('f4').ravel())
r = hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.tile(np.array([.0034, .0032, .0027, .0018, .0004], 'f4'), n)); a = hc.attributes.new('col', 'FLOAT_COLOR', 'CURVE'); a.data.foreach_set('color', np.c_[lin(D['hc']), np.ones(n)].astype('f4').ravel())
m = bpy.data.materials.new('dogfur'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .55; b.inputs['Specular IOR Level'].default_value = .22; at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; t.links.new(at.outputs['Color'], b.inputs['Base Color']); t.links.new(b.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); hc.materials.append(m)
fur = bpy.data.objects.new('dogfur', hc); bpy.context.scene.collection.objects.link(fur); fur.parent = dog; bpy.context.scene.cycles_curves.shape = 'RIBBONS'
one = lambda n, b: (np.full((n, 4), b, int), np.tile([1., 0, 0, 0], (n, 1)))
for o, v, (bi, bw) in ((sk, D['v'], (D['bi'], D['bw'])), (ey, D['ev'], one(len(D['ev']), 3)), (co, D['cv'], one(len(D['cv']), 2))): PARTS.append((o.data.vertices, v.astype('f8'), bi.astype(int), bw, o.data))
PARTS.append((hc.attributes['position'].data, D['h'].reshape(-1, 3).astype('f8'), np.repeat(D['hbi'], k, 0).astype(int), np.repeat(D['hbw'], k, 0), hc))
def bend(f, v, bi, bw):
    M = PM[min(f, len(PM) - 1)]; out = np.zeros_like(v)
    for j in range(4): m = M[bi[:, j]]; out += bw[:, j:j + 1] * (np.einsum('nij,nj->ni', m[:, :3, :3], v) + m[:, :3, 3])
    return out + OFF
def pose(f):
    for dst, v, bi, bw, own in PARTS:
        dst.foreach_set('vector' if own is hc else 'co', bend(f, v, bi, bw).astype('f4').ravel()); own.update_tag()
        if own is not hc: own.update()
    T = f / FPS; u = min(max((T - tb - .20) / .42, 0), 1); s = 0 if u <= 0 else 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; mid = Vector((0, .03, .19)); helm.matrix_local = Matrix.Translation(Vector(OFF.tolist())) @ Matrix(PM[min(f, len(PM) - 1)][3].tolist()) @ Matrix.Translation(mid) @ Matrix.Scale(max(s, 1e-4), 4) @ Matrix.Translation(-mid)
    for o in helm.children: o.hide_render = u <= 0
# ---- her helmet, the same shapes as the live one ----
import bmesh
helm = bpy.data.objects.new('helmet', None); bpy.context.scene.collection.objects.link(helm); helm.parent = dog; HP = []; HR, RZ, RR, MY, MZ = .8, -.42, .52, .03, .19
def shade(name, col, rough, metal=0., coat=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*[((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in [int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)]], 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; return m
def put(name, v, fc, m, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v], [], fc); me.materials.append(m); me.shade_smooth()
    if uv is not None: l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.array([uv[i] for fa in fc for i in fa], 'f4').ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = helm; HP.append(o); return o
def sweep(prof, n=96, wrap=False, axis='z'):  # turn a profile of (radius, along) about her neck
    v = [(r_ * math.sin(a), -r_ * math.cos(a), h_) for a in np.arange(n + 1) * 2 * pi / n for r_, h_ in prof]; w_ = len(prof); return v, [[i * w_ + j, (i + 1) * w_ + j, (i + 1) * w_ + (j + 1) % w_, i * w_ + (j + 1) % w_] for i in range(n) for j in range(w_ if wrap else w_ - 1)]
lift = lambda v, dz=0.: [(x, y + MY, z + dz) for x, y, z in v]; white, steel, dark, red = shade('hwhite', '#e9ecef', .35, 0, .4), shade('hsteel', '#8fa4bb', .25, .9), shade('hdark', '#0b0d11', .7), shade('hred', '#d8352a', .35, 0, .4)
band = shade('hband', '#ffffff', .4, 0, .3); tx = band.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(HERE, 'band.png')); band.node_tree.links.new(tx.outputs['Color'], next(x for x in band.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
n_ = 96; bv, buv = [], []
for i in range(n_ + 1):
    for s_ in (0, 1): a = i / n_ * 2 * pi + pi / 4 + pi; bv.append(((RR + .035) * math.sin(a), -(RR + .035) * math.cos(a) + MY, RZ - .03 + (s_ - .5) * .15)); buv.append((i / n_, s_))
put('hbandm', bv, [[i * 2, (i + 1) * 2, (i + 1) * 2 + 1, i * 2 + 1] for i in range(n_)], band, buv)
ringp = lambda r_, z_: [(RR + .022 + r_ * math.cos(b_), RZ + z_ + r_ * math.sin(b_)) for b_ in np.arange(12) * pi / 6]
for nm, r_, z_, m_ in (('hlip', .030, .055, steel), ('hfoot', .034, -.115, white)): v_, f_ = sweep(ringp(r_, z_), wrap=True); put(nm, lift(v_), f_, m_)
v_, f_ = sweep([(.30, RZ - .09), (RR + .02, RZ - .09)]); put('hseal', lift(v_), f_, dark)
def puck(r_, h_, x_, sd, m_):
    c_ = np.arange(40) * 2 * pi / 40; pr = [(0, h_ / 2), (r_ * .90, h_ / 2), (r_ * .94, h_ / 2 - .008), (r_, -h_ / 2)]; v = [(sd * (x_ + hh), MY + rr * math.cos(a), MZ - .02 + rr * math.sin(a)) for rr, hh in pr for a in c_]; put('hpuck', v, [[i * 40 + j, i * 40 + (j + 1) % 40, (i + 1) * 40 + (j + 1) % 40, (i + 1) * 40 + j] for i in range(3) for j in range(40)], m_)
for sd in (-1, 1): puck(.17, .07, HR - .012, sd, white); puck(.115, .05, HR + .038, sd, red)
c_ = np.arange(10) * 2 * pi / 10; put('hrod', [(HR + .05 + .012 * math.cos(a), MY + hh, MZ - .02 + .012 * math.sin(a)) for hh in (.08, .48) for a in c_], [[j, (j + 1) % 10, 10 + (j + 1) % 10, 10 + j] for j in range(10)], steel)
tipm = bpy.data.materials.new('htip'); tipm.use_nodes = True; b_ = next(x for x in tipm.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b_.inputs['Emission Color'].default_value = (.11, .31, 1, 1); b_.inputs['Emission Strength'].default_value = 6
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=.036); me = bpy.data.meshes.new('htip'); bm.to_mesh(me); me.materials.append(tipm); me.shade_smooth(); o = bpy.data.objects.new('htip', me); bpy.context.scene.collection.objects.link(o); o.parent = helm; o.location = (HR + .05, MY + .50, MZ - .02); HP.append(o)
gl = bpy.data.materials.new('hglass'); gl.use_nodes = True; t = gl.node_tree; t.nodes.clear(); lw = t.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = .5; pw = t.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; t.links.new(lw.outputs['Facing'], pw.inputs[0]); pw.inputs[1].default_value = 3.4; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; t.links.new(pw.outputs[0], mu.inputs[0]); mu.inputs[1].default_value = .72; mu.inputs[2].default_value = .035
tr = t.nodes.new('ShaderNodeBsdfTransparent'); gs = t.nodes.new('ShaderNodeBsdfGlossy'); gs.inputs['Roughness'].default_value = .02; mx = t.nodes.new('ShaderNodeMixShader'); t.links.new(mu.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(gs.outputs[0], mx.inputs[2]); em = t.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (.10, .26, 1, 1); p5 = t.nodes.new('ShaderNodeMath'); p5.operation = 'POWER'; t.links.new(lw.outputs['Facing'], p5.inputs[0]); p5.inputs[1].default_value = 5; m5 = t.nodes.new('ShaderNodeMath'); m5.operation = 'MULTIPLY'; t.links.new(p5.outputs[0], m5.inputs[0]); m5.inputs[1].default_value = .8; t.links.new(m5.outputs[0], em.inputs['Strength']); ad = t.nodes.new('ShaderNodeAddShader'); t.links.new(mx.outputs[0], ad.inputs[0]); t.links.new(em.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
a0 = math.acos((RZ - MZ) / HR); v_, f_ = sweep([(HR * math.sin(a), MZ + HR * math.cos(a)) for a in np.linspace(1e-3, a0, 48)], 96); dome = put('hdome', lift(v_), f_, gl); dome.visible_shadow = False
pose(0)
# she sits on her bed in the kitchen, then flies off with everything else and ends where the live site has her
KS, FS = .40, .62; v0 = bend(0, D['v'].astype('f8'), D['bi'].astype(int), D['bw']); y0 = v0[:, 1].min(); z0 = -1.30; HOME = np.array([6.15, .98, .085 - y0 * KS]); SEAT = np.array([math.sin(.5), 0, math.cos(.5)]) * -z0 * KS; print('sits', y0, z0); LAST = np.array([-4.75, 2.2, 1.6]); hang = O + (HOME - O) * 1.62 + np.array([0, 0, 1.2]); d = hang - C; hang = C + d * max(1, 4.5 / np.linalg.norm(d))
e3 = lambda x, y, z: (Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X') @ Matrix.Rotation(z, 3, 'Z')).to_quaternion()
q0, q1 = e3(0, .5, 0), e3(.1, .86, .04); prev = None
for f in range(0, N + 2):
    T = f / FPS; tau = max(T - tb - .045, 0); u = (1 - math.exp(-tau * 4.6)) * .84 + .085 * tau; w = float(sss(T, tb + 1.6, tb + 4.9)); base = toR(HOME) + SEAT * (1 - min(u, 1)) + (np.array([-6.4, .2, 4.2]) - toR(HOME)) * u + np.array([0, 1.1 * math.sin(pi * min(u / .84, 1)), 0]); p = base * (1 - w) + LAST * w + np.array([-.5 * math.sin(pi * w), .3 * math.sin(pi * w), .8 * math.sin(pi * w)])
    s = min(max((T - tb + .95) / .95, 0), 1) ** 2.5 if T < tb else 0; p = p + s * .010 * np.array([math.sin(T * 47), abs(math.sin(T * 41)), math.sin(T * 53)])
    dog.location = p; j = 1 - math.exp(-tau * 1.6); q = q0.slerp(q1, w) @ Quaternion((0, 0, 1), 2 * pi * w) @ Quaternion((1, 0, 0), -.35 * j * (1 - w)) @ Quaternion((0, 0, 1), .5 * j * (1 - w))
    if prev and q.dot(prev) < 0: q.negate()
    prev = q.copy(); dog.rotation_quaternion = q; g_ = min(u / .84, 1); dog.scale = ((KS + (.95 - KS) * g_) * (1 - w) + FS * w,) * 3
    for c in ('location', 'rotation_quaternion', 'scale'): dog.keyframe_insert(c, frame=f)
if '--close' in A:  # a portrait, to check her against the photos
    A.remove('--close'); cam = bpy.context.scene.camera; cam.animation_data_clear(); cam.data.animation_data_clear(); f = int(A[0].split(',')[0]); bpy.context.scene.frame_set(f); near = f < TB; pose(f); bpy.context.view_layer.update()
    M = dog.matrix_world; at = M @ Vector((np.array(PM[f][3] @ np.array([0, 0, .1, 1.]))[:3] + OFF).tolist()); fr = Vector((RM @ (np.array([.1, .55, 1.]))).tolist()).normalized() * (2.6 if near else 6.0); cam.parent = None; cam.matrix_world = Matrix.Translation(at + fr) @ fr.to_track_quat('Z', 'Y').to_matrix().to_4x4(); cam.data.lens = 40
# her bed: a stuffed ring and a cushion, which goes the way of the rest of the kitchen
import bmesh
bed = bpy.data.objects.new('dogbed', None); bpy.context.scene.collection.objects.link(bed); bed.parent = dog.parent; bed.rotation_mode = 'QUATERNION'
def cloth(name, col, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); m = bpy.data.materials.new(name); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*lin(np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)])), 1); b.inputs['Roughness'].default_value = .9; b.inputs['Sheen Weight'].default_value = .5; me.materials.append(m); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = bed
def ringy(R, r, sy, puff, U=96, W=20):
    v = [((lambda rr: ((R[0] * 1 + rr * math.cos(b)) * math.cos(a), .0 + sy * rr * math.sin(b), (R[1] + rr * math.cos(b)) * math.sin(a)))(r * (1 + puff * abs(math.sin(a * 7))))) for a in np.arange(U) * 2 * pi / U for b in np.arange(W) * 2 * pi / W]; return v, [[i * W + j, i * W + (j + 1) % W, ((i + 1) % U) * W + (j + 1) % W, ((i + 1) % U) * W + j] for i in range(U) for j in range(W)]
cloth('bedring', '#c23a30', *ringy((.62, .80), .125, .95, .10)); n_ = 64
cloth('bedpad', '#7d7468', [(0, .045, 0)] + [(.60 * r_ * math.cos(a), .045 - .02 * r_ ** 6, .78 * r_ * math.sin(a)) for r_ in (.5, .85, 1.) for a in np.arange(n_) * 2 * pi / n_], [[0, 1 + (j + 1) % n_, 1 + j] for j in range(n_)] + [[1 + i * n_ + j, 1 + i * n_ + (j + 1) % n_, 1 + (i + 1) * n_ + (j + 1) % n_, 1 + (i + 1) * n_ + j] for i in range(2) for j in range(n_)])
BH = np.array([HOME[0], HOME[1], .03]); hb = O + (BH - O) * 1.75 + np.array([1.6, .6, -1.6])
for f in range(0, N + 2):
    T = f / FPS; tau = max(T - tb - .02, 0); u = (1 - math.exp(-tau * 4.2)) * .84 + .085 * tau; w = float(sss(T, tb + 1.5, tb + 4.4)); bed.location = toR(BH + (hb - BH) * u) * (1 - w) + np.array([-9.5, -6.5, -4.]) * w; bed.rotation_quaternion = Quaternion((0, 1, 0), .5) @ Quaternion((-1, .2, .3), 1.5 * (1 - math.exp(-tau * 1.2)) + .5 * tau); bed.scale = (max(1 - w, 1e-4),) * 3
    for c in ('location', 'rotation_quaternion', 'scale'): bed.keyframe_insert(c, frame=f)
# a soft light that only falls on her
only = bpy.data.collections.new('onlydog'); [only.objects.link(o) for o in (sk, ey, co, fur, *[h_ for h_ in HP if h_ is not dome])]
for nm, off, col, e0, e1, sz in (('key', (-.9, 1.3, 1.1), (1, .95, .88), 16, 120, 1.), ('face', (.5, .35, 1.7), (.86, .92, 1), 7, 60, .8)):
    l = bpy.data.lights.new('dog' + nm, 'AREA'); l.color = col; l.size = sz; o = bpy.data.objects.new('dog' + nm, l); bpy.context.scene.collection.objects.link(o); o.parent = dog.parent; o.light_linking.receiver_collection = only; o.visible_glossy = o.visible_camera = False; zv = Vector(off).normalized(); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = zv.to_track_quat('Z', 'Y')
    for f in list(range(0, N + 2, 2)): w = float(sss(f / FPS, tb, tb + .8)); s = 1.7 + 1.9 * w; bpy.context.scene.frame_set(f); o.location = dog.location + Vector(off) * s; l.energy = e0 + (e1 - e0) * w; l.size = sz * s; o.keyframe_insert('location', frame=f); l.keyframe_insert('energy', frame=f); l.keyframe_insert('size', frame=f)
act = pose
sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['render'] + A
src = open(os.path.join(HERE, 'boom.py')).read(); exec(compile(src[:src.index("t00 = time.time()")].replace('sc.frame_set(f);', 'sc.frame_set(f); act(f);'), 'boom.py', 'exec'))
