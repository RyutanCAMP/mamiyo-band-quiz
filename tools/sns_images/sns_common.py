"""正式OGP画像（1200x630）— 写真版（仮画像のレイアウト）＋ 新ロゴを小さく配置
- 写真はポスター原画を縮小・切り抜きのみ（顔の再生成・加工なし）
- ロゴは白い部分を抜き出して縮小するだけ（綴り修正版 logo_fixed.png を使用）
使い方: python3 make_final_og.py <assets_dir> <logo.png> <outdir>
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

W, H = 1200, 630
FB = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FR = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
CARDS = [
    ("top", "final5.webp", "5問でわかる", "応援タイプ診断", "あなたの中にある、応援のカタチ。", False),
    ("volunteer", "final0.webp", "私の応援タイプは", "ボラスタ", "一緒に、伝説を作る。", False),
    ("online", "final2.webp", "私の応援タイプは", "オンラインボラスタ", "距離を超えて、力になる。", False),
    ("audience", "final5.webp", "私の応援タイプは", "ライブ参加", "音の中で、心を解き放つ。", False),
    ("cheer", "final4.webp", "私の応援タイプは", "全力応援", "好きという気持ちが、火を灯す。", False),
    ("mbb", "final4.webp", "激レア・シークレット", "MBB全力応援団長", "氷を溶かす、奇跡の熱量。", True),
]

def F(p, s): return ImageFont.truetype(p, s)

def fit(d, t, p, mw, s, mn):
    while s > mn and d.textlength(t, font=F(p, s)) > mw: s -= 2
    return F(p, s)

def logo_mask(path):
    g = Image.open(path).convert("L").crop((52, 101, 838, 829))  # ロゴ全体（余白だけ除く）
    a = np.clip((np.asarray(g, float) - 30) / 170, 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8))

def card(assets, logo, cid, poster, label, title, catch, secret, out):
    accent = (255, 205, 110) if secret else (255, 84, 66)
    base = Image.new("RGB", (W, H))
    gd = ImageDraw.Draw(base)
    for x in range(W):
        t = x / W
        c = (int(8 + 20 * t), int(16 + 6 * t), int(30 - 6 * t)) if not secret else (int(14 + 50 * t), int(12 + 16 * t), int(20 - 4 * t))
        gd.line([(x, 0), (x, H)], fill=c)

    im = Image.open(assets / poster).convert("RGB")
    pw = round(im.width * H / im.height)
    im = im.resize((pw, H), Image.LANCZOS)
    pw = min(pw, 560)
    im = im.crop(((im.width - pw) // 2, 0, (im.width - pw) // 2 + pw, H))
    base.paste(im, (0, 0))
    d = ImageDraw.Draw(base)
    d.rectangle([pw, 0, pw + 4, H], fill=accent)

    x0 = pw + 52
    mw = W - x0 - 48
    d.text((x0, 66), "MAMIYO BAND  SAPPORO LIVE", font=F(FB, 20), fill=(170, 210, 245))
    d.text((x0, 94), "札幌ライブ応援診断", font=F(FB, 32), fill=(255, 255, 255))
    d.line([(x0, 150), (x0 + mw - 185, 150)], fill=(90, 130, 170), width=2)
    d.text((x0, 182), label, font=F(FB, 30), fill=accent)
    tf = fit(d, title, FB, mw, 84, 40)
    d.text((x0, 228), title, font=tf, fill=(255, 226, 160) if secret else (255, 255, 255))
    cf = fit(d, catch, FB, mw, 32, 22)
    d.text((x0, 352), catch, font=cf, fill=(225, 236, 248))
    d.rectangle([x0, 438, x0 + mw, 440], fill=accent)
    d.text((x0, 462), "2027.1.16（土）", font=F(FB, 40), fill=(255, 255, 255))
    d.text((x0, 518), "札幌 BESSIE HALL", font=F(FB, 30), fill=(200, 220, 240))
    d.text((x0, 566), "OPEN 18:00 / START 18:30", font=F(FR, 22), fill=(160, 180, 205))

    # ロゴ：右上に小さく（高さ 150px）。うっすら氷色の光だけ添える
    lh = 150
    la = logo.resize((round(logo.width * lh / logo.height), lh), Image.LANCZOS)
    lx, ly = W - 58 - la.width, 46
    m = Image.new("L", (W, H), 0); m.paste(la, (lx, ly))
    glow = m.filter(ImageFilter.GaussianBlur(8)).point(lambda v: v * 45 // 100)
    tint = (255, 190, 110) if secret else (120, 190, 255)
    base = ImageChops.add(base, Image.merge("RGB", [glow.point(lambda v, c=c: v * c // 255) for c in tint]))
    base = Image.composite(Image.new("RGB", (W, H), (255, 255, 255)), base, m)

    out.mkdir(parents=True, exist_ok=True)
    base.save(out / f"{cid}.jpg", "JPEG", quality=88, optimize=True, progressive=True)

if __name__ == "__main__":
    assets, logo, out = Path(sys.argv[1]), logo_mask(sys.argv[2]), Path(sys.argv[3])
    for c in CARDS:
        card(assets, logo, *c, out)
        print(c[0], (out / f"{c[0]}.jpg").stat().st_size // 1024, "KB")
