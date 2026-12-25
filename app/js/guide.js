// 「勇者の手引き」：アプリの使い方を、映像のように自動で進むスライドで見せる（読み上げつき）
// Guide.open(cfg)：cfg はサーバーの設定（ログイン前は既定の値で表示）
const Guide = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function slides(c) {
    const g = { clear: c.goldClear ?? 10, replay: c.goldReplay ?? 5, replayMax: c.goldReplayMax ?? 2, login: c.goldLogin ?? 2, streak: c.goldStreak ?? 5, cost: c.gachaCost ?? 110 };
    const leave = c.leaveOk !== false, LN = c.lessonCount || 30;
    const dl = String((window.APP_CONFIG || {}).DEADLINE || '2027-01-14').split('-'), DL = `${Number(dl[1])}月${Number(dl[2])}日`; // 締切（app/config.js の DEADLINE） // レッスン数（設定シートの値）
    const limit = c.dailyLimit ?? 5, popN = c.popN ?? 15, popPass = c.popPass ?? 10, finN = c.finalN ?? 30, finPass = c.finalPass ?? 22;
    return [
      { scene: 'hero', title: '勇者の手引き', art: '<span class="g-big g-float">📜</span><span class="g-side g-float2">🧝</span>',
        lines: ['ことばの王国は、忘却の魔王に ことばを うばわれた！', '冬休みの あいだに ことばを 取りもどし、王国を 救おう。'],
        say: '勇者の手引き。ことばの王国は、忘却の魔王に、ことばを うばわれた。冬休みの あいだに、ことばを 取りもどし、王国を 救おう。' },
      { scene: 'ready', title: 'さいしょの 準備', art: '<span class="g-big">📱</span><span class="g-side g-pop">🎙️</span>',
        lines: ['① Safari で ひらき、共有ボタン →「ホーム画面に追加」', '② ホーム画面の アイコンから ひらいて、学校の アカウントで ログイン', '③ 村の「発音判定のAIを 準備しよう」で ダウンロード（Wi-Fi で）'],
        say: 'さいしょの 準備。サファリで ひらいて、ホーム画面に 追加。ホーム画面の アイコンから ひらいて、学校の アカウントで ログイン。村の画面で、発音判定の AI を、Wi-Fi で ダウンロードしよう。' },
      { scene: 'lesson', title: '1レッスンの 流れ（4ステップ）', art: '<span class="g-step">📜</span><span class="g-arrow">➜</span><span class="g-step">🎙️</span><span class="g-arrow">➜</span><span class="g-step">✍️</span><span class="g-arrow">➜</span><span class="g-step">⚔️</span>',
        lines: ['📜 呪文の書：例文の 空らんに 入る ことばを えらぶ', '🎙️ 詠唱：お手本を 聞いて、声に 出して 言う', '✍️ 刻印：石版に 書く（1回目は お手本あり、2回目は お手本なし）', '⚔️ 試練：意味を 見て 書く テスト。7割 正解で クリア。7割に とどかないときは、まちがえた ことばだけで 再試練（こちらは 全問 正解で クリア）', '⌨️ 試練・抜き打ちテストは、「✍️ 手書き」か「⌨️ タイピング」を えらべる（刻印は 手書きだけ）'],
        say: '1レッスンは 4つの ステップ。呪文の書では、例文の 空らんに 入る ことばを えらぶ。詠唱では、お手本を 聞いて、声に 出して 言う。刻印では、石版に 2回 書く。試練では、意味を 見て 書く テスト。7割 正解で クリアだ。7割に とどかないときは、まちがえた ことばだけで 再試練。再試練は、全問 正解で クリアだ。' },
      { scene: 'map', title: '冒険の すすめかた', art: '<span class="g-big">🗺️</span><span class="g-side g-float2">⭐</span>',
        lines: [`1日に ${limit}レッスンまで 進める。全部で ${LN}レッスン`, '冒険マップで、どこまで 進んだか 見られる', 'クリアした レッスン（★）を おすと、もう一度 取り組める'],
        say: `1日に ${limit}レッスンまで 進める。全部で ${LN}レッスン。冒険マップで、どこまで 進んだか 見られる。クリアした レッスンの 星を おすと、もう一度 取り組めるぞ。` },
      { scene: 'dragon', title: '抜き打ちテスト（忘却のドラゴン）', art: '<span class="g-big g-shake">🐉</span>',
        lines: ['レッスンを 始めるとき、ときどき ドラゴンが あらわれる！', `これまでの ことばから ${popN}問。${popPass}問 正解で 撃退`, '負けたら、まちがえた ことばで 修行してから 再戦', leave ? 'たたかいの 途中で やめても、次は 続きから たたかえる' : 'たたかいの 途中で やめると、次は 問題が 入れかわる'],
        say: `レッスンを 始めるとき、ときどき、忘却の ドラゴンが あらわれる。これまでの ことばから ${popN}問。${popPass}問 正解で 撃退だ。負けたら、まちがえた ことばで 修行してから 再戦しよう。` },
      { scene: 'gold', title: 'ゴールドを ためよう', art: '<span class="g-big g-spin">💰</span>',
        lines: [`レッスンを クリア：+${g.clear}G`, `クリアした レッスンに もう一度（2ステップ以上）：+${g.replay}G（1日${g.replayMax}回まで）`, `ログイン：+${g.login}G（1日1回）／ 5日 続けて ログイン：さらに +${g.streak}G`, '村の 上の「💰」で、いま 何ゴールド あるか 見られる'],
        say: `ゴールドを ためよう。レッスンを クリアすると ${g.clear}ゴールド。クリアした レッスンに もう一度 取り組むと ${g.replay}ゴールド。ログインすると ${g.login}ゴールド。5日 続けて ログインすると、さらに ${g.streak}ゴールド。` },
      { scene: 'gacha', title: `ガチャ（1回 ${g.cost}G）`, art: '<span class="g-big g-shake">🎁</span>',
        lines: ['村の「🎰 ガチャ」から まわせる。出る アイテムは この3つ', `<span class="g-item"><b>🔮 弱体化の魔法</b>（60%）：抜き打ちテストの 撃退ラインが 2問 下がる（${popN}問中${popPass}問 → ${Math.max(1, popPass - 2)}問）</span>`, '<span class="g-item"><b>🗡️ 覇者の剣</b>（30%）：1問 正解が 2問分の ダメージ</span>', '<span class="g-item"><b>🪶 隼の翼</b>（10%）：抜き打ちテストから 1回だけ にげられる</span>'],
        say: `ガチャは 1回 ${g.cost}ゴールド。弱体化の魔法は 60パーセント。撃退ラインが 2問 下がって、${Math.max(1, popPass - 2)}問に なる。覇者の剣は 30パーセント。1問 正解が 2問分に なる。隼の翼は 10パーセント。抜き打ちテストから 1回だけ にげられる。` },
      { scene: 'items', title: 'アイテムの 使いかた', art: '<span class="g-big">🐉</span><span class="g-side g-pop">🗡️</span>',
        lines: ['ドラゴンが あらわれたら、使う アイテムに ✅ を 入れて「たたかう」', '弱体化の魔法と 覇者の剣は、いっしょに 使える', '隼の翼は「にげる」ボタンで 使う（たたかいを 始める前だけ）', 'どの アイテムも、1回 使うと なくなる'],
        say: 'ドラゴンが あらわれたら、使う アイテムに チェックを 入れて、たたかう。弱体化の魔法と 覇者の剣は、いっしょに 使える。隼の翼は、にげる ボタンで 使う。どの アイテムも、1回 使うと なくなる。' },
      { scene: 'castle', title: '最終試験（魔王城）', art: '<span class="g-big">🏰</span><span class="g-side g-float">👑</span>',
        lines: [`${LN}レッスン 全部 クリアしたら、魔王城へ！`, `全部の ことばから ${finN}問。${finPass}問 正解で 合格`, `締切は ${DL}。毎日 少しずつ 進めよう`],
        say: `${LN}レッスン 全部 クリアしたら、魔王城へ。全部の ことばから ${finN}問。${finPass}問 正解で 合格だ。締切は ${DL}。毎日 少しずつ 進めよう。` },
      { scene: 'help', id: 'login', title: 'ログインできないとき', art: '<span class="g-big">🔑</span><span class="g-side g-pop">🆘</span>',
        lines: ['学校の アカウント（@aikogakuen.net）を えらぶ。自分の Gmail では 入れない', '「混んでいます」「通信できませんでした」→ 少し 待って「もう一度ためす」', '「通行証が無効」→ ⚙️設定 →「ログアウト」して、もう一度 ログイン', '画面が 白いまま・動かない → アプリを 完全に 閉じて（下から 上へ スワイプして 消す）ひらき直す', '「まだ このアプリを 使えません」や、それでも だめなとき → 画面を 先生に 見せる'],
        say: 'ログインできないとき。学校の アカウントを えらぼう。自分の ジーメールでは 入れない。混んでいます、と 出たら、少し 待って、もう一度 ためす。通行証が 無効、と 出たら、設定から ログアウトして、もう一度 ログイン。画面が 動かないときは、アプリを 完全に 閉じて、ひらき直そう。それでも だめなら、画面を 先生に 見せよう。' },
      { scene: 'update', id: 'update', title: '新しい版（アップデート）', art: '<span class="g-big g-spin">✨</span><span class="g-side g-float2">📱</span>',
        lines: ['アプリが 新しくなると、ひらいたときに 自動で 受け取る', '「✨ 新しい版が とどいた！」と 出たら「ひらき直す」を おす', '出ないときは、アプリを 完全に 閉じて ひらき直す（2回 くり返すと 確実）', 'それでも 古いときは ⚙️設定 →「最新の版にする」', '途中の レッスンや テストは 消えない。続きから できる'],
        say: '新しい版。アプリが 新しくなると、ひらいたときに 自動で 受け取る。新しい版が とどいた、と 出たら、ひらき直す、を おそう。出ないときは、アプリを 完全に 閉じて、ひらき直す。それでも 古いときは、設定の、最新の版にする、を おそう。途中の レッスンや テストは 消えないぞ。' },
      { scene: 'rule', title: '勇者の おきて', art: '<span class="g-big">🛡️</span>',
        lines: [leave ? 'レッスンや テストは、途中で やめても 続きから できる' : 'テストの 途中で 画面を はなれると、不正解に なる', 'かならず ホーム画面の アイコンから ひらく', '答えを 見たり、人に 書いてもらったりは しない', 'こまったら、先生に 相談しよう'],
        say: (leave ? '勇者の おきて。レッスンや テストは、途中で やめても 続きから できる。' : '勇者の おきて。テストの 途中で 画面を はなれると、不正解に なる。') + 'かならず ホーム画面の アイコンから ひらこう。こまったら、先生に 相談しよう。さあ、冒険の 始まりだ。' },
    ];
  }

  let state = null;
  function close() {
    if (!state) return;
    clearTimeout(state.timer); try { speechSynthesis.cancel(); } catch { /* なし */ }
    state.el.remove(); state = null;
  }
  function voice() {
    try { const vs = speechSynthesis.getVoices().filter((v) => /^ja/i.test(v.lang)); return vs[0] || null; } catch { return null; }
  }
  function show(i) {
    const S = state; if (!S) return;
    clearTimeout(S.timer); try { speechSynthesis.cancel(); } catch { /* なし */ }
    S.i = Math.max(0, Math.min(S.list.length - 1, i));
    const sl = S.list[S.i];
    S.el.querySelector('.g-stage').innerHTML = `<div class="g-scene g-${sl.scene}"><div class="g-art">${sl.art}</div></div>
      <div class="g-cap"><h3>${esc(sl.title)}</h3><ul>${sl.lines.map((l) => `<li>${/<span/.test(l) ? l : esc(l)}</li>`).join('')}</ul></div>`;
    S.el.querySelector('.g-bar').innerHTML = S.list.map((_, k) => `<i class="${k < S.i ? 'done' : k === S.i ? 'now' : ''}"><b style="animation-duration:${S.playing ? dur(sl) : 0}ms"></b></i>`).join('');
    S.el.querySelector('#gPlay').textContent = S.playing ? '⏸' : '▶';
    S.el.querySelector('#gNum').textContent = `${S.i + 1} / ${S.list.length}`;
    if (!S.playing) return;
    const next = () => { if (!state || !state.playing) return; if (S.i < S.list.length - 1) show(S.i + 1); else { S.playing = false; show(S.i); } };
    if (S.sound && window.speechSynthesis) {
      try {
        const u = new SpeechSynthesisUtterance(sl.say); u.lang = 'ja-JP'; u.rate = 1.0; const v = voice(); if (v) u.voice = v;
        u.onend = () => { S.timer = setTimeout(next, 900); };
        speechSynthesis.speak(u);
        S.timer = setTimeout(next, dur(sl) + 15000); // 読み上げが終わらないときの保険
        return;
      } catch { /* 読み上げできなければ時間で進む */ }
    }
    S.timer = setTimeout(next, dur(sl));
  }
  const dur = (sl) => Math.max(6500, sl.lines.join('').length * 120);
  function open(cfg = {}, startId) {
    close();
    const el = document.createElement('div'); el.className = 'guide';
    el.innerHTML = `<div class="g-box" role="dialog" aria-label="勇者の手引き">
      <div class="g-top"><span class="g-ttl">📜 勇者の手引き</span><span id="gNum"></span><button class="g-x" id="gClose" aria-label="閉じる">✕</button></div>
      <div class="g-bar"></div>
      <div class="g-stage"></div>
      <div class="g-ctl"><button id="gPrev">⏮</button><button id="gPlay">⏸</button><button id="gNext">⏭</button><button id="gSound" class="g-snd">🔊 読み上げ：オン</button></div>
    </div>`;
    document.body.appendChild(el);
    state = { el, list: slides(cfg), i: 0, playing: true, sound: true, timer: 0 };
    el.querySelector('#gClose').onclick = close;
    el.addEventListener('click', (e) => { if (e.target === el) close(); });
    el.querySelector('#gPrev').onclick = () => show(state.i - 1);
    el.querySelector('#gNext').onclick = () => show(state.i + 1);
    el.querySelector('#gPlay').onclick = () => { state.playing = !state.playing; show(state.i); };
    el.querySelector('#gSound').onclick = (e) => { state.sound = !state.sound; e.target.textContent = `🔊 読み上げ：${state.sound ? 'オン' : 'オフ'}`; show(state.i); };
    show(Math.max(0, state.list.findIndex((s) => s.id === startId)));
  }
  return { open, close, _slides: slides };
})();
if (typeof window !== 'undefined') window.Guide = Guide;
