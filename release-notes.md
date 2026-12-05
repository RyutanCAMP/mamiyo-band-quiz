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

## 画面の整理（2026-12-05、唐川さん判断・クロ経由の依頼9件）

1. 選択肢を押したときの ♫ 演出を旧版 sapporo-v5 と同じコードで復元（動きを減らす設定では出さない）
2. Facebook はシェア画面を開くだけ（投稿文コピー・手動コピー画面・説明文を削除）
3. 結果発表の演出の「スキップ」を削除（フォーカスは演出の要素へ、約2.2秒で自動終了、Escで閉じる）
4. フッターを main の nav.social-icons（直径46pxの丸アイコン、リンク先・aria-label・title は旧版と同じ）に戻し、氷の青の縁取り＋白アイコン（LINEは緑）。index と s/*.html の両方
5. 「画像を保存」を削除（結果画像の表示と演出中の先読みは残す）
6. 質問画面の写真：帯 170px（350px以下は150px）、画像の上端を 6px 上げて固定し、5人全員の顔が入り文字と重ならない
7. 結果カードの SUPPORT PASS を削除
8. 結果画面のライブ情報の枠（.gig）を削除。共有ページの .gig は残す
9. シェアボタンを「結果をシェア」の見出し＋ Facebook・LINE・𝕏 の横1列に（300px未満だけ2段）

## クリン検証（86e0014）の指摘3点（2026-12-05）

1. シェアボタン（Facebook・LINE・𝕏）は新しいタブで開く。ポップアップがブロックされたら今のタブで開く。開いたタブの opener は切る（'noopener' 指定だと戻り値が常に null になりブロック判定ができないため）
2. 使っていない仮画像 release/og/provisional/ と tools/make_provisional_og.py を削除。tools/update_share_meta.mjs は og/final だけを使う
3. 関数名 open：ページ（release/）には無く、試験スクリプト tools/qa/test.mjs の補助関数だった → openScreen に改名

## 公開手順（Firebase）

```
# firebase-tools は C:\Users\Hid0250\dev\.tools\firebase に導入済み（グローバル導入不要）
firebase login                       # 唐川さんの Google アカウント
firebase projects:create mamiyoband-live   # ID が使えなければ別案（下記）
firebase deploy --only hosting --project mamiyoband-live
```

ID が取得できなかった場合：`node tools/update_share_meta.mjs --site=https://<新URL>/` を実行してからデプロイする。

## 「一般」→「ライブ参加」（2026-12-05、唐川さん判断・クロ経由）

- PR #2（クロ）を取り込み：結果画像 `assets/result/audience.jpg` の表記を「ライブ参加」に
- 診断名・共有ページ（title・og:title・twitter:title・alt・見出し）・LINE / X の投稿文を「ライブ参加」に
- チケット案内も「ボラスタ・オンラインボラスタ／ライブ参加・全力応援の詳細はPeatixへ」に変更。`release/` に「一般」は残っていない
- id（`audience`）と共有URL（`/s/audience`）は変更なし。見た目は名前以外変わらない（チケット案内は iPhone 幅・320px 幅とも1行ずつ収まる）

## Facebook 自動コピー・チケットボタン新デザイン・キャッシュ（2026-12-05 夜、唐川さん指示。もと aca87b9＝本番公開中）

- Facebook：押した瞬間に投稿文（LINE と同じ文＋共有URL）をコピー → 「投稿文をコピーしました」を表示 → シェア画面を新しいタブで開く（コピーは同期で、開く前に行う）
- コピーできないとき（アプリ内ブラウザなど）は自動で移動せず、投稿文を全選択で表示し「Facebookのシェア画面へ」ボタン（新しいタブ）を出す。別の結果を出すと閉じる
- シェアボタンの下に「投稿文は自動でコピーされます。Facebookの投稿欄に貼り付けてください」。LINE・X は変更なし
- ライブチケット：枠線だけの丸いボタン＋🎫「ライブチケットを買う（Peatix）」に統一。スタート画面（日付・会場の下）に追加、結果画面の赤いボタンを置き換え。行き先は Peatix・新しいタブ
- firebase.json：`/` と `/s/**` にも `Cache-Control: no-cache`（従来は .html 付きURLにしか効かず、既定の1時間キャッシュだった）。画像の1日キャッシュは変更なし
- 注意：キャッシュ設定は `firebase serve`（Windows）では確認できないため、公開後に本番で `curl -I` で確認する
