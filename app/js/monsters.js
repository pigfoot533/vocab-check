// レッスンごとのモンスター（ステップ1「呪文の書」で たたかう相手）
// 6レッスンごとの地方に合わせて、1レッスンに1体。地方の最後（6・12・18・24・30）は 王冠をかぶった ボス
// 31レッスン目からは、また1体目から。深淵の世界（発展コース）では、名前の前に「深淵の」がつく
const Monsters = (() => {
  const K = '#2b1a08'; // 目・口の色
  const shadow = (rx = 78) => `<ellipse cx="95" cy="141" rx="${rx}" ry="9" fill="rgba(0,0,0,.35)"/>`;
  const eye = (x, y, r = 11, ry) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry || r * 1.3}" fill="${K}"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.5}" r="${r * 0.36}" fill="#fff"/>`;
  const eyes = (x1, x2, y, r, ry) => eye(x1, y, r, ry) + eye(x2, y, r, ry);
  const angry = (x1, x2, y, w = 14) => `<path d="M${x1 - w} ${y - 4} L${x1 + w * 0.7} ${y + 5} M${x2 + w} ${y - 4} L${x2 - w * 0.7} ${y + 5}" stroke="${K}" stroke-width="5" stroke-linecap="round"/>`;
  const glow = (x, y, c, r = 8) => `<circle cx="${x}" cy="${y}" r="${r + 4}" fill="${c}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x + 2}" cy="${y - 2}" r="${r * 0.35}" fill="#fff"/>`;
  const smile = (y, w = 17) => `<path d="M${95 - w} ${y} Q95 ${y + 13} ${95 + w} ${y}" stroke="${K}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const fangs = (y, x1 = 84, x2 = 106) => `<path d="M${x1 - 5} ${y} L${x1} ${y + 11} L${x1 + 5} ${y} Z M${x2 - 5} ${y} L${x2} ${y + 11} L${x2 + 5} ${y} Z" fill="#fff" stroke="${K}" stroke-width="1.5"/>`;
  const shine = (d) => `<path d="${d}" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".5"/>`;
  const S = (p) => `fill="${p.c}" stroke="${p.d}" stroke-width="5" stroke-linejoin="round"`;

  const DRAW = {
    slime: (p) => shadow() + `<path d="M15 135 C10 90 40 40 95 20 C150 40 180 90 175 135 Z" ${S(p)}/>` + shine('M40 70 C55 45 75 35 90 32') + eyes(70, 120, 90, 12) + smile(115),
    beast: (p) => shadow(70) + `<path d="M42 62 L36 14 L80 44 Z M148 62 L154 14 L110 44 Z" ${S(p)}/><path d="M48 58 L45 30 L68 47 Z M142 58 L145 30 L122 47 Z" fill="${p.a}"/>` +
      `<ellipse cx="95" cy="88" rx="64" ry="52" ${S(p)}/><ellipse cx="95" cy="112" rx="30" ry="21" fill="${p.a}" stroke="${p.d}" stroke-width="3"/>` +
      eyes(68, 122, 80, 10) + angry(68, 122, 64) + `<ellipse cx="95" cy="101" rx="9" ry="6" fill="${K}"/><path d="M85 118 Q95 125 105 118" stroke="${K}" stroke-width="4" fill="none"/>` + fangs(119, 86, 104),
    mushroom: (p) => shadow(60) + `<rect x="66" y="78" width="58" height="60" rx="22" fill="${p.a}" stroke="${p.d}" stroke-width="5"/>` +
      `<path d="M14 92 C14 22 176 22 176 92 C150 102 40 102 14 92 Z" ${S(p)}/><circle cx="55" cy="58" r="12" fill="#fff" opacity=".9"/><circle cx="100" cy="42" r="10" fill="#fff" opacity=".9"/><circle cx="140" cy="66" r="13" fill="#fff" opacity=".9"/><circle cx="85" cy="76" r="7" fill="#fff" opacity=".9"/>` +
      eyes(83, 107, 110, 6) + smile(124, 9),
    bat: (p) => shadow(46) + `<path d="M85 85 L12 42 Q28 70 8 96 Q34 88 40 114 Q58 94 85 104 Z M105 85 L178 42 Q162 70 182 96 Q156 88 150 114 Q132 94 105 104 Z" fill="${p.d}" stroke="${p.d}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M30 58 L80 88 M30 92 L80 96 M160 58 L110 88 M160 92 L110 96" stroke="${p.c}" stroke-width="2" opacity=".6"/>` +
      `<path d="M70 66 L66 36 L86 58 Z M120 66 L124 36 L104 58 Z" ${S(p)}/><circle cx="95" cy="90" r="34" ${S(p)}/>` + glow(82, 84, p.a, 7) + glow(108, 84, p.a, 7) + fangs(104, 88, 102),
    goblin: (p) => shadow(62) + `<rect x="150" y="30" width="12" height="95" rx="5" transform="rotate(18 156 78)" fill="#8a5a2b" stroke="${K}" stroke-width="3"/><ellipse cx="168" cy="38" rx="16" ry="22" transform="rotate(18 168 38)" fill="#9c6a35" stroke="${K}" stroke-width="3"/>` +
      `<path d="M55 140 L62 106 L128 106 L135 140 Z" fill="#8a5a2b" stroke="${p.d}" stroke-width="4"/>` +
      `<path d="M58 70 L8 52 L56 92 Z M132 70 L182 52 L134 92 Z" ${S(p)}/><ellipse cx="95" cy="74" rx="46" ry="42" ${S(p)}/>` +
      `<circle cx="76" cy="70" r="11" fill="${p.a}"/><circle cx="114" cy="70" r="11" fill="${p.a}"/><circle cx="78" cy="71" r="5" fill="${K}"/><circle cx="112" cy="71" r="5" fill="${K}"/>` + angry(76, 114, 54, 12) +
      `<path d="M74 94 Q95 112 116 94 Z" fill="${K}"/><path d="M80 96 L84 103 L88 98 L92 104 L96 99 L100 104 L104 98 L108 103 L112 96" fill="#fff"/>`,
    wisp: (p) => shadow(42) + `<path d="M95 8 C122 44 152 60 147 100 C142 130 122 140 95 140 C68 140 48 130 43 100 C39 72 70 58 68 30 C82 44 90 30 95 8 Z" ${S(p)} opacity=".95"/>` +
      `<path d="M95 52 C112 74 126 86 122 108 C118 126 108 130 95 130 C82 130 72 126 68 108 C66 92 84 84 82 66 C90 74 92 64 95 52 Z" fill="${p.a}" opacity=".85"/>` + eyes(80, 110, 102, 8) + smile(118, 8),
    plant: (p) => shadow(56) + `<path d="M95 140 C80 120 110 110 95 92" stroke="#3e7a2a" stroke-width="10" fill="none"/><path d="M92 128 C60 130 45 112 40 104 C62 102 80 110 92 124 Z M98 120 C126 122 142 106 148 98 C126 96 108 104 98 116 Z" fill="#5aa83a" stroke="#2f5d1c" stroke-width="3"/>` +
      Array.from({ length: 8 }, (_, i) => `<ellipse cx="95" cy="26" rx="17" ry="27" transform="rotate(${i * 45} 95 62)" ${S(p)}/>`).join('') +
      `<circle cx="95" cy="62" r="34" fill="${p.a}" stroke="${p.d}" stroke-width="4"/>` + eyes(82, 108, 52, 6) +
      `<path d="M74 70 Q95 98 116 70 Z" fill="${K}"/><path d="M78 72 L82 79 L87 73 L92 80 L97 73 L102 80 L107 73 L112 78" fill="#fff"/>`,
    dragon: (p) => shadow(76) + `<path d="M62 86 L6 40 Q16 74 2 100 Q26 90 34 116 Q46 96 66 108 Z M128 86 L184 40 Q174 74 188 100 Q164 90 156 116 Q144 96 124 108 Z" fill="${p.d}" stroke="${p.d}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M64 50 Q44 20 56 6 Q64 30 80 40 Z M126 50 Q146 20 134 6 Q126 30 110 40 Z" fill="${p.a}" stroke="${p.d}" stroke-width="3"/>` +
      `<path d="M50 140 C46 100 54 52 95 40 C136 52 144 100 140 140 Z" ${S(p)}/><ellipse cx="95" cy="112" rx="34" ry="24" fill="${p.a}" stroke="${p.d}" stroke-width="3" opacity=".9"/>` +
      `<ellipse cx="72" cy="80" rx="11" ry="9" fill="#ffd23c" stroke="${K}" stroke-width="2"/><ellipse cx="118" cy="80" rx="11" ry="9" fill="#ffd23c" stroke="${K}" stroke-width="2"/><ellipse cx="72" cy="80" rx="3" ry="8" fill="${K}"/><ellipse cx="118" cy="80" rx="3" ry="8" fill="${K}"/>` +
      angry(72, 118, 66, 13) + `<circle cx="86" cy="104" r="4" fill="${K}"/><circle cx="104" cy="104" r="4" fill="${K}"/><path d="M72 120 Q95 132 118 120" stroke="${K}" stroke-width="4" fill="none"/>` + fangs(121, 80, 110),
    scorpion: (p) => shadow(80) + `<path d="M120 112 C160 112 172 70 150 40 C140 26 120 26 116 40" fill="none" stroke="${p.d}" stroke-width="20" stroke-linecap="round"/><path d="M120 112 C160 112 172 70 150 40 C140 26 120 26 116 40" fill="none" stroke="${p.c}" stroke-width="13" stroke-linecap="round"/>` +
      `<path d="M116 40 L104 50 L118 54 Z" fill="${p.a}" stroke="${K}" stroke-width="2"/>` +
      `<path d="M50 112 L24 96 M50 120 L20 122 M140 112 L166 96 M140 120 L170 122" stroke="${p.d}" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M60 96 C44 84 30 76 22 66" stroke="${p.d}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M8 62 C8 44 30 40 36 54 L24 60 L34 70 C24 82 8 78 8 62 Z" ${S(p)}/>` +
      `<ellipse cx="95" cy="112" rx="50" ry="26" ${S(p)}/><path d="M70 100 L70 124 M95 92 L95 132 M120 100 L120 124" stroke="${p.d}" stroke-width="3" opacity=".6"/>` + eyes(80, 110, 108, 6) + smile(120, 9),
    snake: (p) => shadow(76) + `<ellipse cx="95" cy="122" rx="74" ry="20" ${S(p)}/><ellipse cx="95" cy="100" rx="56" ry="17" ${S(p)}/><ellipse cx="95" cy="80" rx="38" ry="14" ${S(p)}/>` +
      `<path d="M30 122 Q40 112 52 122 Q64 132 76 122 M114 122 Q126 112 138 122 Q150 132 160 122" stroke="${p.a}" stroke-width="5" fill="none"/>` +
      `<ellipse cx="95" cy="40" rx="34" ry="27" ${S(p)}/><ellipse cx="80" cy="36" rx="7" ry="9" fill="#ffd23c" stroke="${K}" stroke-width="2"/><ellipse cx="110" cy="36" rx="7" ry="9" fill="#ffd23c" stroke="${K}" stroke-width="2"/><ellipse cx="80" cy="36" rx="2" ry="7" fill="${K}"/><ellipse cx="110" cy="36" rx="2" ry="7" fill="${K}"/><path d="M84 54 Q95 60 106 54" stroke="${K}" stroke-width="3" fill="none"/><path d="M95 58 L95 70 M95 70 L89 77 M95 70 L101 77" stroke="#e33" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    ghost: (p) => shadow(52) + `<path d="M42 132 L42 72 C42 18 148 18 148 72 L148 132 Q136 118 123 132 Q109 118 95 132 Q81 118 67 132 Q55 118 42 132 Z" ${S(p)} opacity=".92"/>` +
      `<path d="M44 86 Q22 90 20 74 M146 86 Q168 90 170 74" stroke="${p.d}" stroke-width="9" fill="none" stroke-linecap="round"/>` + shine('M60 56 C66 40 78 34 90 32') +
      `<ellipse cx="76" cy="70" rx="10" ry="15" fill="${K}"/><ellipse cx="114" cy="70" rx="10" ry="15" fill="${K}"/><ellipse cx="95" cy="102" rx="10" ry="12" fill="${K}"/>` +
      (p.wrap ? `<path d="M44 92 L146 82 M44 112 L146 104 M46 60 L144 52" stroke="${p.a}" stroke-width="7" opacity=".85"/>` : `<ellipse cx="62" cy="92" rx="9" ry="5" fill="${p.a}" opacity=".7"/><ellipse cx="128" cy="92" rx="9" ry="5" fill="${p.a}" opacity=".7"/>`),
    golem: (p) => shadow(80) + `<rect x="54" y="118" width="30" height="22" rx="4" ${S(p)}/><rect x="106" y="118" width="30" height="22" rx="4" ${S(p)}/>` +
      `<rect x="14" y="62" width="34" height="62" rx="10" ${S(p)}/><rect x="142" y="62" width="34" height="62" rx="10" ${S(p)}/>` +
      `<rect x="42" y="56" width="106" height="68" rx="10" ${S(p)}/><rect x="62" y="12" width="66" height="50" rx="8" ${S(p)}/>` +
      `<rect x="72" y="30" width="16" height="9" rx="2" fill="${p.a}"/><rect x="102" y="30" width="16" height="9" rx="2" fill="${p.a}"/><rect x="80" y="48" width="30" height="5" rx="2" fill="${p.d}"/>` +
      `<path d="M60 70 L74 84 L68 98 M128 66 L120 80 L132 92 M90 100 L100 112" stroke="${p.d}" stroke-width="3" fill="none"/><circle cx="95" cy="86" r="9" fill="${p.a}" opacity=".9"/>`,
    skeleton: (p) => shadow(56) + `<path d="M40 138 L150 100 M40 100 L150 138" stroke="${p.c}" stroke-width="12" stroke-linecap="round"/><path d="M40 138 L150 100 M40 100 L150 138" stroke="${p.d}" stroke-width="2" opacity=".5"/>` +
      `<path d="M50 70 C50 20 140 20 140 70 C140 88 130 96 124 100 L124 118 L66 118 L66 100 C60 96 50 88 50 70 Z" ${S(p)}/>` +
      `<ellipse cx="75" cy="70" rx="15" ry="17" fill="${K}"/><ellipse cx="115" cy="70" rx="15" ry="17" fill="${K}"/>` + glow(75, 72, p.a, 5) + glow(115, 72, p.a, 5) +
      `<path d="M95 86 L88 100 L102 100 Z" fill="${K}"/><path d="M76 108 L76 118 M86 108 L86 118 M95 108 L95 118 M104 108 L104 118 M114 108 L114 118" stroke="${K}" stroke-width="3"/>`,
    bird: (p) => shadow(54) + `<path d="M52 84 L6 64 Q20 88 10 106 Q34 100 52 108 Z M138 84 L184 64 Q170 88 180 106 Q156 100 138 108 Z" fill="${p.d}" stroke="${p.d}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M84 34 L76 6 L92 28 L95 2 L100 28 L114 6 L106 34 Z" fill="${p.a}" stroke="${p.d}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M80 128 L74 140 M80 128 L84 140 M110 128 L106 140 M110 128 L116 140" stroke="#e8a21a" stroke-width="5" stroke-linecap="round"/>` +
      `<ellipse cx="95" cy="84" rx="50" ry="46" ${S(p)}/><ellipse cx="95" cy="102" rx="28" ry="22" fill="#fff" opacity=".35"/>` + eyes(76, 114, 70, 9) + angry(76, 114, 56, 12) +
      `<path d="M83 84 L95 104 L107 84 Z" fill="#ffc21a" stroke="${K}" stroke-width="2.5" stroke-linejoin="round"/>`,
    knight: (p) => shadow(70) + `<path d="M95 8 C120 2 138 14 132 30" stroke="${p.a}" stroke-width="14" fill="none" stroke-linecap="round"/>` +
      `<path d="M20 130 C20 104 40 96 64 98 L126 98 C150 96 170 104 170 130 Z" ${S(p)}/><circle cx="36" cy="106" r="18" ${S(p)}/><circle cx="154" cy="106" r="18" ${S(p)}/>` +
      `<path d="M52 104 L52 56 C52 16 138 16 138 56 L138 104 Q95 120 52 104 Z" ${S(p)}/><path d="M95 22 L95 110" stroke="${p.d}" stroke-width="4"/>` +
      `<rect x="58" y="60" width="74" height="16" rx="6" fill="${K}"/>` + glow(78, 68, p.a, 5) + glow(112, 68, p.a, 5) +
      `<path d="M70 86 L70 100 M82 88 L82 104 M108 88 L108 104 M120 86 L120 100" stroke="${p.d}" stroke-width="3"/>`,
  };
  const crown = `<path d="M60 -2 L64 -24 L78 -10 L95 -30 L112 -10 L126 -24 L130 -2 Z" fill="#ffd23c" stroke="#a66a00" stroke-width="3" stroke-linejoin="round"/><circle cx="95" cy="-12" r="5" fill="#e33"/><circle cx="73" cy="-8" r="3.5" fill="#3cf"/><circle cx="117" cy="-8" r="3.5" fill="#3cf"/>`;

  // 地方ごとに6体（6体目がボス）。c：からだ、d：ふち、a：アクセント
  const LIST = [
    // はじまりの村
    ['グリーンスライム', 'slime', '#6cc45a', '#2f6b18'],
    ['いたずらコウモリ', 'bat', '#8a6bb8', '#3d2a5c', '#ffde4a'],
    ['ぼうしキノコ', 'mushroom', '#e8553e', '#8a2414', '#f5e6c8'],
    ['のはらウルフ', 'beast', '#a8876a', '#5a4030', '#f0dcc0'],
    ['ゴブリン', 'goblin', '#7cbf4a', '#355e1c', '#ffe14a'],
    ['キングスライム', 'slime', '#4aa8e8', '#1c4f8a', '', 1],
    // 迷いの森
    ['もりスライム', 'slime', '#3e9a6a', '#1d4d33'],
    ['ドクキノコ', 'mushroom', '#9b4fd1', '#4a1f70', '#e6f0c8'],
    ['ようせいウィスプ', 'wisp', '#7de0c8', '#2a8a74', '#e8fff6'],
    ['ひとくいフラワー', 'plant', '#f07ab0', '#9a2a62', '#ffe08a'],
    ['もりのオオカミ', 'beast', '#5f6f7a', '#2a343c', '#d8e0e4'],
    ['フォレストドラゴン', 'dragon', '#4caa58', '#1f5a28', '#c8e88a', 1],
    // 灼熱の砂漠
    ['サンドスライム', 'slime', '#d9a441', '#8a5a12'],
    ['あかサソリ', 'scorpion', '#d8583a', '#7a2414', '#ffd23c'],
    ['すなヘビ', 'snake', '#c9a24a', '#6e5218', '#8a5a12'],
    ['ミイラおばけ', 'ghost', '#efe2c4', '#8a7a5a', '#c8b48a', 0, 1],
    ['ストーンゴーレム', 'golem', '#a89a86', '#5a5044', '#ff7a2a'],
    ['ファラオスカル', 'skeleton', '#f2ead6', '#7a6e58', '#3cf', 1],
    // 氷の山脈
    ['アイススライム', 'slime', '#8fd3f4', '#2f6d8f'],
    ['ゆきコウモリ', 'bat', '#d8ecf8', '#5a7f9a', '#3c8cff'],
    ['こおりオオカミ', 'beast', '#e8f4fb', '#6a8ea8', '#bfe0f2'],
    ['ゆきおばけ', 'ghost', '#ffffff', '#8ab0c8', '#ff9ab8'],
    ['アイスゴーレム', 'golem', '#a8dcf2', '#3a7aa0', '#e8fbff'],
    ['アイスドラゴン', 'dragon', '#7cc4ec', '#245e8a', '#e8f8ff', 1],
    // 天空の塔
    ['サンダースライム', 'slime', '#b58cff', '#4b2a8a'],
    ['かみなりバード', 'bird', '#ffd23c', '#8a6a00', '#6ac8ff'],
    ['ほのおウィスプ', 'wisp', '#ff7a2a', '#a8330a', '#ffe14a'],
    ['がいこつナイト', 'skeleton', '#ece6da', '#6e665a', '#ff4a4a'],
    ['やみのナイト', 'knight', '#4a4a6a', '#1c1c30', '#c84aff'],
    ['まおうドラゴン', 'dragon', '#5a2a7a', '#200a33', '#ff4a6a', 1],
  ];
  function info(n, abyss) {
    const r = LIST[(Math.max(1, n) - 1) % LIST.length];
    return { name: (abyss ? '深淵の' : '') + r[0], boss: !!r[5] };
  }
  function svg(n, abyss) {
    const r = LIST[(Math.max(1, n) - 1) % LIST.length];
    const p = { c: r[2], d: r[3], a: r[4] || '#fff', wrap: r[6] };
    const body = DRAW[r[1]](p);
    // 深淵の世界：紫のもや
    const fog = abyss ? `<ellipse cx="95" cy="132" rx="90" ry="20" fill="#7a2aff" opacity=".28"/>` : '';
    return r[5] ? `<svg viewBox="0 0 190 150" class="boss">${fog}<g transform="translate(95 150) scale(.8) translate(-95 -150)">${body}${crown}</g></svg>` : `<svg viewBox="0 0 190 150">${fog}${body}</svg>`;
  }
  return { info, svg, count: LIST.length };
})();
