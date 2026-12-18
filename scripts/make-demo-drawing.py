"""Draws public/demo-files/DWG-104-keel-attachment-revD.pdf.

The live demo's boat (S/Y Tessera, migration 049) is fictional, and so is this
drawing: an A3 sheet of the keel attachment of the NB-60 fin keel drawn in the
home page's boat, with the nine keel bolts at frames 16 to 18, the part the
demonstration clicks. Migration 052 files it as document DWG-104 rev D on every
demo sandbox and records where the bolts are drawn on it
(part_references.bbox), so the part opens on its drawing in the app, as the
hero shows. Migrations 053 and 054 keep those boxes in step with this layout.

The sheet shows what a real keel sheet shows: a plan on the keel top plate,
a section along the port bolt row, a section at frame 17, a detail of the bolt
head, a parts table, a bolt schedule, levels from the design waterline and
general notes. Every number on it is a demo value for a fictional boat. The
sheet says plainly that it is a demo drawing, not for construction, and it
carries no class society's approval or stamp.

Run from the repository root (needs reportlab):
    python3 scripts/make-demo-drawing.py
It prints the bolts' and the keel's boxes as page fractions; if the layout
changes, put the new boxes in a migration.
"""

import math
from pathlib import Path

from reportlab.lib.colors import Color
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

OUT = Path("public/demo-files/DWG-104-keel-attachment-revD.pdf")
W, H = landscape(A3)  # 420 x 297 mm, in points

INK = Color(0.08, 0.11, 0.17)
SOFT = Color(0.40, 0.43, 0.48)
FAINT = Color(0.72, 0.74, 0.77)
WHITE = Color(1, 1, 1)
CORE = Color(0.95, 0.93, 0.88)  # foam core
LAM = Color(0.90, 0.91, 0.93)  # laminate seen in elevation

# ---------------------------------------------------------------------------
# The design (real mm). X is measured from frame 17, positive forward; Y from
# the centreline, positive to port; levels are mm from the design waterline.
#
# A cast keel whose head ends in a top plate, 1750 x 390 x 80, bedded under
# the hull's keel landing. Nine M42 bolts are tapped into the head: bolt 1 on
# the centreline at FR 16, then four pairs 130 mm either side of it, 350 mm
# apart, numbered from aft with the even bolts to port. The pairs at FR 17
# (bolts 4/5) and FR 18 (8/9) go up through the floors' caps; 2/3 and 6/7 go
# through the keel bearers between the floors.
# ---------------------------------------------------------------------------
FRAMES = {16: -700, 17: 0, 18: 700}
ROW = 130  # bolt rows either side of the centreline
STATIONS = [-700, -350, 0, 350, 700]  # bolt 1, then pairs 2/3 ... 8/9
PAIRS = {-350: "2 / 3", 0: "4 / 5", 350: "6 / 7", 700: "8 / 9"}
ON_FLOOR = {0, 700}  # the pairs that go through a floor cap (bolt 1 too)
PLATE_AFT, PLATE_FWD = -850, 900
BODY, BOSS_R = 150, 65  # plate half-width between bosses; boss radius
TE, LE, ROOT_T = -750, 820, 170  # fin root chord ends and its thickness

WL_PLATE_TOP = -990  # hull bottom outside, top of the plate
WL_PLATE_BOT = -1070
WL_SKIN = -960  # inside of the 30 mm keel-landing laminate
WL_BEARER = -710
WL_FLOOR = -605
WL_TAP = -1090  # bottom of the tapped holes
WL_BOLT_END = -1080
BREAK = -1450  # the fin is drawn to a break line here
HEAD_DEPTH = 250  # the head flares from the plate into the fin over this

# Bolt stack: backing plate, spherical washer set, nut, thread past the nut.
STACK = [("plate", 20, 60), ("washer", 15, 42), ("nut", 34, 37.5)]
PROUD = 26
SHORT, LONG = 470, 570  # bolt lengths, through the bearers and the floors

# Paper (mm from the sheet's bottom-left) for the views at 1:10.
X17 = 150  # frame 17 in the plan and in section A-A
Z0 = 310  # paper height of the design waterline (off the sheet)
PLAN_Y = 122  # centreline of the plan
BB_X = 348  # centreline of section B-B


def ax(X):
    return X17 + X / 10


def az(wl):
    return Z0 + wl / 10


def stack_top(base):
    """Paper height of a bolt's end, for a stack sitting on paper height `base`."""
    return base + (sum(h for _, h, _ in STACK) + PROUD) / 10


# --- drawing primitives (paper mm) -----------------------------------------

def _lw(c, w):
    c.setLineWidth(w * mm / 2.83)


def mmline(c, x1, y1, x2, y2, w=0.35, color=INK, dash=None):
    c.setStrokeColor(color)
    _lw(c, w)
    if dash:
        c.setDash(dash)
    c.line(x1 * mm, y1 * mm, x2 * mm, y2 * mm)
    c.setDash()


def mmrect(c, x, y, w, h, lw=0.35, color=INK, fill=None):
    c.setStrokeColor(color)
    _lw(c, lw)
    if fill is not None:
        c.setFillColor(fill)
    c.rect(x * mm, y * mm, w * mm, h * mm, stroke=1, fill=1 if fill is not None else 0)


def _path(c, pts, close=True):
    p = c.beginPath()
    p.moveTo(pts[0][0] * mm, pts[0][1] * mm)
    for x, y in pts[1:]:
        p.lineTo(x * mm, y * mm)
    if close:
        p.close()
    return p


def poly(c, pts, lw=0.35, color=INK, fill=None, close=True, dash=None):
    """A polyline or polygon; lw=0 fills without an outline."""
    c.setStrokeColor(color)
    _lw(c, lw or 0.1)
    if fill is not None:
        c.setFillColor(fill)
    if dash:
        c.setDash(dash)
    c.drawPath(_path(c, pts, close), stroke=1 if lw else 0, fill=1 if fill is not None else 0)
    c.setDash()


