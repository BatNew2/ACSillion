"""Remove virtual-tour overlays (arrows, labels, rings) from campus photos.
Usage: python downshift/scripts/clean_photos.py [SRC_DIR] [--debug DIR]
"""
import sys, os
import numpy as np, cv2
from PIL import Image

SRC = r"C:\Users\wijoy\AppData\Local\Temp\claude\b5031c9f9e511016\1bd62414-8d9d-4b7f-be29-c133199e7962\images"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "photos")
DEBUG = None
args = [a for a in sys.argv[1:] if not a.endswith(".png")]
FAST = "--fast" in args
if FAST: args.remove("--fast")
if "--debug" in args:
    i = args.index("--debug"); DEBUG = args[i + 1]; del args[i:i + 2]
if args: SRC = args[0]

# out name, src, [(kind, box, params)]  box = x1,y1,x2,y2
# kinds: 'arrow' (bright-vs-local threshold), 'label' (bright text), 'ring' (translucent white ring), 'rect' (fill whole box)
JOBS = [
 ("01.png", "3.webp", dict(crop=None, telea=True, items=[
    ("label", (15, 20, 215, 65), dict(thr=242)),
    ("arrow", (770, 805, 1165, 910), dict(thr=244)),
    ("ellipse", (1160, 775, 1285, 825), dict(sat=105, exclude=[(1226, 770, 1290, 792)], thick=9)),
 ])),
 ("02.png", "4.webp", dict(crop=None, items=[
    ("label", (15, 20, 175, 65), dict(thr=242)),
    ("arrow", (735, 895, 1205, 1005), dict(thr=244)),
    ("arrow", (855, 1035, 1045, 1125), dict(thr=244)),
    ("annulus", (20, 960, 355, 1115), dict(
        outer=((185.56, 1045.34), (92.31, 323.63), 70.61),
        inner=((192.2, 1036.86), (60.71, 261.19), 70.94), pad=2, alpha=0.48, refine=0.2)),
 ])),
 ("03.png", "1.webp", dict(crop=None, telea=True, items=[
    ("arrow", (900, 615, 1110, 710), dict(thr=244)),
    ("arrow", (860, 750, 1095, 865), dict(thr=244)),
    ("blob",  (1868, 925, 1917, 982), dict(thr=215)),
 ])),
 ("04.png", "6.webp", dict(crop=None, items=[
    ("label", (15, 20, 165, 65), dict(thr=242)),
    ("arrow", (780, 825, 1070, 925), dict(thr=244)),
 ])),
 ("05.png", "5.webp", dict(crop=(0, 0, 1917, 1108), items=[
    ("label", (15, 20, 230, 65), dict(thr=242)),
    ("arrow", (715, 790, 1200, 945), dict(thr=244)),
    ("ring",  (1630, 1040, 1917, 1115), dict(thr=14, blur=1.5, close=5, grow=2, halfmax=0.5, refine=0.15)),
 ])),
 ("06.png", "2.webp", dict(crop=(0, 0, 1917, 1096), items=[
    ("label", (15, 15, 150, 65), dict(thr=242)),
    ("arrow", (1030, 835, 1175, 955), dict(thr=244)),
    ("ring",  (330, 955, 750, 1120), dict(thr=14, blur=1.5, close=5, grow=2, halfmax=0.5, refine=0.15)),
 ])),
]


def k(n): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))

def clean_comps(m, minarea):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= minarea: keep[lab == i] = 255
    return keep

