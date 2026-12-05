"""仮OGP画像（1200x630）を作る。

- 人物写真はポスター原画をそのまま縮小・切り抜きするだけ（顔の再生成・加工はしない）
- 出力: release/og/provisional/<id>.jpg
- クロちゃんの正式画像は release/og/final/<id>.jpg に置く（tools/update_share_meta.mjs が自動で優先する）

使い方: python tools/make_provisional_og.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "release" / "assets"
OUT = ROOT / "release" / "og" / "provisional"
W, H = 1200, 630

FONT_B = "C:/Windows/Fonts/YuGothB.ttc"
FONT_R = "C:/Windows/Fonts/YuGothM.ttc"

# id, ポスター原画, 上段ラベル, 大見出し, キャッチ, 秘密枠
CARDS = [
    ("top", "final5.webp", "5問でわかる", "応援タイプ診断", "あなたの中にある、応援のカタチ。", False),
    ("volunteer", "final0.webp", "私の応援タイプは", "ボラスタ", "一緒に、伝説を作る。", False),
    ("online", "final2.webp", "私の応援タイプは", "オンラインボラスタ", "距離を超えて、力になる。", False),
    ("audience", "final5.webp", "私の応援タイプは", "一般", "音の中で、心を解き放つ。", False),
    ("cheer", "final4.webp", "私の応援タイプは", "全力応援", "好きという気持ちが、火を灯す。", False),
    ("mbb", "final4.webp", "激レア・シークレット", "MBB全力応援団長", "氷を溶かす、奇跡の熱量。", True),
]


def font(path, size):
    return ImageFont.truetype(path, size)


def fit_text(draw, text, path, max_w, start, minimum):
    size = start
    while size > minimum:
        f = font(path, size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return font(path, minimum)


def card(cid, poster, label, title, catch, secret):
    accent = (255, 205, 110) if secret else (255, 84, 66)
    base = Image.new("RGB", (W, H), (6, 11, 19))
    # 背景グラデーション（右側）
    grad = Image.new("RGB", (W, H))
    gd = ImageDraw.Draw(grad)
    for x in range(W):
        t = x / W
        c = (int(8 + 20 * t), int(16 + 6 * t), int(30 - 6 * t)) if not secret else (int(14 + 50 * t), int(12 + 16 * t), int(20 - 4 * t))
        gd.line([(x, 0), (x, H)], fill=c)
    base.paste(grad)

    # 左側：ポスター原画（縦をぴったり合わせて縮小、加工なし）
    im = Image.open(ASSETS / poster).convert("RGB")
    ph = H
    pw = round(im.width * ph / im.height)
    im = im.resize((pw, ph), Image.LANCZOS)
    pw = min(pw, 560)
    im = im.crop(((im.width - pw) // 2, 0, (im.width - pw) // 2 + pw, ph))
    base.paste(im, (0, 0))

    d = ImageDraw.Draw(base)
    d.rectangle([pw, 0, pw + 4, H], fill=accent)

    x0 = pw + 52
    maxw = W - x0 - 48
    d.text((x0, 58), "MAMIYO BAND  SAPPORO LIVE", font=font(FONT_B, 22), fill=(170, 210, 245))
    d.text((x0, 92), "札幌ライブ応援診断", font=font(FONT_B, 34), fill=(255, 255, 255))
    d.line([(x0, 150), (x0 + maxw, 150)], fill=(90, 130, 170), width=2)

    d.text((x0, 182), label, font=font(FONT_B, 30), fill=accent)
    tf = fit_text(d, title, FONT_B, maxw, 84, 40)
    d.text((x0, 228), title, font=tf, fill=(255, 226, 160) if secret else (255, 255, 255))
    cf = fit_text(d, catch, FONT_B, maxw, 32, 22)
    d.text((x0, 352), catch, font=cf, fill=(225, 236, 248))

    d.rectangle([x0, 438, x0 + maxw, 440], fill=accent)
    d.text((x0, 462), "2027.1.16（土）", font=font(FONT_B, 40), fill=(255, 255, 255))
    d.text((x0, 518), "札幌 BESSIE HALL", font=font(FONT_B, 30), fill=(200, 220, 240))
    d.text((x0, 566), "OPEN 18:00 / START 18:30", font=font(FONT_R, 22), fill=(160, 180, 205))

    OUT.mkdir(parents=True, exist_ok=True)
    base.save(OUT / f"{cid}.jpg", "JPEG", quality=86, optimize=True, progressive=True)


if __name__ == "__main__":
    for c in CARDS:
        card(*c)
        print("wrote", OUT / f"{c[0]}.jpg")