def hatch(c, pts, spacing=1.0, color=SOFT, lw=0.12, reverse=False):
    """45-degree section hatching clipped to a polygon."""
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    span = y1 - y0
    c.saveState()
    c.clipPath(_path(c, pts), stroke=0, fill=0)
    c.setStrokeColor(color)
    _lw(c, lw)
    k = -span
    while k < (x1 - x0) + span:
        if reverse:
            c.line((x0 + k) * mm, y0 * mm, (x0 + k - span) * mm, y1 * mm)
        else:
            c.line((x0 + k) * mm, y0 * mm, (x0 + k + span) * mm, y1 * mm)
        k += spacing
    c.restoreState()


def circle(c, x, y, r, lw=0.35, color=INK, fill=None, dash=None):
    c.setStrokeColor(color)
    _lw(c, lw)
    if fill is not None:
        c.setFillColor(fill)
    if dash:
        c.setDash(dash)
    c.circle(x * mm, y * mm, r * mm, stroke=1, fill=1 if fill is not None else 0)
    c.setDash()


def text(c, x, y, s, size=2.6, color=INK, font="Helvetica", anchor="left"):
    c.setFillColor(color)
    c.setFont(font, size * 2.83)
    if anchor == "middle":
        c.drawCentredString(x * mm, y * mm, s)
    elif anchor == "right":
        c.drawRightString(x * mm, y * mm, s)
    else:
        c.drawString(x * mm, y * mm, s)


def vtext(c, x, y, s, size=1.9, color=SOFT):
    """Text running up the page, centred on (x, y)."""
    c.saveState()
    c.translate(x * mm, y * mm)
    c.rotate(90)
    c.setFillColor(color)
    c.setFont("Helvetica", size * 2.83)
    c.drawCentredString(0, 0, s)
    c.restoreState()


def arrowhead(c, x, y, ux, uy, color=SOFT, length=1.3, half=0.38):
    bx, by = x - ux * length, y - uy * length
    poly(c, [(x, y), (bx - uy * half, by + ux * half), (bx + uy * half, by - ux * half)], lw=0, fill=color)


def hdim(c, x0, x1, y, label, size=1.9, ext=None, box=False):
    """Horizontal dimension; ext = paper heights the extension lines start from."""
    for x, y_from in zip((x0, x1), ext or (None, None)):
        if y_from is not None:
            gap = 0.8 if y_from < y else -0.8
            mmline(c, x, y_from + gap, x, y + (1.2 if y_from < y else -1.2), 0.13, SOFT)
    mmline(c, x0, y, x1, y, 0.13, SOFT)
    if x1 - x0 > 3:
        arrowhead(c, x0, y, -1, 0)
        arrowhead(c, x1, y, 1, 0)
    else:  # too short for arrows inside
        arrowhead(c, x0, y, 1, 0)
        arrowhead(c, x1, y, -1, 0)
    if box:  # keep the figure readable over hatching
        wbox = c.stringWidth(label, "Helvetica", size * 2.83) / mm + 1.2
        mmrect(c, (x0 + x1) / 2 - wbox / 2, y + 0.2, wbox, size + 0.4, 0.1, WHITE, WHITE)
    text(c, (x0 + x1) / 2, y + 0.7, label, size, SOFT, anchor="middle")


def vdim(c, x, y0, y1, label, size=1.9, ext=None, side="left"):
    for y, x_from in zip((y0, y1), ext or (None, None)):
        if x_from is not None:
            gap = 0.8 if x_from > x else -0.8
            mmline(c, x_from - gap, y, x + (-1.2 if x_from > x else 1.2), y, 0.13, SOFT)
    mmline(c, x, y0, x, y1, 0.13, SOFT)
    if y1 - y0 > 3:
        arrowhead(c, x, y0, 0, -1)
        arrowhead(c, x, y1, 0, 1)
    else:
        arrowhead(c, x, y0, 0, 1)
        arrowhead(c, x, y1, 0, -1)
    mid = (y0 + y1) / 2 - 0.65
    if side == "left":
        text(c, x - 0.9, mid, label, size, SOFT, anchor="right")
    else:
        text(c, x + 0.9, mid, label, size, SOFT)


def leader(c, tx, ty, lx, ly, lines, size=1.9, anchor="left"):
    """Dot on the target, a line to the label, the label in one or more lines."""
    circle(c, tx, ty, 0.3, 0.1, SOFT, fill=SOFT)
    end = lx + (-2 if anchor == "right" else 2)
    mmline(c, tx, ty, lx, ly, 0.13, SOFT)
    mmline(c, lx, ly, end, ly, 0.13, SOFT)
    for i, s in enumerate([lines] if isinstance(lines, str) else lines):
        tx2 = end + (-0.6 if anchor == "right" else 0.6)
        text(c, tx2, ly - 0.65 - i * (size + 0.6), s, size, SOFT, anchor=anchor)


def break_line(c, x0, x1, y, lw=0.25):
    """A straight break line with one zigzag in the middle."""
    m = (x0 + x1) / 2
    poly(c, [(x0, y), (m - 1.8, y), (m - 0.6, y + 1.6), (m + 0.6, y - 1.6), (m + 1.8, y), (x1, y)],
         lw, close=False)


def vbreak(c, x, y0, y1, lw=0.25):
    m = (y0 + y1) / 2
    poly(c, [(x, y0), (x, m - 1.8), (x + 1.6, m - 0.6), (x - 1.6, m + 0.6), (x, m + 1.8), (x, y1)],
         lw, close=False)


# --- geometry ----------------------------------------------------------------

def plate_half(X):
    """Half-width of the top plate at station X: body, rounded ends, bosses."""
    if X < PLATE_AFT + 40:
        body = BODY - 40 + math.sqrt(max(0.0, 40 ** 2 - (X - PLATE_AFT - 40) ** 2))
    elif X <= 700:
        body = BODY
    else:
        body = BODY * math.sqrt(max(0.0, 1 - ((X - 700) / (PLATE_FWD - 700)) ** 2))
    boss = max((ROW + math.sqrt(BOSS_R ** 2 - (X - s) ** 2) for s in PAIRS if abs(X - s) < BOSS_R),
               default=0.0)
    return max(body, boss)


