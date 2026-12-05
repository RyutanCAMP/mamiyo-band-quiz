"""横長OGP v7（1200x630）— 写真を左右ギリギリまでアップ（上下だけ切り抜き）。ロゴ・文字なし
写真はポスター原画を拡大・切り抜きのみ（顔は無加工）。
使い方: python3 make_og_v7.py <assets_dir> <outdir> [zoom|wide]
  zoom: 各ポスターを横幅1200に拡大し、メンバー全員が入る位置で上下を切る
  wide: 横長素材 final3.webp を全タイプ共通で使う
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from sns_common import CARDS

W, H = 1200, 630
# 横幅1200に拡大したときの切り抜き開始位置（タイトル文字を半端に切らず、5人の顔が入る位置）
OFFSET = {"final0.webp": 370, "final2.webp": 378, "final4.webp": 450, "final5.webp": 478}

def card(assets, cid, poster, label, title, catch, secret, out, mode):
    if mode == "wide":
        im = Image.open(assets / "final3.webp").convert("RGB")
        s = 648 / im.height
        im = im.resize((round(im.width * s), 648), Image.LANCZOS)
        x = (im.width - W) // 2
        img = im.crop((x, 18, x + W, 18 + H))  # 上端に残る文字の切れ端を外す
    else:
        im = Image.open(assets / poster).convert("RGB")
        im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
        o = OFFSET[poster]
        img = im.crop((0, o, W, o + H))
    if secret:  # 激レアだけ、ふちに金色のビネット
        a = np.asarray(img, float)
        yy, xx = np.mgrid[0:H, 0:W]
        r = np.clip((np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) - 0.75) / 0.5, 0, 1)[..., None]
        a = a * (1 - 0.45 * r) + np.array([255, 190, 80]) * 0.45 * r
        img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    out.mkdir(parents=True, exist_ok=True)
    img.save(out / f"{cid}.jpg", "JPEG", quality=90, optimize=True, progressive=True)

if __name__ == "__main__":
    a, o, mode = Path(sys.argv[1]), Path(sys.argv[2]), (sys.argv[3] if len(sys.argv) > 3 else "zoom")
    for c in CARDS:
        card(a, *c, o, mode); print(mode, c[0], (o / f"{c[0]}.jpg").stat().st_size // 1024, "KB")
