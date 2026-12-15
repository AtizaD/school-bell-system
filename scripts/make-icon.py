# Draws the app icon. Run: python3 scripts/make-icon.py  (needs Pillow)
from PIL import Image, ImageDraw

SCALE, BASE = 4, 1024
OUT = 'src/renderer/assets/icons/'

def bezier(p0, p1, p2, p3, n=60):
    return [tuple((1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t*t*c + t**3*d for a, b, c, d in zip(p0, p1, p2, p3))
            for t in (i / n for i in range(n + 1))]

def draw(waves):
    size = BASE * SCALE
    s = lambda pts: [(x * SCALE, y * SCALE) for x, y in pts]
    box = lambda *v: [c * SCALE for c in v]

    # Green tile with a soft top-to-bottom shade.
    shade = Image.new('RGBA', (1, size))
    for y in range(size):
        t = y / size
        shade.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip((52, 118, 88), (20, 58, 42))) + (255,))
    mask = Image.new('L', (size, size))
    ImageDraw.Draw(mask).rounded_rectangle(box(32, 32, 992, 992), radius=220 * SCALE, fill=255)
    icon = Image.new('RGBA', (size, size))
    icon.paste(shade.resize((size, size)), (0, 0), mask)
    d = ImageDraw.Draw(icon)

    grow = 1.0 if waves else 1.16  # small sizes: a bigger bell, no waves
    m = lambda pts: [(512 + (x - 512) * grow, 520 + (y - 520) * grow) for x, y in pts]
    gold, light, deep = (240, 190, 78), (252, 217, 128), (201, 138, 30)

    body = (bezier((512, 236), (382, 236), (322, 338), (318, 472))
            + bezier((318, 472), (314, 596), (288, 640), (232, 694))
            + [(792, 694)]
            + bezier((792, 694), (736, 640), (710, 596), (706, 472))
            + bezier((706, 472), (702, 338), (642, 236), (512, 236)))
    def oval(x0, y0, x1, y1, fill):
        d.ellipse(box(*m([(x0, y0)])[0], *m([(x1, y1)])[0]), fill=fill)

    oval(466, 166, 558, 258, gold)          # crown
    oval(494, 194, 530, 230, (40, 96, 71))
    oval(450, 700, 574, 824, deep)          # clapper
    d.polygon(s(m(body)), fill=gold)
    d.line(s(m(bezier((442, 300), (392, 340), (378, 420), (376, 500)))), fill=light, width=int(34 * grow * SCALE), joint='curve')
    d.rounded_rectangle(box(*m([(208, 674)])[0], *m([(816, 744)])[0]), radius=int(35 * grow * SCALE), fill=light)

    if waves:
        for radius, width in ((322, 36), (398, 30)):
            for start, end in ((150, 205), (-25, 30)):
                d.arc(box(512 - radius, 460 - radius, 512 + radius, 460 + radius), start, end,
                      fill=(246, 226, 170), width=width * SCALE)
    return icon.resize((BASE, BASE), Image.LANCZOS)

large, small = draw(True), draw(False)
art = lambda n: (large if n >= 48 else small).resize((n, n), Image.LANCZOS)
sizes = [16, 24, 32, 48, 64, 128, 256]
art(256).save(OUT + 'icon.ico', sizes=[(n, n) for n in sizes], append_images=[art(n) for n in sizes[:-1]])
art(256).save(OUT + 'icon.png')
art(32).save(OUT + 'tray.png')
