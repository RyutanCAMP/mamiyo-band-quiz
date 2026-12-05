# ブラウザ試験（Chrome ヘッドレス）

```
cd tools/qa && npm i puppeteer-core twitter-text pngjs pixelmatch@5 playwright && npx playwright install webkit
# Chrome をデバッグポート付きで起動しておく
chrome --headless=new --remote-debugging-port=9333 --user-data-dir=%TEMP%\qa-prof about:blank
node test.mjs ../../release out          # 全5結果×4端末幅＋SNS共有＋共有ページ＋♫演出・演出の自動終了・フッターアイコン・質問画面の顔位置・シェアボタン配置・新しいタブで開く＋githack形式配信（701件）
node webkit.mjs ../../release out        # WebKit（Safari と同じエンジン）iPhone 15 設定（21件）
node regress.mjs <基準版release> ../../release   # 修正前後の画素比較
```
外部SNSへの遷移は試験内で止め、遷移先URLと投稿文だけを検査する（実際の投稿はしない）。
「新しいタブで開く」の試験だけは本物の window.open を使い、外部サイトのタブが実際に開く（投稿はしない）。
Chrome は試験の最後に閉じない（接続を切るだけ）。
