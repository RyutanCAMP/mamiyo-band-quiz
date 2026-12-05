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
const NAMES = ['ボラスタ', 'オンラインボラスタ', 'ライブ参加', '全力応援', 'MBB全力応援団長'];
const IDS = ['volunteer', 'online', 'audience', 'cheer', 'mbb'];

import { spawn } from 'node:child_process';
const chrome = { kill() {} };
let browser;
for (let i = 0; i < 40 && !browser; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null }); } catch { await new Promise(r => setTimeout(r, 250)); } }

async function openScreen(dev, url, { realOpen = false } = {}) {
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
  if (!realOpen) {
    await page.exposeFunction('__recordOpen', u => page._nav.push(u));
    await page.evaluateOnNewDocument(() => { window.open = (u, t) => { window.__recordOpen(String(u)); return { opener: window, closed: false }; }; });
  }
  await page.goto(url, { waitUntil: 'load' });
  return page;
}

// 各タイプになる回答（激レア抽選は外した状態で総当たり）
const probe = await openScreen('pc', BASE + '/');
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
    const page = await openScreen(dev, BASE + '/');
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
      ok(`[${dev}] 結果${t + 1} X 投稿文に診断名`, (xp.get('text') || '').includes(`「${NAMES[t]}」`));
      if (dev === 'iphone') writeFileSync(`${OUT}/x-${IDS[t]}.txt`, xFull);
      // Facebook（投稿文をコピー → シェア画面）
      page._nav.length = 0;
      await page.click('#fb'); await new Promise(r => setTimeout(r, 300));
      const fbUrl = page._nav.find(u => u.includes('facebook.com'));
      ok(`[${dev}] 結果${t + 1} Facebook 共有URL`, page._nav.length === 1 && fbUrl === 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SHARE(t)), fbUrl);
      const fbt = await page.evaluate(() => ({ toast: document.getElementById('toast').textContent, shown: document.getElementById('toast').classList.contains('show'), manual: !document.getElementById('manualCopy').classList.contains('hidden') }));
      ok(`[${dev}] 結果${t + 1} Facebook「投稿文をコピーしました」`, fbt.toast === '投稿文をコピーしました' && fbt.shown && !fbt.manual, JSON.stringify(fbt));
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
  const page = await openScreen(dev, BASE + '/');
  await page.screenshot({ path: `${OUT}/${dev}-intro.png`, fullPage: true });
  await page.click('#start'); await page.screenshot({ path: `${OUT}/${dev}-quiz.png` });
  const backHidden = await page.$eval('#back', e => getComputedStyle(e).visibility);
  ok(`[${dev}] 1問目は「前の質問」非表示`, backHidden === 'hidden');
  await page.close();

  // 共有ページ
  for (let t = 0; t < 5; t++) {
    const sp = await openScreen(dev, `${BASE}/s/${IDS[t]}`);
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


// ── 選択肢を押したときの ♫ 演出（旧版 sapporo-v5 と同じ動き）
for (const dev of ['pc', 'iphone', 'small']) {
  const page = await openScreen(dev, BASE + '/');
  await page.click('#start');
  for (let q = 0; q < 5; q++) {
    await page.waitForFunction(i => document.getElementById('count').textContent === `${i + 1} / 5`, {}, q);
    const btn = await page.$$('#choices button');
    const k = q % 4;
    await btn[k].evaluate(b => b.scrollIntoView({ block: 'center' }));
    const box = await btn[k].evaluate(b => { const z = b.getBoundingClientRect(); return { right: z.right, top: z.top }; });
    await btn[k].click();
    const note = await page.evaluate(() => { const n = document.querySelector('body > span.note'); if (!n) return null; const cs = getComputedStyle(n); return { text: n.textContent, hidden: n.getAttribute('aria-hidden'), left: parseFloat(n.style.left), top: parseFloat(n.style.top), pos: cs.position, anim: cs.animationName, dur: cs.animationDuration, pe: cs.pointerEvents }; });
    ok(`[${dev}] Q${q + 1} ♫ が出る（右上・0.55秒）`, !!note && note.text === '♫' && note.hidden === 'true' && Math.abs(note.left - (box.right - 45)) < 1 && Math.abs(note.top - box.top) < 1 && note.pos === 'fixed' && note.anim === 'float' && note.dur === '0.55s' && note.pe === 'none', JSON.stringify(note));
    await new Promise(r => setTimeout(r, 750));
    ok(`[${dev}] Q${q + 1} ♫ はアニメ後に削除`, await page.evaluate(() => document.querySelectorAll('span.note').length === 0));
  }
  ok(`[${dev}] ♫ 演出 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
  await page.close();
}
{
  const page = await openScreen('iphone', BASE + '/');
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.click('#start');
  await page.click('#choices button');
  ok('[動きを減らす設定] ♫ は出ない', await page.evaluate(() => document.querySelectorAll('span.note').length === 0));
  await page.close();
}

// ── 結果画像（クロ制作 1080x1350）の表示と先読み
for (const dev of ['pc', 'iphone', 'android']) {
  for (let t = 0; t < 5; t++) {
    const page = await openScreen(dev, BASE + '/');
    const pre = [];
    page.on('request', r => { if (r.url().includes('/assets/result/')) pre.push(r.url()); });
    await page.evaluate(v => { result = v; prepareImage(); }, t);
    await page.waitForFunction(id => performance.getEntriesByType('resource').some(e => e.name.endsWith(`/assets/result/${id}.jpg`)), {}, IDS[t]);
    ok(`[${dev}] 結果${t + 1} 演出中に結果画像を先読み`, pre.some(u => u.endsWith(`/assets/result/${IDS[t]}.jpg`)));
    await page.evaluate(() => showResult());
    await page.waitForFunction(() => { const i = document.getElementById('resultImg'); return i.complete && i.naturalWidth > 0; });
    const img = await page.$eval('#resultImg', i => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight, alt: i.alt }));
    ok(`[${dev}] 結果${t + 1} 結果画像（縦長）表示`, img.src === `assets/result/${IDS[t]}.jpg` && img.w === 1080 && img.h === 1350 && img.alt.includes(NAMES[t]), JSON.stringify(img));
    ok(`[${dev}] 結果${t + 1} 画像系 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
    if (dev === 'iphone') await page.screenshot({ path: `${OUT}/${dev}-result-img-${IDS[t]}.png`, fullPage: true });
    await page.close();
  }
}
// 共有ページの OGP は正式画像
for (let t = 0; t < 5; t++) {
  const sp = await openScreen('pc', `${BASE}/s/${IDS[t]}`);
  const im = await sp.$eval('meta[property="og:image"]', m => m.content);
  ok(`共有${t + 1} OGP は正式画像（og/final）`, im.startsWith(`https://mamiyoband-live.web.app/og/final/${IDS[t]}.jpg?v=`), im);
  await sp.close();
}

// ── 削除した部品が残っていない
{
  const page = await openScreen('iphone', BASE + '/');
  await page.evaluate(() => { result = 0; showResult(); });
  const gone = await page.evaluate(() => ['copyPost', 'saveImg', 'savehint', 'skipStage'].filter(id => document.getElementById(id)));
  ok('削除した部品（FBコピーボタン・画像を保存・スキップ）が残っていない', gone.length === 0, gone.join());
  const fns = await page.evaluate(() => ['copyFacebookPost', 'copyText', 'saveImage'].filter(f => typeof window[f] === 'function'));
  ok('削除した関数が残っていない', fns.length === 0, fns.join());
  ok('スキップのCSSが残っていない', !(await page.content()).includes('skip-stage'));
  const btns = await page.$$eval('#result button, #result a.primary, #result a.ticketbtn', bs => bs.map(b => b.id || b.textContent.trim()));
  ok('結果画面のボタンは チケット・FB・LINE・X・もう一度 のみ', JSON.stringify(btns) === JSON.stringify(['ticket', 'fb', 'line', 'xshare', 'again']), JSON.stringify(btns));
  await page.close();
}

// ── 結果発表の演出（スキップなし・約2.2秒で自動で閉じる・Escで閉じる）
for (const dev of ['pc', 'iphone']) {
  const page = await openScreen(dev, BASE + '/');
  await page.click('#start');
  for (let q = 0; q < 5; q++) {
    await page.waitForFunction(i => document.getElementById('count').textContent === `${i + 1} / 5`, {}, q);
    if (q === 4) await page.evaluate(() => { const r = Math.random; let f = true; Math.random = () => f ? (f = false, 0.99) : r(); });
    await page.click('#choices button');
  }
  await page.waitForFunction(() => !document.getElementById('revealStage').classList.contains('hidden'));
  const t0 = Date.now();
  const st = await page.evaluate(() => ({ focus: document.activeElement.id, tab: document.getElementById('revealStage').getAttribute('tabindex'), btns: document.querySelectorAll('#revealStage button').length, outline: getComputedStyle(document.getElementById('revealStage')).outlineStyle }));
  ok(`[${dev}] 演出中のフォーカスは演出の要素`, st.focus === 'revealStage' && st.tab === '-1', JSON.stringify(st));
  ok(`[${dev}] 演出にボタンなし（スキップ削除）`, st.btns === 0);
  await page.waitForFunction(() => !document.getElementById('result').classList.contains('hidden'), { timeout: 4000 });
  const dt = Date.now() - t0;
  ok(`[${dev}] 演出は約2.2秒で自動で閉じる`, dt > 1700 && dt < 2900, dt + 'ms');
  ok(`[${dev}] 閉じたあとフォーカスは結果名`, await page.evaluate(() => document.activeElement.id === 'name' && !document.querySelector('main').inert));
  // Esc で閉じる
  await page.click('#again'); await page.click('#start');
  for (let q = 0; q < 5; q++) { await page.waitForFunction(i => document.getElementById('count').textContent === `${i + 1} / 5`, {}, q); await page.click('#choices button'); }
  await page.waitForFunction(() => !document.getElementById('revealStage').classList.contains('hidden'));
  const t1 = Date.now(); await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('result').classList.contains('hidden'), { timeout: 1000 });
  ok(`[${dev}] Escキーで演出を閉じる`, Date.now() - t1 < 1000);
  ok(`[${dev}] 演出 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
  await page.close();
}

// ── フッター：丸いアイコン（main の nav.social-icons と同じリンク）
{
  const EXPECT = [
    ['https://mamiyoband.com/', '公式サイト'], ['https://x.com/mamiyoband', 'X'], ['https://www.instagram.com/mamiyo145', 'Instagram'],
    ['https://youtube.com/@mamiyo-channel', 'YouTube'], ['https://lin.ee/IDsXHf4', 'LINE公式アカウント']];
  for (const [label, url] of [['トップ', BASE + '/'], ...IDS.map((id, i) => [`共有${i + 1}`, `${BASE}/s/${id}`])]) {
    for (const dev of ['iphone', 'small']) {
      const page = await openScreen(dev, url);
      const f = await page.evaluate(() => {
        const nav = document.querySelector('footer.footer nav.social-icons');
        if (!nav) return null;
        const links = [...nav.querySelectorAll('a')].map(a => { const cs = getComputedStyle(a), r = a.getBoundingClientRect(); return { href: a.href, target: a.target, rel: a.rel, aria: a.getAttribute('aria-label'), title: a.title, w: Math.round(r.width), h: Math.round(r.height), radius: cs.borderRadius, bg: cs.backgroundColor, color: cs.color, border: cs.borderTopColor, svg: !!a.querySelector('svg') }; });
        const foot = document.querySelector('footer.footer').innerText;
        const navBottom = nav.getBoundingClientRect().bottom;
        const credit = [...document.querySelectorAll('footer.footer p')].map(p => p.getBoundingClientRect().top);
        return { links, foot, below: credit.every(t => t >= navBottom) };
      });
      ok(`[${dev}] ${label} フッターのアイコン5つ`, !!f && f.links.length === 5);
      if (!f) { await page.close(); continue; }
      ok(`[${dev}] ${label} リンク先・target・rel・aria-label・title が旧版と同じ`, f.links.every((l, i) => l.href === EXPECT[i][0] && l.target === '_blank' && l.rel === 'noopener noreferrer' && l.aria === EXPECT[i][1] && l.title === EXPECT[i][1]), JSON.stringify(f.links.map(l => [l.href, l.aria])));
      ok(`[${dev}] ${label} 直径46pxの丸`, f.links.every(l => l.w === 46 && l.h === 46 && l.radius === '50%'), JSON.stringify(f.links.map(l => [l.w, l.h])));
      ok(`[${dev}] ${label} 白アイコン＋氷の青の縁／LINEは緑`, f.links.slice(0, 4).every(l => l.svg && l.color === 'rgb(255, 255, 255)' && l.border === 'rgb(140, 196, 238)') && f.links[4].bg === 'rgb(6, 199, 85)', JSON.stringify(f.links.map(l => [l.color, l.border, l.bg])));
      ok(`[${dev}] ${label} 「ファン制作・非公式」「制作：りゅうたんAI」がアイコンの下`, f.foot.includes('ファン制作・非公式 ／ お楽しみ診断') && f.foot.includes('制作：りゅうたんAI') && f.below);
      ok(`[${dev}] ${label} 横はみ出しなし`, !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
      if (dev === 'iphone' && (label === 'トップ' || label === '共有5')) await page.screenshot({ path: `${OUT}/footer-${label}.png`, fullPage: true });
      await page.close();
    }
  }
}

// ── 質問画面の写真：5人の顔が帯に入り、文字と重ならない（360/390/430/600px＋320px）
{
  // 元画像 final3.webp（864x405）上の顔の範囲（頭の上〜顎）
  const FACES = { 'ベース（左）': [105, 98, 168, 168], 'ランバー（キャップ）': [235, 20, 305, 88], 'ボーカル': [378, 95, 435, 152], 'ドラム（座り）': [518, 198, 590, 274], 'ギター（右）': [650, 60, 722, 128] };
  for (const w of [320, 360, 390, 430, 600, 1280]) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: 800, deviceScaleFactor: 1 });
    await page.goto(BASE + '/'); await page.click('#start');
    const r = await page.evaluate(F => {
      const qh = document.querySelector('.quizhead'), q = qh.getBoundingClientRect(), cs = getComputedStyle(qh);
      const W = q.width, H = q.height, sc = Math.max(W / 864, H / 405), left = (W - 864 * sc) / 2, top = parseFloat(cs.backgroundPositionY.split(',').pop());
      const txt = el => { const rg = document.createRange(); rg.selectNodeContents(el); const b = rg.getBoundingClientRect(); return [b.left - q.left, b.top - q.top, b.right - q.left, b.bottom - q.top]; };
      const texts = { 'Re:you': txt(qh.querySelector('b')), 'SAPPORO / 5 CHOICES': txt(qh.querySelector('span')) };
      const faces = Object.fromEntries(Object.entries(F).map(([k, [x1, y1, x2, y2]]) => [k, [left + x1 * sc, top + y1 * sc, left + x2 * sc, top + y2 * sc].map(v => Math.round(v))]));
      const qtop = document.getElementById('q').getBoundingClientRect();
      return { W, H, faces, texts, qBottom: qtop.bottom, posY: cs.backgroundPositionY };
    }, FACES);
    const inside = Object.entries(r.faces).filter(([, f]) => f[1] < 0 || f[3] > r.H || f[0] < 0 || f[2] > r.W).map(([k]) => k);
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const overl = [];
    for (const [k, f] of Object.entries(r.faces)) for (const [t, b] of Object.entries(r.texts)) if (hit(f, b)) overl.push(`${k}×${t}`);
    ok(`[${w}px] 質問画面の帯 高さ ${w <= 350 ? 150 : 170}px`, r.H === (w <= 350 ? 150 : 170), String(r.H));
    ok(`[${w}px] 5人の顔が帯の中に入る`, inside.length === 0, inside.join() + ' ' + JSON.stringify(r.faces));
    ok(`[${w}px] 「Re:you」「SAPPORO / 5 CHOICES」が顔に重ならない`, overl.length === 0, overl.join());
    ok(`[${w}px] 質問文が最初の画面（高さ ${w < 600 ? 'スマホ' : 'PC'}）に収まる`, r.qBottom <= (w < 600 ? 640 : 800), String(Math.round(r.qBottom)));
    if ([360, 390, 430, 600].includes(w)) await page.screenshot({ path: `${OUT}/quizhead-${w}.png`, clip: { x: 0, y: 0, width: w, height: 420 } });
    await page.close();
  }
}

// ── 結果カード（SUPPORT PASS なし）・ライブ情報の枠なし・シェアボタン横1列
for (const w of [320, 360, 390, 430, 600, 1280]) {
  const page = await openScreen(w < 600 ? 'iphone' : 'pc', BASE + '/');
  await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
  await page.evaluate(() => { result = 1; showResult(); });
  const r = await page.evaluate(() => {
    const card = document.querySelector('.resultcard'), last = card.lastElementChild;
    const cd = document.getElementById('countResult').getBoundingClientRect(), tk = document.getElementById('ticket').getBoundingClientRect();
    const btns = ['fb', 'line', 'xshare'].map(id => { const b = document.getElementById(id), z = b.getBoundingClientRect(); return { id, text: b.textContent, top: Math.round(z.top), h: Math.round(z.height), w: Math.round(z.width), clip: b.scrollWidth > b.clientWidth, lines: Math.round((z.height - parseFloat(getComputedStyle(b).paddingTop) - parseFloat(getComputedStyle(b).paddingBottom)) / parseFloat(getComputedStyle(b).lineHeight === 'normal' ? 18 : getComputedStyle(b).lineHeight)) }; });
    const label = document.getElementById('shareLabel');
    return { pass: !!document.querySelector('.pass'), gig: !!document.querySelector('#result .gig'), lastId: last.id, gap: Math.round(tk.top - cd.bottom), btns, label: label.textContent, labelBefore: label.getBoundingClientRect().bottom <= btns[0].top, event: !!document.querySelector('#intro .event .venue') };
  });
  ok(`[${w}px] SUPPORT PASS なし・カードは YOUR STYLE で終わる`, !r.pass && r.lastId === 'styleline', r.lastId);
  ok(`[${w}px] ライブ情報の枠なし・カウントダウンのすぐ下がチケット`, !r.gig && r.gap === 15, 'gap=' + r.gap);
  ok(`[${w}px] トップの日付・会場は残っている`, r.event);
  const oneRow = r.btns.every(b => b.top === r.btns[0].top);
  ok(`[${w}px] シェアボタン Facebook→LINE→𝕏 ${oneRow ? '横1列' : '2段'}`, oneRow && r.btns.map(b => b.text).join('|') === 'Facebook|LINE|𝕏' && r.btns.every(b => b.w === r.btns[0].w), JSON.stringify(r.btns.map(b => [b.text, b.w, b.top])));
  ok(`[${w}px] シェアボタン 文字切れ・折り返しなし・高さ44px以上`, r.btns.every(b => !b.clip && b.h >= 44 && b.h <= 50), JSON.stringify(r.btns.map(b => [b.text, b.h, b.clip])));
  ok(`[${w}px] 見出し「結果をシェア」がボタンの上`, r.label === '結果をシェア' && r.labelBefore);
  if ([360, 390, 430, 600].includes(w)) { const el = await page.$('#countResult'); const b = await el.boundingBox(); await page.screenshot({ path: `${OUT}/sharebar-${w}.png`, clip: { x: 0, y: Math.max(0, b.y - 260), width: w, height: 520 } }); }
  await page.close();
}

// ── シェアボタンは新しいタブで開く（本物の window.open）
for (const dev of ['pc', 'iphone']) {
  for (const [id, hosts] of [['fb', ['www.facebook.com']], ['line', ['line.me', 'www.line.me']], ['xshare', ['twitter.com', 'x.com']]]) {  // 右側はサービス側のリダイレクト先
    const page = await openScreen(dev, BASE + '/', { realOpen: true });
    await page.evaluate(() => { result = 2; showResult(); });
    const before = page.url();
    const seen = []; let tab = null;
    const h = t => { if (t.type() === 'page' && t !== page.target()) { seen.push(t.url()); if (hosts.some(h => t.url().startsWith('https://' + h + '/'))) tab = t; } };
    browser.on('targetcreated', h); browser.on('targetchanged', h);
    await page.click('#' + id);
    for (let i = 0; i < 40 && !tab; i++) await new Promise(r => setTimeout(r, 100));
    browser.off('targetcreated', h); browser.off('targetchanged', h);
    const first = seen.find(u => hosts.some(h => u.startsWith('https://' + h + '/'))) || seen.join(' ');
    if (tab) { const tp = await tab.page().catch(() => null); if (tp) await tp.close().catch(() => {}); }
    const st = await page.evaluate(() => ({ url: location.href, result: !document.getElementById('result').classList.contains('hidden'), name: document.getElementById('name').textContent }));
    ok(`[${dev}] ${id} 新しいタブで開く`, !!tab, first.slice(0, 70));
    ok(`[${dev}] ${id} 元のタブに結果が残る`, st.url === before && st.result && st.name === 'ライブ参加' && page._nav.length === 0, JSON.stringify(st));
    await page.close();
  }
  // 新しいタブから元のタブを操作できない（opener を切っている）
  {
    const page = await openScreen(dev, BASE + '/', { realOpen: true });
    const tP = browser.waitForTarget(t => t.type() === 'page' && t.url().endsWith('/s/mbb'), { timeout: 5000 });
    await page.evaluate(() => openShare(location.origin + '/s/mbb'));
    const tp = await (await tP).page();
    await tp.waitForFunction(() => document.readyState === 'complete');
    ok(`[${dev}] 新しいタブの window.opener は null`, await tp.evaluate(() => window.opener === null));
    await tp.close(); await page.close();
  }
  // ポップアップがブロックされた場合 → 今のタブで開く
  for (const [id, pre] of [['fb', 'https://www.facebook.com/sharer/sharer.php?u='], ['line', 'https://line.me/R/share?text='], ['xshare', 'https://twitter.com/intent/tweet?text=']]) {
    const page = await openScreen(dev, BASE + '/', { realOpen: true });
    await page.evaluate(() => { window.open = () => null; result = 2; showResult(); });
    await page.click('#' + id); await new Promise(r => setTimeout(r, 400));
    ok(`[${dev}] ${id} ブロック時は今のタブで開く`, page._nav.length === 1 && page._nav[0].startsWith(pre), page._nav.join());
    ok(`[${dev}] ${id} ブロック時 JSエラーなし`, page._errors.length === 0, page._errors.join(' | '));
    await page.close();
  }
}
// ── 使っていない仮画像は公開フォルダに無い
ok('release/og/provisional が無い', (await status(`${BASE}/og/provisional/top.jpg`)) === 404);
ok('正式画像 og/final は配信される', (await status(`${BASE}/og/final/top.jpg`)) === 200);

// ── 「一般」→「ライブ参加」（チケット案内も含め release/ に「一般」を残さない）
{
  const page = await openScreen('iphone', BASE + '/');
  await page.evaluate(() => { result = 2; showResult(); });
  const r = await page.evaluate(() => ({ name: document.getElementById('name').textContent, note: document.querySelector('.ticketnote').textContent, alt: document.getElementById('resultImg').alt, img: document.getElementById('resultImg').getAttribute('src') }));
  ok('結果画面の診断名は「ライブ参加」', r.name === 'ライブ参加' && r.alt.includes('「ライブ参加」') && r.img === 'assets/result/audience.jpg', JSON.stringify(r));
  ok('チケット案内も「ライブ参加」', r.note === 'ボラスタ・オンラインボラスタライブ参加・全力応援の詳細はPeatixへ', r.note);
  const nw = await page.evaluate(() => [...document.querySelectorAll('.ticketnote .phrase')].map(e => { const z = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return z.left >= p.left - 1 && z.right <= p.right + 1 && z.height < 24; }));
  ok('チケット案内は1行ずつ収まる（iPhone幅）', nw.every(Boolean), JSON.stringify(nw));
  {
    const sm = await openScreen('small', BASE + '/');
    await sm.evaluate(() => { result = 2; showResult(); });
    const nw2 = await sm.evaluate(() => [...document.querySelectorAll('.ticketnote .phrase')].map(e => { const z = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return z.left >= p.left - 1 && z.right <= p.right + 1 && z.height < 24; }));
    ok('チケット案内は1行ずつ収まる（320px幅）', nw2.every(Boolean), JSON.stringify(nw2));
    await sm.close();
  }
  for (const f of ['/', '/s/volunteer', '/s/online', '/s/audience', '/s/cheer', '/s/mbb']) ok(`release${f} に「一般」が無い`, !(await (await fetch(BASE + f)).text()).includes('一般'));
  const sp = await openScreen('iphone', `${BASE}/s/audience`);
  const t = await sp.evaluate(() => ({ title: document.title, h2: document.querySelector('h2').textContent, body: document.body.innerText }));
  ok('共有ページ（/s/audience のまま）の title・見出しが「ライブ参加」', t.title === '札幌ライブ応援診断 | ライブ参加' && t.h2 === 'ライブ参加' && !t.body.includes('一般'), JSON.stringify({ title: t.title, h2: t.h2 }));
  await sp.close(); await page.close();
}

// ── Facebook：クリックの中でコピー → 新しいタブ／コピーできないときは手で
for (const dev of ['iphone', 'small']) {
  const ctx = browser.defaultBrowserContext();
  await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write']).catch(e => console.log('perm:', e.message));
  const page = await openScreen(dev, BASE + '/');
  await page.evaluate(() => { result = 3; showResult();
    window.__order = []; const ex = document.execCommand.bind(document), wo = window.open;
    document.execCommand = c => { const r = ex(c); window.__order.push('copy:' + r); return r; };
    window.open = (u, t) => { window.__order.push('open'); return wo(u, t); }; });
  await page.click('#fb'); await new Promise(r => setTimeout(r, 300));
  const st = await page.evaluate(async () => ({ order: window.__order, clip: (await navigator.clipboard.readText()).replace(/\r\n/g, '\n'), expect: fbPost(), hint: document.getElementById('fbhint').textContent }));
  ok(`[${dev}] FB コピーしてから新しいタブを開く`, JSON.stringify(st.order) === '["copy:true","open"]', JSON.stringify(st.order));
  ok(`[${dev}] FB クリップボードに投稿文（結果名・共有URL入り）`, st.clip === st.expect && st.clip.includes('「全力応援」') && st.clip.endsWith('/s/cheer.html'), st.clip.split('\n').at(-1));
  ok(`[${dev}] FB ボタンの下の案内文`, st.hint === '投稿文は自動でコピーされます。Facebookの投稿欄に貼り付けてください', st.hint);
  const pos = await page.evaluate(() => { const b = document.querySelector('.sharebar').getBoundingClientRect(), h = document.getElementById('fbhint').getBoundingClientRect(), f = document.getElementById('fb').getBoundingClientRect(); return { below: h.top >= b.bottom && h.top - b.bottom < 20, fs: parseFloat(getComputedStyle(document.getElementById('fbhint')).fontSize), lines: [...document.querySelectorAll('#fbhint .phrase')].map(e => e.getBoundingClientRect().height < 24 && e.getBoundingClientRect().right <= h.right + 1) }; });
  ok(`[${dev}] FB 案内文はシェアボタンのすぐ下・小さい文字・1句ずつ収まる`, pos.below && pos.fs <= 12 && pos.lines.every(Boolean), JSON.stringify(pos));
  await page.screenshot({ path: `${OUT}/${dev}-fb-copied.png` });
  await page.close();

  // コピーできない環境（アプリ内ブラウザ想定）
  const p2 = await openScreen(dev, BASE + '/');
  await p2.evaluate(() => { result = 3; showResult(); document.execCommand = () => false; Object.defineProperty(navigator, 'clipboard', { value: undefined }); });
  await p2.click('#fb'); await new Promise(r => setTimeout(r, 300));
  const m = await p2.evaluate(() => { const ta = document.getElementById('fbText'), go = document.getElementById('fbGo'); return { shown: !document.getElementById('manualCopy').classList.contains('hidden'), text: ta.value, expect: fbPost(), sel: ta.selectionEnd - ta.selectionStart, go: go.href, target: go.target, rel: go.rel, hint: document.getElementById('fbhint').textContent, fs: parseFloat(getComputedStyle(ta).fontSize), w: document.documentElement.scrollWidth <= innerWidth }; });
  ok(`[${dev}] FB コピー失敗時は投稿文を表示（全選択）`, m.shown && m.text === m.expect && m.sel === m.text.length && m.hint.startsWith('自動でコピーできませんでした'), JSON.stringify({ shown: m.shown, sel: m.sel, hint: m.hint }));
  ok(`[${dev}] FB コピー失敗時は自動で移動せず、ボタンから新しいタブ`, p2._nav.length === 0 && m.go === 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(`${BASE}/s/cheer.html`) && m.target === '_blank' && m.rel === 'noopener noreferrer', p2._nav.join());
  ok(`[${dev}] FB 手動コピー欄 16px（iPhoneで拡大しない）・横はみ出しなし`, m.fs === 16 && m.w);
  await p2.screenshot({ path: `${OUT}/${dev}-fb-manual.png`, fullPage: true });
  await p2.evaluate(() => { result = 1; showResult(); });
  ok(`[${dev}] 別の結果を出すと手動コピー欄は閉じ、案内文は元に戻る`, await p2.evaluate(() => document.getElementById('manualCopy').classList.contains('hidden') && document.getElementById('fbhint').textContent === '投稿文は自動でコピーされます。Facebookの投稿欄に貼り付けてください'));
  ok(`[${dev}] FB JSエラーなし`, page._errors.length === 0 && p2._errors.length === 0, [...page._errors, ...p2._errors].join(' | '));
  await p2.close();
}

// ── ライブチケットのボタン：スタート画面と結果画面で同じ新デザイン
for (const dev of ['pc', 'iphone', 'android', 'small']) {
  const page = await openScreen(dev, BASE + '/');
  const look = id => { const a = document.getElementById(id), cs = getComputedStyle(a), r = a.getBoundingClientRect(), l = a.querySelector('.tk-label').getBoundingClientRect(); return { cls: a.className, text: a.textContent, href: a.href, target: a.target, rel: a.rel, bgImg: cs.backgroundImage, border: cs.borderTopStyle + ' ' + cs.borderTopColor, radius: cs.borderTopLeftRadius, h: Math.round(r.height), w: Math.round(r.width), oneLine: l.height < 26, inside: r.left >= 0 && r.right <= innerWidth }; };
  const top = await page.evaluate(look, 'ticketTop');
  const near = await page.evaluate(() => { const e = document.querySelector('#intro .event').getBoundingClientRect(), t = document.getElementById('ticketTop').getBoundingClientRect(); return Math.round(t.top - e.bottom); });
  const start = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('start')); return s.backgroundImage; });
  const over1 = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  await page.evaluate(() => { result = 0; showResult(); });
  const res = await page.evaluate(look, 'ticket');
  const over2 = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(`[${dev}] スタート画面にチケットボタン（日付・会場のすぐ下）`, near >= 0 && near <= 24, 'gap=' + near);
  ok(`[${dev}] チケット 行き先 Peatix・新しいタブ（2つとも）`, [top, res].every(x => x.href === 'https://peatix.com/event/5183023' && x.target === '_blank' && x.rel === 'noopener noreferrer'));
  ok(`[${dev}] チケット 文言「🎫 ライブチケットを買う（Peatix）」（2つとも同じ）`, top.text === res.text && top.text === '🎫ライブチケットを買う（Peatix）↗', top.text);
  ok(`[${dev}] チケット 枠線だけのボタン（赤い塗りの診断スタートと別の形）`, [top, res].every(x => x.cls === 'ticketbtn' && x.bgImg === 'none' && x.border.startsWith('solid') && x.radius === '999px') && start.includes('gradient'), JSON.stringify([top.bgImg, top.radius, start.slice(0, 30)]));
  ok(`[${dev}] チケット 見た目が2つで同じ（高さ・幅）`, top.h === res.h && Math.abs(top.w - res.w) <= 1, JSON.stringify([top.h, top.w, res.h, res.w]));
  ok(`[${dev}] チケット 文言1行・画面内・横はみ出しなし`, top.oneLine && res.oneLine && top.inside && res.inside && !over1 && !over2, JSON.stringify([top.oneLine, res.oneLine, top.w]));
  if (dev === 'iphone' || dev === 'small') { await page.evaluate(() => show('intro')); await page.screenshot({ path: `${OUT}/${dev}-intro.png`, fullPage: true }); }
  await page.close();
}

// ── キャッシュ設定（firebase.json）：/ と /s/〜 も no-cache、画像は1日
{
  const { readFileSync } = await import('node:fs');
  const H = JSON.parse(readFileSync(ROOT + '/../firebase.json', 'utf8')).hosting.headers;
  const get = src => H.find(h => h.source === src)?.headers.find(x => x.key === 'Cache-Control')?.value;
  ok('firebase.json：/ は no-cache', get('/') === 'no-cache');
  ok('firebase.json：/s/** は no-cache', get('/s/**') === 'no-cache');
  ok('firebase.json：**/*.html は no-cache のまま', get('**/*.html') === 'no-cache');
  ok('firebase.json：画像は1日キャッシュのまま', get('**/*.@(webp|jpg|png)') === 'public, max-age=86400');
}

// ── githack と同じ配信（サブフォルダ・.html 付き・cleanUrls なし）
{
  const PRE = '/RyutanCAMP/mamiyo-band-quiz/0000000/release', GP = 8803, GB = `http://127.0.0.1:${GP}${PRE}`;
  const gs = await serve(ROOT, GP, { clean: false, prefix: PRE });
  for (let t = 0; t < 5; t++) {
    const page = await openScreen('iphone', GB + '/index.html');
    await page.evaluate(v => { result = v; showResult(); }, t);
    await page.click('#line'); await new Promise(r => setTimeout(r, 300));
    const u = new URL(page._nav[0]).searchParams.get('text').split('\n').at(-1);
    ok(`[githack形式] 結果${t + 1} 共有URL`, u === `${GB}/s/${IDS[t]}.html`, u);
    ok(`[githack形式] 結果${t + 1} 共有先が404にならない`, await status(u) === 200);
    const sp = await openScreen('iphone', u);
    await Promise.all([sp.waitForNavigation({ waitUntil: 'load' }), sp.click('a.primary[href="../index.html"]')]);
    ok(`[githack形式] 結果${t + 1} 共有ページから診断へ戻る`, await sp.evaluate(() => !document.getElementById('intro').classList.contains('hidden')), sp.url());
    await sp.close(); await page.close();
  }
  gs.close();
}

browser.disconnect(); srv.close();
const fail = results.filter(r => !r.pass);
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
console.log(`\n合計 ${results.length} 件 / 合格 ${results.length - fail.length} / 不合格 ${fail.length}`);
process.exit(fail.length ? 1 : 0);
