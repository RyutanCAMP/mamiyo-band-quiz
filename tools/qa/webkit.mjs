// WebKit（Safari と同じエンジン）での確認。iPhone 15 相当の端末設定。
import { webkit, devices } from 'playwright';
import { serve } from './server.mjs';
const ROOT = process.argv[2], OUT = process.argv[3];
const PORT = 8804, BASE = `http://127.0.0.1:${PORT}`;
const srv = await serve(ROOT, PORT);
const IDS = ['volunteer', 'online', 'audience', 'cheer', 'mbb'], NAMES = ['ボラスタ', 'オンラインボラスタ', '一般', '全力応援', 'MBB全力応援団長'];
let n = 0, bad = 0; const ok = (k, p, d = '') => { n++; if (!p) bad++; console.log(`${p ? 'PASS' : 'FAIL'}  ${k}${d ? '  — ' + d : ''}`); };
const browser = await webkit.launch();

async function ctxPage(grant) {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'ja-JP' });
  if (grant) await ctx.grantPermissions(['clipboard-read']).catch(e => console.log('grant:', e.message.split('\n')[0]));
  const page = await ctx.newPage(); page._errors = []; page._nav = [];
  page.on('pageerror', e => page._errors.push(String(e)));
  await page.route(u => !u.href.startsWith('http://127.0.0.1:'), r => { page._nav.push(r.request().url()); r.fulfill({ status: 204, body: '' }); });
  return { ctx, page };
}

// 全5結果を実際の操作で通す
const { ctx: c0, page: p0 } = await ctxPage(false);
await p0.goto(BASE + '/');
const combos = await p0.evaluate(() => { const f = {}; for (let n = 0; n < 1024; n++) { const a = [0, 1, 2, 3, 4].map(i => (n >> (2 * i)) & 3); const r = classify(a, 1); if (!(r in f)) f[r] = a; } return f; });
for (let t = 0; t < 5; t++) {
  await p0.goto(BASE + '/');
  await p0.tap('#start');
  const a = combos[t === 4 ? 0 : t];
  for (let q = 0; q < 5; q++) {
    await p0.waitForFunction(i => document.getElementById('count').textContent === `${i + 1} / 5`, q);
    if (q === 4) await p0.evaluate(v => { const r = Math.random; let f = true; Math.random = () => f ? (f = false, v) : r(); }, t === 4 ? 0.01 : 0.99);
    await p0.tap(`#choices button[data-choice="${a[q]}"]`);
  }
  await p0.waitForFunction(() => !document.getElementById('result').classList.contains('hidden'), null, { timeout: 6000 });
  ok(`[WebKit] 結果${t + 1} ${NAMES[t]}`, await p0.textContent('#name') === NAMES[t]);
  if (t === 4) await p0.screenshot({ path: `${OUT}/webkit-result-mbb.png`, fullPage: true });
}
ok('[WebKit] 診断の流れ JSエラーなし', p0._errors.length === 0, p0._errors.join(' | '));
await c0.close();

// Facebook 自動コピー（実タップ＝ユーザー操作扱い）
for (const grant of [true, false]) {
  const { ctx, page } = await ctxPage(grant);
  await page.goto(BASE + '/');
  await page.evaluate(() => { result = 0; showResult(); });
  await page.tap('#fb'); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ copied: document.getElementById('copyPost').textContent, manual: !document.getElementById('manualCopy').classList.contains('hidden') }));
  const went = page._nav.some(u => u.includes('facebook.com/sharer'));
  let clip = '';
  if (grant) clip = await page.evaluate(() => navigator.clipboard.readText()).catch(e => 'readText不可: ' + e.message);
  console.log(`  権限付与=${grant}: コピー=${st.copied} 手動画面=${st.manual} FB遷移=${went} クリップボード先頭=${clip.slice(0, 20).replace(/\n/g, '⏎')}`);
  ok(`[WebKit 権限${grant ? 'あり' : 'なし'}] 自動コピー成功→FBへ、または失敗→手動コピー画面（行き止まりなし）`, (st.copied.includes('済み') && went && !st.manual) || (st.manual && !went));
  ok(`[WebKit 権限${grant ? 'あり' : 'なし'}] JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
  await ctx.close();
}
// 強制失敗 → 手動コピー
{
  const { ctx, page } = await ctxPage(false);
  await page.goto(BASE + '/');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('NotAllowedError')); document.execCommand = () => false; result = 4; showResult(); });
  await page.tap('#fb'); await page.waitForTimeout(1200);
  const v = await page.inputValue('#fbText');
  ok('[WebKit] 強制失敗時は手動コピー画面・FBへ移動しない', v.includes('「MBB全力応援団長」') && page._nav.length === 0);
  await page.tap('#fbGo'); await page.waitForTimeout(400);
  ok('[WebKit] 手動コピー画面から FB へ', page._nav.some(u => u.includes('facebook.com/sharer')));
  await page.screenshot({ path: `${OUT}/webkit-manualcopy.png`, fullPage: true });
  await ctx.close();
}
// 共有ページ
for (let t = 0; t < 5; t++) {
  const { ctx, page } = await ctxPage(false);
  await page.goto(`${BASE}/s/${IDS[t]}`);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('main')).backgroundImage);
  ok(`[WebKit] 共有${t + 1} 表示・CSS`, (await page.textContent('h2')) === NAMES[t] && bg.includes('gradient'));
  await Promise.all([page.waitForNavigation(), page.tap('a.primary[href="../index.html"]')]);
  ok(`[WebKit] 共有${t + 1} 診断へ戻る`, await page.evaluate(() => !document.getElementById('intro').classList.contains('hidden')));
  await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n合計 ${n} 件 / 合格 ${n - bad} / 不合格 ${bad}`); process.exit(bad ? 1 : 0);