def foil_half(X):
    """Half-thickness of the fin's root section (a NACA 4-digit form)."""
    chord = LE - TE
    xi = min(1.0, max(0.0, (LE - X) / chord))
    t = ROOT_T / chord
    return 5 * t * chord * (0.2969 * math.sqrt(xi) - 0.1260 * xi - 0.3516 * xi ** 2
                            + 0.2843 * xi ** 3 - 0.1036 * xi ** 4)


def head_half(depth, foil):
    """Half-width of the keel head, flaring from the plate into the fin."""
    if depth >= HEAD_DEPTH:
        return foil
    return foil + (195 - foil) * (1 - depth / HEAD_DEPTH) ** 2


def samples(a, b, step):
    n = max(1, int(abs(b - a) / step))
    return [a + (b - a) * i / n for i in range(n + 1)]


# --- the sheet -----------------------------------------------------------------

def frame_and_grid(c):
    # Border, and the reference grid round it (columns 1-8, rows A-F).
    mmrect(c, 10, 10, 400, 277, lw=0.7)
    mmrect(c, 15, 15, 390, 267, lw=0.25)
    cols, rows = 8, 6
    for i in range(cols + 1):
        x = 15 + i * 390 / cols
        mmline(c, x, 10, x, 15, 0.25)
        mmline(c, x, 282, x, 287, 0.25)
    for i in range(cols):
        x = 15 + (i + 0.5) * 390 / cols
        text(c, x, 11.6, str(i + 1), 2.2, SOFT, anchor="middle")
        text(c, x, 283.6, str(i + 1), 2.2, SOFT, anchor="middle")
    for j in range(rows + 1):
        y = 15 + j * 267 / rows
        mmline(c, 10, y, 15, y, 0.25)
        mmline(c, 405, y, 410, y, 0.25)
    for j in range(rows):
        y = 15 + (j + 0.5) * 267 / rows - 1
        letter = "ABCDEF"[rows - 1 - j]
        text(c, 12.5, y, letter, 2.2, SOFT, anchor="middle")
        text(c, 407.5, y, letter, 2.2, SOFT, anchor="middle")


def bolt_stack(c, x, base, top_end, hidden=False, half=2.1):
    """A bolt seen side-on: shank from its tapped end, and the stack on `base`."""
    dash = [1.2, 0.8] if hidden else None
    col = SOFT if hidden else INK
    fill = None if hidden else WHITE
    # Shank (major diameter heavy, thread roots thin where threaded).
    for s in (-1, 1):
        mmline(c, x + s * half, top_end, x + s * half, az(WL_BOLT_END), 0.35, col, dash)
    mmline(c, x - half, az(WL_BOLT_END), x + half, az(WL_BOLT_END), 0.35, col, dash)
    if not hidden:
        for y0, y1 in ((az(WL_BOLT_END), az(WL_PLATE_TOP)), (top_end - PROUD / 10, top_end)):
            for s in (-1, 1):
                mmline(c, x + s * half * 0.83, y0, x + s * half * 0.83, y1, 0.12, SOFT)
        # Tapped hole bottom with its drill point, below the bolt's end.
        y = az(WL_TAP)
        for s in (-1, 1):
            mmline(c, x + s * half, az(WL_BOLT_END), x + s * half, y, 0.25, INK)
        poly(c, [(x - half, y), (x, y - half * 0.6), (x + half, y)], 0.25, close=False)
    # Backing plate, washer set, nut.
    y = base
    for name, h, w in STACK:
        h, w = h / 10, w / 10
        if hidden:
            poly(c, [(x - w, y), (x + w, y), (x + w, y + h), (x - w, y + h)], 0.25, SOFT, dash=dash)
        else:
            mmrect(c, x - w, y, 2 * w, h, 0.35, INK, fill)
            if name == "washer":
                mmline(c, x - w, y + h / 2, x + w, y + h / 2, 0.12, SOFT)
            if name == "nut":  # the three flats seen across the corners
                for s in (-1, 1):
                    mmline(c, x + s * w / 2, y, x + s * w / 2, y + h, 0.12, SOFT)
        y += h


