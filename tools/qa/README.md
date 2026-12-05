# ブラウザ試験（Chrome ヘッドレス）

```
cd tools/qa && npm i puppeteer-core twitter-text pngjs pixelmatch@5 playwright && npx playwright install webkit
# Chrome をデバッグポート付きで起動しておく
chrome --headless=new --remote-debugging-port=9333 --user-data-dir=%TEMP%\qa-prof about:blank
node test.mjs ../../release out          # 全5結果×4端末幅＋SNS共有＋共有ページ＋自動コピー失敗時＋githack形式配信＋結果画像・画像保存（545件）
node webkit.mjs ../../release out        # WebKit（Safari と同じエンジン）iPhone 15 設定（22件）
node regress.mjs <基準版release> ../../release   # 修正前後の画素比較
```
外部SNSへの遷移は試験内で止め、遷移先URLと投稿文だけを検査する（実際の投稿はしない）。
