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

## 公開手順（Firebase）

```
npm i -g firebase-tools
firebase login                       # 唐川さんの Google アカウント
firebase projects:create mamiyoband-live   # ID が使えなければ別案（下記）
firebase deploy --only hosting --project mamiyoband-live
```

ID が取得できなかった場合：`node tools/update_share_meta.mjs --site=https://<新URL>/` を実行してからデプロイする。