def section_aa(c):
    """Section A-A along the port bolt row, looking to port, at 1:10."""
    text(c, 22, 277, "SECTION A-A  130 PORT OF CL, LOOKING TO PORT", 3.0, font="Helvetica-Bold")
    text(c, 22, 272.6, "SCALE 1:10   BOW TO THE RIGHT", 2.2, SOFT)

    left, right = ax(-1100), ax(980)
    top, skin, z_plate_bot = az(WL_PLATE_TOP), az(WL_SKIN), az(WL_PLATE_BOT)

    # Frame lines, faint, and their names.
    for f, X in FRAMES.items():
        mmline(c, ax(X), az(BREAK) + 2, ax(X), az(-470), 0.13, FAINT, dash=[3, 1, 0.6, 1])
        text(c, ax(X), 267.4, f"FR {f}", 2.2, SOFT, anchor="middle")

    # Shell: the keel landing, solid laminate, hatched, broken off both ends.
    shell = [(left, top), (right, top), (right, skin), (left, skin)]
    hatch(c, shell, 0.8)
    mmline(c, left, top, right, top, 0.6)
    mmline(c, left, skin, right, skin, 0.35)
    vbreak(c, left, top - 1.5, skin + 1.5)
    vbreak(c, right, top - 1.5, skin + 1.5)

    # Keel bearer, a GRP top-hat on foam, running past the plate both ways.
    bearer = [(ax(-1000), skin), (ax(-1000), az(-920)), (ax(-850), az(WL_BEARER)),
              (ax(900), az(WL_BEARER)), (ax(970), az(-920)), (ax(970), skin)]
    poly(c, bearer, 0.35, INK, LAM)
    inner = [(ax(-985), skin), (ax(-985), az(-925)), (ax(-842), az(WL_BEARER - 25)),
             (ax(892), az(WL_BEARER - 25)), (ax(955), az(-925)), (ax(955), skin)]
    poly(c, inner, 0.12, SOFT, CORE, close=False)

    # Floors, cut across: top-hats 120 wide, laminate hatched, core inside.
    for X in FRAMES.values():
        x0, x1 = ax(X - 60), ax(X + 60)
        outline = [(x0, skin), (x0, az(WL_FLOOR)), (x1, az(WL_FLOOR)), (x1, skin)]
        hatch(c, outline, 0.6, SOFT, 0.1, reverse=True)
        poly(c, outline, 0.35, INK)
        mmrect(c, ax(X - 48), skin + 0.4, 9.6, az(WL_FLOOR - 15) - skin - 0.4, 0.12, SOFT, CORE)
        if X in ON_FLOOR:  # solid pad where the bolt passes
            mmrect(c, ax(X - 48), az(WL_FLOOR - 15) - 6, 9.6, 6, 0.12, SOFT, LAM)

    # Top plate and keel head, cast as one: the part the cut passes through
    # is hatched; the plate beyond the cut (its ends) is in plain outline.
    def cut_end(sign):
        lo, hi = (0, PLATE_FWD) if sign > 0 else (PLATE_AFT, 0)
        for _ in range(40):  # bisect for plate_half(X) == ROW
            mid = (lo + hi) / 2
            if (plate_half(mid) >= ROW) == (sign > 0):
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2
    aft_cut, fwd_cut = cut_end(-1), cut_end(1)
    head_cut = HEAD_DEPTH * (1 - math.sqrt((ROW - 73) / (195 - 73)))  # depth where the flare is 130 wide
    z_head = az(WL_PLATE_BOT - head_cut)
    casting = [(ax(aft_cut), top), (ax(fwd_cut), top), (ax(fwd_cut), z_plate_bot),
               (ax(LE - 60), z_plate_bot), (ax(LE - 120), z_head), (ax(TE + 70), z_head),
               (ax(TE + 5), z_plate_bot), (ax(aft_cut), z_plate_bot)]
    hatch(c, casting, 0.55, INK, 0.12)
    poly(c, casting, 0.6)
    mmline(c, ax(PLATE_AFT), top, ax(aft_cut), top, 0.6)
    mmline(c, ax(PLATE_AFT), z_plate_bot, ax(aft_cut), z_plate_bot, 0.6)
    mmline(c, ax(PLATE_AFT), top, ax(PLATE_AFT), z_plate_bot, 0.6)
    mmline(c, ax(fwd_cut), top, ax(PLATE_FWD), top, 0.6)
    mmline(c, ax(fwd_cut), z_plate_bot, ax(PLATE_FWD), z_plate_bot, 0.6)
    mmline(c, ax(PLATE_FWD), top, ax(PLATE_FWD), z_plate_bot, 0.6)

    # The fin beyond the cut, to a break line.
    fin_bot = az(BREAK)
    mmline(c, ax(TE), z_plate_bot, ax(TE + 10), fin_bot, 0.6)
    mmline(c, ax(LE), z_plate_bot, ax(LE - 30), fin_bot, 0.6)
    break_line(c, ax(TE + 10) - 3, ax(LE - 30) + 3, fin_bot)

    # Bolts. Port row cut: 2, 4, 6, 8. Bolt 1 on the centreline is in front
    # of the cut, so it is shown dashed.
    z_short, z_long = stack_top(az(WL_BEARER)), stack_top(az(WL_FLOOR))
    bolt_stack(c, ax(-700), az(WL_FLOOR), z_long, hidden=True)
    text(c, ax(-700), z_long + 1.5, "1", 2.0, SOFT, anchor="middle")
    for X, label in PAIRS.items():
        base = az(WL_FLOOR) if X in ON_FLOOR else az(WL_BEARER)
        end = z_long if X in ON_FLOOR else z_short
        bolt_stack(c, ax(X), base, end)
        text(c, ax(X), end + 1.5, label, 2.0, INK, anchor="middle")

    # Detail C callout on the 6/7 stack.
    cx, cy = ax(350), az(WL_BEARER) + 4.2
    circle(c, cx, cy, 6.2, 0.25, SOFT, dash=[1.5, 1])
    text(c, cx + 5.6, cy + 4.6, "C", 2.6, font="Helvetica-Bold")

    # Stations along the bottom, from the plan; the plate's thickness.
    vdim(c, ax(PLATE_AFT) - 4, z_plate_bot, top, "80", ext=(ax(PLATE_AFT), ax(PLATE_AFT)))
    vdim(c, ax(-520), skin, az(WL_FLOOR), "355", ext=(None, ax(-640)))

    # Labels.
    leader(c, ax(-1050), (top + skin) / 2, 47, 216, ["SHELL, SOLID GRP 30", "IN WAY OF KEEL"], anchor="right")
    leader(c, ax(-930), az(-860), 47, 236, ["KEEL BEARER 100 x 250", "GRP TOP-HAT ON FOAM"], anchor="right")
    leader(c, ax(-745), az(-640), 47, 254, ["FLOOR, TOP-HAT 120", "GRP / FOAM CORE"], anchor="right")
    leader(c, ax(-560), (top + z_plate_bot) / 2, 47, 196, ["TOP PLATE 80, CAST", "WITH KEEL HEAD"], anchor="right")
    leader(c, ax(-300), z_head + 0.6, 47, 186, ["KEEL HEAD, CUT", "SEE SECTION B-B"], anchor="right")
    leader(c, ax(TE + 8), az(-1300), 47, 174, ["FIN, CAST IRON", "(BEYOND)"], anchor="right")
    leader(c, ax(860), top + 0.1, 247, 192, ["BEDDING 5 MIN.", "EPOXY CHOCK"])

    # Levels from the design waterline, carried across to section B-B.
    for wl, label, dy in ((WL_FLOOR, "TOP OF FLOORS", 0.6), (WL_BEARER, "TOP OF BEARERS", 0.6),
                          (WL_PLATE_TOP, "TOP OF PLATE", 0.6), (WL_PLATE_BOT, "UNDERSIDE OF PLATE", -2.4)):
        z = az(wl)
        mmline(c, right + 2, z, 300, z, 0.12, FAINT, dash=[2, 1])
        arrowhead(c, right + 4, z, 0, -1, SOFT, 1.1, 0.5)
        text(c, right + 6, z + dy, f"{wl} WL  {label}", 1.8, SOFT)

    # Boxes on the page, as fractions from the top-left (what the app's
    # DrawingViewer expects in part_references.bbox): the bolts, and the keel
    # (top plate, head and fin root) they hold.
    page = lambda x0, y_hi, x1, y_lo: [x0 / 420, 1 - y_hi / 297, x1 / 420, 1 - y_lo / 297]  # noqa: E731
    bolts = page(ax(-700) - 8, z_long + 5, ax(700) + 8, az(WL_TAP) - 3)
    keel = page(ax(PLATE_AFT) - 2, top + 2, ax(PLATE_FWD) + 2, fin_bot - 3)
    return bolts, keel


