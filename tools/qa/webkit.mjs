// WebKit（Safari と同じエンジン）での確認。iPhone 15 相当の端末設定。
import { webkit, devices } from 'playwright';
import { serve } from './server.mjs';
const ROOT = process.argv[2], OUT = process.argv[3];
const PORT = 8804, BASE = `http://127.0.0.1:${PORT}`;
const srv = await serve(ROOT, PORT);
const IDS = ['volunteer', 'online', 'audience', 'cheer', 'mbb'], NAMES = ['ボラスタ', 'オンラインボラスタ', 'ライブ参加', '全力応援', 'MBB全力応援団長'];
let n = 0, bad = 0; const ok = (k, p, d = '') => { n++; if (!p) bad++; console.log(`${p ? 'PASS' : 'FAIL'}  ${k}${d ? '  — ' + d : ''}`); };
const browser = await webkit.launch();

async function ctxPage(grant) {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'ja-JP' });
  if (grant) await ctx.grantPermissions(['clipboard-read']).catch(e => console.log('grant:', e.message.split('\n')[0]));
  const page = await ctx.newPage(); page._errors = []; page._nav = [];
  page.on('pageerror', e => page._errors.push(String(e)));
  await ctx.route(u => !u.href.startsWith('http://127.0.0.1:'), r => { page._nav.push(r.request().url()); r.fulfill({ status: 204, body: '' }); });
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

// Facebook：投稿文をコピーしてからシェア画面／♫ 演出／フッターのアイコン（実タップ）
{
  const { ctx, page } = await ctxPage(true);
  await page.goto(BASE + '/');
  await page.evaluate(() => { result = 4; showResult(); window.__copied = null; document.addEventListener('copy', () => { window.__copied = document.activeElement.value; }); });
  await page.tap('#fb'); await page.waitForTimeout(400);
  ok('[WebKit] Facebook シェア画面を開く', page._nav.length === 1 && page._nav[0] === 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(BASE + '/s/mbb.html'), page._nav.join());
  const fb = await page.evaluate(async () => ({ toast: document.getElementById('toast').textContent, manual: !document.getElementById('manualCopy').classList.contains('hidden'), clip: window.__copied || '', expect: fbPost() }));
  // Windows 版 WebKit はクリップボードを読み戻せないため、copy の瞬間に選ばれていた投稿文で確認する
  ok('[WebKit] Facebook 投稿文をコピー・「投稿文をコピーしました」', fb.toast === '投稿文をコピーしました' && !fb.manual && fb.clip === fb.expect, JSON.stringify({ toast: fb.toast, manual: fb.manual, clip: fb.clip.slice(0, 30) }));
  const tk = await page.evaluate(() => [['intro', 'ticketTop'], ['result', 'ticket']].map(([scr, id]) => { show(scr); const a = document.getElementById(id), r = a.getBoundingClientRect(); return [a.textContent, a.href, a.target, Math.round(r.height), a.querySelector('.tk-label').getBoundingClientRect().height < 26]; }));
  ok('[WebKit] チケットボタン 2つ同じ・1行', JSON.stringify(tk[0]) === JSON.stringify(tk[1]) && tk[0][1] === 'https://peatix.com/event/5183023' && tk[0][2] === '_blank' && tk[0][4], JSON.stringify(tk));
  await page.goto(BASE + '/'); await page.tap('#start');
  await page.tap('#choices button');
  ok('[WebKit] 選択肢で ♫ が出る', await page.evaluate(() => { const n = document.querySelector('body > span.note'); return !!n && n.textContent === '♫' && getComputedStyle(n).animationName === 'float'; }));
  await page.waitForTimeout(800);
  ok('[WebKit] ♫ はアニメ後に削除', await page.evaluate(() => document.querySelectorAll('span.note').length === 0));
  const f = await page.evaluate(() => [...document.querySelectorAll('footer nav.social-icons a')].map(a => { const r = a.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), a.getAttribute('aria-label')]; }));
  ok('[WebKit] フッターのアイコン5つ・46px', f.length === 5 && f.every(x => x[0] === 46 && x[1] === 46), JSON.stringify(f));
  ok('[WebKit] JSエラーなし（FB・♫・フッター）', page._errors.length === 0, page._errors.join(' | '));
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
