"""Contact sheet: python art/sheet.py out.png prefix cols"""
import sys, glob, os
from PIL import Image
out, pre, cols = sys.argv[1], sys.argv[2], int(sys.argv[3]); fs = sorted(glob.glob(pre + '*.png')); im = [Image.open(f).convert('RGB') for f in fs]; w, h = im[0].size; s = min(1, 1800 / (w * cols)); w, h = int(w * s), int(h * s)
S = Image.new('RGB', (w * cols, h * -(-len(im) // cols)))
for i, x in enumerate(im): S.paste(x.resize((w, h)), ((i % cols) * w, i // cols * h))
S.save(out)
