/* =========================================================
   ATTENDANCE COURT — Hoàng tộc Mèo (podium top 3 check sớm)
   ---------------------------------------------------------
   v3.0:
   - Vẽ lại toàn bộ nhân vật bằng SVG nhiều lớp:
       1 = Vua Mèo, 2 = Pháp sư Trăng, 3 = Hiệp sĩ Mèo
   - Avatar nằm trong mũ tai mèo; chưa có avatar → mặt mèo
   - Bục vàng / bạc / đồng, tên + giờ khắc trên bục
   - Mỗi nhân vật có data-name (tên GỐC) để cta-morph.js tìm được
   - buildFigureHTML() dùng lại cho màn chúc mừng khi chấm công
   ========================================================= */
(function () {
  'use strict';
  if (window.AttendanceCourt && window.AttendanceCourt.__v3) return;

  /* ---------- 1. THƯ VIỆN NHÂN VẬT ----------
     Khung vẽ chung: viewBox 0 0 200 240, tâm mặt (100,94), bán kính 42.
     Mỗi nhân vật có 2 lớp: back (sau avatar) và front (trước avatar).
     "@" trong id được thay bằng số riêng mỗi lần vẽ để không trùng id. */

  const PALETTE = {
    1: { fur: '#ffcf70', furDark: '#e8962e', line: '#8a4b12', inner: '#ffb3a7', stripe: '#d9791c' },
    2: { fur: '#eef0fb', furDark: '#a9b0d6', line: '#4d4f86', inner: '#f5b9d6', stripe: '#8f97c6' },
    3: { fur: '#e2a36c', furDark: '#a8622f', line: '#5b2f14', inner: '#f4b49a', stripe: '#7f431d' }
  };

  const linear = (id, stops, dir) =>
    `<linearGradient id="${id}-@" ${dir || 'x1="0" y1="0" x2="0" y2="1"'}>` +
    stops.map(s => `<stop offset="${s[0]}" stop-color="${s[1]}"/>`).join('') +
    '</linearGradient>';

  function sharedDefs(rank) {
    const p = PALETTE[rank];
    return `<radialGradient id="fur-@" cx=".42" cy=".28" r=".8">
        <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".3" stop-color="${p.fur}"/><stop offset="1" stop-color="${p.furDark}"/>
      </radialGradient>` +
      linear('gold', [[0, '#fff3b0'], [.45, '#ffc933'], [1, '#d98a0b']]) +
      linear('steel', [[0, '#ffffff'], [.5, '#cfd6ea'], [1, '#8b93b8']]) +
      linear('wood', [[0, '#b9793f'], [1, '#6d3d19']]);
  }

  /* Tai + mũ lông (lớp sau avatar) */
  function hood(rank) {
    const p = PALETTE[rank];
    const ear = `<path d="M50 72 Q38 34 47 19 Q51 13 58 18 Q80 32 90 50 Z" fill="url(#fur-@)" stroke="${p.line}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M56 60 Q48 38 53 29 Q68 38 77 50 Z" fill="${p.inner}"/>`;
    return `<g class="ac-ear ac-ear-l">${ear}</g>
      <g transform="translate(200 0) scale(-1 1)"><g class="ac-ear ac-ear-r">${ear}</g></g>
      <path d="M100 36 C140 36 161 62 160 95 C166 99 166 104 160 107 C163 113 160 118 153 119 C142 139 122 147 100 147 C78 147 58 139 47 119 C40 118 37 113 40 107 C34 104 34 99 40 95 C39 62 60 36 100 36 Z"
        fill="url(#fur-@)" stroke="${p.line}" stroke-width="3" stroke-linejoin="round"/>
      <g fill="none" stroke="${p.stripe}" stroke-width="5" stroke-linecap="round" opacity=".75">
        <path d="M46 88 L53 90"/><path d="M45 101 L53 101"/><path d="M154 88 L147 90"/><path d="M155 101 L147 101"/>
      </g>`;
  }

  /* Viền lông ôm quanh avatar (lớp trước) */
  function faceRim(rank) {
    const p = PALETTE[rank];
    return `<circle cx="100" cy="94" r="43.5" fill="none" stroke="${p.line}" stroke-width="7"/>
      <circle cx="100" cy="94" r="43.5" fill="none" stroke="#fffaf0" stroke-width="4"/>
      <path d="M69 63 A44 44 0 0 1 100 52" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/>`;
  }

  const paw = (x, y, r, rank, extra) => {
    const p = PALETTE[rank];
    return `<g transform="translate(${x} ${y})" ${extra || ''}>
      <circle r="${r}" fill="url(#fur-@)" stroke="${p.line}" stroke-width="2.6"/>
      <ellipse cy="${r * .3}" rx="${r * .42}" ry="${r * .32}" fill="${p.inner}"/>
      <circle cx="${-r * .45}" cy="${-r * .2}" r="${r * .17}" fill="${p.inner}"/><circle cy="${-r * .42}" r="${r * .17}" fill="${p.inner}"/><circle cx="${r * .45}" cy="${-r * .2}" r="${r * .17}" fill="${p.inner}"/>
    </g>`;
  };

  const foot = (x, rank) => {
    const p = PALETTE[rank];
    return `<ellipse cx="${x}" cy="225" rx="17" ry="11" fill="url(#fur-@)" stroke="${p.line}" stroke-width="2.6"/>
      <path d="M${x - 5} 227 v6 M${x + 5} 227 v6" stroke="${p.line}" stroke-width="2.2" stroke-linecap="round"/>`;
  };

  const tail = (rank, d) => {
    const p = PALETTE[rank];
    return `<g class="ac-tail"><path d="${d}" fill="none" stroke="${p.line}" stroke-width="19" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="${p.furDark}" stroke-width="13.5" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="${p.fur}" stroke-width="6" stroke-linecap="round" opacity=".85"/></g>`;
  };

  const star = (x, y, r, fill, cls) =>
    `<path class="${cls || ''}" d="M${x} ${y - r} Q${x + r * .18} ${y - r * .18} ${x + r} ${y} Q${x + r * .18} ${y + r * .18} ${x} ${y + r} Q${x - r * .18} ${y + r * .18} ${x - r} ${y} Q${x - r * .18} ${y - r * .18} ${x} ${y - r} Z" fill="${fill}"/>`;

  const pawMark = (x, y, s, fill) =>
    `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><ellipse cy="4" rx="6.5" ry="5"/><ellipse cx="-8" cy="-2" rx="2.7" ry="3.4"/><ellipse cx="-3" cy="-7" rx="2.7" ry="3.6"/><ellipse cx="3" cy="-7" rx="2.7" ry="3.6"/><ellipse cx="8" cy="-2" rx="2.7" ry="3.4"/></g>`;

  const FIGURES = {
    /* ===== 1. VUA MÈO ===== */
    1: {
      title: 'Vua Mèo',
      back: () => `<defs>${sharedDefs(1)}
          ${linear('cape', [[0, '#e8385c'], [1, '#8c1038']])}
        </defs>
        ${tail(1, 'M132 206 C172 214 190 188 177 168 C170 156 181 146 187 152')}
        <path d="M66 136 C44 158 34 190 27 220 Q46 231 62 223 Q80 232 100 226 Q120 232 138 223 Q154 231 173 220 C166 190 156 158 134 136 Z" fill="url(#cape-@)" stroke="#5c0a26" stroke-width="3" stroke-linejoin="round"/>
        <path d="M52 168 Q46 192 45 218 M148 168 Q154 192 155 218" stroke="#5c0a26" stroke-width="2.4" fill="none" opacity=".45" stroke-linecap="round"/>
        ${hood(1)}`,
      front: () => `<defs>${sharedDefs(1)}
          ${linear('robe', [[0, '#fffdf4'], [1, '#f3d9a4']])}
          ${linear('sleeve', [[0, '#e8385c'], [1, '#a81743']])}
          <radialGradient id="ruby-@" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffc0cf"/><stop offset=".4" stop-color="#f0325c"/><stop offset="1" stop-color="#980f35"/></radialGradient>
          <radialGradient id="gem-@" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d5fbff"/><stop offset=".5" stop-color="#3fbfe8"/><stop offset="1" stop-color="#126b9c"/></radialGradient>
        </defs>
        ${foot(82, 1)}${foot(118, 1)}
        <path d="M70 142 C62 168 58 194 57 214 Q78 224 100 219 Q122 224 143 214 C142 194 138 168 130 142 Z" fill="url(#robe-@)" stroke="#8a4b12" stroke-width="3" stroke-linejoin="round"/>
        <path d="M91 150 L89 219 Q100 221 111 219 L109 150 Z" fill="url(#gold-@)" stroke="#b36b0c" stroke-width="1.6"/>
        <path d="M58 206 Q79 216 100 211 Q121 216 142 206" fill="none" stroke="url(#gold-@)" stroke-width="5"/>
        <path d="M63 180 Q100 192 137 180 L138 190 Q100 202 62 190 Z" fill="#a81743" stroke="#5c0a26" stroke-width="2"/>
        <circle cx="100" cy="191" r="9" fill="url(#gold-@)" stroke="#8a4b12" stroke-width="2"/><circle cx="100" cy="191" r="5" fill="url(#gem-@)"/>
        <g class="ac-wave"><path d="M70 153 Q50 160 40 144" fill="none" stroke="#5c0a26" stroke-width="23" stroke-linecap="round"/><path d="M70 153 Q50 160 40 144" fill="none" stroke="url(#sleeve-@)" stroke-width="17.5" stroke-linecap="round"/>
          <path d="M32 142 L48 135" stroke="#fffaf0" stroke-width="8" stroke-linecap="round"/>${paw(36, 125, 12.5, 1)}</g>
        <g class="ac-prop"><path d="M160 112 L153 214" stroke="#7a4310" stroke-width="8" stroke-linecap="round"/><path d="M160 112 L153 214" stroke="url(#gold-@)" stroke-width="4.6" stroke-linecap="round"/>
          <path d="M160 72 l5 9 10-3 -3 10 9 5 -9 5 3 10 -10-3 -5 9 -5-9 -10 3 3-10 -9-5 9-5 -3-10 10 3z" fill="url(#gold-@)" stroke="#8a4b12" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="160" cy="93" r="11" fill="url(#ruby-@)" stroke="#8a4b12" stroke-width="2"/>${pawMark(160, 94, .75, '#fff3c4')}</g>
        <path d="M130 153 Q148 164 156 162" fill="none" stroke="#5c0a26" stroke-width="22" stroke-linecap="round"/><path d="M130 153 Q148 164 155 162" fill="none" stroke="url(#sleeve-@)" stroke-width="16.5" stroke-linecap="round"/>
        ${paw(158, 163, 11.5, 1)}
        ${faceRim(1)}
        <path d="M57 136 Q56 128 65 129 Q82 141 100 141 Q118 141 135 129 Q144 128 143 136 Q147 145 139 149 Q137 157 128 155 Q121 162 113 157 Q106 164 100 158 Q94 164 87 157 Q79 162 72 155 Q63 157 61 149 Q53 145 57 136 Z" fill="#fffdf8" stroke="#8a4b12" stroke-width="2.6" stroke-linejoin="round"/>
        <g fill="#4a3428"><ellipse cx="70" cy="144" rx="2" ry="3.4"/><ellipse cx="84" cy="150" rx="2" ry="3.4"/><ellipse cx="116" cy="150" rx="2" ry="3.4"/><ellipse cx="130" cy="144" rx="2" ry="3.4"/></g>
        <path d="M100 145 l9 8 -9 11 -9 -11z" fill="url(#ruby-@)" stroke="#8a4b12" stroke-width="2.2" stroke-linejoin="round"/>
        <g class="ac-crown">
          <path d="M66 22 Q100 8 134 22 L130 44 L70 44 Z" fill="#a81743"/>
          <path d="M65 50 L58 17 L78 31 L100 4 L122 31 L142 17 L135 50 Q100 60 65 50 Z" fill="url(#gold-@)" stroke="#8a4b12" stroke-width="3" stroke-linejoin="round"/>
          <path d="M67 43 Q100 53 133 43" fill="none" stroke="#fff6c8" stroke-width="2.4" opacity=".9"/>
          <circle cx="58" cy="16" r="5" fill="url(#gem-@)" stroke="#8a4b12" stroke-width="2"/><circle cx="142" cy="16" r="5" fill="url(#gem-@)" stroke="#8a4b12" stroke-width="2"/><circle cx="100" cy="5" r="5" fill="url(#ruby-@)" stroke="#8a4b12" stroke-width="2"/>
          <ellipse cx="100" cy="35" rx="6.5" ry="8.5" fill="url(#ruby-@)" stroke="#8a4b12" stroke-width="2"/>
          <circle cx="80" cy="39" r="3.6" fill="url(#gem-@)"/><circle cx="120" cy="39" r="3.6" fill="url(#gem-@)"/>
          <path d="M70 26 L74 40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".75"/>
        </g>
        ${star(22, 78, 9, '#ffd84d', 'ac-tw')}${star(184, 118, 7, '#ffd84d', 'ac-tw ac-tw2')}${star(178, 38, 6, '#fff3b0', 'ac-tw ac-tw3')}`
    },

    /* ===== 2. PHÁP SƯ TRĂNG ===== */
    2: {
      title: 'Pháp sư Trăng',
      back: () => `<defs>${sharedDefs(2)}
          ${linear('cape', [[0, '#6f7bd8'], [1, '#2c2d6e']])}
        </defs>
        ${tail(2, 'M68 208 C26 214 10 186 24 168 C31 158 22 148 15 153')}
        <path d="M68 136 C50 158 42 192 38 218 Q58 230 78 223 Q100 231 122 223 Q142 230 162 218 C158 192 150 158 132 136 Z" fill="url(#cape-@)" stroke="#23235a" stroke-width="3" stroke-linejoin="round"/>
        ${hood(2)}`,
      front: () => `<defs>${sharedDefs(2)}
          ${linear('robe', [[0, '#7d88e6'], [.55, '#575bc0'], [1, '#383a8c']])}
          <radialGradient id="orb-@" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#bfe3ff"/><stop offset="1" stop-color="#7d8df0"/></radialGradient>
        </defs>
        ${foot(84, 2)}${foot(116, 2)}
        <path d="M72 142 C64 170 55 196 51 213 Q75 225 100 219 Q125 225 149 213 C145 196 136 170 128 142 Z" fill="url(#robe-@)" stroke="#23235a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M53 205 Q76 217 100 211 Q124 217 147 205" fill="none" stroke="url(#steel-@)" stroke-width="5"/>
        <path d="M100 160 Q97 188 100 212" stroke="#23235a" stroke-width="2" fill="none" opacity=".4"/>
        ${star(76, 192, 7, '#ffe9a3')}${star(121, 176, 6, '#ffe9a3')}${star(128, 199, 4.5, '#fff')}${star(82, 171, 4, '#fff')}${star(108, 197, 4, '#ffe9a3')}
        <g class="ac-prop"><path d="M42 108 L48 214" stroke="#23235a" stroke-width="8" stroke-linecap="round"/><path d="M42 108 L48 214" stroke="url(#steel-@)" stroke-width="4.6" stroke-linecap="round"/>
          <path d="M50 64 A22 22 0 1 0 60 97 A17.5 17.5 0 1 1 50 64 Z" fill="url(#gold-@)" stroke="#8a5a12" stroke-width="2.4" stroke-linejoin="round"/>
          <circle cx="48" cy="82" r="7.5" fill="url(#orb-@)" stroke="#4d4f86" stroke-width="1.8" class="ac-orb"/></g>
        <path d="M72 153 Q54 164 47 161" fill="none" stroke="#23235a" stroke-width="22" stroke-linecap="round"/><path d="M72 153 Q54 164 48 161" fill="none" stroke="url(#robe-@)" stroke-width="16.5" stroke-linecap="round"/>
        ${paw(45, 162, 11.5, 2)}
        <g class="ac-wave ac-wave-r"><path d="M129 153 Q148 164 158 152" fill="none" stroke="#23235a" stroke-width="22" stroke-linecap="round"/><path d="M129 153 Q148 164 158 152" fill="none" stroke="url(#robe-@)" stroke-width="16.5" stroke-linecap="round"/>
          ${paw(163, 140, 11.5, 2)}${star(172, 116, 8, '#ffe27a', 'ac-tw')}${star(156, 112, 4.5, '#fff', 'ac-tw ac-tw2')}</g>
        ${faceRim(2)}
        <path d="M62 132 Q80 144 100 144 Q120 144 138 132 Q143 142 135 149 Q118 161 100 161 Q82 161 65 149 Q57 142 62 132 Z" fill="url(#steel-@)" stroke="#4d4f86" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="100" cy="154" r="9.5" fill="#2c2d6e" stroke="url(#gold-@)" stroke-width="3"/><path d="M103 148 A6.5 6.5 0 1 0 105 158 A5.2 5.2 0 1 1 103 148 Z" fill="#ffe27a"/>
        <g class="ac-crown">
          <path d="M58 52 Q100 26 142 52" fill="none" stroke="#4d4f86" stroke-width="8" stroke-linecap="round"/><path d="M58 52 Q100 26 142 52" fill="none" stroke="url(#steel-@)" stroke-width="4.6" stroke-linecap="round"/>
          <path d="M83 9 A20 20 0 1 0 117 9 A17 15 0 1 1 83 9 Z" fill="url(#gold-@)" stroke="#8a5a12" stroke-width="2.6" stroke-linejoin="round"/>
          ${star(100, 13, 8, '#fff7cf')}
          <circle cx="72" cy="45" r="4" fill="url(#orb-@)" stroke="#4d4f86" stroke-width="1.6"/><circle cx="128" cy="45" r="4" fill="url(#orb-@)" stroke="#4d4f86" stroke-width="1.6"/>
        </g>
        ${star(24, 40, 6, '#cfd6ff', 'ac-tw ac-tw3')}${star(182, 72, 6, '#cfd6ff', 'ac-tw ac-tw2')}`
    },

    /* ===== 3. HIỆP SĨ MÈO ===== */
    3: {
      title: 'Hiệp sĩ Mèo',
      back: () => `<defs>${sharedDefs(3)}
          ${linear('cape', [[0, '#4fae7b'], [1, '#17573a']])}
        </defs>
        ${tail(3, 'M132 208 C168 218 192 198 182 176 C178 166 186 158 191 162')}
        <path d="M66 138 C52 160 44 188 38 214 L52 222 L62 212 L74 224 L100 216 L126 224 L138 212 L148 222 L162 214 C156 188 148 160 134 138 Z" fill="url(#cape-@)" stroke="#0f3d28" stroke-width="3" stroke-linejoin="round"/>
        ${hood(3)}`,
      front: () => `<defs>${sharedDefs(3)}
          ${linear('copper', [[0, '#ffd9b0'], [.45, '#dc8f52'], [1, '#93501f']])}
          ${linear('leaf', [[0, '#9be08a'], [1, '#2f8a4c']])}
          <radialGradient id="shield-@" cx=".4" cy=".3" r=".85"><stop offset="0" stop-color="#7fd6a3"/><stop offset="1" stop-color="#1f6b46"/></radialGradient>
        </defs>
        ${foot(82, 3)}${foot(118, 3)}
        <path d="M68 178 L60 208 Q80 217 100 213 Q120 217 140 208 L132 178 Z" fill="#7a4120" stroke="#4a230c" stroke-width="3" stroke-linejoin="round"/>
        <path d="M80 183 L76 213 M100 185 V214 M120 183 L124 213" stroke="#4a230c" stroke-width="2.2" opacity=".6"/>
        <path d="M71 142 Q62 164 67 182 Q100 195 133 182 Q138 164 129 142 Z" fill="url(#copper-@)" stroke="#5b2f14" stroke-width="3" stroke-linejoin="round"/>
        <path d="M100 152 V188" stroke="#5b2f14" stroke-width="2" opacity=".45"/><path d="M77 154 Q73 166 76 176" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/>
        <path d="M66 178 Q100 192 134 178 L134 187 Q100 201 66 187 Z" fill="#4a230c"/><rect x="92" y="184" width="16" height="12" rx="3" fill="url(#gold-@)" stroke="#5b2f14" stroke-width="2"/>
        <g class="ac-prop ac-sword"><path d="M155 140 L153 62 L160 48 L167 62 L165 140 Z" fill="url(#steel-@)" stroke="#4a5472" stroke-width="2.4" stroke-linejoin="round"/><path d="M160 58 V138" stroke="#8b93b8" stroke-width="2"/>
          <path d="M144 141 H176" stroke="#5b2f14" stroke-width="11" stroke-linecap="round"/><path d="M144 141 H176" stroke="url(#gold-@)" stroke-width="6.5" stroke-linecap="round"/><path d="M160 145 V172" stroke="#4a230c" stroke-width="8" stroke-linecap="round"/><circle cx="160" cy="176" r="5" fill="url(#gold-@)" stroke="#5b2f14" stroke-width="2"/></g>
        <path d="M130 154 Q146 166 158 160" fill="none" stroke="#5b2f14" stroke-width="22" stroke-linecap="round"/><path d="M130 154 Q146 166 157 160" fill="none" stroke="url(#copper-@)" stroke-width="16.5" stroke-linecap="round"/>
        ${paw(160, 159, 11.5, 3)}
        <path d="M70 154 Q56 162 52 170" fill="none" stroke="#5b2f14" stroke-width="22" stroke-linecap="round"/><path d="M70 154 Q56 162 52 170" fill="none" stroke="url(#copper-@)" stroke-width="16.5" stroke-linecap="round"/>
        <path d="M22 156 Q45 154 48 147 Q51 154 74 156 Q77 190 48 210 Q19 190 22 156 Z" fill="url(#copper-@)" stroke="#5b2f14" stroke-width="3" stroke-linejoin="round"/>
        <path d="M29 162 Q44 160 48 156 Q52 160 67 162 Q67 186 48 200 Q29 186 29 162 Z" fill="url(#shield-@)" stroke="#0f3d28" stroke-width="1.8"/>${pawMark(48, 178, 1.25, '#ffe9b8')}
        ${faceRim(3)}
        <path d="M60 133 Q80 145 100 145 Q120 145 140 133 Q146 143 137 149 Q118 160 100 160 Q82 160 63 149 Q54 143 60 133 Z" fill="#3b9465" stroke="#0f3d28" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M66 139 Q100 158 134 139" fill="none" stroke="#a5e3bf" stroke-width="2.4" opacity=".7"/>
        <circle cx="100" cy="153" r="8" fill="url(#gold-@)" stroke="#5b2f14" stroke-width="2.2"/>
        <g class="ac-crown">
          <path d="M58 54 Q100 27 142 54" fill="none" stroke="#5b2f14" stroke-width="8" stroke-linecap="round"/><path d="M58 54 Q100 27 142 54" fill="none" stroke="url(#copper-@)" stroke-width="4.6" stroke-linecap="round"/>
          <g fill="url(#leaf-@)" stroke="#1c5a33" stroke-width="2" stroke-linejoin="round">
            <path d="M64 50 Q55 38 62 29 Q73 36 69 48 Z"/><path d="M77 43 Q71 29 80 21 Q90 30 83 41 Z"/><path d="M136 50 Q145 38 138 29 Q127 36 131 48 Z"/><path d="M123 43 Q129 29 120 21 Q110 30 117 41 Z"/>
          </g>
          <path d="M100 16 l10 13 -10 17 -10 -17z" fill="#ff9d3c" stroke="#5b2f14" stroke-width="2.6" stroke-linejoin="round"/><path d="M100 21 l5 8 -5 4 -5 -4z" fill="#ffe2ae"/>
        </g>
        ${star(20, 110, 6, '#ffc48a', 'ac-tw')}${star(178, 40, 7, '#fff', 'ac-tw ac-tw2')}`
    }
  };

  /* Mặt mèo thay cho avatar khi người đó chưa đặt ảnh */
  function catFace(rank) {
    const p = PALETTE[rank];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="${p.fur}"/><ellipse cx="50" cy="72" rx="34" ry="25" fill="#fffaf2"/>
      <path d="M50 4 v15 M38 7 l3 11 M62 7 l-3 11" stroke="${p.stripe}" stroke-width="5" stroke-linecap="round"/>
      <g class="ac-blink"><ellipse cx="30" cy="50" rx="8.5" ry="10.5" fill="#35231c"/><ellipse cx="70" cy="50" rx="8.5" ry="10.5" fill="#35231c"/>
        <circle cx="33" cy="46" r="3.4" fill="#fff"/><circle cx="73" cy="46" r="3.4" fill="#fff"/><circle cx="27.5" cy="54" r="1.8" fill="#fff"/><circle cx="67.5" cy="54" r="1.8" fill="#fff"/></g>
      <ellipse cx="17" cy="65" rx="8" ry="5" fill="#ff9d9d" opacity=".6"/><ellipse cx="83" cy="65" rx="8" ry="5" fill="#ff9d9d" opacity=".6"/>
      <path d="M45.5 61 h9 l-4.5 5z" fill="#f07b8b" stroke="#f07b8b" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M50 67 q-1 8 -9 7 M50 67 q1 8 9 7" fill="none" stroke="#35231c" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`;
  }

  /* ---------- 2. HELPERS ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function pickName(p) {
    const raw = p && (p.display_name || p.displayName || p.name || p.username || p.user_name || '');
    return String(raw).trim() || '—';
  }
  function pickAvatar(p) {
    const raw = p && (p.avatar_url || p.avatarUrl || p.avatar || p.img_url || '');
    return String(raw).trim();
  }
  function pickTime(p) {
    const raw = p && (p.checked_at || p.checkedAt || p.check_time || p.time ||
                      p.created_at || p.timestamp || '');
    if (!raw) return '';
    try {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) {
        return String(d.getHours()).padStart(2,'0') + ':' +
               String(d.getMinutes()).padStart(2,'0');
      }
    } catch (_) {}
    return String(raw);
  }

  /* ---------- 3. BUILD HTML STRING (dùng chung cho landing.js + cta-morph.js) ---------- */
  let _uid = 0;

  function buildHeadHTML(person, rank) {
    const url = pickAvatar(person);
    const face = `<span class="ac-fallback${url ? '' : ' show'}">${catFace(rank)}</span>`;
    if (!url) return face;
    return `<img src="${esc(url)}" alt="" loading="eager" decoding="async" ` +
           `onerror="this.style.display='none';this.nextElementSibling.classList.add('show');">` + face;
  }

  /* Riêng nhân vật (không bục, không tên) — co giãn theo width của khung chứa */
  function buildFigureHTML(person, rank) {
    const fig = FIGURES[rank];
    if (!fig || !person) return '';
    const svg = (cls, inner) =>
      `<svg class="ac-layer ${cls}" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `${inner.replace(/-@/g, '-ac' + (++_uid))}</svg>`;
    return `<div class="ac-figure ac-figure-${rank}">
        ${svg('ac-back', fig.back())}
        <div class="ac-char-head">${buildHeadHTML(person, rank)}</div>
        ${svg('ac-front', fig.front())}
      </div>`;
  }

  function buildCharacterHTML(person, rank) {
    if (!FIGURES[rank] || !person) return '';
    const name = pickName(person);
    const time = pickTime(person);
    const rawName = String(person.name || name).trim();
    return `
      <div class="ac-char ac-char-${rank}" data-name="${esc(rawName)}">
        <div class="ac-aura" aria-hidden="true"></div>
        ${buildFigureHTML(person, rank)}
        <div class="ac-plinth">
          <div class="ac-rank" aria-label="Hạng ${rank}">${rank}</div>
          <div class="ac-char-name" title="${esc(name)}">${esc(name)}</div>
          ${time ? `<div class="ac-char-time">${esc(time)}</div>` : ''}
        </div>
      </div>`;
  }

  function buildPodiumHTML(top3) {
    const list = (Array.isArray(top3) ? top3 : []).filter(Boolean).slice(0, 3);
    if (!list.length) return '';
    return `<div class="ac-podium">
      <div class="ac-slot ac-slot-2">${buildCharacterHTML(list[1], 2)}</div>
      <div class="ac-slot ac-slot-1">${buildCharacterHTML(list[0], 1)}</div>
      <div class="ac-slot ac-slot-3">${buildCharacterHTML(list[2], 3)}</div>
    </div>`;
  }

  /* ---------- 4. RENDER TRỰC TIẾP VÀO DOM (cho #attendanceCourt nếu dùng) ---------- */
  function render(container, data) {
    if (!container) return;
    const list = (Array.isArray(data) ? data : []).filter(Boolean).slice(0, 3);
    container.classList.add('ac-court-wrap');

    if (!list.length) {
      container.innerHTML = '<div class="ac-empty">Chưa có ai chấm công hôm nay</div>';
      return;
    }

    container.innerHTML =
      `<div class="ac-court-title">⭐ Top chấm công sớm nhất</div>` +
      buildPodiumHTML(list);
  }

  window.AttendanceCourt = {
    __v2: true,
    __v3: true,
    buildPodiumHTML: buildPodiumHTML,
    buildFigureHTML: buildFigureHTML,
    getTitle: rank => (FIGURES[rank] ? FIGURES[rank].title : ''),
    render: render,
    update: render
  };
})();
