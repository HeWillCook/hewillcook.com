# The film's look: the kitchen wallpaper's curve, a glow round bright things, a little grain. n is the output frame.
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

TB = 192  # the blast

def aces(x):
    a = np.array([[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]]); b = np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]])
    v = x @ a.T; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return np.clip(v @ b.T, 0, 1)
def finish(x, f, dst):
    x = np.nan_to_num(np.asarray(x, np.float32), posinf=50)[..., :3].clip(0, 60) * 1.15; h, w = x.shape[:2]; s = w / 2880; acc = 0
    boom = np.exp(-max(f - TB, 0) / 4.) if f >= TB else 0; hi = np.minimum(np.maximum(x - .8, 0), 12)
    for r, k in ((6, .45), (22, .3), (80, .17), (220, .08)):
        r *= s; q = max(1, int(r / 3)); y = hi[:h // q * q, :w // q * q].reshape(h // q, q, w // q, q, 3).mean((1, 3)) if q > 1 else hi; y = gaussian_filter(y, (r / q, r / q, 0), mode='nearest')
        if q > 1: y = np.stack([np.asarray(Image.fromarray(y[..., c]).resize((w, h), Image.BICUBIC)) for c in range(3)], -1)
        acc = acc + k * y
    # For an instant the whole picture is light. Behind it the kitchen's dark surroundings become space
    white = np.exp(-((f - TB) / 1.7) ** 2) if f >= TB else 0; x = x + np.array([1., .55, .24]) * 2.1 * white
    x = x + (.4 + .5 * boom) * np.maximum(acc, 0); v, u = np.mgrid[-1:1:h * 1j, -1:1:w * 1j].astype(np.float32); rr = (u - .03) ** 2 * 2.56 + (v - .02) ** 2; x = x + (np.array([1., .74, .48]) * boom)[None, None] * (3.2 * np.exp(-rr * 3.2) + .55 * np.exp(-rr * .7))[..., None]; x = x * (1 - .3 * np.clip(u * u * .6 + v * v * .6, 0, 1.3))[..., None]; x = aces(x.astype(np.float64)); x = np.where(x <= .0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - .055)
    rng = np.random.default_rng(f); x = x + rng.normal(0, .006, (h, w, 1)) * (.4 + x); Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(dst); return dst
