"""Pack rendered Chiron frames into optimized palette PNGs for the app.

Usage: python pack_sprites.py <rendered_png_dir> <assets/mascot_dir> [preview_png]
"""
import os
import sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('TEMP', '.'), 'kalos-chugger-v2')
DST = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'mascot')
PREVIEW = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(__file__), 'preview.png')
os.makedirs(DST, exist_ok=True)

# source file -> (output file, output size)
FILES = [
    ('chugger_main.png', 'chugger_main.png', 512),
    ('chugger_idle.png', 'chugger_idle.png', 512),
    ('chugger_hype.png', 'chugger_hype.png', 512),
    ('chugger_party.png', 'chugger_party.png', 512),
    ('chugger_talk_1.png', 'chugger_talk_1.png', 256),
    ('chugger_talk_2.png', 'chugger_talk_2.png', 256),
    ('chugger_breath_1.png', 'chugger_breath_1.png', 256),
    ('chugger_breath_2.png', 'chugger_breath_2.png', 256),
    ('chugger_breath_3.png', 'chugger_breath_3.png', 256),
    ('chugger_breath_4.png', 'chugger_breath_4.png', 256),
]

# Important: every frame uses the SAME crop/square so animation frames do not jump.
# The union of all 1024px renders defines the framing box (so rotated variant frames are not clipped).
union = None
for src_name, _, size in FILES:
    if size < 512:
        continue  # breath frames are small previews of the same framing
    im_ = Image.open(os.path.join(SRC, src_name)).convert('RGBA')
    bb_ = im_.getchannel('A').getbbox()
    if bb_ is None:
        continue
    k_ = 1024.0 / im_.width
    bb_ = tuple(int(round(v * k_)) for v in bb_)
    union = bb_ if union is None else (min(union[0], bb_[0]), min(union[1], bb_[1]), max(union[2], bb_[2]), max(union[3], bb_[3]))
bbox = union
pad = 14
box = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(1024, bbox[2] + pad), min(1024, bbox[3] + pad))
side = max(box[2] - box[0], box[3] - box[1])
# make the framing square, centered on the hero bbox; expand beyond source is fine (transparent)
cx = (box[0] + box[2]) // 2
cy = (box[1] + box[3]) // 2
frame = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)


def crop_square(im):
    k = im.width / 1024.0
    f = tuple(int(round(v * k)) for v in frame)
    s = int(round(side * k))
    canvas = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    canvas.paste(im, (-f[0], -f[1]))
    return canvas


for src, dst, size in FILES:
    im = Image.open(os.path.join(SRC, src)).convert('RGBA')
    sq = crop_square(im).resize((size, size), Image.LANCZOS)
    q = sq.quantize(colors=256, method=Image.FASTOCTREE, dither=Image.FLOYDSTEINBERG)
    out = os.path.join(DST, dst)
    q.save(out, optimize=True)
    print(dst, os.path.getsize(out) // 1024, 'KB')

# contact sheet for review
sheet = Image.new('RGB', (512 * 4, 592), (9, 11, 18))
for i, name in enumerate(('chugger_main.png', 'chugger_hype.png', 'chugger_party.png', 'chugger_idle.png')):
    im = Image.open(os.path.join(DST, name)).convert('RGBA').resize((512, 512), Image.LANCZOS)
    sheet.paste(im, (i * 512, 40), im)
sheet.save(PREVIEW, optimize=True)
print('sheet saved', PREVIEW)
