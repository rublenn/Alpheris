import sys, json
from collections import deque
from PIL import Image
import numpy as np
W = sys.argv[1]; out = {}
for page in (2, 3, 4, 5):
    im = Image.open(f"{W}/acr/hi-{page}.png").convert("RGB"); a = np.asarray(im).astype(int); H, Wd, _ = a.shape
    k = 6; small = a[::k, ::k]
    mask = np.abs(small - 255).sum(axis=2) > 12
    h, w = mask.shape; seen = np.zeros_like(mask); comps = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not seen[y, x]:
                q = deque([(y, x)]); seen[y, x] = 1; ys = []; xs = []
                while q:
                    cy, cx = q.popleft(); ys.append(cy); xs.append(cx)
                    for ny, nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = 1; q.append((ny, nx))
                if len(ys) > 800:
                    comps.append((min(xs)*k, min(ys)*k, max(xs)*k+k, max(ys)*k+k, len(ys)))
    # keep swatch-sized boxes (portrait, big)
    sw = [c for c in comps if (c[3]-c[1]) > H*0.12 and (c[2]-c[0]) > Wd*0.08 and (c[3]-c[1]) < H*0.6]
    sw.sort(key=lambda c: (round(c[1] / (H*0.08)), c[0]))
    out[page] = sw
    print(page, len(sw), [(c[0], c[1], c[2]-c[0], c[3]-c[1]) for c in sw])
json.dump(out, open(f"{W}/acr/boxes.json", "w"))