def item_mask(img, kind, box, p):
    """Return (opaque_mask, ring_core_mask) for one overlay item."""
    H, W = img.shape[:2]
    x1, y1, x2, y2 = box
    box_m = np.zeros((H, W), np.uint8); box_m[y1:y2, x1:x2] = 255
    mn = img.min(2)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    m = np.zeros((H, W), np.uint8)
    if kind == "blob":   # opaque white button: threshold, convex hull, grow
        m[(mn >= p["thr"]) & (hsv[..., 1] < 50)] = 255
        m &= box_m
        m = clean_comps(m, 60)
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        m[:] = 0
        for c in cs: cv2.fillConvexPoly(m, cv2.convexHull(c), 255)
        return cv2.dilate(m, k(2 * p.get("grow", 5) + 1)) & box_m, None
    if kind == "annulus":   # hand-picked outer/inner boundary points -> ellipses; glyphs by top-hat inside
        eo, ei = p["outer"], p["inner"]   # cv2 ellipse tuples ((cx,cy),(w,h),angle), edge-optimised
        mo = np.zeros((H, W), np.uint8); cv2.ellipse(mo, eo, 255, -1)
        mi = np.zeros((H, W), np.uint8); cv2.ellipse(mi, ei, 255, -1)
        mo = cv2.dilate(mo, k(2 * p.get("pad", 1) + 1)); mi = cv2.erode(mi, k(2 * p.get("pad", 1) + 1))
        ring_m = mo & ~mi
        g = cv2.GaussianBlur(gray, (0, 0), 1.5)
        th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, k(41))
        ref = np.percentile(th[ring_m > 0], 60)
        gl = np.zeros((H, W), np.uint8)
        gl[(th > p.get("gfrac", 0.5) * ref) & (mi > 0)] = 255
        gl = clean_comps(cv2.morphologyEx(gl, cv2.MORPH_OPEN, k(3)), 60)
        gl = cv2.dilate(gl, k(5))
        return None, (ring_m | gl) & box_m
    if kind == "ellipse":
        return ellipse_ring_mask(img, box, p) & box_m, None
    if kind in ("label", "arrow"):
        m[(mn >= p["thr"]) & (hsv[..., 1] < 60)] = 255
        m &= box_m
        m = clean_comps(m, p.get("minarea", 12))
        d = cv2.dilate(m, k(p.get("grow", 9) * 2 + 1))
        if kind == "arrow":   # the chevrons cast a thin dark drop-shadow below/right: cover it
            dn = p.get("down", 9)
            sh = np.zeros_like(m)
            for dy in range(0, dn + 1, 2):
                sh[dy:] |= m[:H - dy]
            d |= cv2.dilate(sh, k(15))
        return d & box_m, None
    # ring: translucent white, slightly brighter than ground -> blurred top-hat
    g = cv2.GaussianBlur(gray, (0, 0), p.get("blur", 2))
    if "sat" in p:   # colour rule: whitish (desaturated, bright) on saturated ground
        sat = cv2.GaussianBlur(hsv[..., 1], (0, 0), 1.5)
        m[(sat < p["sat"]) & (g > p.get("minv", 110))] = 255
    else:
        th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, k(p.get("kern", 61)))
        m[th > p["thr"]] = 255
        if p.get("halfmax"):   # tighten to the half-max edge of the ring's own contrast
            ref = np.percentile(th[(m > 0) & (box_m > 0)], 75)
            m0 = cv2.dilate(m, k(9))
            m[:] = 0
            m[(th > p["halfmax"] * ref) & (m0 > 0)] = 255
    m &= box_m
    for (ax1, ay1, ax2, ay2) in p.get("exclude", []): m[ay1:ay2, ax1:ax2] = 0
    if p.get("open", 1): m = cv2.morphologyEx(m, cv2.MORPH_OPEN, k(3))
    m = clean_comps(m, p.get("minarea", 150))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, k(p.get("close", 9)))
    if p.get("grow", 4): m = cv2.dilate(m, k(2 * p.get("grow", 4) + 1))
    return None, m & box_m

def ellipse_ring_mask(img, box, p):
    """Thin faint ring on grass: fit an ellipse to the whitish pixels, mask annulus + glyph."""
    H, W = img.shape[:2]
    x1, y1, x2, y2 = box
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    sat = cv2.GaussianBlur(hsv[..., 1], (0, 0), 1.0)
    cand = np.zeros((H, W), np.uint8)
    cand[(sat < p["sat"]) & (hsv[..., 2] > 110)] = 255
    bm = np.zeros_like(cand); bm[y1:y2, x1:x2] = 255
    cand &= bm
    for (ax1, ay1, ax2, ay2) in p.get("exclude", []): cand[ay1:ay2, ax1:ax2] = 0
    pts = cv2.findNonZero(cand)
    (cx, cy), (MA, ma), ang = cv2.fitEllipse(pts)
    m = np.zeros((H, W), np.uint8)
    cv2.ellipse(m, ((cx, cy), (MA, ma), ang), 255, p.get("thick", 9))
    inner = np.zeros_like(m); cv2.ellipse(inner, ((cx, cy), (MA, ma), ang), 255, -1)
    glyph = cv2.dilate(cand & inner, k(5))
    return m | glyph

