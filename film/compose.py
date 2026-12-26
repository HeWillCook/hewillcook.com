# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy","scipy","pillow","OpenEXR","opencv-python-headless"]
# ///
# Puts the current pages into the finished film.  compose.py <film dir> <pages dir> <png dir> [frames]
# film dir: frames/%04d.exr (blank screens + mask), quads.npz (where each pane sits). pages dir: face0..4.png
import sys, os, glob, numpy as np, OpenEXR, cv2
from concurrent.futures import ProcessPoolExecutor
from grade import finish
cv2.setNumThreads(1); FILM, PAGES, OUT = sys.argv[1:4]; Q = np.load(f'{FILM}/quads.npz'); CLIP, UV, FACE, LENS, POWER, SENSOR = (Q[k] for k in ('clip', 'uv', 'face', 'lens', 'power', 'sensor')); CH = np.array([0, 1, 0, 1, 2])
STEPS = 9; GLARE = .08; MIP = {}
def page(f):
    if f not in MIP:
        x = cv2.imread(f'{PAGES}/face{f}.png')[..., ::-1].astype(np.float32) / 255; x = np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4).astype(np.float32); MIP[f] = [x]
        while MIP[f][-1].shape[0] > 40: MIP[f].append(cv2.resize(MIP[f][-1], None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
    return MIP[f]
def read(p):
    with OpenEXR.File(p) as e: c = {f'{q.name()}/{k}': v.pixels for q in e.parts for k, v in q.channels.items()}
    get = lambda n: np.asarray(next(v for k, v in c.items() if n in k), np.float32)[..., :3]
    return get('Combined'), get('pages')
def pages(n, h, w):
    """The pages as the camera sees them, before anything stands in the way: light and coverage for each mask channel."""
    col = np.zeros((3, h, w, 3), np.float32); cov = np.zeros((3, h, w), np.float32); lens, foc, stop = LENS[n]; px = np.array([w / 1920, h / 1200])
    for j in range(CLIP.shape[2]):
        c = CLIP[n, :, j].astype(float)
        if not np.isfinite(c).all() or (c[..., 3] < .05).any(): continue
        a = c[1, :, :2] / c[1, :, 3:]; e1, e2 = a[1] - a[0], a[2] - a[0]
        if e1[0] * e2[1] - e1[1] * e2[0] <= 0: continue  # facing away
        xy = np.stack([(c[..., 0] / c[..., 3] + 1) * w / 2, (1 - c[..., 1] / c[..., 3]) * h / 2], -1); z = float(c[1, :, 3].mean())
        ap = lens / 1000 / stop; blur = ap * lens / 1000 / max(foc - lens / 1000, 1e-3) * abs(z - foc) / z / (SENSOR[0] / 1000) * h  # width of an out-of-focus point, in pixels
        pad = int(blur * 1.5) + 3; lo = np.maximum(np.floor(xy.min((0, 1))).astype(int) - pad, 0); hi = np.minimum(np.ceil(xy.max((0, 1))).astype(int) + pad, (w, h))
        if (hi - lo < 1).any(): continue
        m = page(FACE[j]); size = m[0].shape[0]; uv = UV[j] * [1, -1] + [0, 1]; span = np.linalg.norm((uv[1] - uv[0]) * size) / max(np.linalg.norm(xy[1, 1] - xy[1, 0]), 1), np.linalg.norm((uv[3] - uv[0]) * size) / max(np.linalg.norm(xy[1, 3] - xy[1, 0]), 1)
        lv = int(np.clip(np.floor(np.log2(max(min(span), .5) * .75)), 0, len(m) - 1)); tex = m[lv]; src = (uv * tex.shape[0] - .5).astype(np.float32)
        x0, y0 = np.maximum(np.floor(src.min(0)).astype(int) - 2, 0); x1, y1 = np.ceil(src.max(0)).astype(int) + 3; tile = tex[y0:y1, x0:x1]; move = np.abs(xy[2] - xy[0]).max(); steps = int(np.clip(np.ceil(move * 1.2), 1, STEPS * 3)); SS = 2
        tw, th = (hi - lo) * SS; ac = np.zeros((th, tw, 3), np.float32); av = np.zeros((th, tw), np.float32)
        for i in range(steps):
            s = 2 * (i + .5) / steps - 1; d = c[1] + s * (c[2] - c[0]) / 2 + s * s * (c[2] + c[0] - 2 * c[1]) / 2; p = np.stack([(d[:, 0] / d[:, 3] + 1) * w / 2, (1 - d[:, 1] / d[:, 3]) * h / 2], -1); dst = ((p - lo) * SS - .5).astype(np.float32)
            M = cv2.getPerspectiveTransform((src - [x0, y0]).astype(np.float32), dst); on = np.zeros((th, tw), np.float32); cv2.fillConvexPoly(on, np.round(dst * 16).astype(int), 1., cv2.LINE_8, 4)
            ac += cv2.warpPerspective(tile, M, (tw, th), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) * on[..., None]; av += on
        ac = cv2.resize(ac / steps, None, fx=1 / SS, fy=1 / SS, interpolation=cv2.INTER_AREA); av = cv2.resize(av / steps, None, fx=1 / SS, fy=1 / SS, interpolation=cv2.INTER_AREA)
        if blur > .8:
            r = blur / 2; q = int(np.ceil(r)); yy, xx = np.mgrid[-q:q + 1, -q:q + 1]; k = np.clip(r + .5 - np.hypot(xx, yy), 0, 1).astype(np.float32); k /= k.sum(); ac, av = cv2.filter2D(ac, -1, k, borderType=cv2.BORDER_CONSTANT), cv2.filter2D(av, -1, k, borderType=cv2.BORDER_CONSTANT)
        b = CH[FACE[j]]; col[b, lo[1]:hi[1], lo[0]:hi[0]] += ac; cov[b, lo[1]:hi[1], lo[0]:hi[0]] += av
    return col, cov
def fill(col, cov):
    """Edge pixels where the mask reaches slightly past the pane take the nearest page color."""
    v = cov[..., None]; c, a = col.copy(), v.copy()
    for r in (3, 9): c += cv2.blur(col, (r, r)) * 1e-3; a += cv2.blur(v, (r, r))[..., None] * 1e-3
    return c / np.maximum(a, 1e-7)
def linear(n):
    base, mask = read(f'{FILM}/frames/{n:04d}.exr'); h, w = base.shape[:2]; col, cov = pages(n, h, w)
    # What the glass reflects stays, but never bright enough to hide the page: at the end the ring glared over Home's first line
    glass = np.clip(mask.sum(-1, keepdims=True), 0, 1); shine = base.max(-1, keepdims=True); x = base * (1 - glass + glass * GLARE / (GLARE + shine))
    for b in range(3):
        if mask[..., b].max() > .002: x += mask[..., b:b + 1] * fill(col[b], cov[b]) * float(POWER[0])
    return x
def one(n):
    finish(linear(n), n, f'{OUT}/{n:04d}.png')
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); N = [int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else sorted(int(os.path.basename(p)[:4]) for p in glob.glob(f'{FILM}/frames/*.exr'))
    with ProcessPoolExecutor(6) as ex: list(ex.map(one, N, chunksize=4))
    if os.path.exists(f'{FILM}/counter.exr'): finish(read(f'{FILM}/counter.exr')[0], 0, f'{OUT}/counter.png')  # the counter before the net lands on it
    print('composed', len(N))
