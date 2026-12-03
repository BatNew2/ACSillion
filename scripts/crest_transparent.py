"""Make the white background of public/acs-crest.png transparent.
Flood-fills near-white, low-saturation pixels from the image border only (white inside the
crest is kept), then softens a 2px edge: alpha from distance-to-white, colour un-matted
from white so no halo shows on dark backgrounds.
Usage: python scripts/crest_transparent.py [in.png [out.png]]   (default: public/acs-crest.png in place)
"""
import sys, os
import numpy as np, cv2
from PIL import Image

default = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "acs-crest.png")
src = sys.argv[1] if len(sys.argv) > 1 else default
dst = sys.argv[2] if len(sys.argv) > 2 else src
im = Image.open(src)
if im.mode == "RGBA":   # re-runnable: flatten onto white first
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg
rgb = np.array(im.convert("RGB"))
H, W = rgb.shape[:2]
mn, mx = rgb.min(2).astype(int), rgb.max(2).astype(int)
near_white = ((mn >= 235) & (mx - mn <= 20)).astype(np.uint8)

# connected-to-border components only
n, lab = cv2.connectedComponents(near_white, connectivity=4)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bgmask = np.isin(lab, list(border))

# soft edge: pixels within ~2px of the background get alpha from their distance to white
dist = cv2.distanceTransform((~bgmask).astype(np.uint8), cv2.DIST_L2, 3)
edge = (~bgmask) & (dist <= 2.5)
a = np.ones((H, W), np.float32)
a[bgmask] = 0
a[edge] = np.clip((255 - mn[edge]) / 60.0, 0, 1)   # fully opaque once ~60 below white

af = np.maximum(a, 1e-3)[..., None]
col = (rgb.astype(np.float32) - 255 * (1 - a[..., None])) / af   # un-matte from white
col = np.where(edge[..., None], col, rgb)
out = np.zeros((H, W, 4), np.uint8)
out[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
out[..., 3] = (a * 255).round().astype(np.uint8)
Image.fromarray(out, "RGBA").save(dst)
print("saved", dst, "transparent px:", int(bgmask.sum()), "of", H * W)
