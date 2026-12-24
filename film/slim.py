# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy","OpenEXR"]
# ///
# Keeps each frame's picture and mask and drops the rest, about a third of the size: uv run slim.py <rendered frames> <film dir>/frames
import sys,os,glob,numpy as np,OpenEXR; from concurrent.futures import ThreadPoolExecutor
A,B=sys.argv[1:3]; os.makedirs(B,exist_ok=True)
def one(p):
    with OpenEXR.File(p) as e: c={k:v.pixels for q in e.parts for k,v in q.channels.items()}
    g=lambda n: np.ascontiguousarray(next(v for k,v in c.items() if k.endswith(n))[...,:3]); x,m=g('Combined'),g('pages'); assert np.isfinite(x).all() and x.shape==(1200,1920,3)
    OpenEXR.File([OpenEXR.Part({'compression':OpenEXR.DWAB_COMPRESSION,'type':OpenEXR.scanlineimage},{'RGB':x},'Combined'),OpenEXR.Part({'compression':OpenEXR.PIZ_COMPRESSION,'type':OpenEXR.scanlineimage},{'RGB':m},'pages')]).write(f'{B}/{os.path.basename(p)}')
with ThreadPoolExecutor(6) as ex: list(ex.map(one,sorted(glob.glob(A+'/*.exr'))))
