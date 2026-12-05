"""縦長SNS画像 v3（文字を減らし、なじませた版）（1080x1350）— 写真・文字・ロゴを一体に見せる版
- 写真：ポスター原画を縮小のみ。ふちだけ透明にぼかして背景へ溶かす（顔は無加工）
- 背景：同じポスターを全面にぼかして敷き、下へ向かって暗く → 色がつながる
- 雪・火の粉・氷を全面に通す／ロゴは写真と文字の境目にまたがせる
使い方: python3 make_portrait_v2.py <assets_dir> <logo.png> <outdir>
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from sns_common import CARDS, F, FB, FR, fit

LOGO_BOX = (52, 101, 838, 829)  # ロゴ全体（余白だけ除く）— sns_common.logo_mask と同じ範囲

def logo_layers(path):
    """ロゴの形（アルファ）と色を返す。白だけでなく赤などの色文字もそのまま使う。
    アルファは RGB の最大値から作る（白・グレーは従来の明るさ基準と同じ値になる）。
    色はアルファで割り戻し、ふちが灰色にならないようにする。"""
    rgb = np.asarray(Image.open(path).convert("RGB").crop(LOGO_BOX), float)
    mx = rgb.max(axis=2)
    a = np.clip((mx - 30) / 170, 0, 1)
    col = np.where(mx[..., None] > 0, rgb / np.maximum(mx, 1)[..., None] * 255, 255)
    return (Image.fromarray((a * 255).astype(np.uint8)),
            Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)))

W, H = 1080, 1350
ICE_POSTERS = {"final5.webp"}  # 札幌時計台・雪のポスター

def particles(seed, n, area, rmin, rmax):
    L = Image.new("L", (W, H), 0); d = ImageDraw.Draw(L)
    rng = np.random.default_rng(seed)
    for _ in range(n):
        x = rng.uniform(area[0], area[2]); y = rng.uniform(area[1], area[3])
        r = rng.uniform(rmin, rmax)
        d.ellipse([x - r, y - r, x + r, y + r], fill=int(rng.uniform(110, 255)))
    return ImageChops.add(L.filter(ImageFilter.GaussianBlur(0.7)), L.filter(ImageFilter.GaussianBlur(3.5)))

def frost(seed, strength):
    L = Image.new("L", (W, H), 0); d = ImageDraw.Draw(L)
    rng = np.random.default_rng(seed)
    def br(x, y, a, ln, dep, w):
        if dep == 0 or ln < 5: return
        x2, y2 = x + ln * np.cos(a), y + ln * np.sin(a)
        d.line([(x, y), (x2, y2)], fill=200, width=max(1, w))
        for t in (0.35, 0.65):
            bx, by = x + (x2 - x) * t, y + (y2 - y) * t
            for s in (-1, 1): br(bx, by, a + s * np.pi / 3, ln * 0.4, dep - 1, w - 1)
        br(x2, y2, a + rng.normal(0, .12), ln * .6, dep - 1, w)
    for sx, sy, a in [(0, H, -0.7), (W, H, np.pi + 0.7)]:
        for _ in range(3): br(sx, sy, a + rng.normal(0, .3), 55 + rng.random() * 35, 4, 2)
    L = ImageChops.add(L, L.filter(ImageFilter.GaussianBlur(4)))
    return L.point(lambda v: int(v * strength))

def card(assets, logo, cid, poster, label, title, catch, secret, out):
    logo, logo_col = logo
    ice = poster in ICE_POSTERS
    accent = (255, 205, 110) if secret else ((120, 200, 255) if ice else (255, 84, 66))
    glowc = (255, 170, 80) if secret else ((110, 180, 255) if ice else (255, 90, 50))
    im = Image.open(assets / poster).convert("RGB")
    seed = sum(map(ord, cid))

    # 1) 背景：ポスターを全面に拡大ぼかし → 下に向かって暗く
    s_bg = max(W / im.width, H / im.height)
    bg = im.resize((round(im.width * s_bg), round(im.height * s_bg)), Image.LANCZOS)
    bg = bg.crop(((bg.width - W) // 2, 0, (bg.width - W) // 2 + W, H)).filter(ImageFilter.GaussianBlur(34))
    dark = np.linspace(0.45, 0.88, H)[:, None, None]
    base = (np.asarray(bg, float) * (1 - dark) + np.array([6, 8, 14]) * dark)
    if secret:  # 激レアは全体を少し金色に
        base = base * 0.85 + np.array([60, 36, 10]) * 0.15
    base = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))

    # 2) 写真：縮小のみ。ふち 70px をアルファでぼかして背景に溶かす
    ph = 980
    s = min(W / im.width, ph / im.height)
    fg = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    fx, fy = (W - fg.width) // 2, 0
    a = np.ones((fg.height, fg.width))
    fe = 70
    xs = np.arange(fg.width); ys = np.arange(fg.height)
    if fg.width < W - 4:
        a *= np.clip(np.minimum(xs, fg.width - 1 - xs) / fe, 0, 1)[None, :]
    a *= np.clip((fg.height - 1 - ys) / 140, 0, 1)[:, None] ** 1.3
    base.paste(fg, (fx, fy), Image.fromarray((a * 255).astype(np.uint8)))

    # 3) 演出：下からの炎の照り返し＋氷の結晶＋雪・火の粉を全面に
    y = np.linspace(0, 1, H)[:, None]
    warm = np.exp(-((1 - y) / 0.22) ** 2) * (0.55 if ice else 0.8)
    xg = np.linspace(-1, 1, W)[None, :]
    warm = warm * (0.6 + 0.4 * np.cos(xg * 1.4))
    wl = np.stack([warm * glowc[0], warm * glowc[1] * 0.7, warm * glowc[2] * 0.5], -1)
    base = Image.fromarray(np.clip(np.asarray(base, float) + wl, 0, 255).astype(np.uint8))
    base = Image.composite(Image.new("RGB", (W, H), (205, 235, 255)), base, frost(seed, 0.55 if ice else 0.35))
    pm = Image.new("L", (W, H), 0); pm.paste(Image.fromarray((a * 255).astype(np.uint8)), (fx, fy))
    snow = ImageChops.multiply(particles(seed, 150, (0, 0, W, H), 1, 3.4), ImageChops.invert(pm).point(lambda v: 50 + v * 205 // 255))
    base = Image.composite(Image.new("RGB", (W, H), (245, 250, 255)), base, snow)
    emb = particles(seed + 9, 0 if ice else 45, (0, H * 0.55, W, H), 1, 2.6)
    base = Image.composite(Image.new("RGB", (W, H), (255, 170, 70)), base, emb)

    # 4) ロゴ：写真と文字の境目にまたがせる（右寄せ）
    lh = 330
    la = logo.resize((round(logo.width * lh / logo.height), lh), Image.LANCZOS)
    lc = logo_col.resize(la.size, Image.LANCZOS)
    lx, ly = W - 64 - la.width, H - 90 - lh
    m = Image.new("L", (W, H), 0); m.paste(la, (lx, ly))
    g = m.filter(ImageFilter.GaussianBlur(16)).point(lambda v: v * 75 // 100)
    base = ImageChops.add(base, Image.merge("RGB", [g.point(lambda v, c=c: v * c // 255) for c in glowc]))
    base = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), base, m.filter(ImageFilter.GaussianBlur(3)).point(lambda v: v // 2))
    cm = Image.new("RGB", (W, H), (255, 255, 255)); cm.paste(lc, (lx, ly))
    base = Image.composite(cm, base, m)

    # 5) 文字は2つだけ。極太＋ポスターと同じ斜体で勢いを出し、アクセント色の光でなじませる
    FBK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
    x0 = 70
    lf = F(FBK, 34)
    probe = ImageDraw.Draw(Image.new("L", (1, 1)))
    tf = fit(probe, title, FBK, lx - x0 - 70, 124, 52)
    tb = probe.textbbox((0, 0), title, font=tf)
    ty = H - 92 - tb[3]
    ly2 = ty - 50
    txt = Image.new("L", (W, H), 0); td = ImageDraw.Draw(txt)
    lab = Image.new("L", (W, H), 0); ImageDraw.Draw(lab).text((x0, ly2), label, font=lf, fill=255)
    td.text((x0, ty), title, font=tf, fill=255)
    sh = 0.2  # 斜体（右上がり）
    shear = lambda im, yb: im.transform((W, H), Image.AFFINE, (1, sh, -sh * yb, 0, 1, 0), Image.BICUBIC)
    txt = shear(txt, H - 92); lab = shear(lab, H - 92)
    both = ImageChops.lighter(txt, lab)
    base = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), base, both.filter(ImageFilter.GaussianBlur(8)).point(lambda v: v * 75 // 100))
    for r, k in ((24, 55), (6, 25)):
        g2 = txt.filter(ImageFilter.GaussianBlur(r)).point(lambda v, k=k: v * k // 100)
        base = ImageChops.add(base, Image.merge("RGB", [g2.point(lambda v, c=c: v * c // 255) for c in glowc]))
    base = Image.composite(Image.new("RGB", (W, H), accent), base, lab)
    tcol = (255, 226, 160) if secret else (255, 255, 255)
    # 文字の下側だけほんのり色を差す（金属っぽいグラデーション）
    grad = Image.new("RGB", (W, H)); gd = ImageDraw.Draw(grad)
    for yy in range(H):
        t = min(1, max(0, (yy - ty) / max(1, tb[3])))
        gd.line([(0, yy), (W, yy)], fill=tuple(int(tcol[i] * (1 - 0.18 * t) + glowc[i] * 0.18 * t) for i in range(3)))
    base = Image.composite(grad, base, txt)

    out.mkdir(parents=True, exist_ok=True)
    base.save(out / f"{cid}.jpg", "JPEG", quality=88, optimize=True, progressive=True)

if __name__ == "__main__":
    a, l, o = Path(sys.argv[1]), logo_layers(sys.argv[2]), Path(sys.argv[3])
    for c in CARDS:
        card(a, l, *c, o); print(c[0], (o / f"{c[0]}.jpg").stat().st_size // 1024, "KB")
