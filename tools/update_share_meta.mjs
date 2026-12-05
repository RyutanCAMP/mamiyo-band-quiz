// OGP / X Card のメタ情報と公開URLを一括で書き換える。
//
//   node tools/update_share_meta.mjs                       … 既定の公開URLで更新
//   node tools/update_share_meta.mjs --site=https://xxx.web.app/   … 公開URLを変えるとき
//
// 画像の選び方：release/og/final/<id>.jpg（クロちゃんの正式画像）があればそれを使い、
// なければ release/og/provisional/<id>.jpg（仮画像）を使う。
// 画像URLには内容のハッシュ ?v=xxxxxxxx を付けるので、差し替え時に SNS のキャッシュが残りにくい。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DEFAULT_SITE = 'https://mamiyoband-live.web.app/';
const arg = process.argv.find(a => a.startsWith('--site='));
let SITE = arg ? arg.slice(7) : DEFAULT_SITE;
if (!SITE.endsWith('/')) SITE += '/';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REL = path.join(ROOT, 'release');
const SITE_NAME = 'マミヨバンド 札幌ライブ応援診断';
const EVENT = '2027.01.16 札幌 BESSIE HALL';

const PAGES = [
  { id: 'top', file: 'index.html', url: '', title: 'マミヨバンド 札幌ライブ応援診断',
    desc: '雪の札幌をめぐる5つの選択。あなたらしい応援のカタチを見つけよう。', alt: 'マミヨバンド札幌ライブ応援診断' },
  { id: 'volunteer', name: 'ボラスタ', catch: '一緒に、伝説を作る。' },
  { id: 'online', name: 'オンラインボラスタ', catch: '距離を超えて、力になる。' },
  { id: 'audience', name: '一般', catch: '音の中で、心を解き放つ。' },
  { id: 'cheer', name: '全力応援', catch: '好きという気持ちが、火を灯す。' },
  { id: 'mbb', name: 'MBB全力応援団長', catch: '氷を溶かす、奇跡の熱量。' },
].map(p => p.file ? p : {
  ...p, file: `s/${p.id}.html`, url: `s/${p.id}`,
  title: `私の応援タイプは「${p.name}」！`,
  desc: `${p.catch} あなたも診断してみよう！ ${EVENT}`,
  alt: `札幌ライブ応援診断の結果「${p.name}」`,
});

const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function image(id) {
  for (const kind of ['final', 'provisional']) {
    const rel = `og/${kind}/${id}.jpg`;
    const abs = path.join(REL, rel);
    if (existsSync(abs)) {
      const v = createHash('sha256').update(readFileSync(abs)).digest('hex').slice(0, 8);
      return { kind, url: `${SITE}${rel}?v=${v}` };
    }
  }
  throw new Error(`OGP image missing for ${id}`);
}

const report = [];
for (const p of PAGES) {
  const file = path.join(REL, p.file);
  let html = readFileSync(file, 'utf8');
  const img = image(p.id);
  const block = [
    `<meta name="description" content="${esc(p.desc)}">`,
    `<link rel="canonical" href="${SITE}${p.url}">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:locale" content="ja_JP">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${SITE}${p.url}">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.desc)}">`,
    `<meta property="og:image" content="${img.url}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(p.alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.desc)}">`,
    `<meta name="twitter:image" content="${img.url}">`,
    `<meta name="twitter:image:alt" content="${esc(p.alt)}">`,
  ].join('');
  // 既存の管理ブロックと、ばらばらに書かれた og:/twitter:/description を取り除いてから入れ直す
  html = html.replace(/<!--ogp-->[\s\S]*?<!--\/ogp-->/, '')
    .replace(/<meta (?:property="og:[^"]*"|name="twitter:[^"]*"|name="description")[^>]*>/g, '')
    .replace(/<link rel="canonical"[^>]*>/g, '')
    .replace(/(<\/title>)/, `$1<!--ogp-->${block}<!--/ogp-->`);
  // メイン画面の共有URLの起点
  html = html.replace(/const OFFICIAL='[^']*';/, `const OFFICIAL='${SITE}';`);
  writeFileSync(file, html);
  report.push(`${p.file.padEnd(18)} ${img.kind === 'final' ? '正式' : '仮  '}  ${img.url}`);
}
console.log(`公開URL: ${SITE}`);
console.log(report.join('\n'));
const prov = PAGES.filter(p => image(p.id).kind === 'provisional').map(p => p.id);
if (prov.length) console.log(`\n※ 仮画像のまま: ${prov.join(', ')}（正式画像は release/og/final/<id>.jpg に置いて再実行）`);
