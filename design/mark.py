# Draws the "Made with Kadalas" mark as outlines, so it needs no font and adds no words to the file. Run: python3 design/mark.py
import json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = os.path.join(root, 'node_modules/@fontsource-variable/anek-latin/files/anek-latin-latin-standard-normal.woff2')
def face(wght, wdth): return instantiateVariableFont(TTFont(src), {'wght': wght, 'wdth': wdth})
def write(font, text, size, x, y):
    gs, cmap, k = font.getGlyphSet(), font.getBestCmap(), size / font['head'].unitsPerEm
    pen = SVGPathPen(gs, lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
    for ch in text:
        g = cmap[ord(ch)]; gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, y))); x += gs[g].width * k
    return pen.getCommands(), x
bold, book = face(700, 108), face(500, 104)
a, xa = write(bold, 'Made with Kadalas', 10.6, 27, 11.2)
b, xb = write(book, 'An Njure Tech service', 8.4, 27, 20.6)
W, H = round(max(xa, xb) + 6, 1), 26
petals = []
import math
def petal(ang, pts, s=0.215, cx=13.2, cy=14.6):
    c, n = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    return 'M' + 'L'.join(f'{cx + s * (x * c - y * n):.2f} {cy + s * (x * n + y * c):.2f}' for x, y in pts) + 'Z'
for i, ang in enumerate((0, 120, 240)):
    petals.append([['#ff9cc3', '#ffd0e2', '#ffd0e2'][i], petal(ang, [(0, 0), (19, -13), (26, -32), (14, -46), (0, -54)])])
    petals.append([['#e34f8d', '#f4a9c8', '#f58fb8'][i], petal(ang, [(0, 0), (-19, -13), (-26, -32), (-14, -46), (0, -54)])])
r = 1.35; petals.append(['#d99a1c', f'M{13.2 - r} {14.6}L13.2 {14.6 - r}L{13.2 + r} 14.6L13.2 {14.6 + r}Z'])
parts = petals + [['#8f0f4c', a], ['#5a3a4a', b]]
out = f"// Made by design/mark.py. The mark on free files: outlines only, {W} by {H}.\nexport const MARK = {json.dumps({'w': W, 'h': H, 'parts': parts}, separators=(',', ':'))};\n"
open(os.path.join(root, 'public/assets/js/mark.js'), 'w').write(out); print(W, H, len(out))
open('/tmp/mark.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W*6}" height="{H*6}"><rect width="100%" height="100%" fill="#fff"/>' + ''.join(f'<path d="{d}" fill="{c}"/>' for c, d in parts) + '</svg>')