def plan(c):
    """Plan on the keel top plate, looking down, bow to the right, port up."""
    y0 = PLAN_Y
    text(c, 22, 146, "PLAN ON TOP PLATE", 3.0, font="Helvetica-Bold")
    text(c, 22, 141.6, "SCALE 1:10   PORT UP", 2.2, SOFT)
    py = lambda Y: y0 + Y / 10  # noqa: E731

    # Outline: body, rounded ends and the bosses round the bolt pairs.
    xs = sorted(set(samples(PLATE_AFT, PLATE_FWD, 2.5) + [s + d for s in PAIRS for d in (-BOSS_R, BOSS_R)]))
    xs = [X for X in xs if PLATE_AFT <= X <= PLATE_FWD]
    upper = [(ax(X), py(plate_half(X))) for X in xs]
    lower = [(ax(X), py(-plate_half(X))) for X in reversed(xs)]
    outline = upper + lower
    poly(c, outline, 0.6, INK, Color(0.97, 0.97, 0.96))

    # The fin's root section below, dashed.
    fx = samples(TE, LE, 10)
    foil = [(ax(X), py(foil_half(X))) for X in fx] + [(ax(X), py(-foil_half(X))) for X in reversed(fx)]
    poly(c, foil, 0.25, SOFT, dash=[1.6, 1])

    # Centreline and frames.
    mmline(c, ax(PLATE_AFT) - 8, y0, ax(PLATE_FWD) + 11, y0, 0.13, SOFT, dash=[6, 1.2, 1, 1.2])
    text(c, ax(PLATE_FWD) + 12, y0 - 0.7, "CL", 2.0, SOFT)
    for f, X in FRAMES.items():
        mmline(c, ax(X), py(-235), ax(X), py(235), 0.13, FAINT, dash=[3, 1, 0.6, 1])
        text(c, ax(X), py(-260), f"FR {f}", 1.9, SOFT, anchor="middle")

    # Bolt holes with centre marks; numbers beside them.
    def hole(X, Y, n):
        x, y = ax(X), py(Y)
        circle(c, x, y, 2.1, 0.35, INK, WHITE)
        circle(c, x, y, 2.4, 0.12, SOFT)  # thread major diameter
        mmline(c, x - 3.2, y, x + 3.2, y, 0.1, SOFT)
        mmline(c, x, y - 3.2, x, y + 3.2, 0.1, SOFT)
        text(c, x + 2.4, y + (1.1 if Y >= 0 else -2.6), str(n), 1.7, SOFT)
    hole(-700, 0, 1)
    for i, X in enumerate(PAIRS):
        hole(X, ROW, 2 + 2 * i)
        hole(X, -ROW, 3 + 2 * i)

    # Section markers: A-A on the port row looking to port, B-B at FR 17
    # looking aft.
    ya = py(ROW)
    for x, s in ((ax(PLATE_AFT) - 25, -1), (ax(PLATE_FWD) + 13, 1)):
        mmline(c, x, ya, x + 6, ya, 0.6)
        xe = x if s < 0 else x + 6
        mmline(c, xe, ya, xe, ya + 3.2, 0.6)
        arrowhead(c, xe, ya + 4.4, 0, 1, INK, 1.4, 0.55)
        text(c, xe + (-1.2 if s < 0 else 1.2), ya + 2.2, "A", 2.6, font="Helvetica-Bold",
             anchor="right" if s < 0 else "left")
    xb = ax(0)
    for y, s in ((py(205), 1), (py(-205), -1)):
        mmline(c, xb, y, xb, y + s * 5, 0.6)
        ye = y + s * 5
        mmline(c, xb, ye, xb - 3.2, ye, 0.6)
        arrowhead(c, xb - 4.4, ye, -1, 0, INK, 1.4, 0.55)
        text(c, xb - 5.0, ye - 0.9, "B", 2.6, font="Helvetica-Bold", anchor="right")

    # Bolt stations and overall length, above (shared with section A-A).
    pts = [PLATE_AFT] + STATIONS + [PLATE_FWD]
    yd = 152
    for a, b in zip(pts, pts[1:]):
        hdim(c, ax(a), ax(b), yd, str(b - a), ext=(py(plate_half(a)) if a in (PLATE_AFT,) else py(ROW + 22),
                                                   py(plate_half(b)) if b == PLATE_FWD else py(ROW + 22)))
    hdim(c, ax(PLATE_AFT), ax(PLATE_FWD), yd + 6, f"{PLATE_FWD - PLATE_AFT}  TOP PLATE",
         ext=(yd + 1, yd + 1))

    # Across the plate: the bolt rows, the body and the bosses.
    vdim(c, ax(PLATE_AFT) - 4, py(-ROW), py(ROW), "260", ext=(ax(-350) - 2.6, ax(-350) - 2.6))
    vdim(c, ax(PLATE_AFT) - 10, py(-BODY), py(BODY), "300", ext=(ax(PLATE_AFT) + 3, ax(PLATE_AFT) + 3))
    vdim(c, ax(PLATE_FWD) + 4, py(-(ROW + BOSS_R)), py(ROW + BOSS_R), "390", side="right",
         ext=(ax(700), ax(700)))

    # Labels.
    leader(c, ax(700) + 2.1 * 0.7, py(ROW) + 2.1 * 0.7, 266, 141, ["M42 x 3, 9 OFF", "TAPPED 100 DEEP"])
    leader(c, ax(700), py(ROW + BOSS_R), 266, 133, ["BOSS R65 TYP.", "EDGE DIST. 44 MIN."])
    leader(c, ax(600), py(foil_half(600)), 266, 114,
           ["FIN ROOT BELOW (DASHED)", f"CHORD {LE - TE}, t {ROOT_T}"])
    leader(c, ax(800), py(-60), 266, 104, ["TOP PLATE 1750 x 390 x 80", "CAST IRON, FAIRED EDGES"])
    text(c, ax(PLATE_AFT), 97.4, "AFT", 1.9, SOFT)
    text(c, ax(PLATE_FWD), 97.4, "FWD", 1.9, SOFT, anchor="right")


