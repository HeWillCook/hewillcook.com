# blender -b boom.blend -P blank.py -- <frames> <scale> <spp> <dir>   the film with blank screens, plus a mask of where they show
# blender -b boom.blend -P blank.py -- quads                          where every pane sits in every frame -> quads.npz
# Nothing here depends on what the pages say. compose.py puts them in afterwards.
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); QUADS = sys.argv[sys.argv.index('--') + 1] == 'quads'
if QUADS: sys.argv += ['0', '1', '1', 'none']
code = open(os.path.join(HERE, 'counter.py')).read(); exec(compile(code[:code.index("sys.argv = sys.argv[:")], 'counter.py', 'exec'))
import re
SCREENS = [m for m in bpy.data.materials if re.match(r's_screen[0-4](\.\d+)?$', m.name)]; print('screens', [m.name for m in SCREENS]); assert len(SCREENS) >= 10
face_of = lambda m: int(m.name[8])
if QUADS:
    # corners in clip space at the start, middle and end of each frame's shutter
    dg = bpy.context.evaluated_depsgraph_get(); obs = [o for o in D_ if o.type == 'MESH' and o.material_slots and o.material_slots[0].material in SCREENS]; print('panes', len(obs))
    LAST = 285; T3 = (-.225, 0, .225); out = np.full((LAST + K + 1, 3, len(obs), 4, 4), np.nan, 'f4'); lens_ = np.zeros((LAST + K + 1, 3), 'f4')
    loc4 = [np.array([[*v.co, 1] for v in o.data.vertices]) for o in obs]; real = {o.name for o in REAL}
    for f in range(-K, LAST + 1):
        for i, d in enumerate(T3):
            q = f + d; fl = math.floor(q); sc.frame_set(fl, subframe=q - fl); V = cam.matrix_world.inverted(); P = np.array(cam.calc_matrix_camera(dg, x=1920, y=1200) @ V)
            for j, o in enumerate(obs):
                if (o.name in real) != (f >= TB): continue
                out[f + K, i, j] = loc4[j] @ np.array(o.matrix_world).T @ P.T
        lens_[f + K] = cd.lens, foc[min(f + K, len(foc) - 1)], 1.1 if f < 0 else 1.1 + f * .4
        if f % 40 == 0: print('QUADS', f, flush=True)
    uvs = np.array([[tuple(o.data.uv_layers[0].data[k].uv) for k in range(4)] for o in obs], 'f4')
    np.savez_compressed(os.path.join(HERE, 'quads.npz'), clip=out, uv=uvs, face=np.array([face_of(o.material_slots[0].material) for o in obs]), lens=lens_, power=np.array([next(x for x in SCREENS[0].node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value]), sensor=np.array([cd.sensor_height])); print('QUADS SAVED'); sys.exit()
vl = sc.view_layers[0]; aov = vl.aovs.add(); aov.name = 'pages'; aov.type = 'COLOR'
for m in SCREENS:
    t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); assert not b.inputs['Emission Strength'].links; p = b.inputs['Emission Strength'].default_value
    lpn = t.nodes.new('ShaderNodeLightPath'); mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = -p; mu.inputs[2].default_value = p; t.links.new(lpn.outputs['Is Camera Ray'], mu.inputs[0]); t.links.new(mu.outputs[0], b.inputs['Emission Strength'])  # dark to the camera, still lighting the room
    # the mask: how much of the page's light reaches the camera through the glass, one color channel per set of sides that never meet
    fr = t.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.5; k_ = t.nodes.new('ShaderNodeMath'); k_.operation = 'MULTIPLY_ADD'; k_.inputs[1].default_value = -b.inputs['Coat Weight'].default_value; k_.inputs[2].default_value = 1; t.links.new(fr.outputs[0], k_.inputs[0])
    cc = t.nodes.new('ShaderNodeCombineColor'); t.links.new(k_.outputs[0], cc.inputs[{0: 0, 2: 0, 1: 1, 3: 1, 4: 2}[face_of(m)]]); a_ = t.nodes.new('ShaderNodeOutputAOV'); a_.aov_name = 'pages'; t.links.new(cc.outputs[0], a_.inputs['Color'])
sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['render'] + A
src = open(os.path.join(HERE, 'boom.py')).read(); src = src[:src.index("t00 = time.time()")].replace('for f in FL:', 'for f in [q_ - K for q_ in FL]:').replace("{f:04d}.exr", "{f + K:04d}.exr").replace('sc.frame_set(f);', 'sc.frame_set(f); act(f);')
a = "r.image_settings.file_format = 'OPEN_EXR';"; assert a in src; src = src.replace(a, "r.image_settings.media_type = 'MULTI_LAYER_IMAGE'; r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; c.adaptive_min_samples = min(spp, 64);")
exec(compile(src, 'boom.py', 'exec'))
