import os, json, sys, numpy as np
from PIL import Image, ImageEnhance
SRC = "D:/BackUpDisco/Inkscape/"
R = SRC + "wetransfer_rony-contra-00_01_12_25-imagen-fija005-png_2023-08-01_1744/"
OUT = sys.argv[1]
BG = np.array([11, 11, 14], dtype=np.float32)
# slug: (archivo, saturación, calidez, contraste)
F = {
 "llamada":   (R+"rony contra.00_00_39_20.Imagen fija003.png", 0.92, 0.0, 1.02),
 "cerca":     (R+"rony contra.00_00_51_37.Imagen fija004.png", 0.92, 0.0, 1.02),
 "sombra":    (R+"rony contra.00_02_38_52.Imagen fija012.png", 0.95, 0.0, 1.0),
 "grafiti":   (R+"WhatsApp Image 2023-05-16 at 10.52.57 PM.jpeg", 0.9, 0.0, 1.03),
 "lentes-frio": (SRC+"5fb1ccb6-c091-468f-baa6-6f7b0c7decd0.jpg", 0.45, 0.10, 1.05),
 "mano":      (SRC+"Screenshot_10.png", 1.0, 0.0, 1.0),
 "grupo":     (SRC+"Screenshot_11.png", 1.0, 0.0, 1.0),
 "capucha":   (SRC+"Screenshot_15.png", 1.0, 0.0, 1.0),
 "lentes-rojo": (SRC+"Screenshot_17.png", 1.0, 0.0, 1.0),
 "grano":     (SRC+"Screenshot_21.png", 0.45, 0.12, 1.05),
 "collage":   (SRC+"Screenshot_25.png", 1.0, 0.0, 1.0),
 "humo":      (SRC+"Screenshotdfff_1.png", 1.0, 0.04, 1.0),
}
WIDTHS = [480, 800, 1200, 1600]
meta = {}
rng = np.random.default_rng(7)
os.makedirs(OUT, exist_ok=True)
for slug, (path, sat, warm, con) in F.items():
    im = Image.open(path).convert("RGB")
    ow, oh = im.size
    im = ImageEnhance.Color(im).enhance(sat)
    a = np.asarray(im, dtype=np.float32)
    if con != 1.0: a = (a - 128) * con + 128
    if warm: a[..., 0] *= 1 + warm; a[..., 2] *= 1 - warm * 0.6
    a = np.clip(a, 0, 255)
    a = BG + a * (255 - BG) / 255          # el negro pasa a ser el fondo de la página
    ws = [w for w in WIDTHS if w < ow] + [min(ow, 1600)]
    ws = sorted(set(ws))
    base = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    for w in ws:
        h = round(oh * w / ow)
        r = base.resize((w, h), Image.LANCZOS)
        arr = np.asarray(r, dtype=np.float32) + rng.normal(0, 1.1, (h, w, 1))   # grano fino: evita bandas en los negros
        r = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        r.save(f"{OUT}/{slug}-{w}.avif", quality=52, speed=6)
        r.save(f"{OUT}/{slug}-{w}.webp", quality=76, method=5)
    meta[slug] = {"w": ow, "h": oh, "widths": ws}
json.dump(meta, open(f"{OUT}/../fotos.json", "w"), indent=1)
tot = sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT))
print("archivos", len(os.listdir(OUT)), "total MB", round(tot/1e6, 2))
for s in meta: print(s, meta[s]["widths"], round(os.path.getsize(f"{OUT}/{s}-{meta[s]['widths'][-1]}.avif")/1024), "KB avif máx")
