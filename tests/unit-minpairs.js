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