def section_bb(c):
    """Section B-B at frame 17, looking aft (port on the right), at 1:10."""
    text(c, 296, 277, "SECTION B-B  AT FR 17, LOOKING AFT", 3.0, font="Helvetica-Bold")
    text(c, 296, 272.6, "SCALE 1:10", 2.2, SOFT)
    bx = lambda Y: BB_X + Y / 10  # noqa: E731
    half = 480

    def hull_out(Y):
        return WL_PLATE_TOP + max(0, abs(Y) - 230) * 0.25  # 14 degrees deadrise

    ys = samples(-half, half, 20) + [-230, 230]
    ys.sort()
    outside = [(bx(Y), az(hull_out(Y))) for Y in ys]
    inside = [(bx(Y), az(hull_out(Y) + 30)) for Y in reversed(ys)]
    hatch(c, outside + inside, 0.8)
    poly(c, outside, 0.6, close=False)
    poly(c, inside, 0.35, close=False)
    for Y in (-half, half):
        vbreak(c, bx(Y), az(hull_out(Y)) - 1.5, az(hull_out(Y) + 30) + 1.5)

    # Floor FR 17, in the plane of the cut: laminate edge and core.
    floor = [(bx(Y), az(hull_out(Y) + 30)) for Y in ys] + [(bx(half), az(WL_FLOOR)), (bx(-half), az(WL_FLOOR))]
    poly(c, floor, 0.35, INK, CORE)
    mmline(c, bx(-half), az(WL_FLOOR - 15), bx(half), az(WL_FLOOR - 15), 0.12, SOFT)
    for Y in (-330, 330):  # limber holes
        x, y = bx(Y), az(hull_out(Y) + 30)
        c.setFillColor(WHITE)
        c.setStrokeColor(INK)
        _lw(c, 0.25)
        p = c.beginPath()
        p.arc((x - 2.5) * mm, (y - 2.5) * mm, (x + 2.5) * mm, (y + 2.5) * mm, 0, 180)
        c.drawPath(p, stroke=1, fill=1)
    for Y in (-half, half):
        vbreak(c, bx(Y), az(hull_out(Y) + 30) + 1, az(WL_FLOOR) - 1)
    # Solid pads in way of the bolts, and the bearers beyond (hidden).
    for s in (-1, 1):
        mmrect(c, bx(s * ROW) - 7, az(WL_SKIN), 14, az(WL_FLOOR - 15) - az(WL_SKIN), 0.12, SOFT, LAM)
        poly(c, [(bx(s * ROW - 50), az(WL_SKIN)), (bx(s * ROW - 50), az(WL_BEARER)),
                 (bx(s * ROW + 50), az(WL_BEARER)), (bx(s * ROW + 50), az(WL_SKIN))],
             0.25, SOFT, close=False, dash=[1.2, 0.8])
    text(c, bx(310), az(-690), "FLOOR FR 17", 1.8, SOFT, anchor="middle")

    # Casting: plate, head flaring into the fin, to the break line.
    foil = foil_half(0)
    right_side = [(bx(195), az(WL_PLATE_TOP))] + [
        (bx(head_half(d, foil)), az(WL_PLATE_BOT - d)) for d in samples(0, HEAD_DEPTH, 10)]
    right_side += [(bx(foil - 4), az(BREAK))]
    # Mirror the port side for starboard.
    casting = right_side[:1] + [(bx(195), az(WL_PLATE_BOT))] + right_side[1:] + \
        [(2 * BB_X - x, y) for x, y in reversed(right_side[1:])] + [(bx(-195), az(WL_PLATE_BOT)), (bx(-195), az(WL_PLATE_TOP))]
    hatch(c, casting, 0.55, INK, 0.12)
    poly(c, casting, 0.6)
    c.setFillColor(WHITE)
    break_line(c, bx(-foil) - 4, bx(foil) + 4, az(BREAK))
    mmline(c, BB_X, az(BREAK) - 3, BB_X, az(-490), 0.13, SOFT, dash=[6, 1.2, 1, 1.2])
    text(c, BB_X, az(BREAK) - 5.5, "CL", 2.0, SOFT, anchor="middle")

    # Bolts 4 (port) and 5, through the floor cap.
    z_long = stack_top(az(WL_FLOOR))
    for Y, n in ((ROW, "4"), (-ROW, "5")):
        x = bx(Y)
        mmrect(c, x - 2.1, az(WL_TAP), 4.2, az(WL_PLATE_TOP) - az(WL_TAP), 0.1, WHITE, WHITE)
        bolt_stack(c, x, az(WL_FLOOR), z_long)
        text(c, x, z_long + 1.5, n, 2.0, INK, anchor="middle")
    text(c, bx(half), 266, "PORT", 1.9, SOFT, anchor="right")
    text(c, bx(-half), 266, "STBD", 1.9, SOFT)

    # Dimensions across.
    hdim(c, bx(-ROW), bx(ROW), z_long + 5, "260", ext=(z_long + 3.5, z_long + 3.5))
    hdim(c, bx(-195), bx(195), az(-1270), "390", ext=(az(WL_PLATE_BOT), az(WL_PLATE_BOT)), box=True)
    hdim(c, bx(-foil), bx(foil), az(-1400), f"{round(2 * foil)}", ext=(az(-1330), az(-1330)), box=True)
    leader(c, bx(-400), az(hull_out(-400)) - 0.1, 300, az(-1150), "DEADRISE 14\u00b0", anchor="left")
    leader(c, bx(-(ROW + 50)) + 0.2, az(-800), 300, az(-560), "BEARERS BEYOND", anchor="left")
    leader(c, bx(-110), az(-1150), 300, az(-1230), ["HEAD FLARE R250", "TAPPED HOLES 100 DEEP"])


