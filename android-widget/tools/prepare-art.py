"""Turns the pieces rendered by render-art.mjs into the widget's drawables (WebP, one set per skin).

    python3 android-widget/tools/prepare-art.py <rendered-art-dir>
"""
import os, sys
from PIL import Image

ART = sys.argv[1]
RES = os.path.join(os.path.dirname(__file__), '..', 'app', 'res', 'drawable-nodpi')
SKINS = [f[len('preview-'):-4] for f in sorted(os.listdir(ART)) if f.startswith('preview-')]
PIECES = {'bg': 'bg', 'crp': 'chordRiderModeBtn', 'bd': 'babyDawModeBtn', 'srp': 'songRiderModeBtn', 'tm': 'trackMasterBtn', 'sr': 'scaleRiderBtn'}
os.makedirs(RES, exist_ok=True)
for f in os.listdir(RES):
    if f.startswith('w_') or f == 'widget_preview.webp':
        os.remove(os.path.join(RES, f))
total = 0
for skin in SKINS:
    key = skin.replace('-', '_')
    for short, name in PIECES.items():
        im = Image.open(os.path.join(ART, f'{name}-{skin}.png'))
        out = os.path.join(RES, f'w_{short}_{key}.webp')
        if short == 'bg':
            im.convert('RGB').resize((990, 490), Image.LANCZOS).save(out, 'WEBP', quality=80, method=6)
        else:
            im.convert('RGBA').save(out, 'WEBP', quality=88, method=6)
        total += os.path.getsize(out)
prev = Image.open(os.path.join(ART, 'preview-black-label-plain.png')).convert('RGBA')
prev.resize((600, 300), Image.LANCZOS).save(os.path.join(RES, 'widget_preview.webp'), 'WEBP', quality=88, method=6)
print(f'{len(SKINS)} skins, {total // 1024} KB of widget art')
