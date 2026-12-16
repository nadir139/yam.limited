"""Draws public/demo-files/DWG-104-keel-attachment-revD.pdf.

The live demo's boat (S/Y Tessera, migration 049) is fictional, and so is this
drawing: an A3 sheet of the keel attachment with the nine keel bolts at frames
14 to 22, the part the home page's demonstration clicks. Migration 052 files it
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

# Section A-A: frames 14 to 22 at 600 mm, drawn at 1:25 (24 mm on paper).
SCALE = 1 / 25
FR_SPACING = 600 * SCALE  # 24 mm
X0 = 70  # frame 14, mm from the left edge
FRAMES = list(range(14, 23))
fx = lambda i: X0 + i * FR_SPACING  # noqa: E731

SHELL_Y = 200  # hull bottom (outside), mm from the bottom edge
SHELL_T = 3
FLOOR_H = 26
FLANGE_DEPTH = 52  # keel top below the shell, as drawn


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
    """Section A-A on the centreline: floors, shell, keel flange and bolts."""
    text(c, X0 - 20, SHELL_Y + 52, "SECTION A-A  (ON CENTRELINE, LOOKING TO PORT)", 3.2, font="Helvetica-Bold")
    text(c, X0 - 20, SHELL_Y + 47, "SCALE 1:25", 2.4, SOFT)

    left, right = X0 - 24, fx(8) + 24
    # Shell and inner skin.
    mmline(c, left, SHELL_Y, right, SHELL_Y, 0.7)
    mmline(c, left, SHELL_Y + SHELL_T, right, SHELL_Y + SHELL_T, 0.35)
    for x in range(int(left), int(right), 3):  # hatching through the laminate
        mmline(c, x, SHELL_Y, x + 3, SHELL_Y + SHELL_T, 0.13, SOFT)

    # Floors at each frame, with labels.
    for i, f in enumerate(FRAMES):
        x = fx(i)
        mmrect(c, x - 4, SHELL_Y + SHELL_T, 8, FLOOR_H, 0.35, INK, Color(0.93, 0.92, 0.89))
        text(c, x, SHELL_Y + SHELL_T + FLOOR_H + 8, f"FR {f}", 2.4, SOFT, anchor="middle")

    # Keel flange and fin root.
    top, bottom = SHELL_Y, SHELL_Y - FLANGE_DEPTH
    c.setStrokeColor(INK)
    c.setLineWidth(0.7 * mm / 2.83)
    p = c.beginPath()
    p.moveTo((left + 6) * mm, top * mm)
    p.lineTo((right - 6) * mm, top * mm)
    p.lineTo((right - 22) * mm, bottom * mm)
    p.lineTo((left + 22) * mm, bottom * mm)
    p.close()
    c.drawPath(p, stroke=1, fill=0)
    mmline(c, left - 6, top - FLANGE_DEPTH / 2, right + 6, top - FLANGE_DEPTH / 2, 0.18, SOFT, dash=[6, 2, 1, 2])
    text(c, left - 6, top - FLANGE_DEPTH / 2 + 1.5, "KEEL CL", 2.0, SOFT)
    text(c, (left + right) / 2, bottom - 6, "CAST IRON FIN (EXISTING)", 2.4, SOFT, anchor="middle")

    # Bolts: through floor, shell and flange; nut and backing plate on top,
    # nut in a pocket below.
    for i in range(9):
        x = fx(i)
        y_top = SHELL_Y + SHELL_T + FLOOR_H + 1.2
        y_bot = bottom + 8
        mmline(c, x, y_bot, x, y_top, 0.9)
        mmrect(c, x - 7, SHELL_Y + SHELL_T + FLOOR_H, 14, 1.2, 0.35, INK, Color(1, 1, 1))  # backing plate
        mmrect(c, x - 3.2, y_top, 6.4, 2.6, 0.35, INK, Color(1, 1, 1))  # nut
        mmrect(c, x - 4, y_bot - 5, 8, 5, 0.25, SOFT)  # pocket
        mmrect(c, x - 3.2, y_bot - 2.6, 6.4, 2.6, 0.35, INK, Color(1, 1, 1))  # lower nut

    # Dimensions.
    yd = bottom - 14
    mmline(c, fx(0), yd, fx(8), yd, 0.18, SOFT)
    for x in (fx(0), fx(8)):
        mmline(c, x, yd - 3, x, yd + 3, 0.18, SOFT)
    text(c, (fx(0) + fx(8)) / 2, yd + 1.2, "8 x 600 = 4800", 2.4, SOFT, anchor="middle")
    text(c, fx(0), yd - 6, "9 KEEL BOLTS, ONE PER FLOOR, FR 14-22. SEE DETAIL B AND TABLE 2.", 2.4)

    # Boxes on the page, as fractions from the top-left (what the app's
    # DrawingViewer expects in part_references.bbox): the bolts, and the keel
    # flange they hold.
    page = lambda x0, y_hi, x1, y_lo: [x0 / 420, 1 - y_hi / 297, x1 / 420, 1 - y_lo / 297]  # noqa: E731
    bolts = page(fx(0) - 9, SHELL_Y + SHELL_T + FLOOR_H + 5, fx(8) + 9, bottom + 1)
    keel = page(left + 4, top + 2, right - 4, bottom - 9)
    return bolts, keel


def plan(c):
    """Plan of the keel flange, bolt pattern on the centreline."""
    y = 92
    text(c, X0 - 20, y + 30, "PLAN ON KEEL FLANGE", 3.2, font="Helvetica-Bold")
    text(c, X0 - 20, y + 25, "SCALE 1:25", 2.4, SOFT)
    left, right = X0 - 18, fx(8) + 18
    c.setStrokeColor(INK)
    c.setLineWidth(0.7 * mm / 2.83)
    p = c.beginPath()
    p.moveTo(left * mm, y * mm)
    p.curveTo((left + 30) * mm, (y + 14) * mm, (right - 60) * mm, (y + 14) * mm, right * mm, (y + 4) * mm)
    p.lineTo(right * mm, (y - 4) * mm)
    p.curveTo((right - 60) * mm, (y - 14) * mm, (left + 30) * mm, (y - 14) * mm, left * mm, y * mm)
    c.drawPath(p, stroke=1, fill=0)
    mmline(c, left - 8, y, right + 8, y, 0.18, SOFT, dash=[6, 2, 1, 2])
    for i, f in enumerate(FRAMES):
        x = fx(i)
        mmline(c, x, y - 16, x, y + 16, 0.13, FAINT, dash=[2, 2])
        c.setStrokeColor(INK)
        c.setLineWidth(0.35 * mm / 2.83)
        c.circle(x * mm, y * mm, 2.2 * mm, stroke=1, fill=0)
        text(c, x, y - 21, str(i + 1), 2.2, SOFT, anchor="middle")
    text(c, left, y - 27, "BOLT NUMBERS 1-9 FROM FR 14 (BOLT 4 AT FR 17).", 2.4, SOFT)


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
    for label, ly in (("NUT AND WASHER", 48), ("BACKING PLATE, 316L", 43), ("FLOOR", 27), ("SHELL", 9), ("KEEL FLANGE", -12)):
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
    for (cx, label, value) in ((x, "DRAWING", "DWG-104"), (x + 60, "REV", "D"), (x + 100, "SCALE", "1:25"), (x + 125, "SHEET", "1 / 1")):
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
        print(f"{name} bbox (x0, y0, x1, y1 from top-left):", [round(v, 4) for v in box])


if __name__ == "__main__":
    main()
