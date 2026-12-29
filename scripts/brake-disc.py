"""Takes the brake disc out of the photograph at the top of Home, so that it can turn there.

Three things turn: the face with its slots and holes, the middle with the five bolt holes, and the vanes between the two
plates. Two pictures come out, put together again by src/components/disc.tsx:
  disc-surface.webp  what turns, unrolled: across is the angle, down are the three parts, one below the other
  disc-light.webp    what stays: the light on the metal, and through its alpha what stands in front of the disc
Where each part lies in the photograph goes to src/components/disc-shape.json.
Run it again only if public/illustrations/onboarding-parts.webp changes: python scripts/brake-disc.py (numpy, scipy, Pillow)
"""
import json
import warnings
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.optimize import least_squares

photo = np.asarray(Image.open('public/illustrations/onboarding-parts.webp').convert('RGB')).astype(float)
height, width = photo.shape[:2]
# A circle drawn on each part, as the photograph shows it (fitted to the edges and to the five bolt holes).
face = np.array([372.51310, 17.72873, 640.89006, 17.72873, 370.17390, 597.64407, 0.07935, -0.01641, 1.00000]).reshape(3, 3)
middle = np.array([192.55430, 9.21414, 672.02995, 9.21414, 165.17028, 591.63953, 0.06142, -0.02350, 1.00000]).reshape(3, 3)
bolts = [(620, 480), (732, 497), (778, 618), (668, 732), (557, 611)]
# The edge of the face at the upper left, where the fitted circle reaches a little too far.
rim = [(299, 640), (300, 600), (304, 540), (319, 450), (343, 400), (372, 350), (417, 300), (504, 250), (617, 223)]
# The outline of the plate at the back, and what stands in front of the disc: the caliper, its bolts and the filter.
back = [(241.6, 600), (251, 516), (298, 426), (383, 332), (456, 271), (262, 700), (298, 795), (362, 889), (440, 958)]
front = [(727, 243), (764, 254), (772, 274), (780, 316), (777, 358), (775, 395), (786, 400), (765, 410), (764, 436), (788, 446), (800, 470), (835, 560), (835, 650), (806, 690), (806, 716), (812, 747), (826, 795), (846, 818), (809, 815), (756, 819), (718, 834), (711, 842), (713, 1000), (1100, 1010), (1100, 190), (735, 190)]

T, FOLD = 2000, 5  # steps in a turn; the pattern comes back five times
turn = np.arange(T) * 2 * np.pi / T
def through(m, r, a):
    q = np.stack([r * np.cos(a), r * np.sin(a), np.ones_like(a)]); q = np.tensordot(m, q, 1)
    return q[0] / q[2], q[1] / q[2]
def fit_back(p):
    x, y = through(face, np.full(T, p[0]), turn); x, y = x + p[1], y + p[2]
    return [np.hypot(x - bx, y - by).min() for bx, by in back]
k, dx, dy = least_squares(fit_back, [1, -58, 0]).x
print('the back plate lies', round(dx, 1), round(dy, 1), 'away and is', round(k, 3), 'as large')

hide = Image.new('L', (width, height), 255); ImageDraw.Draw(hide).polygon(front, fill=0)
outside = Image.new('L', (width, height), 0); ImageDraw.Draw(outside).polygon([(0, 640), *rim, (617, 0), (0, 0)], fill=255)
on_face = 1 - np.asarray(outside.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.3))).astype(float) / 255
clear = np.asarray(hide.filter(ImageFilter.GaussianBlur(1.3))).astype(float) / 255
at = lambda img, x, y: map_coordinates(img, [y, x], order=1, mode='nearest')
def unroll(place):
    x, y = place; return np.stack([at(photo[..., c], x, y) for c in range(3)], -1), at(clear, x, y) > .97
def smooth(values, weight, sigma):
    w = gaussian_filter1d(weight.astype(float), sigma, axis=1, mode='wrap')
    return gaussian_filter1d(values * weight[..., None], sigma, axis=1, mode='wrap') / np.maximum(w, 1e-4)[..., None]
def rolling_median(values, weight, half, step=4):
    """The middle value of what can be seen around each place."""
    known = np.where(weight[..., None], values, np.nan).astype(np.float32)
    with np.errstate(all='ignore'), warnings.catch_warnings():
        warnings.simplefilter('ignore'); out = np.nanmedian(np.stack([np.roll(known, s, axis=1) for s in range(-half, half + 1, step)]), axis=0)
    return np.nan_to_num(out), ~np.isnan(out[..., 0])
