# Makes the letter-name table that Edit PDF uses to read fonts. Run: python3 design/glyphs.py
import json, os
from fontTools.agl import LEGACY_AGL2UV, AGL2UV
from fontTools.cffLib import cffStandardStrings
from fontTools.encodings.StandardEncoding import StandardEncoding
from fontTools.encodings.MacRoman import MacRoman
keep = lambda u: 0x20 <= u <= 0x24f or 0x370 <= u <= 0x3ff or 0x1e00 <= u <= 0x1eff or 0x2000 <= u <= 0x22ff or 0xfb00 <= u <= 0xfb04 or 0x25a0 <= u <= 0x25cf
names = {}
for n, u in {**LEGACY_AGL2UV, **AGL2UV}.items():
    u = u[0] if isinstance(u, (tuple, list)) else u
    if keep(u) and not n.startswith('afii') and len(n) < 22: names[n] = u
# grouped by letter code to keep it small
by = {}
for n, u in names.items(): by.setdefault(u, []).append(n)
s = ' '.join(f'{u:x}:{",".join(v)}' for u, v in sorted(by.items()))
std = ' '.join('' if n == '.notdef' else n for n in StandardEncoding)
mac = ' '.join('' if n == '.notdef' else n for n in MacRoman)
out = f"""// Made by design/glyphs.py: letter names in fonts, and the two older encodings.
const N = '{s}';
export const NAMES = Object.fromEntries(N.split(' ').flatMap(p => {{ const [u, n] = p.split(':'), c = String.fromCodePoint(parseInt(u, 16)); return n.split(',').map(x => [x, c]); }}));
export const STANDARD = '{std}'.split(' ');
export const MAC = '{mac}'.split(' ');
export const CFF = '{' '.join(cffStandardStrings)}'.split(' ');
"""
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/js/glyphs.js'); open(p, 'w').write(out); print(len(out), len(StandardEncoding), len(MacRoman), len(cffStandardStrings))
