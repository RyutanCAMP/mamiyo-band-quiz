// 札幌ライブ応援診断 E2E 試験（Chrome ヘッドレス）
import puppeteer from 'puppeteer-core';
import twitter from 'twitter-text';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './server.mjs';

const ROOT = process.argv[2];
const OUT = process.argv[3];
mkdirSync(OUT, { recursive: true });
const PORT = 8801, BASE = `http://127.0.0.1:${PORT}`;
const srv = await serve(ROOT, PORT);
const SHARE = t => `${BASE}/s/${IDS[t]}.html`;
const status = async u => (await fetch(u)).status;
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const DEVICES = {
  pc: { width: 1280, height: 800, ua: null, mobile: false },
  iphone: { width: 390, height: 844, mobile: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
  android: { width: 412, height: 915, mobile: true, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' },
  small: { width: 320, height: 568, mobile: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1' },
};
const NAMES = ['ボラスタ', 'オンラインボラスタ', '一般', '全力応援', 'MBB全力応援団長'];
const IDS = ['volunteer', 'online', 'audience', 'cheer', 'mbb'];

import { spawn } from 'node:child_process';
const chrome = { kill() {} };
let browser;
for (let i = 0; i < 40 && !browser; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null }); } catch { await new Promise(r => setTimeout(r, 250)); } }
await browser.defaultBrowserContext().overridePermissions(BASE, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);

async function open(dev, url) {
  const page = await browser.newPage();
  const d = DEVICES[dev];
  await page.setViewport({ width: d.width, height: d.height, isMobile: d.mobile, hasTouch: d.mobile, deviceScaleFactor: 1 });
  if (d.ua) await page.setUserAgent(d.ua);
  page._errors = []; page._nav = [];
  page.on('pageerror', e => page._errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page._errors.push(m.text()); });
  await page.setRequestInterception(true);
  page.on('request', r => {
    const u = r.url();
    if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:')) return r.continue();
    if (r.isNavigationRequest()) { page._nav.push(u); return r.respond({ status: 204, body: '' }); }
    r.abort();
  });
  await page.goto(url, { waitUntil: 'load' });
  return page;
}

// 各タイプになる回答（激レア抽選は外した状態で総当たり）
const probe = await open('pc', BASE + '/');
const combos = await probe.evaluate(() => {
  const found = {};
  for (let n = 0; n < 1024; n++) {
    const a = [0, 1, 2, 3, 4].map(i => (n >> (2 * i)) & 3);
    const r = classify(a, 1);
    if (!(r in found)) found[r] = a;
  }
  return found;
});
ok('総当たりで4タイプ到達可能', [0, 1, 2, 3].every(k => combos[k]), JSON.stringify(combos));
// 激レアの抽選率（変更していないことの確認）
const rare = await probe.evaluate(() => { let c = 0; const N = 200000; for (let i = 0; i < N; i++) if (classify([0, 0, 0, 0, 0], Math.random()) === 4) c++; return c / N; });
ok('激レア出現率は従来どおり（約5%・画面には出さない）', Math.abs(rare - 0.05) < 0.004, (rare * 100).toFixed(2) + '%');
await probe.close();