def rest(surface, seen):
    """What cannot be seen is taken from where the same pattern can."""
    out, have = surface.copy(), seen.copy()
    for s in (1, -1, 2, -2):
        other, there = np.roll(surface, s * T // FOLD, 1), np.roll(seen, s * T // FOLD, 1); take = ~have & there
        out[take] = other[take]; have |= take
    out[~have] = 1
    return out

parts, light = [], np.zeros((height, width, 3)); cover = np.zeros((height, width)); yy, xx = np.mgrid[0:height, 0:width]
def lay(values, inside, u, v):
    """Back into the photograph."""
    for c in range(3): light[..., c][inside] = map_coordinates(np.concatenate([values, values[:, :2]], 1)[..., c], [v[inside], u[inside]], order=1, mode='nearest')
def flat(m):
    q = np.tensordot(np.linalg.inv(m), np.stack([xx, yy, np.ones_like(xx)]), 1); q = q[:2] / q[2]
    return np.hypot(*q), (np.arctan2(q[1], q[0]) / (2 * np.pi)) % 1 * T

for name, m, near, far, rows in (('face', face, 0.5876 + .012, .985, 176), ('middle', middle, 0.4771 + .03, .97, 104)):
    r = np.linspace(near, far, rows)[:, None] * np.ones(T); colour, seen = unroll(through(m, r, np.ones((rows, 1)) * turn))
    if name == 'face':
        x, y = through(m, r, np.ones((rows, 1)) * turn); seen &= at(on_face, x, y) > .97
        # Slots and holes are narrow and dark, so the middle value of what lies around them is the light.
        shine = smooth(*rolling_median(colour, seen, 28, 2), 5)
        # Close to what stands in front the metal lies in its shadow: there the pattern comes from the open side.
        seen = seen & (gaussian_filter1d(seen.astype(float), 26, axis=1, mode='wrap') > .93)
    else:
        x, y = through(m, r, np.ones((rows, 1)) * turn); hole = np.min([np.hypot(x - bx, y - by) for bx, by in bolts], 0) < 30
        metal = seen & ~hole; shine = smooth(*rolling_median(colour, metal, 16), 14)
        # Across a hole the light goes on from one side to the other.
        for row in range(rows):
            known = np.flatnonzero(metal[row])
            for c in range(3): shine[row, ~metal[row], c] = np.interp(np.flatnonzero(~metal[row]), known, shine[row, known, c], period=T)
        shine = gaussian_filter1d(shine, 8, axis=1, mode='wrap')
    pattern = rest(colour.mean(2) / np.maximum(shine.mean(2), 4), seen)
    if name == 'face':
        # What is left of the light, and the joins, would turn with the pattern.
        level, there = rolling_median(pattern[..., None], np.ones_like(seen), 28, 2); pattern = pattern / np.maximum(smooth(level, there, 5)[..., 0], .2)
    parts.append(pattern)
    radius, angle = flat(m); inside = (radius >= near) & (radius <= far); lay(shine, inside, angle, (radius - near) / (far - near) * (rows - 1))
    edge = 2.2 / 330 if name == 'face' else 2.2 / 160
    cover[inside] = (np.clip(np.minimum(radius - near, far - radius) / edge, 0, 1) * (on_face if name == 'face' else 1))[inside]

# The vanes: from the back of the front plate to the front of the back plate.
VANES, rows, SLIT = 36, 20, (.27, .7)
def slit(s, a):
    x, y = through(face, 1 + (k - 1) * s, a); return x + dx * s, y + dy * s
s = np.linspace(*SLIT, rows)[:, None] * np.ones(T); a = np.ones((rows, 1)) * turn
x, y = slit(s, a); colour, seen = unroll((x, y))
nx, ny = through(face, np.full_like(a, 1.0), a); seen &= (np.hypot(*(np.array([x - nx, y - ny]))) > 7) & (flat(face)[0][np.clip(y, 0, height - 1).astype(int), np.clip(x, 0, width - 1).astype(int)] > 1.012)
period = T / VANES
shine = smooth(colour, seen, period * .55); tile = colour.mean(2) / np.maximum(shine.mean(2), 4)
# One vane, the average of those in view, for where there is none.
steps = np.arange(T) % period; bins = (steps / period * 48).astype(int); mean = np.ones((rows, 48))
for b in range(48):
    pick = seen & (bins == b); mean[:, b] = np.where(pick.sum(1) > 0, (tile * pick).sum(1) / np.maximum(pick.sum(1), 1), 1)
parts.append(np.where(seen, tile, mean[:, bins])); vane_shine, vane_seen = shine, seen

surface = np.clip(np.concatenate(parts) / 2, 0, 1) ** .5
Image.fromarray((surface * 255).round().astype(np.uint8)).save('public/illustrations/disc-surface.webp', quality=82, method=6)
# The light in the slit, drawn into the photograph piece by piece.
gx, gy = slit(np.linspace(*SLIT, 60)[:, None] * np.ones(T * 2), np.ones((60, 1)) * np.linspace(0, 2 * np.pi, T * 2, endpoint=False))
gv, gu = np.linspace(0, rows - 1, 60)[:, None] * np.ones(T * 2), np.ones((60, 1)) * np.arange(T * 2) / 2
ok = (gx < 600) & (map_coordinates(vane_seen.astype(float), [gv, gu], order=1, mode='nearest') > .9)
px, py = np.round(gx[ok]).astype(int), np.round(gy[ok]).astype(int)
for c in range(3): light[py, px, c] = map_coordinates(vane_shine[..., c], [gv[ok], gu[ok]], order=1, mode='nearest')
fade = np.clip(np.minimum(gv, rows - 1 - gv)[ok] / 3, 0, 1); cover[py, px] = np.maximum(cover[py, px], fade)

cover *= clear
box = (232, 212, 852, 996)
out = np.dstack([np.clip(light, 0, 255), cover * 255]).round().astype(np.uint8)[box[1]:box[3], box[0]:box[2]]
Image.fromarray(out).save('public/illustrations/disc-light.webp', quality=86, alpha_quality=90, method=6)
shape = {'photo': [width, height], 'box': box, 'rows': [len(p) for p in parts], 'face': face.round(5).ravel().tolist(), 'middle': middle.round(5).ravel().tolist(),
         'faceFrom': round(0.5876 + .012, 4), 'faceTo': .985, 'middleFrom': round(0.4771 + .03, 4), 'middleTo': .97, 'back': [round(float(k), 4), round(float(dx), 2), round(float(dy), 2)], 'slit': SLIT}
json.dump(shape, open('src/components/disc-shape.json', 'w')); open('src/components/disc-shape.json', 'a').write('\n')
