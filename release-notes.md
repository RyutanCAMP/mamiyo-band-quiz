# Sapporo live quiz release

Firebase Hosting public directory: release. Select the authorized Firebase project before deploying. Replace relative og:image/twitter:image references with absolute URLs using the confirmed hosting origin; verify Facebook, LINE and X crawler previews. Existing image assets are reused as provisional previews, not newly designed result cards. No Firebase project ID or credentials are committed. Verify quiz and all three SNS share flows on mobile before announcing. Previous version: 86dd487bf4ce2c080ead0eb8b775ec3eb6eaa181.

## sapporo-release-final（2026-12-05、基準 4653457）

- 共有ページ5枚の CSS 破損を修復（過去の一括置換で `5%` が `激レア` に化けていた 11か所×5ファイル）
- OGP / X Card：全ページに絶対URLの og:image・og:url・twitter:* を設定（`tools/update_share_meta.mjs` で一括管理）
- 仮サムネイル 1200×630 を6枚作成（`release/og/provisional/`）。正式画像は `release/og/final/` に置くと自動で優先（手順：`docs/OGP_IMAGE_HANDOFF.md`）
- 共有URLを公式の短いURLに固定（`https://mamiyoband-live.web.app/s/<結果>`、Firebase cleanUrls）
- LINE：空白行を削除、1行16字以内に整理、`line.me/R/share` に変更
- X：ハッシュタグ4種を1〜2行にまとめ、全結果で 280 カウント以内（最大 245）
- Facebook：シェアボタンで投稿文を自動コピー → シェア画面へ（本文の自動入力はしない）
- 共有ページの説明文をメイン画面と同じ文単位の改行に揃えた

## 追加（2026-12-05 午後）

- 共有URLは「いま開いているサイト」基準：正式URLでは `/s/<id>`、githack 等の確認用環境では `.../s/<id>.html`。公開前でも共有先が404にならない（`OFFICIAL` 定数は file:// で開いたときだけ使う）
- Facebook 自動コピー：Clipboard API → 失敗時は execCommand → それも失敗なら投稿文を全選択状態で表示し、手動コピー後に「Facebookのシェア画面へ」で進む（失敗時は自動でFacebookへ移動しない）
- 注意：確認用環境の共有ページの og:image は正式URLを指すため、正式公開まではSNSのサムネイルは出ない（リンク先は開ける）

## PR #1 取り込み（2026-12-05、クロの SNS 画像 正式版）

- og:image を `og/final/<id>.jpg`（1200×630、文字なし）に切り替え。og:title には各タイプ名が入っている
- 結果画面の上部画像を結果別の縦長画像 `assets/result/<id>.jpg`（1080×1350）に差し替え（演出中に先読み）
- 「画像を保存」ボタン：スマホは共有シート（写真に保存・SNS投稿）、PC はダウンロード、先読み前なら画像を別タブで開く
- 実機 iPhone の共有シートは未確認（Windows の WebKit には共有機能がないため）→ クリンの実機確認で見る

## 公開手順（Firebase）

```
# firebase-tools は C:\Users\Hid0250\dev\.tools\firebase に導入済み（グローバル導入不要）
firebase login                       # 唐川さんの Google アカウント
firebase projects:create mamiyoband-live   # ID が使えなければ別案（下記）
firebase deploy --only hosting --project mamiyoband-live
```

ID が取得できなかった場合：`node tools/update_share_meta.mjs --site=https://<新URL>/` を実行してからデプロイする。
