/* =========================================================
   LANDING — trang chủ "Đảo Mèo"
   Bầu trời theo giờ Việt Nam, bục top 3 trên đảo, nút chấm công,
   danh sách người đã chấm. Mỗi phần chỉ vẽ lại khi nội dung đổi.
   ========================================================= */
(function () {
  "use strict";
  const S = window.SrankCore;
  if (!S || window.LandingView) return;
  const root = S.els.question;
  const esc = UI.esc;
  const pad = n => String(n).padStart(2, "0");

  /* ---------- Khung ---------- */
  const PALM = `<svg class="palm" viewBox="0 0 120 170" aria-hidden="true">
    <path d="M58 168C54 128 56 92 72 58" fill="none" stroke="#9c6a3c" stroke-width="10" stroke-linecap="round"/>
    <path d="M56 148l10 2M56 126l10 2M59 104l10 3M64 82l9 4" stroke="#7d5029" stroke-width="3" stroke-linecap="round"/>
    <g class="palm-top"><path d="M72 58C54 34 28 34 12 52c20-6 40-2 60 6z" fill="#2c9b6a"/><path d="M72 58C64 28 42 12 20 16c22 6 38 20 52 42z" fill="#39b27c"/>
    <path d="M72 58C78 28 98 14 116 20c-20 4-34 18-44 38z" fill="#2c9b6a"/><path d="M72 58c20-18 38-12 46 6-16-8-30-10-46-6z" fill="#39b27c"/><path d="M72 58c-26 0-40 16-42 36 12-18 24-28 42-36z" fill="#238259"/><path d="M72 58c16 4 28 18 26 38-6-18-14-28-26-38z" fill="#238259"/>
    <circle cx="67" cy="62" r="6" fill="#8a5a2c"/><circle cx="78" cy="63" r="6" fill="#75481f"/></g></svg>`;
  const CAT_ISLAND = `<svg class="cat-island" viewBox="0 0 260 70" aria-hidden="true">
    <path d="M4 70c8-22 30-30 52-30 4-10 8-19 12-23 3-2 5 0 7 3l6 10c8-2 16-2 24 0l6-10c2-3 5-5 7-3 5 5 9 14 12 24 40-14 92-8 118 29z"/></svg>`;
  root.innerHTML = `
    <section class="scene">
      <div class="hero"><div data-slot="leaf"></div><div class="hero-text"><div data-slot="kicker"></div><div data-slot="title"></div><div data-slot="line" class="landing-dynamic-wrap"></div></div></div>
      <div class="sea" aria-hidden="true">${CAT_ISLAND}<i></i><i></i><i></i></div>
      <div class="island"><svg class="sand" viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 62C40 20 120 4 200 4s160 16 200 58c-30 20-110 28-200 28S30 82 0 62z" fill="#d9b06a"/><path d="M12 54C54 18 126 4 200 4s146 14 188 50c-40 16-106 22-188 22S52 70 12 54z" fill="#f6dc9c"/></svg>
        ${PALM}<div data-slot="podium" class="landing-court"></div></div>
    </section>
    <section class="home-sheet" aria-label="Chấm công hôm nay"><div data-slot="pet"></div><div data-slot="court"></div></section>
    <div data-slot="cta" class="cta-slot"></div>`;
  const slots = {};
  root.querySelectorAll("[data-slot]").forEach(el => { slots[el.dataset.slot] = { el, html: null }; });
  function put(name, html) {
    const s = slots[name];
    if (s.html === html) return false;
    s.html = html;
    s.el.innerHTML = html;
    return true;
  }

  /* ---------- Giờ Việt Nam ---------- */
  const VN_OFFSET = 7 * 3600e3, DAY = 86400e3;
  function clock() {
    const now = Date.now() + VN_OFFSET;
    const midnight = Math.floor(now / DAY) * DAY;
    const [h, m] = String(S.checklistLockTime || "21:00").split(":").map(Number);
    const lockAt = midnight + (h * 60 + m) * 60e3;
    const locked = now >= lockAt;
    return { hour: new Date(now).getUTCHours(), locked, left: (locked ? midnight + DAY : lockAt) - now };
  }
  function setSky() {
    const h = clock().hour;
    document.documentElement.dataset.sky = h >= 5 && h < 10 ? "morning" : h >= 10 && h < 16 ? "day" : h >= 16 && h < 19 ? "dusk" : "night";
  }

  /* ---------- Tờ lịch hôm nay: thứ Bảy xanh, Chủ nhật đỏ như lịch bloc ---------- */
  function renderLeaf() { put("leaf", window.Leaf.smallHTML()); }

  /* ---------- Mèo của bạn: chờ hiệu ứng chấm công xong mới thức dậy ---------- */
  function renderPet() {
    if (document.documentElement.classList.contains("ckfx-busy")) return;
    const html = window.Pet ? window.Pet.html() : "";
    const focused = slots.pet.el.contains(document.activeElement) && document.activeElement.getAttributeNames().find(a => a.startsWith("data-pet"));
    if (put("pet", html) && focused) { const el = slots.pet.el.querySelector(`[${focused}]`); if (el) el.focus({ preventScroll: true }); }
  }

  /* ---------- Dòng chữ dưới tiêu đề: lời chạy hoặc đếm ngược ---------- */
  const PHRASE_MS = 3500;
  let phrases = [], phraseIndex = 0, phraseAt = 0;
  function countdownHTML() {
    const c = clock(), t = Math.max(0, Math.floor(c.left / 1000));
    const time = `<b>${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}</b>`;
    return `<span class="birthday-countdown${c.locked ? " ended" : ""}">${UI.icon(c.locked ? "lock" : "clock")}${c.locked ? "Mở lại sau" : "Khoá sau"} ${time}</span>`;
  }
  function renderLine() {
    phrases = (window.__bdTitle && window.__bdTitle.getLyricsPhrases()) || [];
    if (!phrases.length) { put("line", countdownHTML()); return; }
    if (Date.now() - phraseAt >= PHRASE_MS) { phraseAt = Date.now(); phraseIndex++; }
    put("line", `<span class="landing-lyric"><span class="landing-lyric-inner">${esc(phrases[phraseIndex % phrases.length])}</span></span>`);
  }
  setInterval(() => {
    if (document.hidden || document.documentElement.classList.contains("page-open")) return;
    renderLine();
    renderLeaf();
    renderPet();
    setSky();
  }, 1000);

  /* ---------- Dữ liệu ---------- */
  function me() {
    const u = window.SRank && window.SRank.Auth && window.SRank.Auth.getCurrentUser();
    return u ? String(u.displayName || "").trim() : "";
  }
  const checkedList = () => S.names.map((name, i) => ({ name, time: S.times[i] || "", checked: S.checked[i] }))
    .filter(p => p.checked && p.time)
    .sort((a, b) => a.time.localeCompare(b.time));

  function titleHTML() {
    const custom = window.__bdTitle && window.__bdTitle.getHTML();
    if (custom) return `<h1 class="landing-title rainbow-birthday">${custom}</h1>`;
    const h = clock().hour, name = me();
    const hello = h >= 4 && h < 11 ? "Chào buổi sáng" : h < 14 && h >= 11 ? "Chào buổi trưa" : h >= 14 && h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
    return `<h1 class="landing-title rainbow-birthday"><span class="rainbow-line">${hello}</span>${name ? `<span class="rainbow-line">${esc(UI.shownName(name))}</span>` : ""}</h1>`;
  }

  const cheerBtn = (name, cls) => `<button type="button" class="${cls}" data-cheer aria-label="Cổ vũ ${esc(UI.shownName(name))}">${cls === "cheer-hit" ? "" : UI.icon("heart")}</button>`;

  function podiumHTML(list) {
    return window.AttendanceCourt.buildPodiumHTML(list.slice(0, 3).map(p => ({
      display_name: UI.shownName(p.name), name: p.name, time: p.time, avatar_url: S.getAvatarUrl(p.name)
    })));
  }

  function courtHTML(list) {
    const total = S.names.length;
    if (!total) return '<p class="home-empty">Đang tải danh sách…</p>';
    const mine = me();
    const rest = list.slice(3).map((p, i) => `
      <li class="courtier${p.name === mine ? " me" : ""}" data-name="${esc(p.name)}" style="--i:${i}">
        <span class="courtier-rank">${i + 4}</span>${UI.avatarHTML(p.name, "courtier-avatar")}
        <span class="courtier-name">${esc(UI.shownName(p.name))}</span><time>${esc(p.time)}</time>${p.name === mine ? "" : cheerBtn(p.name, "cheer-btn")}</li>`).join("");
    const here = new Set(list.map(p => p.name));
    const waiting = S.names.filter(n => !here.has(n));
    const waitingHTML = waiting.map((n, i) => `<li class="${n === mine ? "me" : ""}" style="--i:${Math.max(0, list.length - 3) + i}">${UI.avatarHTML(n)}<span>${esc(UI.shownName(n))}</span></li>`).join("");
    return `<div class="home-progress"><h2><b>${list.length}</b>/${total} người đã chấm công</h2>
        <button type="button" class="text-btn" data-go="checklist">Xem checklist${UI.icon("right")}</button>
        <div class="bar"><i style="width:${Math.round(list.length * 100 / total)}%"></i></div></div>
      ${list.length ? '<p class="note">Chạm vào một bạn mèo để cổ vũ.</p>' : ""}
      ${rest ? `<h3>Quần thần</h3><ol class="courtiers">${rest}</ol>` : ""}
      ${list.length ? "" : '<p class="home-empty">Chưa ai lên bục. Người chấm công sớm nhất hôm nay sẽ làm Vua Mèo.</p>'}
      ${waiting.length ? `<h3>Còn ${waiting.length} người chưa chấm công</h3><ul class="waiting">${waitingHTML}</ul>` : ""}`;
  }

  /* ---------- Nút chính ---------- */
  function ctaHTML(info) {
    const note = info.action === "locked" ? `Checklist khoá từ ${esc(S.checklistLockTime)} mỗi ngày.`
      : info.action === "mismatch" ? "Nhờ quản trị viên kiểm tra lại tên hiển thị của tài khoản." : "";
    const ico = { login: "login", locked: "lock", mismatch: "user" }[info.action] || "paw";
    return `<div class="cta-bar"><button type="button" class="landing-cta${info.locked ? " locked" : ""}" data-cta="${info.action}"${info.locked ? " disabled" : ""}>${UI.icon(ico)}${esc(info.text)}</button>
      ${note ? `<p class="landing-lock-note">${note}</p>` : ""}</div>`;
  }

  /* ---------- Vẽ ---------- */
  let lastPodium = "", entered = false;
  root.classList.add("enter");
  function render() {
    const list = checkedList();
    const kicker = window.__getKickerRender ? window.__getKickerRender() : null;
    put("kicker", kicker && kicker.html ? `<span class="landing-kicker">${kicker.html}</span>` : "");
    put("title", titleHTML());
    renderLine();
    /* id gradient trong SVG đổi sau mỗi lần dựng, nên so sánh bằng dữ liệu */
    const sig = JSON.stringify(list.slice(0, 3).map(p => [p.name, UI.shownName(p.name), p.time, S.getAvatarUrl(p.name)]));
    if (sig !== lastPodium && window.AttendanceCourt) { slots.podium.el.innerHTML = podiumHTML(list); lastPodium = sig;
      slots.podium.el.querySelectorAll("[data-name]").forEach(el => el.insertAdjacentHTML("beforeend", cheerBtn(el.dataset.name, "cheer-hit"))); }
    renderLeaf();
    put("court", courtHTML(list));
    if (S.names.length && !entered) { entered = true; setTimeout(() => root.classList.remove("enter"), 1500); }
    const info = window.__getCtaInfo ? window.__getCtaInfo() : { text: "Đang tải…", action: "loading", locked: true };
    const done = info.action === "shop";
    renderPet();
    put("cta", done ? "" : ctaHTML(info));
    syncMusicBtn();
  }

  root.addEventListener("click", e => {
    if (e.target.closest('[data-go="checklist"]')) document.getElementById("checklistBtn").click();
  });

  function maybe() {
    if (S.els.checklistPanel.classList.contains("show")) return;
    render();
    if (S.onAfterRenderLanding) S.onAfterRenderLanding();
  }
  function resetHome() {
    if (S.onResetHome) S.onResetHome();
    render();
  }

  /* ---------- Nhạc nền ---------- */
  const MUSIC_KEY = "srank_music_enabled_v1";
  const musicBtn = document.getElementById("landingMusicBtn");
  const audio = new Audio();
  audio.loop = true;
  const music = () => (window.__bdTitle && window.__bdTitle.getMusic()) || { url: "" };
  const wantsMusic = () => { try { return localStorage.getItem(MUSIC_KEY) === "1"; } catch (_) { return false; } };

  function syncMusicBtn() {
    const m = music(), playing = !audio.paused;
    musicBtn.hidden = !m.url;
    musicBtn.setAttribute("aria-pressed", String(playing));
    musicBtn.setAttribute("aria-label", playing ? "Tắt nhạc nền" : "Bật nhạc nền");
    const name = playing ? "music" : "mute";
    if (musicBtn.dataset.icon !== name) { musicBtn.dataset.icon = name; musicBtn.innerHTML = UI.icon(name); }
  }
  function loadMusic() {
    const m = music();
    if (audio.dataset.url !== m.url) {
      audio.dataset.url = m.url;
      if (m.url) audio.src = m.url;
      else { audio.pause(); audio.removeAttribute("src"); }
    }
    audio.volume = Math.max(0, Math.min(1, Number(m.volume ?? 0.4)));
    return !!m.url;
  }
  /* Trình duyệt chỉ cho phát sau khi người dùng chạm vào trang */
  function resumeMusic() {
    if (!wantsMusic() || !loadMusic() || !audio.paused) return;
    audio.play().catch(() => {
      const retry = () => { if (wantsMusic()) audio.play().catch(() => {}); };
      document.addEventListener("pointerdown", retry, { once: true, capture: true });
    });
  }
  audio.addEventListener("play", syncMusicBtn);
  audio.addEventListener("pause", syncMusicBtn);
  musicBtn.addEventListener("click", () => {
    if (!loadMusic()) return;
    const on = audio.paused;
    try { localStorage.setItem(MUSIC_KEY, on ? "1" : "0"); } catch (_) {}
    if (on) audio.play().catch(() => window.Toast.show("Không phát được nhạc. Quản trị viên cần lưu lại link.", { type: "warning", duration: 3500 }));
    else audio.pause();
  });

  /* ---------- Sự kiện ---------- */
  window.LandingView = { render, renderPet, maybe, resetHome };
  window.addEventListener("leafTorn", renderLeaf);
  Object.assign(S.callbacks, { renderLanding: render, maybeRenderLanding: maybe, resetHome });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { setSky(); renderLine(); resumeMusic(); } });
  ["bdTitleChanged", "bdLyricsChanged"].forEach(ev => window.addEventListener(ev, render));
  window.addEventListener("bdMusicChanged", () => { loadMusic(); resumeMusic(); render(); });
  document.addEventListener("DOMContentLoaded", () => setTimeout(resumeMusic, 300), { once: true });
  setSky();
})();
