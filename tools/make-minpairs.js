// r と l、b と v の「意味が変わる取りちがえ」の表を作る（app/dict/minpairs.json）
// 単語リストの単語ごとに、発音（判定に使う並び）の r・l・b・v を1つ入れかえたとき、辞書にある別の単語になるものだけを書き出す。
// 例：light → right（ある）、very → berry（ある）、reveal → leveal（ない）
// 判定では、表にある入れかえだけを「意味が変わる」として不合格にし、ほかは助言だけにする。
// 使い方：node tools/make-minpairs.js 単語リスト.json …（{ word } の配列。単語シートを書き出したもの）
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..', 'app');
const ctx = { window: {}, console, setTimeout, clearTimeout, Promise, fetch: async (u) => ({ ok: true, text: async () => fs.readFileSync(path.join(ROOT, u), 'utf8') }) };
ctx.window = ctx; vm.createContext(ctx);
['js/kit-shim.js', 'js/g2p.js', 'js/pron.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n;this.Pron = typeof Pron !== "undefined" ? Pron : this.Pron; this.G2P = typeof G2P !== "undefined" ? G2P : this.G2P;', ctx));
// 辞書のふつうの単語の発音（強勢の数字なし）
const ALL = new Map();
fs.readdirSync(path.join(ROOT, 'dict/pron')).forEach((f) => fs.readFileSync(path.join(ROOT, 'dict/pron', f), 'utf8').split('\n').forEach((line) => {
  const [w, syll, prons] = line.split('\t'); if (!w || !prons) return;
  if (!syll || /['.]/.test(w)) return; // 音節の区切りがない語（人名などの固有名詞）・短縮形は、ふつうの単語として数えない
  prons.split(';').forEach((p) => { const k = p.trim().replace(/\d/g, ''); if (!ALL.has(k)) ALL.set(k, w); });
}));
const SWAP = { R: 'L', L: 'R', B: 'V', V: 'B' };
(async () => {
  const words = new Set();
  process.argv.slice(2).forEach((f) => JSON.parse(fs.readFileSync(f, 'utf8')).forEach((x) => words.add(x.word)));
  const out = {}; let n = 0, hit = 0;
  for (const w of [...words].sort()) {
    const a = await ctx.Pron.analyze(w);
    if (!a || !a.phon) continue;
    const ph = a.phon.phones.map((p) => p.replace(/\d/g, ''));
    const pairs = [];
    ph.forEach((p, i) => {
      if (!SWAP[p]) return;
      const s = ph.slice(); s[i] = SWAP[p]; const k = s.join(' ');
      if (ALL.has(k) && ALL.get(k) !== w.toLowerCase()) pairs.push({ i, ph: p, word: ALL.get(k) });
    });
    out[w] = { p: ph.join(' '), m: pairs.map((x) => x.i), w: pairs.map((x) => x.word) };
    n++; if (pairs.length) hit++;
  }
  fs.writeFileSync(path.join(ROOT, 'dict/minpairs.json'), JSON.stringify(out));
  console.log(`${n}語（r・l・b・v の入れかえで別の単語になるもの：${hit}語）`);
  ['reveal', 'light', 'very', 'vote', 'rule', 'believe', 'private property', 'arrive', 'library'].forEach((w) => out[w] && console.log(' ', w, '|', out[w].p, '|', out[w].m.length ? out[w].m.map((i, k) => `${out[w].p.split(' ')[i]}@${i}→${out[w].w[k]}`).join(', ') : '入れかえても別の単語にならない'));
})();
