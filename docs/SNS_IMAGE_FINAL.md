# SNS画像 正式版 引継ぎ

- プロジェクト名：マミヨバンド札幌ライブ応援診断（mamiyo-band-quiz）
- 指示者：唐川さん
- 担当者（画像制作）：クロ（Claude Desktop）
- 引継ぎ先：シクロ（Claude Code／VS Code）
- 報告先：唐川さん・チャッピー
- 承認：唐川さん（2026-12-05）

## 使い分け

| 用途 | サイズ | 置き場所 | 中身 |
|---|---|---|---|
| リンク共有のサムネイル（OGP） | 1200×630 | `release/og/final/<id>.jpg` | ポスターを横幅いっぱいにアップ。文字・ロゴなし |
| クイズの結果画面・画像保存 | 1080×1350 | `release/assets/result/<id>.jpg` | ポスター＋診断名＋新ロゴ（goes修正版） |

id：`top` `volunteer` `online` `audience` `cheer` `mbb`

## シクロへの作業依頼

1. 各ページの `og:image` を `release/og/final/<id>.jpg` の絶対URLに差し替え、`og:image:width` 1200 / `og:image:height` 630 にする。
2. OGP画像には文字がないため、`og:title` に各タイプ名が入っているか確認する。
3. 結果画面に `release/assets/result/<id>.jpg` を大きく表示し、「画像を保存」ボタン（スマホで保存・共有）を付ける。
4. X・LINE・Facebook のリンクプレビュー、iPhone・Android の結果画面を確認する。
5. 本番デプロイは、クリンの独立検証と唐川さんの承認後に行う。

## 守っていること

- メンバーの顔はAIで再生成していない（ポスター原画の縮小・切り抜きのみ）。
- 素材は `release/assets/final*.webp`（横864px）。OGPは1200pxへ拡大しているため少しぼやける（唐川さん了承済み）。高画質の原画が届いたら、同じスクリプトで作り直せる。
- 新ロゴの綴り「gose」→「goes」は、ロゴ内の e と s の文字を入れ替えて修正（書体は元のまま）。作者さんへは唐川さんから連絡。

## 作り直し方

```
cd tools/sns_images
python3 make_og_final.py ../../release/assets ../../release/og/final zoom
python3 make_result_portrait.py ../../release/assets mamiyo_band_logo_goes_fixed.png ../../release/assets/result
```

必要なもの：Python 3、Pillow、NumPy、Noto Sans CJK（`/usr/share/fonts/opentype/noto/`）。
