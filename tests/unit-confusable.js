// 4択：似た意味の単語を ほかの選択肢に出さない／書きのテスト：別解がある単語は2文字目も見せる（表の中身の確認）
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = path.join(__dirname, '..', 'app');
const ctx = { window: {}, console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(R, 'js/inflect.js'), 'utf8') + ';this.Inflect=Inflect;', ctx);
const I = ctx.Inflect, C = JSON.parse(fs.readFileSync(path.join(R, 'dict/confusable.json'), 'utf8'));
const conf = (w) => new Set(((C[w] && C[w].x) || []).concat((C[w] && C[w].two) || []));
const issues = [];
for (const [f, per] of [['words-752.json', 25], ['words-advanced.json', 27]]) {
  const W = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); const info = (w) => W.find((x) => x.word === w) || { meaning: '', ex: [] };
  let qs = 0, short = 0, hit = 0;
  for (let L = 0; L < 30; L++) {
    const pool = W.slice(L * per, L * per + per).map((x) => x.word);
    for (const w of pool) for (let k = 0; k < 5; k++) {
      const ex = info(w).ex[k % Math.max(1, info(w).ex.length)] || { noEx: true };
      const o = I.pickOthers({ w, ex }, pool, info, 3, Math.random, conf(w)); qs++;
      if (o.length < 3) short++;
      if (o.some((x) => conf(w).has(x))) hit++;
    }
  }
  console.log(f, '：出題', qs, '回／似た意味の単語が選択肢に出た', hit, '回／選択肢が3つ そろわない', short, '回');
  if (short) issues.push(f + ' 選択肢が足りない');
}
const two = Object.keys(C).filter((w) => C[w].two);
console.log('2文字目を見せる単語:', two.length, '語（例：' + two.slice(0, 8).map((w) => w + '→' + C[w].two[0]).join('、') + '）');
['achieve', 'theme', 'method'].forEach((w) => { if (!(C[w] && C[w].two)) issues.push(w + ' が2文字目の対象になっていない'); });
console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
