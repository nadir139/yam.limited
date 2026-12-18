"""Draws public/demo-files/DWG-104-keel-attachment-revD.pdf.

The live demo's boat (S/Y Tessera, migration 049) is fictional, and so is this
drawing: an A3 sheet of the keel attachment of the NB-60 fin keel drawn in the
home page's boat, with the nine keel bolts at frames 16 to 18, the part the
demonstration clicks. Migration 052 files it
as document DWG-104 rev D on every demo sandbox and records where the bolts are
drawn on it (part_references.bbox), so the part opens on its drawing in the
app, as the hero shows.

The sheet says plainly that it is a fictional demo drawing, not for
construction, and it carries no class society's approval or stamp.

Run from the repository root (needs reportlab):
    python3 scripts/make-demo-drawing.py
It prints the bolts' and the keel's boxes as page fractions; if the layout
changes, put the new boxes in the migration.
"""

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

# Section A-A: the NB-60 fin keel (the hero's boat), drawn at 1:10. Nine bolts
# on the centreline at 200 mm pitch, numbered from aft; bolts 1, 4 and 7 go
# through the floors at FR 16, 17 and 18 (600 mm apart), the others through
# the keel bearer between them. The fin carries a keel-head flange,
# 1850 x 400 mm, so the end bolts keep their edge distance (150 mm aft,
# 100 mm forward).
SCALE = 1 / 10
PITCH = 200 * SCALE  # 20 mm on paper
X17 = 150  # frame 17, mm from the left edge
BOLT_AT = lambda n: X17 + (n - 4) * PITCH  # noqa: E731  bolt n, 1-9
FLOORS = {16: BOLT_AT(1), 17: BOLT_AT(4), 18: BOLT_AT(7)}
FIN_AFT, FIN_FWD = X17 - 750 * SCALE, X17 + 1100 * SCALE  # flange ends

SHELL_Y = 200  # hull bottom (outside), mm from the bottom edge
SHELL_T = 3
BEARER_H = 25  # keel bearer over the fin
FLOOR_H = 32
FLANGE_DEPTH = 38  # fin drawn below the shell, to a break line


def mmline(c, x1, y1, x2, y2, w=0.35, color=INK, dash=None):
    c.setStrokeColor(color)
    c.setLineWidth(w * mm / 2.83)
    if dash:
        c.setDash(dash)
    c.line(x1 * mm, y1 * mm, x2 * mm, y2 * mm)
    c.setDash()


def mmrect(c, x, y, w, h, lw=0.35, color=INK, fill=None):
    c.setStrokeColor(color)
    c.setLineWidth(lw * mm / 2.83)
    if fill is not None:
        c.setFillColor(fill)
    c.rect(x * mm, y * mm, w * mm, h * mm, stroke=1, fill=1 if fill is not None else 0)


def text(c, x, y, s, size=2.6, color=INK, font="Helvetica", anchor="left"):
    c.setFillColor(color)
    c.setFont(font, size * 2.83)
    if anchor == "middle":
        c.drawCentredString(x * mm, y * mm, s)
    elif anchor == "right":
        c.drawRightString(x * mm, y * mm, s)
    else:
        c.drawString(x * mm, y * mm, s)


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


