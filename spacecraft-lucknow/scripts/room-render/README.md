# 3D living-room render (homepage "Free 3D design" card)

`scene.html` builds the room in three.js (procedural textures, soft shadows,
ambient occlusion) and `shoot.cjs` renders it from 13 angles (-24° to +24°).
The frames are converted to WebP in `public/renders/living-room-00..12.webp`.

To re-render:
1. In a scratch folder: `npm i three@0.170.0`, copy both files there.
2. `python3 -m http.server 8765` in that folder.
3. `node shoot.cjs ./out -24 -20 -16 -12 -8 -4 0 4 8 12 16 20 24`
4. Resize each PNG to 1200×860 and save as WebP (quality 80), frame order -24 → 00 … +24 → 12.

It is an illustrative sample model, not a photo of a real project.
