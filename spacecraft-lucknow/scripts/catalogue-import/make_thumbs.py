# Makes a 400px thumbnail for every option photo that does not have one yet.
# Needs SUPABASE_URL and SUPABASE_SECRET_KEY.  Run: python3 make_thumbs.py
import io, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

URL = os.environ["SUPABASE_URL"]; KEY = os.environ["SUPABASE_SECRET_KEY"]
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}

def req(method, path, data=None, ctype="application/json"):
    r = urllib.request.Request(URL + path, data=data, method=method, headers={**H, "Content-Type": ctype})
    with urllib.request.urlopen(r, timeout=60) as resp:
        t = resp.read(); return json.loads(t) if t else None

rows = req("GET", "/rest/v1/variants?select=id,image_url,image_path&image_path=not.is.null&thumb_url=is.null&limit=2000")
print(len(rows), "photos need a thumbnail")

def one(v):
    raw = urllib.request.urlopen(v["image_url"], timeout=60).read()
    im = Image.open(io.BytesIO(raw)).convert("RGB"); im.thumbnail((400, 400))
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=80, optimize=True)
    path = v["image_path"].rsplit(".", 1)[0] + "-thumb.jpg"
    req("POST", f"/storage/v1/object/product-images/{path}", buf.getvalue(), "image/jpeg")
    req("PATCH", f"/rest/v1/variants?id=eq.{v['id']}", json.dumps({
        "thumb_url": f"{URL}/storage/v1/object/public/product-images/{path}", "thumb_path": path}).encode())
    return len(raw), buf.tell()

with ThreadPoolExecutor(6) as ex:
    sizes = list(ex.map(one, rows))
if sizes:
    print("done", len(sizes), "| avg full", sum(a for a, _ in sizes) // len(sizes) // 1024, "KB -> thumb", sum(b for _, b in sizes) // len(sizes) // 1024, "KB")