for (const dev of Object.keys(DEVICES)) {
  for (let t = 0; t < 5; t++) {
    const page = await open(dev, BASE + '/');
    const answers = t === 4 ? combos[0] : combos[t];
    await page.click('#start');
    // 回答（3問目で一度「前の質問」に戻ってから再回答）
    for (let q = 0; q < 5; q++) {
      await page.waitForFunction(i => document.getElementById('count').textContent === `${i + 1} / 5`, {}, q);
      if (t === 0 && q === 2) {
        await page.click('#back');
        await page.waitForFunction(() => document.getElementById('count').textContent === '2 / 5');
        await page.click(`#choices button[data-choice="${answers[1]}"]`);
        await page.waitForFunction(() => document.getElementById('count').textContent === '3 / 5');
      }
      if (q === 4) {
        // 最後の回答の直前に激レア抽選を固定（t=4 は当たり、それ以外は外れ）
        await page.evaluate(v => { const r = Math.random; let first = true; Math.random = () => first ? (first = false, v) : r(); }, t === 4 ? 0.01 : 0.99);
      }
      await page.click(`#choices button[data-choice="${answers[q]}"]`);
    }
    await page.waitForFunction(() => !document.getElementById('revealStage').classList.contains('hidden') || !document.getElementById('result').classList.contains('hidden'));
    const stageText = await page.$eval('#stageResult', e => e.textContent);
    if (dev === 'iphone') { await new Promise(r => setTimeout(r, 1300)); await page.screenshot({ path: `${OUT}/${dev}-stage-${IDS[t]}.png` }); }
    await page.waitForFunction(() => !document.getElementById('result').classList.contains('hidden'), { timeout: 5000 });
    const name = await page.$eval('#name', e => e.textContent);
    ok(`[${dev}] 結果${t + 1} ${NAMES[t]} 表示`, name === NAMES[t] && stageText === NAMES[t], `画面=${name} 演出=${stageText}`);
    const rareCls = await page.$eval('#result', e => e.classList.contains('rare'));
    ok(`[${dev}] 結果${t + 1} 激レア演出の有無`, rareCls === (t === 4));
    const text = await page.evaluate(() => document.body.innerText);
    ok(`[${dev}] 結果${t + 1} 確率を表示しない`, !/確率|\d+\s*[%％]/.test(text));
    ok(`[${dev}] 結果${t + 1} 制作クレジット`, text.includes('制作：りゅうたんAI'));
    const cd = await page.$eval('#countResult', e => e.textContent);
    ok(`[${dev}] 結果${t + 1} カウントダウン`, /札幌ライブまで あと\d+日/.test(cd), cd);
    const ticket = await page.$eval('#ticket', e => e.href + ' ' + e.target);
    ok(`[${dev}] 結果${t + 1} チケットリンク`, ticket === 'https://peatix.com/event/5183023 _blank');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(`[${dev}] 結果${t + 1} 横はみ出しなし`, !overflow);
    await page.screenshot({ path: `${OUT}/${dev}-result-${IDS[t]}.png`, fullPage: true });

    if (dev === 'iphone' || dev === 'pc') {
      // LINE
      await page.click('#line'); await new Promise(r => setTimeout(r, 300));
      const lineUrl = page._nav.find(u => u.includes('line.me'));
      const lineText = lineUrl ? decodeURIComponent(new URL(lineUrl).searchParams.get('text')) : '';
      const lines = lineText.split('\n');
      const width = s => [...s].reduce((w, c) => w + (c.charCodeAt(0) < 0x100 ? 0.5 : 1), 0);
      ok(`[${dev}] 結果${t + 1} LINE 共有URL`, !!lineUrl && lineUrl.startsWith('https://line.me/R/share?text='), lineUrl?.slice(0, 40));
      ok(`[${dev}] 結果${t + 1} LINE 空白行なし・1行16字以内`, !lines.includes('') && lines.slice(0, -1).every(l => width(l) <= 16), 'max=' + Math.max(...lines.slice(0, -1).map(width)));
      ok(`[${dev}] 結果${t + 1} LINE 共有URL（開いている環境基準）`, lines.at(-1) === SHARE(t) && lineText.includes(`「${NAMES[t]}」`));
      ok(`[${dev}] 結果${t + 1} 共有先が404にならない`, await status(lines.at(-1)) === 200);
      if (dev === 'iphone') writeFileSync(`${OUT}/line-${IDS[t]}.txt`, lineText);
      // X
      page._nav.length = 0;
      await page.click('#xshare'); await new Promise(r => setTimeout(r, 300));
      const xUrl = page._nav.find(u => u.includes('twitter.com') || u.includes('x.com'));
      const xp = xUrl ? new URL(xUrl).searchParams : new URLSearchParams();
      const xFull = (xp.get('text') || '') + ' ' + (xp.get('url') || '');
      const parsed = twitter.parseTweet(xFull);
      ok(`[${dev}] 結果${t + 1} X 文字数OK`, parsed.valid, `weighted=${parsed.weightedLength}/280`);
      ok(`[${dev}] 結果${t + 1} X ハッシュタグ4種`, ['#マミヨバンド', '#マミヨバンド応援診断', '#札幌ライブ', '#Reyou'].every(h => (xp.get('text') || '').split(/\s/).includes(h)));
      ok(`[${dev}] 結果${t + 1} X 共有URL`, xp.get('url') === SHARE(t));
      if (dev === 'iphone') writeFileSync(`${OUT}/x-${IDS[t]}.txt`, xFull);
      // Facebook（コピー → シェア）
      page._nav.length = 0;
      await page.click('#fb'); await new Promise(r => setTimeout(r, 1300));
      const fbUrl = page._nav.find(u => u.includes('facebook.com'));
      ok(`[${dev}] 結果${t + 1} Facebook 共有URL`, fbUrl === 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SHARE(t)), fbUrl);
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      ok(`[${dev}] 結果${t + 1} Facebook 投稿文コピー`, clip.includes(`「${NAMES[t]}」`) && clip.includes('#マミヨバンド応援診断') && clip.endsWith(SHARE(t)));
      if (dev === 'iphone') writeFileSync(`${OUT}/facebook-${IDS[t]}.txt`, clip);
    }
    // もう一度診断する
    await page.click('#again');
    const introVisible = await page.$eval('#intro', e => !e.classList.contains('hidden'));
    await page.click('#start');
    const restart = await page.$eval('#count', e => e.textContent);
    ok(`[${dev}] 結果${t + 1} もう一度診断する`, introVisible && restart === '1 / 5');
    ok(`[${dev}] 結果${t + 1} JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
    await page.close();
  }
  // トップ画面
  const page = await open(dev, BASE + '/');
  await page.screenshot({ path: `${OUT}/${dev}-intro.png`, fullPage: true });
  await page.click('#start'); await page.screenshot({ path: `${OUT}/${dev}-quiz.png` });
  const backHidden = await page.$eval('#back', e => getComputedStyle(e).visibility);
  ok(`[${dev}] 1問目は「前の質問」非表示`, backHidden === 'hidden');
  await page.close();

  // 共有ページ
  for (let t = 0; t < 5; t++) {
    const sp = await open(dev, `${BASE}/s/${IDS[t]}`);
    const meta = await sp.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"]')].map(m => [m.getAttribute('property') || m.name, m.content])));
    ok(`[${dev}] 共有${t + 1} OGP タイトル一致`, meta['og:title'] === `私の応援タイプは「${NAMES[t]}」！` && meta['twitter:title'] === meta['og:title']);
    ok(`[${dev}] 共有${t + 1} OGP 画像は絶対URL・結果別`, meta['og:image'].startsWith(`https://mamiyoband-live.web.app/og/`) && meta['og:image'].includes(`/${IDS[t]}.jpg`) && meta['twitter:image'] === meta['og:image'] && meta['twitter:card'] === 'summary_large_image');
    ok(`[${dev}] 共有${t + 1} og:url`, meta['og:url'] === `https://mamiyoband-live.web.app/s/${IDS[t]}`);
    const h2 = await sp.$eval('h2', e => e.textContent);
    ok(`[${dev}] 共有${t + 1} 本文の結果名`, h2 === NAMES[t]);
    const bg = await sp.evaluate(() => getComputedStyle(document.querySelector('main')).backgroundImage);
    ok(`[${dev}] 共有${t + 1} CSS正常（背景グラデーション有効）`, bg.includes('linear-gradient') && bg.includes('url('), bg.slice(0, 60));
    const overflow = await sp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(`[${dev}] 共有${t + 1} 横はみ出しなし`, !overflow);
    if (dev === 'iphone') await sp.screenshot({ path: `${OUT}/${dev}-share-${IDS[t]}.png`, fullPage: true });
    await Promise.all([sp.waitForNavigation({ waitUntil: 'load' }), sp.click('a.primary[href="../index.html"]')]);
    const back = await sp.evaluate(() => location.pathname + ' ' + !document.getElementById('intro').classList.contains('hidden'));
    ok(`[${dev}] 共有${t + 1} 診断へ戻る`, back === '/ true', back);
    ok(`[${dev}] 共有${t + 1} JSエラーなし`, sp._errors.length === 0, sp._errors.join(' | '));
    await sp.close();
  }
}


