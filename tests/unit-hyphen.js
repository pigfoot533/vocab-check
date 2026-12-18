// 手書き：大文字・ハイフンのある語（AI-equipped など）が正しく読めるか
// 手本の線をそのままマスに入れて、check（書く練習）と candidates（書きのテスト）を確かめる
const { chromium } = require('playwright');
const path = require('path');
const issues = []; const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setContent('<div id="bx"></div>');
  await p.addScriptTag({ path: path.join(__dirname, '../app/js/hw.js') });
  const run = (o) => p.evaluate((o) => {
    const H = eval('HW'), { GUIDE, UNIT, ASPECT } = H;
    const toBox = (v) => v.map((st) => st.map(([x, y]) => [x * UNIT / ASPECT + 0.1, y * UNIT + GUIDE.top]));
    const shape = (ch) => (ch === '-' ? [[[0.15, 0.49], [0.35, 0.49], [0.55, 0.5]]] : toBox((/[A-Z]/.test(ch) ? H._UPPER : H._BASE)[ch.toLowerCase()][0]));
    const el = document.getElementById('bx'); el.innerHTML = '';
    const bx = new H.Boxes(el, { count: o.count || o.write.length, fixed: o.fixed || {}, prefilled: o.prefilled });
    o.write.split('').forEach((ch, i) => { if (ch !== ' ' && !bx.cells[i].fixed) bx.cells[i].strokes = shape(ch); });
    const ck = bx.check(o.word), cands = bx.candidates(o.word, 4).map((c) => c.text);
    return { ok: ck.ok, text: ck.text, read: bx.read().text, cands, right: cands.some((t) => H.letters(t) === H.letters(o.word)) };
  }, o);
  // 書く練習（ステップ3）：ハイフンのマスは記号として入っている。大文字 A・I を書く
  const fixedHy = {}; 'AI-equipped'.split('').forEach((ch, k) => { if (!/[a-z]/i.test(ch)) fixedHy[k] = ch; });
  const cases = [
    ['書く練習：AI（大文字）', { word: 'AI-equipped', write: 'AI-equipped', fixed: fixedHy }, (r) => r.ok],
    ['書く練習：ai（小文字）', { word: 'AI-equipped', write: 'ai-equipped', fixed: fixedHy }, (r) => r.ok],
    ['テスト：A は入っている・ハイフンも書く', { word: 'AI-equipped', write: 'AI-equipped', count: 13, prefilled: 'A' }, (r) => r.right],
    ['テスト：ハイフンなしで続けて書く', { word: 'AI-equipped', write: 'AIequipped', count: 13, prefilled: 'A' }, (r) => r.right],
    ['テスト：ハイフンの所を空ける', { word: 'AI-equipped', write: 'AI equipped', count: 13, prefilled: 'A' }, (r) => r.right],
    ['これまでどおり：nuclear arms', { word: 'nuclear arms', write: 'nuclear arms', count: 14, prefilled: 'n' }, (r) => r.right],
    ['これまでどおり：abandon', { word: 'abandon', write: 'abandon', fixed: {} }, (r) => r.ok],
  ];
  for (const [name, o, pass] of cases) {
    const r = await run(o);
    log(name, '→', pass(r) ? 'OK' : 'NG', JSON.stringify(r));
    if (!pass(r)) issues.push(name);
  }
  // 大文字の I（上下の横線が長い・一筆書き・少し傾く）を z と読まない。Z は z のまま
  const iz = await p.evaluate(() => {
    const H = eval('HW'), { GUIDE, UNIT, ASPECT } = H;
    const toBox = (v) => v.map((st) => st.map(([x, y]) => [x * UNIT / ASPECT + 0.1, y * UNIT + GUIDE.top]));
    const L = (x1, y1, x2, y2) => { const o = []; for (let i = 0; i <= 10; i++) o.push([x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10]); return o; };
    const sh = {
      I_wide: ['i', [L(0.1, 0, 0.9, 0), L(0.5, 0, 0.5, 2), L(0.1, 2, 0.9, 2)]],
      I_wider: ['i', [L(0.0, 0, 1.0, 0.05), L(0.5, 0.05, 0.5, 2), L(0.0, 2, 1.0, 1.95)]],
      I_slant: ['i', [L(0.1, 0.1, 0.9, 0), L(0.6, 0.05, 0.4, 2), L(0.0, 2, 0.8, 1.95)]],
      I_one: ['i', [L(0.2, 0, 0.8, 0).concat(L(0.8, 0, 0.5, 0), L(0.5, 0, 0.5, 2), L(0.5, 2, 0.2, 2), L(0.2, 2, 0.8, 2))]],
      Z: ['z', [L(0.1, 0, 0.9, 0), L(0.9, 0, 0.1, 2), L(0.1, 2, 0.9, 2)]],
      Z_slant: ['z', [L(0.15, 0, 0.9, 0), L(0.9, 0, 0.2, 2), L(0.1, 2, 0.95, 2)]],
      z: ['z', [L(0.1, 1, 0.9, 1), L(0.9, 1, 0.1, 2), L(0.1, 2, 0.9, 2)]],
    };
    return Object.keys(sh).map((k) => { const c = H.recognize(toBox(sh[k][1])); return { k, want: sh[k][0], got: c[0].ch, top: c.slice(0, 3).map((x) => x.ch + x.score.toFixed(2)).join(' ') }; });
  });
  iz.forEach((r) => { log('I と Z：', r.k, '→', r.got === r.want ? 'OK' : 'NG', r.top); if (r.got !== r.want) issues.push('I/Z ' + r.k); });
  log('ISSUES:', issues.length ? issues.join(' | ') : 'なし'); log('ERRORS:', errs.length ? errs.join(' | ') : 'なし'); await b.close();
})();