def detail_c(c):
    """Detail C: the head of a bearer bolt (bolts 2, 3, 6, 7) at 1:4."""
    x, base = 326, 104
    text(c, 304, 156, "DETAIL C", 3.0, font="Helvetica-Bold")
    text(c, 304, 151.6, "SCALE 1:4", 2.2, SOFT)
    s = 1 / 4

    # Bearer: foam core below, solid laminate cap above it.
    core_top, cap_top = base + 15 * s * 2, base + 15 * s * 2 + 25 * s
    mmrect(c, x - 22, base, 44, core_top - base, 0.12, SOFT, CORE)
    cap = [(x - 22, core_top), (x + 22, core_top), (x + 22, cap_top), (x - 22, cap_top)]
    hatch(c, cap, 0.7)
    poly(c, cap, 0.35)
    break_line(c, x - 24, x + 24, base)
    vbreak(c, x - 22, base + 0.5, cap_top - 0.5)
    vbreak(c, x + 22, base + 0.5, cap_top - 0.5)
    # Clearance hole, 45, through the cap.
    mmrect(c, x - 45 / 2 * s, base, 45 * s, cap_top - base, 0.1, WHITE, WHITE)
    for sgn in (-1, 1):
        mmline(c, x + sgn * 45 / 2 * s, base + 1, x + sgn * 45 / 2 * s, cap_top, 0.2, INK)

    # Epoxy bedding, plate, washer set, nut, thread.
    bed = 3 * s
    mmrect(c, x - 60 * s, cap_top, 120 * s, bed, 0.12, SOFT, LAM)
    y = cap_top + bed
    tops = {}
    for name, h, w in STACK:
        h, w = h * s, w * s
        if name == "washer":  # a concave and a convex half
            mmrect(c, x - w, y, 2 * w, h, 0.35, INK, WHITE)
            c.setStrokeColor(SOFT)
            _lw(c, 0.15)
            p = c.beginPath()
            p.moveTo((x - w) * mm, (y + h * 0.35) * mm)
            p.curveTo((x - w / 2) * mm, (y + h * 0.75) * mm, (x + w / 2) * mm, (y + h * 0.75) * mm,
                      (x + w) * mm, (y + h * 0.35) * mm)
            c.drawPath(p, stroke=1, fill=0)
        else:
            mmrect(c, x - w, y, 2 * w, h, 0.35, INK, WHITE)
            if name == "nut":
                for sgn in (-1, 1):
                    mmline(c, x + sgn * w / 2, y, x + sgn * w / 2, y + h, 0.15, SOFT)
                    poly(c, [(x + sgn * w, y + 0.9), (x + sgn * (w - 0.9), y)], 0.15, SOFT, close=False)
                    poly(c, [(x + sgn * w, y + h - 0.9), (x + sgn * (w - 0.9), y + h)], 0.15, SOFT, close=False)
        tops[name] = (y, y + h, w)
        y += h
    # The bolt: shank from the break, thread roots thin, end chamfered.
    end = y + PROUD * s
    r = 21 * s
    for sgn in (-1, 1):
        mmline(c, x + sgn * r, base + 1, x + sgn * r, end - 0.8, 0.35)
        mmline(c, x + sgn * r * 0.83, tops["nut"][1], x + sgn * r * 0.83, end, 0.12, SOFT)
    poly(c, [(x - r, end - 0.8), (x - r + 0.8, end), (x + r - 0.8, end), (x + r, end - 0.8)], 0.35, close=False)
    mmline(c, x, base - 1, x, end + 2, 0.1, SOFT, dash=[4, 1, 0.6, 1])

    # Dimensions.
    py0, py1, pw = tops["plate"]
    hdim(c, x - pw, x + pw, base - 4, "120", ext=(py0, py0))
    vdim(c, x - 25, py0, py1, "20", ext=(x - pw, x - pw))
    ny0, ny1, nw = tops["nut"]
    vdim(c, x - 25, ny0, ny1, "34", ext=(x - nw, x - nw))
    vdim(c, x + 13, ny1, end, "26", side="right", ext=(x + r, x + r))

    # Labels.
    leader(c, x + nw, (ny0 + ny1) / 2, 358, 148, ["NUT M42 x 3, A4"])
    leader(c, x + tops["washer"][2], (tops["washer"][0] + tops["washer"][1]) / 2, 358, 141.5,
           ["SPHERICAL WASHER SET"])
    leader(c, x + pw, (py0 + py1) / 2, 358, 135, ["BACKING PLATE", "120 x 120 x 20, 316L"])
    leader(c, x + pw - 1, cap_top + bed / 2, 358, 126.5, ["EPOXY BEDDING"])
    leader(c, x + 19, (core_top + cap_top) / 2, 358, 120, ["BEARER CAP, SOLID GRP 25"])
    leader(c, x + 45 / 2 * s, base + 2, 358, 113.5, ["CLEARANCE HOLE \u00d845"])
    leader(c, x + r * 0.83, end - 1, 358, 154, ["2 THREADS MIN. PROUD"])


def table(c, x, y, title, rows, widths, row_h=5.0, size=2.0):
    text(c, x, y + 1.6, title, 2.4, font="Helvetica-Bold")
    for r, row in enumerate(rows):
        cx = x
        for col, cell in enumerate(row):
            mmrect(c, cx, y - row_h * (r + 1), widths[col], row_h, 0.25)
            text(c, cx + 1.3, y - row_h * (r + 1) + row_h / 2 - 0.7, cell, size, INK if r else SOFT,
                 font="Helvetica-Bold" if r == 0 else "Helvetica")
            cx += widths[col]