def section(c):
    """Section A-A on the centreline: shell, floors, keel bearer, fin root, bolts."""
    text(c, 30, SHELL_Y + 66, "SECTION A-A  (ON CENTRELINE, LOOKING TO PORT)", 3.2, font="Helvetica-Bold")
    text(c, 30, SHELL_Y + 61, "SCALE 1:10", 2.4, SOFT)

    left, right = 40, 280
    # Shell and inner skin, hatched through the laminate.
    mmline(c, left, SHELL_Y, right, SHELL_Y, 0.7)
    mmline(c, left, SHELL_Y + SHELL_T, right, SHELL_Y + SHELL_T, 0.35)
    for x in range(int(left), int(right), 3):
        mmline(c, x, SHELL_Y, x + 3, SHELL_Y + SHELL_T, 0.13, SOFT)

    # Keel bearer along the fin, and the three floors through it.
    top_inner = SHELL_Y + SHELL_T
    mmrect(c, FIN_AFT, top_inner, FIN_FWD - FIN_AFT, BEARER_H, 0.35, INK, Color(0.96, 0.95, 0.93))
    text(c, FIN_FWD + 3, top_inner + BEARER_H / 2 - 1, "KEEL BEARER", 2.2, SOFT)
    for f, x in FLOORS.items():
        mmrect(c, x - 5, top_inner, 10, FLOOR_H, 0.5, INK, Color(0.90, 0.89, 0.86))
        text(c, x, top_inner + FLOOR_H + 9, f"FR {f}", 2.4, SOFT, anchor="middle")

    # Fin root below the shell, to a break line (the fin continues).
    top, bottom = SHELL_Y, SHELL_Y - FLANGE_DEPTH
    mmline(c, FIN_AFT, top, FIN_AFT, bottom, 0.7)
    mmline(c, FIN_FWD, top, FIN_FWD, bottom, 0.7)
    c.setStrokeColor(INK)
    c.setLineWidth(0.35 * mm / 2.83)
    mid = (FIN_AFT + FIN_FWD) / 2
    p = c.beginPath()
    p.moveTo((FIN_AFT - 4) * mm, bottom * mm)
    p.lineTo((mid - 4) * mm, bottom * mm)
    p.lineTo((mid - 1.5) * mm, (bottom + 3) * mm)
    p.lineTo((mid + 1.5) * mm, (bottom - 3) * mm)
    p.lineTo((mid + 4) * mm, bottom * mm)
    p.lineTo((FIN_FWD + 4) * mm, bottom * mm)
    c.drawPath(p, stroke=1, fill=0)
    text(c, FIN_AFT - 3, bottom + 3, "FIN, CAST IRON (EXISTING)", 2.2, SOFT, anchor="right")
    text(c, FIN_AFT - 3, top - 9, "KEEL-HEAD FLANGE", 2.2, SOFT, anchor="right")

    # Bolts: from a pocket in the fin, through shell and bearer or floor;
    # backing plate and nut on top.
    for n in range(1, 10):
        x = BOLT_AT(n)
        on_floor = n in (1, 4, 7)
        y_top = top_inner + (FLOOR_H if on_floor else BEARER_H) + 1.2
        y_bot = SHELL_Y - 24
        mmline(c, x, y_bot, x, y_top, 0.9)
        mmrect(c, x - 6, y_top - 1.2, 12, 1.2, 0.35, INK, Color(1, 1, 1))  # backing plate
        mmrect(c, x - 3.2, y_top, 6.4, 2.6, 0.35, INK, Color(1, 1, 1))  # nut
        mmrect(c, x - 4, y_bot - 5, 8, 5, 0.25, SOFT)  # pocket
        mmrect(c, x - 3.2, y_bot - 2.6, 6.4, 2.6, 0.35, INK, Color(1, 1, 1))  # lower nut
        text(c, x, y_bot - 9, str(n), 2.2, SOFT, anchor="middle")

    # Dimensions: bolt pitch, frame spacing, root chord.
    def dim(x0, x1, y, label):
        mmline(c, x0, y, x1, y, 0.18, SOFT)
        for x in (x0, x1):
            mmline(c, x, y - 2.5, x, y + 2.5, 0.18, SOFT)
        text(c, (x0 + x1) / 2, y + 1.2, label, 2.4, SOFT, anchor="middle")
    dim(BOLT_AT(1), BOLT_AT(9), bottom - 10, "8 x 200 = 1600")
    dim(FIN_AFT, FIN_FWD, bottom - 20, "FLANGE 1850")
    dim(FLOORS[16], FLOORS[17], top_inner + FLOOR_H + 15, "600")
    text(c, 30, bottom - 27, "9 KEEL BOLTS ON CENTRELINE, 200 PITCH. BOLTS 1, 4, 7 THROUGH FLOORS FR 16-18;", 2.4)
    text(c, 30, bottom - 31.5, "BOLTS 2, 3, 5, 6, 8, 9 THROUGH THE KEEL BEARER. SEE DETAIL B AND TABLE 2.", 2.4)

    # Boxes on the page, as fractions from the top-left (what the app's
    # DrawingViewer expects in part_references.bbox): the bolts, and the fin
    # root they hold.
    page = lambda x0, y_hi, x1, y_lo: [x0 / 420, 1 - y_hi / 297, x1 / 420, 1 - y_lo / 297]  # noqa: E731
    bolts = page(BOLT_AT(1) - 8, top_inner + FLOOR_H + 5, BOLT_AT(9) + 8, SHELL_Y - 31)
    keel = page(FIN_AFT - 5, top + 2, FIN_FWD + 5, bottom - 4)
    return bolts, keel


def plan(c):
    """Plan on the keel-head flange: bolts on the centreline, fin section dashed."""
    y = 92
    text(c, 30, y + 30, "PLAN ON KEEL-HEAD FLANGE", 3.2, font="Helvetica-Bold")
    text(c, 30, y + 25, "SCALE 1:10", 2.4, SOFT)
    left, right = FIN_AFT, FIN_FWD
    half = 125 * SCALE  # fin 250 mm thick at the root
    mmrect(c, left, y - 200 * SCALE, right - left, 400 * SCALE, 0.7)  # flange
    c.setStrokeColor(SOFT)
    c.setLineWidth(0.25 * mm / 2.83)
    c.setDash([2, 1.5])
    p = c.beginPath()
    p.moveTo(left * mm, y * mm)  # trailing edge, aft
    p.curveTo((left + 60) * mm, (y + half) * mm, (right - 40) * mm, (y + half * 1.1) * mm, right * mm, y * mm)
    p.curveTo((right - 40) * mm, (y - half * 1.1) * mm, (left + 60) * mm, (y - half) * mm, left * mm, y * mm)
    c.drawPath(p, stroke=1, fill=0)
    c.setDash()
    mmline(c, left - 10, y, right + 10, y, 0.18, SOFT, dash=[6, 2, 1, 2])
    text(c, right + 3, y + 16, "1850 x 400", 2.2, SOFT)
    text(c, right + 3, y + 9, "FIN SECTION", 2.2, SOFT)
    text(c, right + 3, y + 5.5, "BELOW (DASHED)", 2.2, SOFT)
    for f, x in FLOORS.items():
        mmline(c, x, y - 21, x, y + 21, 0.13, FAINT, dash=[2, 2])
        text(c, x, y + 23, f"FR {f}", 2.0, SOFT, anchor="middle")
    for n in range(1, 10):
        x = BOLT_AT(n)
        c.setStrokeColor(INK)
        c.setLineWidth(0.35 * mm / 2.83)
        c.circle(x * mm, y * mm, 1.8 * mm, stroke=1, fill=0)
        text(c, x, y - 24, str(n), 2.2, SOFT, anchor="middle")
    text(c, left, y - 30, "BOLT NUMBERS 1-9 FROM AFT (BOLT 4 AT FR 17). AFT <-  -> FWD", 2.4, SOFT)


