# Fixed-weight copies of Anek for printing promo.pdf: a variable font makes the PDF four times larger. Run before promo.mjs.
import os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options
d = os.path.dirname(os.path.abspath(__file__)); nm = d + '/../node_modules/@fontsource-variable/anek-'
os.makedirs(d + '/_faces', exist_ok=True)
for name, wght, wdth in (('regular', 400, 100), ('semi', 600, 103), ('bold', 700, 110)):
    f = instantiateVariableFont(TTFont(nm + 'latin/files/anek-latin-latin-standard-normal.woff2'), {'wght': wght, 'wdth': wdth}); f.flavor = None
    for r in f['name'].names:
        if r.nameID in (1, 4, 6, 16): r.string = 'Anek' + name.title()
    f.save(f'{d}/_faces/{name}.ttf')
f = instantiateVariableFont(TTFont(nm + 'malayalam/files/anek-malayalam-malayalam-standard-normal.woff2'), {'wght': 400, 'wdth': 100}); f.flavor = None
s = Subsetter(Options()); s.populate(unicodes=[0x20b9]); s.subset(f); f.save(f'{d}/_faces/rupee.ttf')
