// 抜き打ちテストの間隔：前回から3日たつまでは出ない（最短）。5日たったら必ず出る（最大）。その間は、出ない日もある
const API = 'http://localhost:8791';
const ev = async (js) => JSON.parse(await (await fetch(API + '/eval?js=' + encodeURIComponent(js))).text());
(async () => {
  const issues = [];
  const due = (gap, n = 300) => ev(`(function(){ const t=today_(); const d=new Date(new Date(t+'T00:00:00+09:00').getTime()-${gap}*86400000); const last=Utilities.formatDate(d,'Asia/Tokyo','yyyy-MM-dd');
    let k=0; for(let i=0;i<${n};i++){ const p={lessons:{1:{done:true,doneDay:last,words:[]}},pop:{history:[],lastDay:last,pending:null,remedial:null,round:0}}; if(popDue_(p)) k++; } return k; })()`);
  console.log('最大間隔・最短間隔（設定）:', await ev('[config_().popMaxGap, config_().popMinGap]'));
  for (const g of [1, 2, 3, 4, 5, 6]) {
    const k = await due(g); console.log(`前回から${g}日: 300回中 ${k}回 出た`);
    if (g >= 5 && k !== 300) issues.push(`${g}日でも必ず出ていない`);
    if (g < 5 && k === 300) issues.push(`${g}日で必ず出てしまう`);
    if (g < 3 && k !== 0) issues.push(`${g}日で出てしまう（最短3日）`);
    if (g >= 3 && g < 5 && k === 0) issues.push(`${g}日で一度も出ない`);
  }
  console.log('ISSUES:', issues.length ? issues.join(' | ') : 'なし');
})();
