# blender -b boom.blend -P bare.py -- 0 1 128 bare   the counter as it is before the net lands on it: the film's first frame with nothing on it
import os
HERE = os.path.dirname(os.path.abspath(__file__))
def bare():
    LO.hide_render = True
    for o in NET: o.hide_render = True
    for o, l, _ in BEADS: o.hide_render = l.hide_render = True
code = open(os.path.join(HERE, 'blank.py')).read(); a = "'sc.frame_set(f); act(f);'"; assert a in code
exec(compile(code.replace(a, "'sc.frame_set(f); act(f); bare();'"), 'blank.py', 'exec'))