// ── 結果画像（クロ制作 1080x1350）と「画像を保存」
for (const dev of ['pc', 'iphone', 'android']) {
  for (let t = 0; t < 5; t++) {
    const page = await open(dev, BASE + '/');
    await page.evaluate(v => {
      window.__log = [];
      navigator.canShare = o => !!(o && o.files);
      navigator.share = o => { window.__log.push(['share', o.files[0].name, o.files[0].size, o.files[0].type]); return Promise.resolve(); };
      window.open = u => { window.__log.push(['open', u]); };
      result = v; showResult();
    }, t);
    await page.waitForFunction(() => { const i = document.getElementById('resultImg'); return i.complete && i.naturalWidth > 0; });
    const img = await page.$eval('#resultImg', i => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight, alt: i.alt, dw: i.getBoundingClientRect().width }));
    ok(`[${dev}] 結果${t + 1} 結果画像（縦長）表示`, img.src === `assets/result/${IDS[t]}.jpg` && img.w === 1080 && img.h === 1350 && img.alt.includes(NAMES[t]), JSON.stringify(img));
    await page.waitForFunction(() => imgFile !== null, { timeout: 5000 });
    await page.click('#saveImg');
    let log = await page.evaluate(() => window.__log);
    ok(`[${dev}] 結果${t + 1} 画像を保存（共有シート方式）`, log.length === 1 && log[0][0] === 'share' && log[0][1] === `mamiyoband-sapporo-${IDS[t]}.jpg` && log[0][2] > 100000 && log[0][3] === 'image/jpeg', JSON.stringify(log));
    // 共有シートが使えない端末（PC など）→ ダウンロード
    await page.evaluate(() => { window.__log = []; navigator.canShare = () => false; HTMLAnchorElement.prototype.click = function () { window.__log.push(['download', this.download, this.href.slice(0, 5)]); }; });
    await page.click('#saveImg');
    log = await page.evaluate(() => window.__log);
    ok(`[${dev}] 結果${t + 1} 画像を保存（ダウンロード方式）`, log.length === 1 && log[0][0] === 'download' && log[0][1] === `mamiyoband-sapporo-${IDS[t]}.jpg` && log[0][2] === 'blob:', JSON.stringify(log));
    // 先読み前に押された → 画像を別タブで開く
    await page.evaluate(() => { window.__log = []; imgFile = null; });
    await page.click('#saveImg');
    log = await page.evaluate(() => window.__log);
    ok(`[${dev}] 結果${t + 1} 画像を保存（未読込時は画像を開く）`, log.length === 1 && log[0][0] === 'open' && log[0][1] === `assets/result/${IDS[t]}.jpg`, JSON.stringify(log));
    ok(`[${dev}] 結果${t + 1} 画像系 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
    if (dev === 'iphone') await page.screenshot({ path: `${OUT}/${dev}-result-img-${IDS[t]}.png`, fullPage: true });
    await page.close();
  }
}
// 共有ページの OGP は正式画像
for (let t = 0; t < 5; t++) {
  const sp = await open('pc', `${BASE}/s/${IDS[t]}`);
  const im = await sp.$eval('meta[property="og:image"]', m => m.content);
  ok(`共有${t + 1} OGP は正式画像（og/final）`, im.startsWith(`https://mamiyoband-live.web.app/og/final/${IDS[t]}.jpg?v=`), im);
  await sp.close();
}

