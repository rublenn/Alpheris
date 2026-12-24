import sys, json
from PIL import Image
import numpy as np
W = sys.argv[1]; boxes = {int(k): v for k, v in json.load(open(f"{W}/acr/boxes.json")).items()}
boxes[3] = [[150, 480, 594, 1176, 0], [654, 480, 1098, 1176, 0]] + boxes[3]          # SG-1001, SG-1002 (faint white)
codes = {
    2: [f"MR-{n}" for n in range(4001, 4007)],
    3: [f"SG-{n}" for n in range(1001, 1021)],
    4: [f"SG-{n}" for n in range(1021, 1041)],
    5: ["SG-1041", "SG-1042", "SG-1043", "SG-1044", None, None, "MI-2001", "MI-2002", "MI-2003", "MI-2004", None,
        "SP-3001", "SP-3002", "SP-3003", "SP-3004", "SP-3005", "SP-3006"],
}
res = {}
for page, bs in boxes.items():
    im = Image.open(f"{W}/acr/hi-{page}.png").convert("RGB")
    assert len(bs) == len(codes[page]), (page, len(bs))
    for b, code in zip(bs, codes[page]):
        if not code: continue
        x0, y0, x1, y1 = b[:4]; w, h = x1 - x0, y1 - y0
        if code.startswith("MR"):            # full panel with two big rounded corners: take the safe 1:2 centre
            cw = int(w * 0.75); ch = min(int(h * 0.74), cw * 2); cx = x0 + (w - cw) // 2; cy = y0 + (h - ch) // 2
            box = (cx, cy, cx + cw, cy + ch)
        else:                                # arch: skip the round top and the small bottom corners
            ins = int(w * 0.07); box = (x0 + ins, y0 + w // 2 + ins, x1 - ins, y1 - int(w * 0.33))  # clear of the round bottom-right corner
        c = im.crop(box); c.save(f"{W}/acr/sw-{code}.png")
        arr = np.asarray(c).astype(float).reshape(-1, 3)
        res[code] = dict(page=page, box=list(map(int, box)), size=c.size, mean=[int(v) for v in arr.mean(0)], std=round(float(arr.std(0).mean()), 1))
json.dump(res, open(f"{W}/acr/swatches.json", "w"), indent=1)
for k, v in res.items():
    if v["std"] > 2 or k[:2] != "SG": print(k, v["size"], v["mean"], "std", v["std"])
print("total", len(res), "flat SG:", sum(1 for k, v in res.items() if k[:2] == "SG" and v["std"] <= 2))
