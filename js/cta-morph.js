/* ═══════════════════════════════════════════════════════════════
   CTA MORPH — v4.0 🐾  Hiệu ứng khi bấm "Chấm công"
   ---------------------------------------------------------------
   auth-ui.js gọi window.__ctaMorph.start(cta). Trình tự:
     1. Nút nổ dấu chân mèo rồi co lại thành đồng xu, xoay chờ server
     2. Server xác nhận:
          - Top 1/2/3 → màn chúc mừng toàn màn hình, nhân vật nhảy
            xuống rồi bay về đúng bục của mình
          - Hạng 4+   → đồng xu bay cong vào thẻ "Quần thần"
     3. Server báo lỗi → đồng xu trả lại thành nút, KHÔNG chúc mừng
   Cần: css/checkin-fx.css, js/attendance-court.js (v3+)
   Xem thử từ console: __ctaMorph.preview(1)  (1, 2 hoặc 3)
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__ctaMorph) return;

  const COIN = 64;             // đường kính đồng xu (px)
  const MIN_WAIT = 650;        // đồng xu xoay tối thiểu, kể cả khi server trả lời ngay
  const HOLD_TOP3 = 2900;      // thời gian giữ màn chúc mừng (chạm để bỏ qua)

  const CONFETTI = {
    1: ['#ffd23f', '#fff3b0', '#f0325c', '#ff9d3c', '#ffffff'],
    2: ['#aeb8ff', '#ffffff', '#ffe27a', '#6f7bd8', '#f5b9d6'],
    3: ['#ffb36b', '#6fcf97', '#ffe2ae', '#dc8f52', '#ffffff'],
    0: ['#4fd18b', '#c9f7dc', '#ffd23f', '#ffffff']
  };
  const HEADLINE = {
    1: 'Sớm nhất hôm nay!',
    2: 'Nhanh như ánh trăng!',
    3: 'Kịp giữ bục vinh danh!'
  };

  let _animating = false;

  /* ---------- Helpers ---------- */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

  function el(cls, text) {
    const d = document.createElement('div');
    d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }

  /* Chạy animation; có timeout dự phòng để không kẹt khi tab bị ẩn */
  function play(node, frames, opts) {
    const o = Object.assign({ fill: 'both', easing: 'ease-out' }, opts);
    const anim = node.animate(frames, o);
    return Promise.race([
      anim.finished.catch(() => {}),
      sleep((o.duration || 0) + (o.delay || 0) + 400)
    ]);
  }

  function getUserName() {
    try {
      const u = window.SRank.Auth.getCurrentUser();
      return u ? String(u.displayName || u.username || '').trim() : '';
    } catch (_) { return ''; }
  }

  function getAvatar(name) {
    try { return (window.getAvatarUrl && window.getAvatarUrl(name)) || ''; } catch (_) { return ''; }
  }

  /* requestCheckin() không ném lỗi khi server từ chối, nên đọc lại state */
  function getCheckTime(name) {
    try {
      const st = window.SRank.getCurrentState();
      const i = st.names.indexOf(name);
      return i >= 0 && st.checked[i] ? String(st.times[i] || '') : '';
    } catch (_) { return ''; }
  }

  function findCard(name) {
    return Array.from(document.querySelectorAll('#question [data-name]'))
      .find(c => c.dataset.name === name) || null;
  }

  function cardRank(card) {
    const m = card && card.className.match(/\bac-char-([123])\b/);
    return m ? Number(m[1]) : 0;
  }

  /* Ẩn thẻ thật bằng CSS rule: vẫn đúng khi landing vẽ lại giữa chừng */
  function hideCard(name) {
    const s = document.createElement('style');
    s.textContent = `#question [data-name="${CSS.escape(name)}"]{opacity:0!important}`;
    document.head.appendChild(s);
    return () => s.remove();
  }

  /* ---------- Hạt: confetti + dấu chân mèo ---------- */
  const Particles = (function () {
    let cv = null, ctx = null, list = [], raf = 0, last = 0, W = 0, H = 0;

    function mount() {
      if (cv) return;
      cv = document.createElement('canvas');
      cv.className = 'ckfx-canvas';
      cv.setAttribute('aria-hidden', 'true');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);
      document.body.appendChild(cv);
    }

    function dot(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

    function draw(p) {
      const s = p.size;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, (p.life - p.age) / 0.4);
      ctx.fillStyle = p.color;
      if (p.kind === 'paw') {
        dot(0, s * .35, s * .55, s * .42);
        dot(-s * .62, -s * .15, s * .22, s * .28); dot(-s * .22, -s * .55, s * .22, s * .3);
        dot(s * .22, -s * .55, s * .22, s * .3); dot(s * .62, -s * .15, s * .22, s * .28);
      } else if (p.kind === 'star') {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 ? s * .28 : s, a = i * Math.PI / 4;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.fill();
      } else {
        ctx.scale(1, Math.cos(p.age * p.flip));
        ctx.fillRect(-s / 2, -s * .3, s, s * .6);
      }
      ctx.restore();
    }

    function tick(now) {
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, W, H);
      list = list.filter(p => (p.age += dt) < p.life && p.y < H + 40);
      list.forEach(p => {
        p.vx *= 1 - p.drag * dt;
        p.vy += (p.g - p.vy * p.drag) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        draw(p);
      });
      if (list.length) { raf = requestAnimationFrame(tick); return; }
      raf = 0; cv.remove(); cv = ctx = null;
    }

    return {
      burst(x, y, n, opt) {
        if (reduced()) return;
        mount();
        const kinds = opt.kinds || ['rect'];
        for (let i = 0; i < n; i++) {
          const a = (opt.angle || 0) + (Math.random() - .5) * (opt.spread || Math.PI * 2);
          const v = opt.speed * (.35 + Math.random() * .65);
          list.push({
            kind: kinds[i % kinds.length], x, y,
            vx: Math.cos(a) * v, vy: Math.sin(a) * v,
            g: opt.g == null ? 520 : opt.g, drag: opt.drag || 1.6,
            rot: Math.random() * 6, vr: (Math.random() - .5) * 9, flip: 5 + Math.random() * 8,
            size: (opt.size || 9) * (.7 + Math.random() * .6),
            color: opt.colors[Math.floor(Math.random() * opt.colors.length)],
            age: 0, life: (opt.life || 1.6) * (.7 + Math.random() * .5)
          });
        }
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      }
    };
  })();

  function ring(x, y, cls) {
    if (reduced()) return;
    const r = el('ckfx-ring ' + (cls || ''));
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    document.body.appendChild(r);
    play(r, [
      { transform: 'translate(-50%,-50%) scale(.2)', opacity: .95 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }
    ], { duration: 700, easing: 'cubic-bezier(.15,.7,.3,1)' }).then(() => r.remove());
  }

  /* ---------- Đồng xu dấu chân ---------- */
  const PAW_SVG = '<svg viewBox="-14 -14 28 28" aria-hidden="true"><ellipse cy="4.5" rx="6.8" ry="5.2"/><ellipse cx="-8.3" cy="-1.8" rx="2.7" ry="3.5"/><ellipse cx="-3.1" cy="-7" rx="2.8" ry="3.7"/><ellipse cx="3.1" cy="-7" rx="2.8" ry="3.7"/><ellipse cx="8.3" cy="-1.8" rx="2.7" ry="3.5"/></svg>';

  function makeCoin(rect) {
    const coin = el('ckfx-coin');
    const c = center(rect);
    coin.style.left = (c.x - COIN / 2) + 'px';
    coin.style.top = (c.y - COIN / 2) + 'px';
    coin.innerHTML = `<div class="ckfx-coin-face">${PAW_SVG}</div>`;
    document.body.appendChild(coin);
    return coin;
  }

  function flyArc(coin, dx, dy, endScale, duration) {
    const lift = Math.min(-70, dy * .2 - 70);
    return play(coin, [
      { transform: 'translate(0,0) scale(1)' },
      { transform: `translate(${dx * .3}px, ${lift}px) scale(1.18)`, offset: .35 },
      { transform: `translate(${dx}px, ${dy}px) scale(${endScale})` }
    ], { duration, easing: 'cubic-bezier(.45,.05,.4,1)' });
  }

  /* ---------- Màn chúc mừng top 3 ---------- */
  async function celebrate(rank, name, time) {
    const calm = reduced();
    const court = window.AttendanceCourt;
    const shownName = window.DN ? window.DN(name) : name;

    const root = el(`ckfx ckfx-r${rank}${calm ? ' ckfx-calm' : ''}`);
    root.setAttribute('role', 'status');
    const hero = el('ckfx-hero');
    hero.innerHTML = court.buildFigureHTML({ name, avatar_url: getAvatar(name) }, rank);
    const stage = el('ckfx-stage');
    const top = el('ckfx-top');
    top.append(el('ckfx-headline', HEADLINE[rank]), el('ckfx-rank', `Hạng ${rank}`));
    const bottom = el('ckfx-bottom');
    bottom.append(el('ckfx-name', shownName), el('ckfx-meta', `${court.getTitle(rank)} · ${time}`));
    const floor = el('ckfx-floor');
    const heroWrap = el('ckfx-hero-wrap');
    heroWrap.append(floor, hero);
    stage.append(top, heroWrap, bottom);
    root.append(el('ckfx-bg'), el('ckfx-rays'), stage, el('ckfx-hint', 'Chạm để tiếp tục'));
    document.body.appendChild(root);

    let skip;
    const skipped = new Promise(r => { skip = r; });
    root.addEventListener('click', () => skip());

    if (!calm) {
      const colors = CONFETTI[rank];
      /* Nhân vật rơi xuống, nhún, rồi bật lại */
      play(hero, [
        { transform: 'translateY(-85vh) scale(.9,1.12)' },
        { transform: 'translateY(0) scale(.96,1.05)', offset: .52, easing: 'ease-out' },
        { transform: 'translateY(0) scale(1.16,.8)', offset: .64, easing: 'ease-out' },
        { transform: 'translateY(-26px) scale(.96,1.05)', offset: .8, easing: 'ease-in' },
        { transform: 'translateY(0) scale(1.04,.96)', offset: .93 },
        { transform: 'none' }
      ], { duration: 950, easing: 'cubic-bezier(.5,0,.9,.6)' });

      setTimeout(() => {
        if (!root.isConnected) return;
        const r = heroWrap.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.bottom - 12;
        ring(x, y, 'ckfx-ring-big');
        Particles.burst(x, y, 26, { kinds: ['paw', 'star'], colors, speed: 620, size: 12, life: 1.3 });
        /* Hai pháo giấy hai bên */
        const w = window.innerWidth, h = window.innerHeight;
        const cannon = { kinds: ['rect', 'rect', 'star', 'paw'], colors, spread: .75, speed: Math.min(1500, h * 1.7), life: 2.8, size: 10, g: 620 };
        Particles.burst(-10, h * .82, 48, Object.assign({ angle: -1.15 }, cannon));
        Particles.burst(w + 10, h * .82, 48, Object.assign({ angle: -Math.PI + 1.15 }, cannon));
      }, 500);
    }

    await Promise.race([sleep(HOLD_TOP3), skipped]);
    return { root, hero };
  }

  /* Nhân vật bay từ màn chúc mừng về đúng bục */
  async function landOnPodium(scene, card, reveal, rank) {
    const { root, hero } = scene;
    const target = card && card.isConnected ? card.querySelector('.ac-figure') : null;
    root.classList.add('ckfx-leaving');

    if (!target || reduced()) {
      reveal();
      await play(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
      root.remove();
      return;
    }

    /* Bỏ transform đang giữ để đo đúng khung gốc */
    hero.getAnimations().forEach(a => a.cancel());
    hero.style.transformOrigin = 'center';
    const from = hero.getBoundingClientRect(), to = target.getBoundingClientRect();
    const a = center(from), b = center(to);
    const k = to.width / from.width;
    await play(hero, [
      { transform: 'none' },
      { transform: `translate(${(b.x - a.x) * .5}px, ${(b.y - a.y) * .5 - 70}px) scale(${(1 + k) / 2}) rotate(${rank === 2 ? -8 : 8}deg)`, offset: .5 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${k})` }
    ], { duration: 720, easing: 'cubic-bezier(.5,0,.5,1)' });

    reveal();
    root.remove();
    ring(b.x, to.bottom - 6);
    Particles.burst(b.x, to.bottom - 10, 18, { kinds: ['star', 'paw'], colors: CONFETTI[rank], speed: 330, size: 8, life: 1 });
    await play(target, [
      { transform: 'scale(1.14,.84)' }, { transform: 'scale(.95,1.07) translateY(-7px)' }, { transform: 'none' }
    ], { duration: 460, fill: 'none' });
  }

  /* Hạng 4 trở đi: đồng xu bay vào thẻ */
  async function landOnCard(coin, card, reveal) {
    if (!card) {
      reveal();
      await play(coin, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
      return;
    }
    const from = center(coin.getBoundingClientRect()), to = center(card.getBoundingClientRect());
    if (!reduced()) await flyArc(coin, to.x - from.x, to.y - from.y, .5, 850);
    reveal();
    coin.remove();
    ring(to.x, to.y);
    Particles.burst(to.x, to.y, 22, { kinds: ['paw', 'star', 'rect'], colors: CONFETTI[0], speed: 360, size: 8, life: 1.2 });
    card.classList.add('ckfx-landed');
    setTimeout(() => card.classList.remove('ckfx-landed'), 1300);
  }

  /* ---------- Luồng chính ---------- */
  async function run(cta) {
    const name = getUserName();
    if (!name) return false;

    const rect = cta.getBoundingClientRect();
    const c = center(rect);
    const showCard = hideCard(name);
    /* Ẩn cả khu vực nút: landing vẽ lại nút giữa chừng cũng không lộ kết quả sớm */
    const setCta = on => document.documentElement.classList.toggle('ckfx-busy', !on);
    let coin = null, scene = null;

    try {
      /* 1. Nút → đồng xu */
      setCta(false);
      coin = makeCoin(rect);
      coin.classList.add('ckfx-spin');
      ring(c.x, c.y);
      Particles.burst(c.x, c.y, 24, { kinds: ['paw', 'star'], colors: CONFETTI[0], speed: 430, size: 9, life: 1.1 });
      const face = coin.firstElementChild;
      play(face, [
        { width: rect.width + 'px', height: rect.height + 'px' },
        { width: COIN + 'px', height: COIN + 'px' }
      ], { duration: reduced() ? 0 : 320, easing: 'cubic-bezier(.3,1.4,.5,1)' });

      /* 2. Ghi lên server */
      await Promise.all([
        window.SRank.requestCheckin(name).catch(e => console.warn('[ctaMorph] checkin:', e && e.message)),
        sleep(MIN_WAIT)
      ]);
      const time = getCheckTime(name);

      if (!time) {
        /* Lỗi: checklist-view.js đã hiện lý do ở thanh trạng thái */
        await play(coin, [0, -9, 9, -7, 7, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 380 });
        return false;
      }

      /* 3. Thành công */
      const card = findCard(name);
      if (card) card.scrollIntoView({ block: 'center' });
      const rank = cardRank(card);
      const court = window.AttendanceCourt;

      if (rank && court && court.buildFigureHTML) {
        const p = center(coin.getBoundingClientRect());
        if (!reduced()) await flyArc(coin, window.innerWidth / 2 - p.x, window.innerHeight * .5 - p.y, 1.5, 480);
        coin.remove();
        scene = await celebrate(rank, name, time);
        /* Trong lúc chúc mừng landing có thể đã vẽ lại → tìm lại thẻ */
        const now = findCard(name);
        await landOnPodium(scene, now, showCard, cardRank(now) || rank);
      } else {
        await landOnCard(coin, card, showCard);
      }
      return true;
    } finally {
      showCard();
      if (coin) coin.remove();
      if (scene) scene.root.remove();
      setCta(true);
    }
  }

  window.__ctaMorph = {
    start: async function (cta) {
      if (!cta || _animating) return false;
      _animating = true;
      try { return await run(cta); }
      catch (e) { console.error('[ctaMorph] error:', e); return false; }
      finally { _animating = false; }
    },
    /* Chỉ chạy hình ảnh, không ghi chấm công */
    preview: async function (rank) {
      if (_animating) return;
      _animating = true;
      try {
        const scene = await celebrate(Number(rank) || 1, getUserName() || 'Mèo Con', '08:00');
        await landOnPodium(scene, null, () => {}, 1);
      } finally { _animating = false; }
    },
    isReady: () => true
  };

  console.log('[ctaMorph] ready ✓ v4.0');
})();