def detail(c):
    """Detail B: one bolt through floor and flange, 1:5."""
    x, y = 335, 170
    text(c, x - 34, y + 62, "DETAIL B", 3.2, font="Helvetica-Bold")
    text(c, x - 34, y + 57, "SCALE 1:5", 2.4, SOFT)
    mmrect(c, x - 22, y + 12, 44, 30, 0.35, INK, Color(0.93, 0.92, 0.89))  # floor
    mmrect(c, x - 30, y + 6, 60, 6, 0.5)  # shell
    mmrect(c, x - 30, y - 30, 60, 36, 0.5)  # flange
    mmrect(c, x - 3.6, y - 24, 7.2, 70, 0.35)  # bolt
    mmrect(c, x - 16, y + 42, 32, 3, 0.35, INK, Color(1, 1, 1))  # backing plate
    mmrect(c, x - 8, y + 45, 16, 6, 0.35, INK, Color(1, 1, 1))  # nut
    mmrect(c, x - 8, y - 30, 16, 6, 0.35, INK, Color(1, 1, 1))  # lower nut
    for label, ly in (("NUT AND WASHER", 48), ("BACKING PLATE, 316L", 43), ("FLOOR OR BEARER", 27), ("SHELL", 9), ("KEEL-HEAD FLANGE", -12)):
        mmline(c, x + 22, y + ly, x + 34, y + ly, 0.13, SOFT)
        text(c, x + 35, y + ly - 0.8, label, 2.0, SOFT)


def tables(c):
    # Table 2: bolts (demo values).
    x, y = 290, 118
    text(c, x, y + 4, "TABLE 2  KEEL BOLTS  (DEMO VALUES, NOT FOR USE)", 2.6, font="Helvetica-Bold")
    rows = [("ITEM", "MATERIAL", "QTY", "NOTE"),
            ("Keel bolt", "316L", "9", "Renewed as a set"),
            ("Backing plate", "316L", "9", "Enlarged at rev C"),
            ("Nut and washer", "316L", "18", "Anti-seize on threads")]
    widths = (34, 22, 12, 46)
    for r, row in enumerate(rows):
        cx = x
        for col, cell in enumerate(row):
            mmrect(c, cx, y - 6 - r * 6, widths[col], 6, 0.25)
            text(c, cx + 1.5, y - 4.3 - r * 6, cell, 2.2, INK if r else SOFT,
                 font="Helvetica-Bold" if r == 0 else "Helvetica")
            cx += widths[col]

    # Revisions, top right.
    x, y = 292, 262
    text(c, x, y + 4, "REVISIONS", 2.6, font="Helvetica-Bold")
    revs = [("REV", "DATE", "DESCRIPTION"),
            ("D", "03.03.2025", "Bolts and plates to 316L, Table 2 added"),
            ("C", "18.01.2019", "Backing plates enlarged"),
            ("B", "14.06.2011", "As built")]
    widths = (10, 22, 80)
    for r, row in enumerate(revs):
        cx = x
        for col, cell in enumerate(row):
            mmrect(c, cx, y - 6 - r * 6, widths[col], 6, 0.25)
            text(c, cx + 1.5, y - 4.3 - r * 6, cell, 2.2, INK if r else SOFT,
                 font="Helvetica-Bold" if r == 0 else "Helvetica")
            cx += widths[col]


def title_block(c):
    x, y, w = 255, 15, 150
    mmrect(c, x, y, w, 52, 0.7)
    for yy in (y + 40, y + 28, y + 16, y + 8):
        mmline(c, x, yy, x + w, yy, 0.25)
    for xx in (x + 60, x + 100, x + 125):
        mmline(c, xx, y + 8, xx, y + 28, 0.25)
    text(c, x + 3, y + 45, "S/Y TESSERA", 4.0, font="Helvetica-Bold")
    text(c, x + 3, y + 32, "KEEL ATTACHMENT: BOLTS AND BACKING PLATES", 3.0)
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
    bolts, keel = section(c)
    plan(c)
    detail(c)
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
