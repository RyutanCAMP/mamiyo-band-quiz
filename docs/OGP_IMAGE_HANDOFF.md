# 診断結果別サムネイル（OGP / X Card）差し替え手順

対象：クロちゃん（画像制作）／シクロ（反映）

## 置き場所とファイル名

| id | 診断結果 | 共有URL |
|---|---|---|
| top | トップ（診断そのもの） | https://mamiyoband-live.web.app/ |
| volunteer | ボラスタ | https://mamiyoband-live.web.app/s/volunteer |
| online | オンラインボラスタ | https://mamiyoband-live.web.app/s/online |
| audience | 一般 | https://mamiyoband-live.web.app/s/audience |
| cheer | 全力応援 | https://mamiyoband-live.web.app/s/cheer |
| mbb | MBB全力応援団長（激レア） | https://mamiyoband-live.web.app/s/mbb |

- 正式画像：`release/og/final/<id>.jpg`（クロちゃん制作）
- 仮画像：`release/og/provisional/<id>.jpg`（シクロがポスター原画から作成。`tools/make_provisional_og.py`）
- `final` にファイルがあれば自動でそちらが使われ、なければ仮画像が使われる。

## 画像の条件

- 1200×630px、JPEG（sRGB）、1枚 1MB 以下を目安
- 上下左右の端 60px 程度には重要な文字を置かない（LINE・Facebook で端が切れることがある）
- 画像内の診断結果名は、ページのタイトル「私の応援タイプは「○○」！」と同じ表記にする
- 人物写真は原画を使用し、AI で顔を再生成しない
- 出現確率（％）は書かない。表記は「激レア」のみ

## 反映手順（シクロ）

```
# 1. 正式画像を置く
release/og/final/volunteer.jpg など

# 2. メタ情報を更新（画像URLに内容ハッシュ ?v=... が付き、SNSキャッシュが残りにくい）
node tools/update_share_meta.mjs

# 公開URLが変わったとき
node tools/update_share_meta.mjs --site=https://<確定したURL>/
```

実行結果に「正式／仮」の一覧が出る。仮が残っていれば最後に一覧表示される。

## 公開後の確認（クリン）

- Facebook シェアデバッガー：https://developers.facebook.com/tools/debug/ で各URLを「もう一度スクレイピング」
- X：実際に投稿画面にURLを貼ってカードを確認（Card Validator は廃止済み）
- LINE：トークにURLを送ってプレビューを確認（LINE はキャッシュが長いので、画像差し替え後は ?v= が変わっていることを確認）
