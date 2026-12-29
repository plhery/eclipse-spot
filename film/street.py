# A white street in the south of Spain, made from nothing: no photo, no bought model. Rendered as a piece of a panorama,
# so that the film can turn the phone through it. Looks along +Y; right is +X.
# Blender -b --factory-startup -P street.py -- <out.png> <pixels per degree> <samples>
import bpy, math, random, sys
from mathutils import Vector

out, per, samples = sys.argv[sys.argv.index('--') + 1:][:3]
per, samples = float(per), int(samples)
random.seed(27)
R = random.uniform
UP = Vector((0, 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- meshes, one per material
bag = {}


def quad(mat, *p):
    v, f = bag.setdefault(mat, ([], []))
    f.append(tuple(range(len(v), len(v) + len(p))))
    v.extend(Vector(q) for q in p)


def block(mat, o, a, b, c):
    """A box from corner o along the three edges a, b, c."""
    o, a, b, c = Vector(o), Vector(a), Vector(b), Vector(c)
    if a.cross(b).dot(c) < 0:
        a, b = b, a
    quad(mat, o, o + b, o + a + b, o + a)
    quad(mat, o + c, o + a + c, o + a + b + c, o + b + c)
    quad(mat, o, o + a, o + a + c, o + c)
    quad(mat, o + b, o + b + c, o + a + b + c, o + a + b)
    quad(mat, o, o + c, o + b + c, o + b)
    quad(mat, o + a, o + a + b, o + a + b + c, o + a + c)


def tube(mat, p, q, r, n=8, r2=None, cap=False):
    p, q = Vector(p), Vector(q)
    d = (q - p).normalized()
    s = d.cross(UP if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized()
    t = d.cross(s)
    r2 = r if r2 is None else r2
    ring = lambda c, k: [c + (s * math.cos(2 * math.pi * i / n) + t * math.sin(2 * math.pi * i / n)) * k for i in range(n)]
    a, b = ring(p, r), ring(q, r2)
    for i in range(n):
        quad(mat, a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])
    if cap:
        quad(mat, *b)
        quad(mat, *reversed(a))


# ---------------------------------------------------------------- a wall with holes, in its own frame
class Wall:
    def __init__(self, a, b, height):
        """From a to b along the ground, with the street on the left hand when walking from a to b."""
        self.a, self.h = Vector((a[0], a[1], 0)), height
        d = Vector((b[0] - a[0], b[1] - a[1], 0))
        self.l = d.length
        self.u = d / self.l
        self.n = Vector((-self.u.y, self.u.x, 0))

    def at(self, u, v, w=0.0):
        return self.a + self.u * u + UP * v + self.n * w

    def box(self, mat, u0, u1, v0, v1, w0, w1):
        block(mat, self.at(u0, v0, w0), self.u * (u1 - u0), UP * (v1 - v0), self.n * (w1 - w0))

    def face(self, holes, mat, band, tall):
        """The front, in cells, so that the holes are really holes; and their sides, 24 cm deep."""
        us = sorted({0, self.l, *(h[0] for h in holes), *(h[1] for h in holes)})
        vs = sorted({0, tall, self.h, *(h[2] for h in holes), *(h[3] for h in holes)})
        for u0, u1 in zip(us, us[1:]):
            for v0, v1 in zip(vs, vs[1:]):
                mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
                if any(h[0] < mu < h[1] and h[2] < mv < h[3] for h in holes):
                    continue
                m = band if mv < tall else mat
                quad(m, self.at(u0, v0), self.at(u1, v0), self.at(u1, v1), self.at(u0, v1))
        for u0, u1, v0, v1 in holes:
            c = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for (p, q), (r, s) in zip(c, c[1:] + c[:1]):
                quad(mat, self.at(p, q), self.at(p, q, -0.24), self.at(r, s, -0.24), self.at(r, s))


# ---------------------------------------------------------------- what hangs on the walls
def window(w, u, v, wide, high, paint):
    d = -0.17
    w.box('glass', u, u + wide, v, v + high, d - 0.02, d)
    w.box('curtain', u + 0.04, u + wide - 0.04, v, v + high, d - 0.1, d - 0.09)
    f = 0.06
    for a in ((u, u + f, v, v + high), (u + wide - f, u + wide, v, v + high), (u, u + wide, v, v + f),
              (u, u + wide, v + high - f, v + high), (u + wide / 2 - f / 2, u + wide / 2 + f / 2, v, v + high)):
        w.box(paint, *a, d, d + 0.05)
    w.box(paint, u + f, u + wide - f, v + high * 0.66, v + high * 0.66 + 0.035, d, d + 0.035)


def shutters(w, u, v, wide, high, paint):
    """Open against the wall, with slats."""
    half = wide / 2
    for s in (u - half - 0.02, u + wide + 0.02):
        w.box(paint, s, s + 0.05, v, v + high, 0.01, 0.05)
        w.box(paint, s + half - 0.05, s + half, v, v + high, 0.01, 0.05)
        for z in (v, v + high / 2 - 0.03, v + high - 0.06):
            w.box(paint, s, s + half, z, z + 0.06, 0.01, 0.05)
        k = v + 0.07
        while k < v + high - 0.08:
            o = w.at(s + 0.05, k, 0.012)
            block(paint, o, w.u * (half - 0.1), UP * 0.034 + w.n * -0.0 + w.n * 0.02, UP * 0.006 - w.n * 0.004)
            k += 0.045


def blind(w, u, v, wide, high, down):
    """A rolled esparto blind that hangs before the window."""
    k = v + high
    while k > v + high * (1 - down):
        tube('straw', w.at(u - 0.05, k, 0.05), w.at(u + wide + 0.05, k, 0.05), 0.011, 6)
        k -= 0.021
    tube('straw', w.at(u - 0.05, k, 0.06), w.at(u + wide + 0.05, k, 0.06), 0.05, 10, cap=True)


def grille(w, u, v, wide, high):
    """The iron cage of a window at street level."""
    g, a = 0.16, 0.05
    n = max(4, round(wide / 0.13))
    for i in range(n + 1):
        x = u - a + (wide + 2 * a) * i / n
        tube('iron', w.at(x, v - a, g), w.at(x, v + high + a, g), 0.009, 6)
    for z in (v - a, v + high * 0.35, v + high * 0.7, v + high + a):
        tube('iron', w.at(u - a, z, g), w.at(u + wide + a, z, g), 0.011, 6)
        for x in (u - a, u + wide + a):
            tube('iron', w.at(x, z, 0), w.at(x, z, g), 0.009, 6)
    w.box('trim', u - 0.1, u + wide + 0.1, v - 0.13, v - 0.05, 0, 0.22)


def balcony(w, u, v, wide, pots=0):
    d = 0.52
    w.box('trim', u, u + wide, v - 0.11, v, 0, d)
    w.box('trim', u + 0.05, u + wide - 0.05, v - 0.17, v - 0.11, 0, d - 0.08)
    e, top = d - 0.04, v + 0.98
    n = round(wide / 0.105)
    for i in range(n + 1):
        x = u + 0.03 + (wide - 0.06) * i / n
        tube('iron', w.at(x, v, e), w.at(x, top, e), 0.0075, 6)
        if i % 4 == 2:
            tube('iron', w.at(x, v + 0.42, e), w.at(x, v + 0.5, e), 0.022, 8)
    for x in (u + 0.03, u + wide - 0.03):
        for i in range(5):
            tube('iron', w.at(x, v, e * i / 5), w.at(x, top, e * i / 5), 0.0075, 6)
    for z, r in ((v + 0.06, 0.009), (top, 0.017)):
        tube('iron', w.at(u + 0.03, z, e), w.at(u + wide - 0.03, z, e), r)
        for x in (u + 0.03, u + wide - 0.03):
            tube('iron', w.at(x, z, 0), w.at(x, z, e), r)
    for i in range(pots):
        x = u + wide * (i + 0.5) / pots + R(-0.05, 0.05)
        pot(w.at(x, v + R(0.55, 0.62), e + 0.1), 0.085, R(0.8, 1.15), 'red' if R(0, 1) < 0.55 else 'pink')


def door(w, u, wide, high, paint):
    d = -0.2
    n = max(4, round(wide / 0.17))
    for i in range(n):
        x = u + wide * i / n
        w.box(paint, x + 0.004, x + wide / n - 0.004, 0.05, high, d, d + 0.03)
    w.box('dark', u, u + wide, 0.04, high, d - 0.02, d)
    for z in (0.25, high * 0.5, high - 0.25):
        w.box(paint, u + 0.02, u + wide - 0.02, z - 0.06, z + 0.06, d + 0.03, d + 0.05)
    w.box(paint, u + wide / 2 - 0.02, u + wide / 2 + 0.02, 0.05, high, d + 0.03, d + 0.055)
    tube('brass', w.at(u + wide / 2 + 0.09, 1.05, d + 0.03), w.at(u + wide / 2 + 0.09, 1.05, d + 0.1), 0.025, 12, cap=True)
    w.box('stone', u - 0.12, u + wide + 0.12, 0, 0.13, -0.24, 0.16)
    for a, b in ((u - 0.17, u), (u + wide, u + wide + 0.17)):
        w.box('trim', a, b, 0, high + 0.17, 0, 0.035)
    w.box('trim', u, u + wide, high, high + 0.17, 0, 0.035)


def leaf(mat, p, size, droop=0.0):
    """Two halves with a fold: catches the light like a leaf and not like a card."""
    d = Vector((R(-1, 1), R(-1, 1), R(-0.9, 0.7) - droop)).normalized()
    s = d.cross(Vector((R(-1, 1), R(-1, 1), R(-1, 1)))).normalized()
    n = d.cross(s) * 0.25
    tip, a, b = p + d * size, p + d * size * 0.45 + (s + n) * size * 0.36, p + d * size * 0.45 + (n - s) * size * 0.36
    quad(mat, p, a, tip)
    quad(mat, p, tip, b)


def ball():
    while True:
        p = Vector((R(-1, 1), R(-1, 1), R(-1, 1)))
        if p.length < 1:
            return p


def pot(p, r, size=1.0, bloom='red', clay='clay'):
    tube(clay, p, p + UP * r * 1.7, r * 0.72, 16, r, cap=True)
    tube(clay, p + UP * r * 1.55, p + UP * r * 1.85, r * 1.1, 16, r * 1.1, cap=True)
    c = p + UP * r * 2.6
    for _ in range(int(230 * size)):
        q = ball()
        leaf('green', c + Vector((q.x * 2.0, q.y * 2.0, q.z * 1.25)) * r * size, r * R(0.35, 0.6), 0.2)
    for _ in range(int(20 * size)):
        q = ball().normalized()
        h = c + Vector((q.x * 2.1, q.y * 2.1, abs(q.z) * 1.6 - 0.2)) * r * size
        for _ in range(16):
            leaf(bloom, h + ball() * r * 0.28, r * R(0.2, 0.32))


def bloom(path, thick, many, mat='magenta', green=0.3):
    """A climbing plant along a line of points."""
    for _ in range(many):
        t = R(0, len(path) - 1.0001)
        i = int(t)
        c = Vector(path[i]).lerp(Vector(path[i + 1]), t - i)
        k = thick * (0.55 + 0.45 * math.sin(t * 5.1 + 1) ** 2)
        q = ball()
        p = c + q * k
        inner = q.length < 0.62
        leaf('green' if R(0, 1) < (0.85 if inner else green) else mat, p, R(0.035, 0.065), 0.35)


def lantern(w, u, v):
    e = 0.62
    tube('iron', w.at(u, v, 0), w.at(u, v, e), 0.013)
    tube('iron', w.at(u, v - 0.35, 0), w.at(u, v - 0.02, e * 0.75), 0.009)
    tube('iron', w.at(u, v - 0.45, 0.012), w.at(u, v + 0.15, 0.012), 0.02)
    c = w.at(u, v - 0.02, e)
    tube('iron', c, c - UP * 0.09, 0.01)
    tube('iron', c - UP * 0.08, c - UP * 0.2, 0.03, 4, 0.165)
    tube('lamp', c - UP * 0.2, c - UP * 0.52, 0.145, 4, 0.085)
    tube('iron', c - UP * 0.52, c - UP * 0.55, 0.095, 4, 0.05, cap=True)
    a = [c - UP * 0.2 + Vector((math.cos(k), math.sin(k), 0)) * 0.15 for k in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]
    d = w.u * 0
    for k in range(4):
        s = Vector((math.cos(k * math.pi / 2), math.sin(k * math.pi / 2), 0))
        for turned in (0,):
            tube('iron', c - UP * 0.2 + s * 0.15, c - UP * 0.52 + s * 0.09, 0.007, 5)


def eaves(w, deep=2.6, slope=0.36, over=0.34):
    """Barrel tiles, laid in rows, a little uneven, as somebody's hands laid them."""
    step = 0.205
    n = int(w.l / step)
    z = w.h
    w.box('trim', 0, w.l, z - 0.16, z - 0.05, 0, over * 0.45)
    w.box('trim', 0, w.l, z - 0.05, z + 0.03, 0, over * 0.75)
    back, front = (-deep, z + 0.07 + (deep + over) * slope), (over, z + 0.07)
    quad('clay', w.at(0, front[1] - 0.02, front[0] - 0.04), w.at(w.l, front[1] - 0.02, front[0] - 0.04),
         w.at(w.l, back[1], back[0]), w.at(0, back[1], back[0]))
    for i in range(n + 1):
        u = (i + 0.5) * w.l / (n + 1)
        for k in range(5):
            f = over + R(-0.018, 0.018) - k * 0.38
            lift = z + 0.075 + (over - f) * slope + R(-0.004, 0.004)
            du = R(-0.008, 0.008)
            p, q = (f, lift + 0.03), (f - 0.44, lift + 0.44 * slope + 0.005)
            prev = None
            r0, r1 = 0.1, 0.082
            for j in range(9):
                a = math.pi * j / 8
                c, s = math.cos(a), math.sin(a)
                e = (w.at(u + du + c * r0, p[1] + s * r0, p[0]), w.at(u + du + c * r1, q[1] + s * r1, q[0]),
                     w.at(u + du + c * (r0 - 0.014), p[1] + s * (r0 - 0.014), p[0]))
                if prev:
                    m = 'tile%d' % ((i * 7 + k * 3) % 3)
                    quad(m, prev[0], prev[1], e[1], e[0])
                    quad(m, prev[0], e[0], e[2], prev[2])
                prev = e
        # The one that lies the other way round, between two of them, seen from below.
        u2 = u + w.l / (n + 1) / 2
        prev = None
        for j in range(7):
            a = math.pi + math.pi * j / 6
            c, s = math.cos(a) * 0.075, math.sin(a) * 0.05
            e = (w.at(u2 + c, z + 0.1 + s, over - 0.03), w.at(u2 + c, z + 0.1 + s + 0.8 * slope, over - 0.83))
            if prev:
                quad('tile1', prev[0], e[0], e[1], prev[1])
            prev = e


def parapet(w):
    w.box('trim', -0.0, w.l, w.h - 0.06, w.h + 0.03, -0.28, 0.07)
    w.box('white0', 0, w.l, w.h, w.h + 0.55, -0.24, -0.02)
    w.box('trim', 0, w.l, w.h + 0.55, w.h + 0.62, -0.28, 0.03)


# ---------------------------------------------------------------- the street
def bend(y):
    """The middle of the street: it turns a little to the right, further down."""
    return 0.0016 * max(0, y - 6) ** 2


HALF = 2.15
# from, to, height, wall, band, height of the band, roof
left = [(-9, -2.2, 6.6, 'white1', 'ochre', 0.95, 'tiles'), (-2.2, 4.4, 6.9, 'white0', 'blue', 1.0, 'tiles'),
        (4.4, 9.6, 5.6, 'white2', 'grey', 0.8, 'flat'), (9.6, 16.4, 7.3, 'white1', 'ochre', 1.05, 'tiles'),
        (16.4, 22.5, 6.2, 'white0', 'white0', 0.6, 'tiles'), (22.5, 30.5, 6.9, 'white2', 'blue', 0.9, 'flat'),
        (30.5, 38, 5.9, 'white1', 'grey', 0.8, 'tiles'), (38, 47, 6.7, 'white0', 'ochre', 0.8, 'tiles')]
right = [(-9, -1.0, 7.0, 'white0', 'grey', 0.9, 'tiles'), (-1.0, 5.6, 6.3, 'white2', 'ochre', 1.0, 'tiles'),
         (5.6, 11.8, 7.2, 'white1', 'white1', 0.7, 'tiles'), (11.8, 17.2, 5.3, 'white0', 'blue', 1.0, 'flat'),
         (17.2, 24.6, 6.8, 'yellow', 'grey', 0.8, 'tiles'), (24.6, 31.8, 5.9, 'white1', 'ochre', 0.9, 'tiles'),
         (31.8, 40, 6.4, 'white0', 'blue', 0.8, 'flat'), (40, 47, 5.6, 'white2', 'grey', 0.8, 'tiles')]
paints = ['green1', 'blue1', 'brown1', 'green1', 'brown1']


def house(side, i, y0, y1, high, mat, band, tall, roof):
    set_back = [0, 0.12, -0.08, 0.05, -0.1, 0.1, 0, 0.08][i]
    x = lambda y: bend(y) + side * (HALF + set_back)
    # The street must lie on the left hand: up the street on its right side, down the street on its left one.
    a, b = ((x(y0), y0), (x(y1), y1)) if side > 0 else ((x(y1), y1), (x(y0), y0))
    w = Wall(a, b, high)
    paint = paints[(i + (side > 0) * 2) % 5]
    holes, todo = [], []
    axes = max(2, round(w.l / 2.35))
    where = [(k + 0.5) * w.l / axes + R(-0.12, 0.12) for k in range(axes)]
    way_in = (i + (side > 0)) % axes
    up = 3.35 if high > 6 else 2.95
    for k, c in enumerate(where):
        if k == way_in:
            wide, h = R(1.15, 1.3), R(2.3, 2.45)
            holes.append((c - wide / 2, c + wide / 2, 0.0, h))
            todo.append(('door', c - wide / 2, wide, h))
        else:
            wide, h, v = R(0.9, 1.05), R(1.35, 1.5), R(0.95, 1.05)
            holes.append((c - wide / 2, c + wide / 2, v, v + h))
            todo.append(('low', c - wide / 2, v, wide, h))
        if (k + i) % 3 != 1:
            wide, h = R(0.95, 1.05), min(2.15, high - up - 0.55)
            holes.append((c - wide / 2, c + wide / 2, up, up + h))
            todo.append(('balcony', c - wide / 2, up, wide, h))
        else:
            wide, h, v = R(0.8, 0.95), min(1.25, high - up - 1.2), up + 0.65
            holes.append((c - wide / 2, c + wide / 2, v, v + h))
            todo.append(('high', c - wide / 2, v, wide, h))
    w.face(holes, mat, band, tall)
    if band != mat:
        w.box(band, 0, w.l, 0, 0.0001, 0, 0.0001)
    near = -4 < y0 < 26
    for kind, u, *r in todo:
        if kind == 'door':
            door(w, u, *r, paint)
        else:
            v, wide, h = r
            window(w, u, v, wide, h, paint)
            if kind == 'low':
                grille(w, u, v, wide, h)
                if near and R(0, 1) < 0.6:
                    for j in range(2):
                        pot(w.at(u + wide * (0.28 + 0.45 * j), v - 0.05, 0.1), 0.075, 0.9, 'red' if j else 'pink')
            elif kind == 'balcony':
                balcony(w, u - 0.3, v, wide + 0.6, (3 if R(0, 1) < 0.75 else 0) if near else 0)
                if R(0, 1) < 0.45:
                    blind(w, u, v, wide, h, R(0.3, 0.6))
            else:
                w.box('trim', u - 0.07, u + wide + 0.07, v - 0.07, v, 0, 0.09)
                shutters(w, u, v, wide, h, paint)
                if near:
                    pot(w.at(u + wide / 2, v, 0.02), 0.07, 0.9, 'pink')
    # The rest of the house, seen only over the lower roofs.
    deep = 7
    for u in (0, w.l):
        quad(mat, w.at(u, 0, 0), w.at(u, high, 0), w.at(u, high, -deep), w.at(u, 0, -deep))
    if roof == 'tiles':
        eaves(w)
        for u in (0.0, w.l):
            quad(mat, w.at(u, high, 0), w.at(u, high + 1.02, -2.6), w.at(u, high, -5.2))
        quad('clay', w.at(0, high + 1.1, -2.55), w.at(w.l, high + 1.1, -2.55), w.at(w.l, high, -deep), w.at(0, high, -deep))
    else:
        parapet(w)
        quad('trim', w.at(0, high, 0), w.at(w.l, high, 0), w.at(w.l, high, -deep), w.at(0, high, -deep))
    if (i + (side > 0)) % 2 == 0:
        lantern(w, w.l * (0.93 if side > 0 else 0.07), 3.75)
    # A rain pipe, a box, a cable under the eaves: a street has them all.
    tube('zinc', w.at(0.12, 0.3, 0.07), w.at(0.12, high - 0.1, 0.07), 0.045, 12)
    for z in (1.4, 3.1, 4.8):
        tube('zinc', w.at(0.12, z, 0.07), w.at(0.12, z + 0.05, 0.07), 0.052, 12, cap=True)
    n = 14
    for z, s in ((high - 0.42, 0.03), (high - 0.5, 0.05)):
        for k in range(n):
            f = lambda t: w.at(w.l * t, z - s * math.sin(t * math.pi * 3) ** 2, 0.03)
            tube('cable', f(k / n), f((k + 1) / n), 0.009, 6)
    return w


walls = {(s, i): house(s, i, *h) for s, side in ((-1, left), (1, right)) for i, h in enumerate(side)}

# Behind the last houses the street turns away; a white house closes it, and the church stands over all of it.
end = Wall((bend(47) + 6, 46.4), (bend(47) - 8, 48.5), 5.4)
hole = [(5.2, 6.3, 3.2, 4.8), (8.6, 9.7, 3.2, 4.8), (5.1, 6.4, 0, 2.4), (8.6, 9.7, 1, 2.3)]
end.face(hole, 'white1', 'ochre', 0.9)
door(end, 5.1, 1.3, 2.4, 'brown1')
for u, v in ((5.2, 3.2), (8.6, 3.2), (8.6, 1)):
    window(end, u, v, 1.1, 1.6 if v > 2 else 1.3, 'green1')
balcony(end, 4.9, 3.2, 1.7)
eaves(end)


def tower(cx, cy, turned):
    c, s = math.cos(turned), math.sin(turned)
    at = lambda x, y, z: (cx + c * x - s * y, cy + s * x + c * y, z)

    def storey(half, z0, z1, mat, arch=None):
        for k in range(4):
            q = [(-half, -half), (half, -half), (half, half), (-half, half)]
            p, r = at(*q[(k + 1) % 4], 0), at(*q[k], 0)
            w = Wall(p, r, z1)
            if not arch:
                quad(mat, w.at(0, z0), w.at(w.l, z0), w.at(w.l, z1), w.at(0, z1))
                continue
            # An arch with a bell in it.
            wide, foot, spring = arch
            m = w.l / 2
            quad(mat, w.at(0, z0), w.at(m - wide, z0), w.at(m - wide, z1), w.at(0, z1))
            quad(mat, w.at(m + wide, z0), w.at(w.l, z0), w.at(w.l, z1), w.at(m + wide, z1))
            quad(mat, w.at(m - wide, z0), w.at(m + wide, z0), w.at(m + wide, foot), w.at(m - wide, foot))
            n = 14
            pts = [(m + wide * math.cos(math.pi * i / n), spring + wide * math.sin(math.pi * i / n)) for i in range(n + 1)]
            for (a, b), (d, e) in zip(pts, pts[1:]):
                quad(mat, w.at(a, b), w.at(a, z1), w.at(d, z1), w.at(d, e))
                quad(mat, w.at(a, b), w.at(d, e), w.at(d, e, -0.5), w.at(a, b, -0.5))
            for x in (m - wide, m + wide):
                quad(mat, w.at(x, foot), w.at(x, spring), w.at(x, spring, -0.5), w.at(x, foot, -0.5))

    def ledge(half, z, h, mat='trim'):
        block(mat, at(-half, -half, z), Vector(at(half, -half, z)) - Vector(at(-half, -half, z)),
              Vector(at(-half, half, z)) - Vector(at(-half, -half, z)), UP * h)

    storey(2.3, 0, 11.4, 'white1')
    for z in (6.2, 11.2):
        ledge(2.45, z, 0.18, 'ochre')
    storey(2.1, 11.4, 15.4, 'white0', (0.72, 12.3, 13.7))
    ledge(2.05, 11.45, 0.1)
    ledge(2.3, 15.3, 0.14, 'ochre')
    ledge(2.5, 15.44, 0.16)
    storey(1.45, 15.6, 17.4, 'white1', (0.42, 15.9, 16.6))
    ledge(1.6, 17.3, 0.14, 'ochre')
    top = Vector(at(0, 0, 19.3))
    q = [Vector(at(x, y, 17.44)) for x, y in ((-1.7, -1.7), (1.7, -1.7), (1.7, 1.7), (-1.7, 1.7))]
    for a, b in zip(q, q[1:] + q[:1]):
        quad('tileblue', a, b, top)
    tube('iron', top - UP * 0.1, top + UP * 1.3, 0.03)
    tube('iron', top + UP * 0.85 - Vector((0.3, 0, 0)), top + UP * 0.85 + Vector((0.3, 0, 0)), 0.03)
    tube('brass', at(0, 0, 12.9), at(0, 0, 13.5), 0.5, 20, 0.38, cap=True)
    tube('brass', at(0, 0, 13.5), at(0, 0, 13.85), 0.38, 20, 0.12)


tower(bend(47) - 3.4, 57, 0.22)

# What makes it somebody's street.
w = walls[(1, 1)]
bloom([w.at(5.3, 0.3, 0.12), w.at(5.5, 2.2, 0.16), w.at(5.2, 3.9, 0.22), w.at(4.2, 5.0, 0.3), w.at(3.1, 5.5, 0.32), w.at(2.4, 5.2, 0.34)], 0.42, 15000)
w = walls[(-1, 2)]
bloom([w.at(0.5, 6.1, 0.1), w.at(1.2, 5.6, 0.2), w.at(1.7, 4.7, 0.25), w.at(1.9, 3.8, 0.2)], 0.36, 8000)
w = walls[(1, 3)]
bloom([w.at(1.0, 5.9, 0.05), w.at(2.2, 5.6, 0.2), w.at(3.6, 5.5, 0.2), w.at(4.2, 4.7, 0.2)], 0.4, 9000, 'white9', 0.6)
for (s, i), us in {(-1, 1): (0.5, 1.0, 5.7), (1, 1): (0.45, 6.1), (1, 2): (0.5, 1.05, 5.6), (-1, 3): (0.6, 6.2), (1, 3): (0.5, 4.9),
                   (-1, 2): (0.5, 4.6), (1, 4): (0.6, 1.2), (-1, 4): (0.7,)}.items():
    for u in us:
        pot(walls[(s, i)].at(u, 0.03, 0.24), R(0.14, 0.2), R(0.95, 1.2), random.choice(['red', 'pink', 'magenta']),
            random.choice(['clay', 'clay', 'glaze']))
w = walls[(-1, 1)]
for u, v in ((3.0, 2.65), (3.5, 2.75), (0.8, 2.7)):
    tube('iron', w.at(u, v, 0), w.at(u, v, 0.1), 0.006)
    pot(w.at(u, v, 0.12), 0.08, 0.95, 'red', 'glaze')
for (a, b), z in {((-1, 2), (1, 2)): 5.1, ((-1, 4), (1, 4)): 5.6}.items():
    pass
for y0, y1, z0, z1 in ((7.6, 9.2, 5.25, 5.7), (13.4, 14.6, 5.9, 5.0), (26, 27.5, 5.6, 5.4)):
    p, q = Vector((bend(y0) - HALF, y0, z0)), Vector((bend(y1) + HALF, y1, z1))
    n = 20
    f = lambda t: p.lerp(q, t) - UP * 0.28 * (1 - (2 * t - 1) ** 2)
    for k in range(n):
        tube('cable', f(k / n), f((k + 1) / n), 0.011, 6)

# The ground: sloping to a line of long stones in the middle.
ys = [-9 + k * 0.8 for k in range(74)]
for y0, y1 in zip(ys, ys[1:]):
    for x0, x1, m in ((-3.4, -0.22, 'cobble'), (-0.22, 0.22, 'slab'), (0.22, 3.4, 'cobble')):
        z = lambda x: 0.045 * max(0, abs(x) - 0.22) / HALF
        quad(m, (bend(y0) + x0, y0, z(x0)), (bend(y0) + x1, y0, z(x1)), (bend(y1) + x1, y1, z(x1)), (bend(y1) + x0, y1, z(x0)))
quad('far', (-400, -400, -0.4), (400, -400, -0.4), (400, 400, -0.4), (-400, 400, -0.4))


# ---------------------------------------------------------------- materials
def material(name, make):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    make(t, b)
    return m


def node(t, kind, **k):
    n = t.nodes.new('ShaderNode' + kind)
    for a, v in k.items():
        if a[0] == '_':
            n.inputs[a[1:].replace('_', ' ')].default_value = v
        else:
            setattr(n, a, v)
    return n


def noise(t, scale, detail=6, rough=0.6, stretch=None):
    g = node(t, 'NewGeometry')
    n = node(t, 'TexNoise', _Scale=scale, _Detail=detail, _Roughness=rough)
    if stretch:
        m = node(t, 'Mapping')
        m.inputs['Scale'].default_value = stretch
        t.links.new(g.outputs['Position'], m.inputs['Vector'])
        t.links.new(m.outputs['Vector'], n.inputs['Vector'])
    else:
        t.links.new(g.outputs['Position'], n.inputs['Vector'])
    return n.outputs[0]


def ramp(t, x, *stops):
    n = node(t, 'ValToRGB')
    e = n.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for k, (p, c) in zip(e, stops):
        k.position = p
        k.color = (*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
    t.links.new(x, n.inputs[0])
    return n.outputs[0]


def mix(t, f, a, b, how='MIX'):
    n = node(t, 'Mix', data_type='RGBA', blend_type=how)
    for sock, v in ((n.inputs[0], f), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, (int, float)):
            sock.default_value = v
        elif isinstance(v, tuple):
            sock.default_value = (*v, 1)
        else:
            t.links.new(v, sock)
    return n.outputs[2]


def bump(t, b, x, strength, far=0.02, round_=0.0):
    n = node(t, 'Bump', _Strength=strength, _Distance=far)
    t.links.new(x, n.inputs['Height'])
    if round_:
        e = node(t, 'Bevel', samples=6, _Radius=round_)
        t.links.new(e.outputs[0], n.inputs['Normal'])
    t.links.new(n.outputs[0], b.inputs['Normal'])


def high_up(t):
    g = node(t, 'NewGeometry')
    s = node(t, 'SeparateXYZ')
    t.links.new(g.outputs['Position'], s.inputs[0])
    return s.outputs[2]


def plaster(c, worn=1.0):
    def make(t, b):
        # Many coats of lime: soft waves, a few chips, rain runs from above and splashes from below.
        big = noise(t, 0.7, 4)
        runs = noise(t, 1.0, 7, 0.65, (5.0, 5.0, 0.35))
        fine = noise(t, 38, 5)
        c1 = mix(t, ramp(t, big, (0.35, 0.0), (0.7, 1.0)), c, tuple(k * 0.9 for k in c))
        dirt = tuple(k * d for k, d in zip(c, (0.62, 0.57, 0.5)))
        c2 = mix(t, ramp(t, runs, (0.53, 0.0), (0.78, 0.5 * worn)), c1, dirt)
        low = node(t, 'MapRange', _From_Min=0.0, _From_Max=1.5, _To_Min=0.75, _To_Max=0.0)
        t.links.new(high_up(t), low.inputs[0])
        k = node(t, 'Math', operation='MULTIPLY')
        t.links.new(low.outputs[0], k.inputs[0])
        t.links.new(ramp(t, noise(t, 3.1, 8, 0.7), (0.38, 0.0), (0.66, 1.0)), k.inputs[1])
        t.links.new(mix(t, k.outputs[0], c2, dirt), b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.92
        h = node(t, 'Math', operation='MULTIPLY_ADD')
        h.inputs[1].default_value = 0.22
        t.links.new(fine, h.inputs[0])
        t.links.new(noise(t, 4.5, 5), h.inputs[2])
        bump(t, b, h.outputs[0], 0.55, 0.022, 0.025)
    return make


def painted(c, rough=0.5, vary=0.35):
    def make(t, b):
        x = noise(t, 9, 8, 0.7, (1, 1, 0.12))
        t.links.new(mix(t, ramp(t, x, (0.35, 0.0), (0.75, vary)), c, tuple(min(1, k * 2.2 + 0.06) for k in c)), b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        bump(t, b, noise(t, 30, 5, 0.6, (1, 1, 0.08)), 0.25, 0.004, 0.004)
    return make


def clay(c, gloss=0.85):
    def make(t, b):
        x = noise(t, 6, 8, 0.7)
        y = noise(t, 26, 6, 0.7)
        c1 = mix(t, ramp(t, x, (0.3, 0.0), (0.72, 1.0)), c, tuple(k * f for k, f in zip(c, (0.5, 0.52, 0.55))))
        t.links.new(mix(t, ramp(t, y, (0.6, 0.0), (0.72, 0.55)), c1, (0.36, 0.33, 0.22)), b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = gloss
        bump(t, b, y, 0.35, 0.008)
    return make


def plain(c, rough=0.6, metal=0.0):
    def make(t, b):
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
    return make


def petal(c, through=0.35):
    def make(t, b):
        x = noise(t, 7, 3)
        k = mix(t, ramp(t, x, (0.3, 0.0), (0.7, 1.0)), c, tuple(q * 0.55 for q in c))
        t.links.new(k, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.55
        s = node(t, 'BsdfTranslucent')
        t.links.new(k, s.inputs[0])
        m = node(t, 'MixShader')
        m.inputs[0].default_value = through
        t.links.new(b.outputs[0], m.inputs[1])
        t.links.new(s.outputs[0], m.inputs[2])
        o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        t.links.new(m.outputs[0], o.inputs[0])
    return make


def cobble(t, b):
    g = node(t, 'NewGeometry')
    warp = node(t, 'TexNoise', _Scale=3.0, _Detail=2)
    t.links.new(g.outputs['Position'], warp.inputs['Vector'])
    add = node(t, 'VectorMath', operation='MULTIPLY_ADD')
    add.inputs[1].default_value = (0.05, 0.05, 0)
    t.links.new(warp.outputs[1], add.inputs[0])
    t.links.new(g.outputs['Position'], add.inputs[2])
    e = node(t, 'TexVoronoi', feature='DISTANCE_TO_EDGE', _Scale=12.5, _Randomness=0.62)
    f = node(t, 'TexVoronoi', feature='F1', _Scale=12.5, _Randomness=0.62)
    for v in (e, f):
        t.links.new(add.outputs[0], v.inputs['Vector'])
    s = node(t, 'SeparateColor')
    t.links.new(f.outputs['Color'], s.inputs[0])
    stone = ramp(t, s.outputs[0], (0.0, (0.21, 0.185, 0.155)), (0.5, (0.33, 0.295, 0.245)), (1.0, (0.45, 0.405, 0.34)))
    gap = ramp(t, e.outputs[0], (0.02, 0.0), (0.09, 1.0))
    t.links.new(mix(t, gap, (0.15, 0.13, 0.105), mix(t, 0.3, stone, noise(t, 20, 6), 'OVERLAY')), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.62
    dome = ramp(t, e.outputs[0], (0.0, 0.0), (0.16, 0.6), (0.45, 1.0))
    bump(t, b, dome, 0.9, 0.03)


def slab(t, b):
    x = noise(t, 5, 8, 0.7)
    t.links.new(ramp(t, x, (0.3, (0.30, 0.28, 0.24)), (0.7, (0.47, 0.44, 0.38))), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    bump(t, b, x, 0.4, 0.02)


def glass(t, b):
    b.inputs['Base Color'].default_value = (0.02, 0.025, 0.03, 1)
    b.inputs['Roughness'].default_value = 0.03
    b.inputs['Alpha'].default_value = 0.55
    bump(t, b, noise(t, 1.7, 2), 0.05, 0.02)


made = {
    'white0': plaster((0.83, 0.81, 0.77)), 'white1': plaster((0.86, 0.83, 0.77), 1.3), 'white2': plaster((0.80, 0.79, 0.76), 0.8),
    'yellow': plaster((0.78, 0.60, 0.33)), 'ochre': plaster((0.60, 0.335, 0.085)), 'blue': plaster((0.075, 0.17, 0.42)),
    'grey': plaster((0.36, 0.35, 0.335)), 'trim': plaster((0.82, 0.80, 0.75), 0.7), 'stone': slab, 'slab': slab, 'cobble': cobble,
    'far': plain((0.35, 0.31, 0.24), 1), 'glass': glass, 'curtain': plain((0.62, 0.6, 0.55), 0.9), 'dark': plain((0.01, 0.01, 0.01)),
    'iron': plain((0.012, 0.013, 0.014), 0.45, 0.2), 'zinc': plain((0.42, 0.43, 0.43), 0.45, 0.7), 'cable': plain((0.015, 0.015, 0.016), 0.7),
    'brass': plain((0.42, 0.25, 0.08), 0.35, 1.0), 'lamp': plain((0.75, 0.74, 0.7), 0.12), 'straw': painted((0.44, 0.29, 0.13), 0.85, 0.5),
    'green1': painted((0.018, 0.085, 0.052), 0.42), 'blue1': painted((0.03, 0.115, 0.30), 0.42), 'brown1': painted((0.105, 0.043, 0.018), 0.5),
    'clay': clay((0.50, 0.20, 0.095)), 'tile0': clay((0.53, 0.235, 0.12)), 'tile1': clay((0.44, 0.17, 0.085)), 'tile2': clay((0.58, 0.31, 0.175)),
    'tileblue': clay((0.06, 0.13, 0.34), 0.25), 'glaze': plain((0.02, 0.09, 0.36), 0.12), 'green': petal((0.075, 0.185, 0.03)),
    'red': petal((0.66, 0.018, 0.02)), 'pink': petal((0.80, 0.16, 0.30)), 'magenta': petal((0.72, 0.03, 0.31)), 'white9': petal((0.85, 0.84, 0.78)),
}
for name, (v, f) in bag.items():
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(v, [], f)
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    o.data.materials.append(material(name, made[name]))
    scene.collection.objects.link(o)
print('FACES', sum(len(f) for _, f in bag.values()))

# ---------------------------------------------------------------- light: late morning, the Sun behind us on the left
azimuth, height = math.radians(-152), math.radians(48)
to_sun = Vector((math.sin(azimuth) * math.cos(height), math.cos(azimuth) * math.cos(height), math.sin(height)))
sun = bpy.data.lights.new('sun', 'SUN')
sun.energy, sun.angle, sun.color = 7.5, math.radians(0.53), (1.0, 0.91, 0.77)
o = bpy.data.objects.new('sun', sun)
o.rotation_mode = 'QUATERNION'
o.rotation_quaternion = to_sun.to_track_quat('Z', 'Y')
scene.collection.objects.link(o)

world = bpy.data.worlds.new('sky')
world.use_nodes = True
scene.world = world
t = world.node_tree
back = next(n for n in t.nodes if n.type == 'BACKGROUND')
sky = node(t, 'TexSky', sky_type='MULTIPLE_SCATTERING', sun_disc=False, sun_elevation=height, sun_rotation=azimuth, air_density=1.0,
           aerosol_density=0.7, ozone_density=1.6, altitude=60)
# Thin high clouds, as on a flat ceiling far up.
co = node(t, 'TexCoord')
sep = node(t, 'SeparateXYZ')
t.links.new(co.outputs['Generated'], sep.inputs[0])
flat = node(t, 'VectorMath', operation='DIVIDE')
z = node(t, 'Math', operation='MAXIMUM')
z.inputs[1].default_value = 0.06
t.links.new(sep.outputs[2], z.inputs[0])
zz = node(t, 'CombineXYZ')
for k in range(3):
    t.links.new(z.outputs[0], zz.inputs[k])
t.links.new(co.outputs['Generated'], flat.inputs[0])
t.links.new(zz.outputs[0], flat.inputs[1])
m = node(t, 'Mapping')
m.inputs['Scale'].default_value = (1.5, 0.5, 1)
m.inputs['Rotation'].default_value = (0, 0, 0.7)
m.inputs['Location'].default_value = (3.1, 0.4, 0)
t.links.new(flat.outputs[0], m.inputs['Vector'])
n = node(t, 'TexNoise', _Scale=1.6, _Detail=12, _Roughness=0.62, _Distortion=0.5)
t.links.new(m.outputs[0], n.inputs['Vector'])
veil = ramp(t, n.outputs[0], (0.56, 0.0), (0.86, 0.34))
mixed = mix(t, veil, sky.outputs[0], (6.5, 6.6, 6.8))
t.links.new(mixed, back.inputs[0])
back.inputs[1].default_value = 0.17

# ---------------------------------------------------------------- the eye
LON, LOW, TOP = 60, -38, 82
cam = bpy.data.cameras.new('eye')
cam.type = 'PANO'
cam.panorama_type = 'EQUIRECTANGULAR'
cam.longitude_min, cam.longitude_max = math.radians(-LON), math.radians(LON)
cam.latitude_min, cam.latitude_max = math.radians(LOW), math.radians(TOP)
cam.clip_end = 2000
o = bpy.data.objects.new('eye', cam)
o.location = (0.35, 0, 1.62)
o.rotation_euler = (math.radians(90), 0, 0)
scene.collection.objects.link(o)
scene.camera = o

r = scene.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y, r.resolution_percentage = round(2 * LON * per), round((TOP - LOW) * per), 100
r.filepath = out
r.image_settings.file_format = 'PNG'
p = bpy.context.preferences.addons['cycles'].preferences
p.compute_device_type = 'METAL'
p.get_devices()
for d in p.devices:
    d.use = d.type == 'METAL'
c = scene.cycles
c.device = 'GPU'
c.samples = samples
c.use_adaptive_sampling, c.adaptive_threshold = True, 0.015
c.use_denoising = True
c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces = 8, 5, 8
c.sample_clamp_indirect = 6
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
scene.view_settings.exposure = 0.75
bpy.ops.render.render(write_still=True)