// ── 自動コピー失敗時（iPhone Safari で拒否された場合を想定）→ 手動コピー画面
for (const dev of ['iphone', 'small']) {
  const page = await open(dev, BASE + '/');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('NotAllowedError')); document.execCommand = () => false; });
  await page.evaluate(() => { result = 3; showResult(); });
  page._nav.length = 0;
  await page.click('#fb'); await new Promise(r => setTimeout(r, 1300));
  const st = await page.evaluate(() => ({ shown: !document.getElementById('manualCopy').classList.contains('hidden'), text: document.getElementById('fbText').value, sel: document.getElementById('fbText').selectionEnd, go: document.getElementById('fbGo').href, hint: document.getElementById('fbhint').textContent }));
  ok(`[${dev}] コピー失敗時は Facebook へ移動しない`, page._nav.length === 0, page._nav.join());
  ok(`[${dev}] コピー失敗時は投稿文を表示（全選択済み）`, st.shown && st.text.includes('「全力応援」') && st.text.endsWith(SHARE(3)) && st.sel === st.text.length, st.hint);
  ok(`[${dev}] 手動コピー後の Facebook ボタン`, st.go === 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SHARE(3)));
  await page.screenshot({ path: `${OUT}/${dev}-manualcopy.png`, fullPage: true });
  await Promise.all([new Promise(r => setTimeout(r, 400)), page.click('#fbGo')]);
  ok(`[${dev}] 手動コピー後 Facebook へ移動`, page._nav.some(u => u.startsWith('https://www.facebook.com/sharer/')));
  // copyPost ボタン単体でも同じ動き
  await page.goto(BASE + '/'); await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('x')); document.execCommand = () => false; result = 0; showResult(); });
  await page.click('#copyPost');
  ok(`[${dev}] 「投稿文をコピー」失敗時も手動コピー画面`, await page.$eval('#manualCopy', e => !e.classList.contains('hidden')));
  // 次の診断では手動コピー画面が消えている
  await page.evaluate(() => { result = 1; showResult(); });
  ok(`[${dev}] 次の結果では手動コピー画面をリセット`, await page.$eval('#manualCopy', e => e.classList.contains('hidden')) && (await page.$eval('#fbhint', e => e.textContent)).startsWith('Facebookは投稿文が自動で'));
  ok(`[${dev}] コピー失敗系 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
  await page.close();
}

// ── githack と同じ配信（サブフォルダ・.html 付き・cleanUrls なし）
{
  const PRE = '/RyutanCAMP/mamiyo-band-quiz/0000000/release', GP = 8803, GB = `http://127.0.0.1:${GP}${PRE}`;
  const gs = await serve(ROOT, GP, { clean: false, prefix: PRE });
  for (let t = 0; t < 5; t++) {
    const page = await open('iphone', GB + '/index.html');
    await page.evaluate(v => { result = v; showResult(); }, t);
    await page.click('#line'); await new Promise(r => setTimeout(r, 300));
    const u = new URL(page._nav[0]).searchParams.get('text').split('\n').at(-1);
    ok(`[githack形式] 結果${t + 1} 共有URL`, u === `${GB}/s/${IDS[t]}.html`, u);
    ok(`[githack形式] 結果${t + 1} 共有先が404にならない`, await status(u) === 200);
    const sp = await open('iphone', u);
    await Promise.all([sp.waitForNavigation({ waitUntil: 'load' }), sp.click('a.primary[href="../index.html"]')]);
    ok(`[githack形式] 結果${t + 1} 共有ページから診断へ戻る`, await sp.evaluate(() => !document.getElementById('intro').classList.contains('hidden')), sp.url());
    await sp.close(); await page.close();
  }
  gs.close();
}

await browser.close(); chrome.kill(); srv.close();
const fail = results.filter(r => !r.pass);
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
console.log(`\n合計 ${results.length} 件 / 合格 ${results.length - fail.length} / 不合格 ${fail.length}`);
process.exit(fail.length ? 1 : 0);