def tables(c):
    table(c, 22, 88, "TABLE 2  KEEL BOLTS  (DEMO VALUES, NOT FOR USE)", [
        ("ITEM", "SPECIFICATION", "QTY", "NOTE"),
        (f"Keel bolt, L {LONG}", "M42 x 3, 316L, rolled thread", "5", "Bolts 1, 4, 5, 8, 9"),
        (f"Keel bolt, L {SHORT}", "M42 x 3, 316L, rolled thread", "4", "Bolts 2, 3, 6, 7"),
        ("Nut", "M42 x 3, A4, h 34", "9", "New at every renewal"),
        ("Spherical washer set", "For M42, 316", "9", "Seats on backing plate"),
        ("Backing plate", "120 x 120 x 20, 316L", "9", "Enlarged at rev C"),
        ("Bedding", "Epoxy chock, 5 min.", "1", "Under the top plate"),
    ], (34, 46, 10, 40), row_h=4.6)

    table(c, 22, 50, "BOLT SCHEDULE  (STATIONS FROM FR 17, + FWD)", [
        ("BOLT", "STATION", "OFFSET", "THROUGH", "LENGTH"),
        ("1", "FR 16  (-700)", "CL", "Floor FR 16", str(LONG)),
        ("2 / 3", "-350", "130 P / S", "Bearers", str(SHORT)),
        ("4 / 5", "FR 17  (0)", "130 P / S", "Floor FR 17", str(LONG)),
        ("6 / 7", "+350", "130 P / S", "Bearers", str(SHORT)),
        ("8 / 9", "FR 18  (+700)", "130 P / S", "Floor FR 18", str(LONG)),
    ], (14, 30, 22, 30, 18), row_h=4.4)

    x, y = 162, 88
    text(c, x, y + 1.6, "GENERAL NOTES", 2.4, font="Helvetica-Bold")
    notes = [
        "1. DIMENSIONS IN mm. LEVELS IN mm FROM THE DWL.",
        "2. TOP PLATE, HEAD AND FIN CAST AS ONE PIECE.",
        "3. HOLES TAPPED M42 x 3, 100 DEEP, 90 MIN.",
        "    THREAD ENGAGEMENT.",
        "4. BOLTS, NUTS AND WASHERS RENEWED AS A SET.",
        "    ANTI-SEIZE ON THREADS.",
        "5. TIGHTEN IN PAIRS FROM FR 17 OUTWARD, THEN",
        "    BOLT 1, TO THE MAKER'S SCHEDULE.",
        "6. FLOORS AND BEARERS: E-GLASS / EPOXY TOP-HATS",
        "    ON FOAM, SOLID PADS IN WAY OF BOLTS.",
        "7. FICTIONAL DEMO VESSEL. DEMO DRAWING.",
        "    NOT FOR CONSTRUCTION.",
    ]
    for i, s in enumerate(notes):
        text(c, x, y - 4 - i * 3.6, s, 1.9, INK)

    # Revisions, above the title block.
    table(c, 255, 90, "REVISIONS", [
        ("REV", "DATE", "DESCRIPTION"),
        ("D", "03.03.2025", "Bolts and plates to 316L, Table 2 added"),
        ("C", "18.01.2019", "Backing plates enlarged"),
        ("B", "14.06.2011", "As built"),
    ], (10, 22, 118))


def title_block(c):
    x, y, w = 255, 15, 150
    mmrect(c, x, y, w, 52, 0.7)
    for yy in (y + 40, y + 28, y + 16, y + 8):
        mmline(c, x, yy, x + w, yy, 0.25)
    for xx in (x + 60, x + 100, x + 125):
        mmline(c, xx, y + 8, xx, y + 28, 0.25)
    text(c, x + 3, y + 45, "S/Y TESSERA", 4.0, font="Helvetica-Bold")
    text(c, x + 3, y + 32, "KEEL ATTACHMENT: TOP PLATE, BOLTS AND FLOORS", 3.0)
    for (cx, label, value) in ((x, "DRAWING", "DWG-104"), (x + 60, "REV", "D"), (x + 100, "SCALE", "1:10"), (x + 125, "SHEET", "1 / 1")):
        text(c, cx + 3, y + 24, label, 1.9, SOFT)
        text(c, cx + 3, y + 18.5, value, 3.2, font="Helvetica-Bold")
    for (cx, label, value) in ((x, "DATE", "03.03.2025"), (x + 60, "STATUS", "APPROVED"), (x + 100, "SIZE", "A3"), (x + 125, "UNITS", "mm")):
        text(c, cx + 3, y + 12.5, label, 1.9, SOFT)
        text(c, cx + 3, y + 9.6, value, 2.2)
    text(c, x + 3, y + 3, "FICTIONAL DEMO VESSEL - DEMO DRAWING - NOT FOR CONSTRUCTION", 2.2, SOFT)


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # invariant: no timestamp or random id, so a rebuild gives the same bytes.
    c = canvas.Canvas(str(OUT), pagesize=(W, H), invariant=1)
    c.setTitle("DWG-104 rev D - Keel attachment - S/Y Tessera (fictional demo vessel)")
    c.setAuthor("YAM demo")
    c.setSubject("Demo drawing for a fictional vessel. Not for construction.")
    frame_and_grid(c)
    bolts, keel = section_aa(c)
    plan(c)
    section_bb(c)
    detail_c(c)
    tables(c)
    title_block(c)
    c.showPage()
    c.save()
    print(OUT, f"{OUT.stat().st_size} bytes")
    for name, box in (("bolts", bolts), ("keel", keel)):
        # Grid reference: columns 1-8 left to right, rows A-F top to bottom.
        col = lambda fx: 1 + min(7, int((fx * 420 - 15) / (390 / 8)))  # noqa: E731
        row = lambda fy: "ABCDEF"[min(5, int((fy * 297 - 15) / (267 / 6)))]  # noqa: E731
        grid = f"{row(box[1])}{col(box[0])}-{row(box[3])}{col(box[2])}"
        print(f"{name} bbox (x0, y0, x1, y1 from top-left):", [round(v, 4) for v in box], "grid", grid)


if __name__ == "__main__":
    main()
