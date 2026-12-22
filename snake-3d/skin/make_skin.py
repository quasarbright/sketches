"""Snake skin tiles for sketches/snake-3d. python3 make_skin.py <outdir>
Tile: 1024x2048 units. x wraps the body once (seam on the belly, x=512 is the back),
y runs along it, head at the top. Every scale is one flat color, chosen by where its
center falls in the pattern, the way real snakes are colored."""
import math, sys, hashlib
import numpy as np
from PIL import Image
W, H = 1024, 2048
COLS, ROWS = 24, 40            # scales around, rows along (both whole numbers, so it tiles)
w, h = W / COLS, H / ROWS
BELLY = 2.0 * w                # half-width of the belly plates
GAP = 2.1                      # half the dark line between scales

def tri(y, p):                 # 0 at the start of a period, 1 halfway
    t = (y / p) % 1
    return 1 - abs(2 * t - 1)

P = dict(skin='#0a2419', dark='#0c4a30', mid='#23a062', base='#4fdc8a', light='#7cf0ac',
         lime='#d3f26b', cream='#f7ffe0', belly='#a9e79a', black='#0d2b20')

# each pattern: (dx from the back, y) -> palette key
def diamond(dx, y):            # diamondback. n counts scales outward from a center, so edges follow the scale rows
    a = abs(dx) / w; t = (y / h) % 10
    n = a + min(t, 10 - t)                   # back diamonds, centered on y = 0, 10, 20, 30 rows
    if n < 1.2: return 'lime'
    if n < 2.2: return 'mid'
    if n < 4.2: return 'dark'
    if n < 5.2: return 'lime'
    m = abs(a - 7) + abs(t - 5)              # small ones on the flanks, in the gaps between
    if m < 0.7: return 'lime'
    if m < 2.2: return 'dark'
    return 'base'
def boa(dx, y):                # emerald tree boa: white lightning bars over bright green
    a = abs(dx) / w; t = (y / h + a) % 8
    if a < 6.2 and t < (2.2 if a < 3.2 else 1.2): return 'cream'
    if a < 7.2 and (t < 3.2 or t > 7.3): return 'mid'
    return 'base'
def rings(dx, y):              # bold rings, reads the same from every side
    t = (y % 512)
    if t < 190: return 'base'
    if t < 254: return 'lime'
    if t < 446: return 'dark'
    return 'lime'
def net(dx, y):                # reticulated python: a dark net, lit edges, green cells
    a = abs(dx); p = 512
    u = dx / 341.33; v = y / p
    f = math.cos(2*math.pi*(u*0.5+v)) + math.cos(2*math.pi*(u*0.5-v))
    g = abs(f)
    if g < 0.30: return 'black'
    if g < 0.62: return 'lime'
    return 'mid' if g > 1.55 else 'base'
PATTERNS = dict(diamond=diamond, boa=boa, rings=rings, net=net)

def jitter(hexc, key, amt=0.05):  # tiny per-scale brightness change so it isn't printed-looking
    r = int(hashlib.md5(key.encode()).hexdigest()[:4], 16) / 65535 * 2 - 1
    c = [int(hexc[i:i+2], 16) for i in (1, 3, 5)]
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(v * (1 + amt * r)))) for v in c)

def scale_path(cx, cy):        # rounded diamond, a little fuller toward the tail
    a, b = w/2 - GAP*1.2, h/2 - GAP*1.8
    k = 0.30
    pts = [(0, -b), (a, 0), (0, b), (-a, 0)]
    s = ''
    for i, (px, py) in enumerate(pts):
        qx, qy = pts[i-1]; nx, ny = pts[(i+1) % 4]
        x0, y0 = px+(qx-px)*k, py+(qy-py)*k
        x1, y1 = px+(nx-px)*k, py+(ny-py)*k
        s += f"{'M' if i == 0 else 'L'}{cx+x0:.1f} {cy+y0:.1f}Q{cx+px:.1f} {cy+py:.1f} {cx+x1:.1f} {cy+y1:.1f}"
    return s + 'Z'

def svg(fn):
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">',
         f'<rect width="{W}" height="{H}" fill="{P["skin"]}"/>']
    for j in range(ROWS * 2):
        for i in range(COLS):
            cx, cy = (i + (j % 2) / 2) * w, j * h / 2
            dx = (cx - W/2 + W/2) % W - W/2
            if W/2 - abs(dx) < BELLY - w * 0.3: continue
            c = jitter(P[fn(dx, cy)], f'{i},{j}')
            d = scale_path(cx, cy)
            for ox in ([0, W] if cx < w else [0, -W] if cx > W - w else [0]):
                for oy in ([0, H] if j == 0 else [0]):
                    t = f' transform="translate({ox:g} {oy:g})"' if ox or oy else ''
                    o.append(f'<path d="{d}" fill="{c}"{t}/>')
    for j in range(ROWS):      # belly plates, one per row of scales
        y = j * h + GAP; hh = h - 2 * GAP
        c = jitter(P['belly'], f'b{j}', 0.03)
        for x in (-BELLY, W - BELLY):
            o.append(f'<rect x="{x-GAP:.1f}" y="{y-GAP:.1f}" width="{2*BELLY+2*GAP:.1f}" height="{h:.1f}" rx="26" fill="{P["skin"]}"/>')
            o.append(f'<rect x="{x+GAP:.1f}" y="{y:.1f}" width="{2*BELLY-2*GAP:.1f}" height="{hh:.1f}" rx="24" fill="{c}"/>')
    return '\n'.join(o + ['</svg>'])

def height(S):                 # 0 in the grooves; each scale rises toward its tail end, with a soft keel
    y, x = np.mgrid[0:H*S, 0:W*S].astype(np.float32); x = (x+.5)/S; y = (y+.5)/S
    sm = lambda t: (lambda t: t*t*(3-2*t))(np.clip(t, 0, 1))
    best = np.full(x.shape, 9., np.float32); A = np.zeros_like(best); B = np.zeros_like(best)
    for s in (0, .5):
        a = (x/w - s + .5) % 1 - .5; b = (y/h - s + .5) % 1 - .5
        d = 2*abs(a) + 2*abs(b); m = d < best
        best = np.where(m, d, best); A = np.where(m, a, A); B = np.where(m, b, B)
    z = sm((1 - best) / .34) * (.62 + .30 * (B + .5)) + .10 * np.exp(-(A/.06)**2) * sm((.8 - best)/.4)
    dx = np.minimum(x, W - x); v = (y/h) % 1
    # rounded-rectangle distance to the belly plate's edge
    qx = dx - (BELLY - 26); qy = np.abs(v - .5)*h - (h/2 - 26)
    sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - 26
    zb = sm(-sd / 9) * (.55 + .30 * v)
    z = np.where(sd < 0, zb, z)
    return Image.fromarray((np.clip(z, 0, 1)*255).round().astype(np.uint8))

if __name__ == '__main__':
    out = sys.argv[1]
    for n, f in PATTERNS.items():
        open(f'{out}/{n}.svg', 'w').write(svg(f))
    height(2).save(f'{out}/height.png')