def unblend_ring(img, ring, sigma=1.3, alpha_override=None, refine=None):
    """Ring = ground blended with white at constant alpha. Estimate alpha, then invert the
    blend with a soft (feathered) alpha map so edges don't leave halos or dark rims."""
    wide = cv2.dilate(ring, k(15))
    base = cv2.inpaint(img, wide, 9, cv2.INPAINT_TELEA).astype(np.float32)
    if refine:   # keep only pixels that really are brighter than the estimated ground
        a0 = ((img.astype(np.float32) - base) / np.maximum(255 - base, 20)).mean(2)
        a0 = cv2.GaussianBlur(a0, (0, 0), 1.2)
        ring = ring & ((a0 > refine).astype(np.uint8) * 255)
        ring = cv2.morphologyEx(ring, cv2.MORPH_OPEN, k(3))
        ring = cv2.morphologyEx(ring, cv2.MORPH_CLOSE, k(5))
    core = cv2.erode(ring, k(9)) > 0
    if core.sum() < 50: core = ring > 0
    im = img.astype(np.float32)
    a = np.clip((im - base) / np.maximum(255 - base, 20), 0, 0.8)
    alpha = float(np.median(a[core])) if alpha_override is None else alpha_override
    amap = alpha * np.clip(cv2.GaussianBlur(ring.astype(np.float32) / 255, (0, 0), sigma), 0, 1)
    amap = amap[..., None]
    out = np.clip((im - 255 * amap) / (1 - amap), 0, 255).astype(np.uint8)
    # wipe the hairline left at the feathered edge of the ring
    rim = cv2.dilate(ring, k(7)) & ~cv2.erode(ring, k(5))
    out = cv2.inpaint(out, rim, 3, cv2.INPAINT_TELEA)
    return out, alpha

def fill(img, mask, margin=40):
    """Frequency-selective-reconstruction inpaint (keeps floor/water texture), per cluster."""
    out = img.copy()
    H, W = mask.shape
    flag = cv2.xphoto.INPAINT_FSR_FAST if FAST else cv2.xphoto.INPAINT_FSR_BEST
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(mask, k(41)), 8)
    for i in range(1, n):
        x, y, w, h = st[i, 0], st[i, 1], st[i, 2], st[i, 3]
        x1, y1, x2, y2 = max(0, x - margin), max(0, y - margin), min(W, x + w + margin), min(H, y + h + margin)
        sub_m = mask[y1:y2, x1:x2]
        if not sub_m.any(): continue
        crop = img[y1:y2, x1:x2].copy()
        dst = np.zeros_like(crop)
        cv2.xphoto.inpaint(crop, (sub_m == 0).astype(np.uint8) * 255, dst, flag)
        w_ = cv2.GaussianBlur(sub_m.astype(np.float32) / 255, (0, 0), 1.0)[..., None]
        w_ = np.where(sub_m[..., None] > 0, np.maximum(w_, 0.999), w_)
        out[y1:y2, x1:x2] = (dst * w_ + crop * (1 - w_)).astype(np.uint8)
    return out

def main():
    os.makedirs(OUT, exist_ok=True)
    only = [a for a in sys.argv[1:] if a.endswith(".png")]
    for out, src, job in JOBS:
        if only and out not in only: continue
        img = cv2.cvtColor(np.array(Image.open(os.path.join(SRC, src)).convert("RGB")), cv2.COLOR_RGB2BGR)
        solid = np.zeros(img.shape[:2], np.uint8); ring = solid.copy(); a_over = None; refine = None
        for kind, box, p in job["items"]:
            if "alpha" in p: a_over = p["alpha"]
            if "refine" in p: refine = p["refine"]
            a, b = item_mask(img, kind, box, p)
            if a is not None: solid |= a
            if b is not None: ring |= b
        res = img
        if ring.any():
            res, alpha = unblend_ring(res, ring, alpha_override=a_over, refine=refine); print(out, "ring alpha %.2f" % alpha)
        res = cv2.inpaint(res, solid, 8, cv2.INPAINT_TELEA) if job.get("telea") else fill(res, solid)
        if DEBUG:
            os.makedirs(DEBUG, exist_ok=True)
            ov = img.copy(); ov[solid > 0] = (0, 0, 255); ov[ring > 0] = (255, 0, 0)
            cv2.imwrite(os.path.join(DEBUG, "mask_" + out), ov)
        c = job["crop"]
        if c: res = res[c[1]:c[3], c[0]:c[2]]
        Image.fromarray(cv2.cvtColor(res, cv2.COLOR_BGR2RGB)).save(os.path.join(OUT, out))
        print(out, res.shape[1], res.shape[0])

def preview():
    """3x2 contact sheet, each photo 96px wide then nearest-neighbour upscaled (game look)."""
    tiles = []
    for out, _, _ in JOBS:
        im = Image.open(os.path.join(OUT, out)).convert("RGB")
        small = im.resize((96, round(im.height * 96 / im.width)), Image.BILINEAR)
        tiles.append(small.resize((small.width * 6, small.height * 6), Image.NEAREST))
    w, h = tiles[0].size
    sheet = Image.new("RGB", (w * 3 + 8 * 4, h * 2 + 8 * 3), (20, 20, 20))
    for i, t in enumerate(tiles):
        sheet.paste(t, (8 + (i % 3) * (w + 8), 8 + (i // 3) * (h + 8)))
    sheet.save(os.path.join(OUT, "preview-pixelated.png"))

if __name__ == "__main__":
    main()
    preview()
