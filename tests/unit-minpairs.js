// r と l、b と v：入れかえても別の単語にならない位置（reveal など）は合格、意味が変わる位置（vote→boat など）は不合格
const fs=require('fs'),vm=require('vm');const R=require('path').join(__dirname,'..','app')+'/';
const ctx={window:{},console,setTimeout,Promise,fetch:async(u)=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(R+u,'utf8')),text:async()=>fs.readFileSync(R+u,'utf8')})};ctx.window=ctx;vm.createContext(ctx);
vm.runInContext(fs.readFileSync(R+'js/voice.js','utf8')+';this.Voice=Voice;',ctx);
const V=ctx.Voice||ctx.window.Voice; const T=JSON.parse(fs.readFileSync(R+'dict/minpairs.json'));
const mk=(phs,errs,heard)=>({phones:phs.map((p,i)=>errs[i]?{ph:p,heard:errs[i],gop:-5}:{ph:p,heard:p,gop:-0.5}),heard});
// reveal を「リビール」：R→L, V→B
let r=mk(['R','IH','V','IY','L'],{0:'L',2:'B'},['L','IH','B','IY','L']);
let d=V.decide(r,'strict',T['reveal']); console.log('reveal(L,B)', d.pass, JSON.stringify(d.reasons), 'soft', d.soft.length, V.assess(r,null,d).findings.map(f=>f.code+':'+f.level).join(','));
d=V.decide(r,'strict',null); console.log('reveal 表なし', d.pass);
r=mk(['V','OW','T'],{0:'B'},['B','OW','T']); d=V.decide(r,'strict',T['vote']); console.log('vote→boat', d.pass, JSON.stringify(d.reasons));
r=mk(['R','EY','T'],{0:'L'},['L','EY','T']); d=V.decide(r,'strict',T['rate']); console.log('rate→late', d.pass);
r=mk(['R','IH','V','IY','L'],{},['R','IH','V','IY','L']); d=V.decide(r,'strict',T['reveal']); console.log('reveal 正しい', d.pass);
// 聞き取れる語として許す範囲（暗い L・語末の子音・s/sh）と、許さないもの（ほとんど聞こえない）
(async () => {
  const P = { fail: ['F', 'EY', 'L'], feel: ['F', 'IY', 'L'], sail: ['S', 'EY', 'L'], reveal: ['R', 'IH', 'V', 'IY', 'L'], crucial: ['K', 'R', 'UW', 'SH', 'AH', 'L'], resolve: ['R', 'IH', 'Z', 'AA', 'L', 'V'] };
  const run = (w, heard) => V.decide({ phones: P[w].map((p) => ({ ph: p, heard: p, gop: -1 })), heard: heard ? heard.split(' ') : [] }, 'strict', T[w]).pass;
  const cases = [['reveal', 'L IY B IH', true], ['reveal', 'DH IY B IH', true], ['crucial', 'K AH S AH', true], ['resolve', 'L IY Z AH', true],
    ['fail', 'EY', true], ['fail', 'SH EY', true], ['fail', 'V EY', true], ['fail', 'EH', true], ['fail', 'F EY L', true], ['feel', 'IY', true],
    ['fail', '', false], ['fail', 'R', false], ['fail', 'AA', false], ['sail', 'EY', false],
    ['reveal', 'IY', false], ['reveal', '', false], ['reveal', 'IY IY', false], ['resolve', 'AH', false], ['crucial', 'K', false]];
  const bad = cases.filter(([w, h, want]) => run(w, h) !== want);
  console.log('聞き取りの範囲:', bad.length ? 'NG ' + JSON.stringify(bad) : 'OK');
})();
// fail を「エイ」だけ（f も l も まったく当てはまらない）→ 不合格
{ const r = { phones: [{ ph: 'F', heard: '', gop: -9 }, { ph: 'EY', heard: 'EY', gop: -0.5 }, { ph: 'L', heard: '', gop: -9 }], heard: ['EY'] };
  console.log('fail を「エイ」だけ（f・l が当てはまらない）:', V.decide(r, 'strict', T.fail).pass === false ? 'OK（不合格）' : 'NG'); }
