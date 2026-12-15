// ノーマルコースのレッスン別単語リスト（ロイロノート提出用）を PDF にする
// 使い方：node tools/make-lesson-list.js [単語JSON] [出力PDF]
//   既定：tests/words-752.json → docs/ノーマルコース_レッスン別単語リスト.pdf
// レッスンの分け方はサーバー（gas/Code.gs の lessonSlice_）と同じ（リスト順・30レッスン・多い分は後ろのレッスンに）
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const src = process.argv[2] || path.join(root, 'tests/words-752.json');
const out = process.argv[3] || path.join(root, 'docs/ノーマルコース_レッスン別単語リスト.pdf');
const TOTAL = 30;

// gas/Code.gs の lessonSlice_ をそのまま使う
const code = fs.readFileSync(path.join(root, 'gas/Code.gs'), 'utf8');
const m = code.match(/function lessonSlice_\([\s\S]*?\n\}/);
const lessonSlice_ = new Function(m[0] + '; return lessonSlice_;')();

const all = JSON.parse(fs.readFileSync(src, 'utf8'));
if (all.some(w => w.lesson)) console.warn('注意：O列（レッスン）で決めた単語があります。この道具はそれを数えません');
const order = all.filter(w => !w.lesson);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const lessons = [];
let no = 0;
for (let n = 1; n <= TOTAL; n++) {
  const ws = lessonSlice_(order, TOTAL, n);
  lessons.push({ n, ws: ws.map(w => ({ no: ++no, word: w.word, meaning: w.meaning })) });
}
if (no !== order.length) throw new Error('語数が合いません：' + no + ' / ' + order.length);

const block = L => `
<section class="lesson">
  <h2>Lesson ${L.n}<span>（${L.ws.length}語）</span></h2>
  <table>
    <colgroup><col class="c-no"><col class="c-w"><col class="c-m"><col class="c-ck"></colgroup>
    <tr><th>#</th><th>英単語</th><th>意味</th><th>✓</th></tr>
    ${L.ws.map((w, i) => `<tr><td class="no">${i + 1}</td><td class="w">${esc(w.word)}</td><td class="m">${esc(w.meaning)}</td><td class="ck"></td></tr>`).join('')}
  </table>
</section>`;

const pages = [];
for (let i = 0; i < lessons.length; i += 2) pages.push(`<div class="page">${block(lessons[i])}${lessons[i + 1] ? block(lessons[i + 1]) : ''}</div>`);

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 10mm 9mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Noto Sans CJK JP", "Noto Sans JP", sans-serif; color: #111; }
.cover { page-break-after: always; padding: 8mm 6mm; }
.cover h1 { font-size: 22pt; margin: 0 0 4mm; }
.cover .sub { font-size: 11pt; color: #444; margin-bottom: 8mm; }
.cover h3 { font-size: 13pt; margin: 7mm 0 2mm; border-left: 5px solid #333; padding-left: 3mm; }
.cover ul { font-size: 11.5pt; line-height: 1.8; margin: 0; padding-left: 6mm; }
.cover table.idx { border-collapse: collapse; font-size: 10pt; margin-top: 2mm; }
.cover table.idx td { border: 1px solid #999; padding: 1.2mm 3mm; }
.page { display: flex; gap: 5mm; page-break-after: always; height: 276mm; }
.page:last-child { page-break-after: auto; }
.lesson { flex: 1; min-width: 0; }
h2 { font-size: 14pt; margin: 0 0 1.5mm; }
h2 span { font-size: 9pt; font-weight: normal; color: #555; margin-left: 2mm; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.6pt; }
th { background: #e8e8e8; font-size: 8.5pt; padding: 1mm; border: 1px solid #888; }
td { border: 1px solid #aaa; padding: 1.25mm 1.3mm; vertical-align: middle; line-height: 1.25; }
.c-no { width: 6mm; } .c-w { width: 30mm; } .c-ck { width: 6mm; }
td.no { text-align: center; color: #666; font-size: 8pt; }
td.w { font-weight: bold; font-size: 10.5pt; word-break: break-word; }
td.m { font-size: 8.6pt; }
</style></head><body>
<div class="cover">
  <h1>単語の冒険 ノーマルコース<br>レッスン別 単語リスト</h1>
  <div class="sub">アプリが使えない人のためのリストです（全${order.length}語・${TOTAL}レッスン）。単語はアプリのレッスンと同じです。</div>
  <h3>ロイロノートでの提出のしかた</h3>
  <ul>
    <li>1レッスンにつき <b>カード2枚</b> を提出します。
      <ul>
        <li>① <b>書く練習</b>：レッスンの単語を、それぞれ <b>4回</b> ずつ書いて写真に撮ったもの</li>
        <li>② <b>発音</b>：レッスンの単語を、それぞれ <b>1回</b> ずつ発音して録音したもの</li>
      </ul>
    </li>
    <li><b>1週間に7レッスン以上</b> 提出します（多くてもかまいません）。</li>
    <li>Lesson 1 から順番に進めてください。</li>
    <li>アプリが使えるようになったら、先生に伝えてください。続きのレッスンからアプリで進められます。</li>
  </ul>
  <h3>レッスンと単語の番号</h3>
  <table class="idx">${(() => {
    let r = '';
    for (let i = 0; i < 10; i++) {
      r += '<tr>' + [0, 10, 20].map(o => { const L = lessons[i + o]; return `<td>Lesson ${L.n}</td><td>${L.ws[0].word} 〜 ${L.ws[L.ws.length - 1].word}</td>`; }).join('') + '</tr>';
    }
    return r;
  })()}</table>
</div>
${pages.join('')}
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  // 1ページに収まらないレッスンがないか確かめる
  const over = await page.evaluate(() => [...document.querySelectorAll('.page')].map((p, i) => p.scrollHeight > p.clientHeight + 1 ? i + 1 : 0).filter(Boolean));
  if (over.length) console.warn('はみ出しているページ：', over.join(','));
  await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log('作成：' + path.relative(root, out) + '（' + lessons.map(L => L.ws.length).join(',') + '）');
})();
