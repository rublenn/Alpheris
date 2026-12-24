import json, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageChops
W = sys.argv[1]; S = 1200; SH = 1500   # 4:5, same as the website's photo frame
F = "/usr/share/fonts/opentype/inter/"
big = ImageFont.truetype(F + "Inter-SemiBold.otf", 54); small = ImageFont.truetype(F + "Inter-Regular.otf", 30)

def card(panel, title, sub, out, sheen=True):
    pw, ph = panel.size
    im = Image.new("RGB", (S, SH), (243, 242, 239))
    x0 = (S - pw) // 2; y0 = 110 + (1040 - ph) // 2
    sh = Image.new("L", (S, SH), 0)
    ImageDraw.Draw(sh).rounded_rectangle((x0 + 10, y0 + 22, x0 + pw + 10, y0 + ph + 22), 16, fill=95)
    im.paste((150, 140, 128), (0, 0), sh.filter(ImageFilter.GaussianBlur(22)))
    m = Image.new("L", (pw, ph), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, pw - 1, ph - 1), 12, fill=255)
    im.paste(panel, (x0, y0), m)
    if sheen:
        gl = Image.new("L", (pw, ph), 0); gd = ImageDraw.Draw(gl)
        for i in range(ph // 3): gd.line((0, i, pw, i), fill=int(24 * (1 - i / (ph / 3))))
        im.paste((255, 255, 255), (x0, y0), ImageChops.multiply(gl, m))
    ImageDraw.Draw(im).rounded_rectangle((x0, y0, x0 + pw, y0 + ph), 12, outline=(214, 210, 203), width=2)
    d = ImageDraw.Draw(im); ty = 110 + 1040 + 100
    d.text((S // 2, ty), title, font=big, fill=(20, 20, 22), anchor="mm")
    d.text((S // 2, ty + 56), sub, font=small, fill=(95, 98, 104), anchor="mm")
    im.save(out, quality=92)
    t = im.resize((480, 600), Image.LANCZOS); t.save(out.replace(".jpg", "-thumb.jpg"), quality=86)

def mirror_tile(src, w, h):
    src = src.resize((w, round(src.height * w / src.width)), Image.LANCZOS)
    out = Image.new("RGB", (w, h)); y = 0; flip = False
    while y < h:
        out.paste(ImageOps.flip(src) if flip else src, (0, y)); y += src.height; flip = not flip
    return out

# ---- acrylic ----
sw = json.load(open(f"{W}/acr/swatches.json")); PW, PH = 520, 1040
kind = {"SG": "Solid", "MR": "Marble", "MI": "Mirror", "SP": "Sparkle"}
for code, v in sw.items():
    k = code[:2]; src = Image.open(f"{W}/acr/sw-{code}.png").convert("RGB")
    if k == "SG": panel = Image.new("RGB", (PW, PH), tuple(v["mean"]))
    elif k == "MR": panel = ImageOps.fit(src, (PW, PH), Image.LANCZOS)
    elif k == "MI": panel = src.resize((PW, PH), Image.LANCZOS)          # gradient runs side to side only
    else: panel = mirror_tile(src, PW, PH)                                # keep real glitter, no stretching
    card(panel, code, f"Realta Acrylic  ·  {kind[k]}  ·  1.5 mm", f"{W}/out/acr-{code}.jpg")

# ---- soffit ----
names = ["Sienna Oak", "Tuscan Teak", "Royalwood", "Sandstone Oak", "Shadow Walnut", "Blackwood", "Rustic Ember", "Mahogany Mist", "Snow White", "Charcoal Noir"]
files = ["im-000.jpg", "im-002.jpg", "im-004.jpg", "im-007.jpg", "im-009.jpg", "im-011.jpg", "im-014.jpg", "im-016.jpg", "im-018.jpg", "im-020.jpg"]
for i, (n, f) in enumerate(zip(names, files), 1):
    src = Image.open(f"{W}/sof/raw/{f}").convert("RGB")
    if src.height < 1000: src = mirror_tile(src, src.width, 1313)       # short swatches: same plain panel, full length
    ph = 1040; pw = round(src.width * ph / src.height)
    card(src.resize((pw, ph), Image.LANCZOS), f"RI-{i:02d}  ·  {n}", "Realta Soffit Panel  ·  340 mm", f"{W}/out/sof-RI-{i:02d}.jpg", sheen=False)
print("done")
