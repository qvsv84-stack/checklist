/* =========================================================
   PET — mèo của bạn trên trang chủ
   Ngủ khi chưa chấm công, thức khi đã chấm. Đồ đeo theo hạng của tháng.
   Tên và màu lông lưu trên máy này.
   ========================================================= */
(function () {
  "use strict";
  const S = window.SrankCore, esc = UI.esc;
  const COATS = {
    cam: { name: "Cam", fur: "#ffc466", dark: "#e58f2b", line: "#7d4310", ear: "#ffb3a7" },
    xam: { name: "Xám xanh", fur: "#c3cedb", dark: "#8595aa", line: "#36445a", ear: "#f3b9c6" },
    kem: { name: "Kem", fur: "#fff3dc", dark: "#e2c59a", line: "#7a5a36", ear: "#f7bfae" },
    den: { name: "Mun", fur: "#4a5550", dark: "#2b3430", line: "#141c18", ear: "#d98f8f" }
  };
  const GEAR = { B: "", A: "khăn đỏ", S: "chuông vàng", SS: "vòng lá", SSS: "vương miện" };
  const PURRS = ["Gừ gừ gừ…", "Gãi thêm đi, đang sướng", "Meo! Tay bạn ấm ghê", "Xin thêm con cá nữa", "Ngoao, đúng chỗ ngứa"];

  const load = who => { try { const p = JSON.parse(localStorage.getItem("daomeo_pet_" + who)) || {}; return { name: String(p.name || "Miu").slice(0, 20), coat: COATS[p.coat] ? p.coat : "cam" }; } catch (_) { return { name: "Miu", coat: "cam" }; } };
  const me = () => { const u = window.SRank.Auth.getCurrentUser(); return u ? String(u.displayName || "").trim() : ""; };

  function gear(rank) {
    const line = "#6b3a05";
    const lv = { A: 1, S: 2, SS: 3, SSS: 4, VIP: 4 }[rank] || 0;
    const scarf = lv ? `<path d="M46 93q34 17 68 0l2 9q-36 18-72 0z" fill="#d5301f" stroke="#7c1a0f" stroke-width="2.5" stroke-linejoin="round"/>${lv === 1 ? '<path d="M100 103l12 20 7-5-9-20z" fill="#d5301f" stroke="#7c1a0f" stroke-width="2.5" stroke-linejoin="round"/>' : ""}` : "";
    const bell = lv > 1 ? `<circle cx="80" cy="110" r="8" fill="#f7d154" stroke="${line}" stroke-width="2.5"/><path d="M73 110h14M80 112v5" stroke="${line}" stroke-width="2.2" stroke-linecap="round"/>` : "";
    const wreath = lv === 3 ? `<g fill="#4fa565" stroke="#1c5a33" stroke-width="2" stroke-linejoin="round"><path d="M52 30q-8-9-3-18 11 4 9 16z"/><path d="M66 23q-6-11 1-19 10 7 6 18z"/><path d="M108 30q8-9 3-18-11 4-9 16z"/><path d="M94 23q6-11-1-19-10 7-6 18z"/></g><circle cx="80" cy="18" r="5" fill="#d5301f" stroke="#7c1a0f" stroke-width="2"/>` : "";
    const crown = lv === 4 ? `<path d="M58 28L53 5l14 9L80-3l13 17 14-9-5 23q-22 8-44 0z" fill="#f7d154" stroke="${line}" stroke-width="3" stroke-linejoin="round"/><circle cx="80" cy="17" r="4.5" fill="#d5301f"/><circle cx="66" cy="20" r="2.6" fill="#2f6a4a"/><circle cx="94" cy="20" r="2.6" fill="#2f6a4a"/>` : "";
    return { neck: scarf + bell, head: wreath + crown };
  }
  function catSVG(coat, awake, rank) {
    const c = COATS[coat], g = gear(rank), st = `stroke="${c.line}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
    const tail = awake ? "M112 130c30 4 38-20 28-34-6-9 2-18 8-14" : "M116 134c20 8 34-6 22-14-12-6-40 4-58 14";
    const ear = `<path d="M44 50q-9-24-3-38 2-4 7-1 16 9 24 23z" fill="${c.fur}" ${st}/><path d="M48 40q-3-13-1-19 9 6 14 13z" fill="${c.ear}"/>`;
    const eye = x => `<g class="pet-eye"><ellipse cx="${x}" cy="60" rx="6" ry="7.5" fill="${coat === "den" ? "#f7d154" : "#2b2118"}"/>${coat === "den" ? `<ellipse cx="${x}" cy="60" rx="2.4" ry="6" fill="#141c18"/>` : ""}<circle cx="${x + 2}" cy="57" r="2.2" fill="#fff"/></g>`;
    const shut = x => `<path class="pet-shut" d="M${x - 7} 61q7 ${awake ? -8 : 7} 14 0" fill="none" ${st}/>`;
    const face = `<path d="M80 26c27 0 42 15 42 35 0 22-19 34-42 34S38 83 38 61c0-20 15-35 42-35z" fill="${c.fur}" ${st}/>
      <path d="M70 29l3 11M80 27v13M90 29l-3 11" stroke="${c.dark}" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="80" cy="77" rx="17" ry="12" fill="#fffaf2" opacity="${coat === "den" ? .9 : 1}"/>
      <g class="pet-open">${awake ? eye(62) + eye(98) : ""}</g><g class="pet-closed">${shut(62)}${shut(98)}</g>
      <path d="M76 70h8l-4 4.5z" fill="#e8707f" stroke="#e8707f" stroke-width="2" stroke-linejoin="round"/><path d="M80 75q-1 6-7 5M80 75q1 6 7 5" fill="none" stroke="#5b3a28" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M48 72l-15-3M48 78l-14 3M112 72l15-3M112 78l14 3" stroke="${c.line}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
    const body = awake
      ? `<path d="M52 92c-14 16-18 34-14 50h84c4-16 0-34-14-50z" fill="${c.fur}" ${st}/><path d="M62 104q18 12 36 0 6 20 0 38H62q-6-18 0-38z" fill="#fffaf2" opacity="${coat === "den" ? .25 : .8}"/><ellipse cx="62" cy="141" rx="14" ry="8" fill="${c.fur}" ${st}/><ellipse cx="98" cy="141" rx="14" ry="8" fill="${c.fur}" ${st}/>`
      : `<path d="M28 128c0-22 22-36 52-36s52 14 52 36c0 14-20 20-52 20s-52-6-52-20z" fill="${c.fur}" ${st}/>`;
    return `<svg viewBox="-2 -10 168 164" aria-hidden="true"><ellipse cx="80" cy="148" rx="62" ry="6" fill="#173d2c" opacity=".16"/>
      <g class="pet-tail"><path d="${tail}" fill="none" stroke="${c.line}" stroke-width="17" stroke-linecap="round"/><path d="${tail}" fill="none" stroke="${c.dark}" stroke-width="11" stroke-linecap="round"/></g>
      <g class="pet-body">${body}${awake ? "" : '<g transform="translate(0 26)">'}<g class="pet-head">${ear}<g transform="translate(160 0) scale(-1 1)">${ear}</g>${face}${g.head}</g>${g.neck}${awake ? "" : "</g>"}</g></svg>${awake ? "" : '<i class="pet-z" aria-hidden="true">z<i>z</i><i>z</i></i>'}`;
  }

  /* Chuỗi ngày của tháng này, lấy từ lịch chấm công đã tải */
  let person = null;
  window.addEventListener("attendanceData", e => { const t = window.Month.now(); if (e.detail.month === t.m && e.detail.year === t.y) { person = e.detail.employees; paint(); } });
  function streakOf(name, done) {
    const p = person && person.find(x => String(x.name || "").trim() === name), t = window.Month.now();
    return p ? window.Month.streak(p.days, t.y, t.m, t.d, done).run : 0;
  }

  let speech = "", speechTimer = 0;
  function html() {
    const who = me(), i = S.names.indexOf(who);
    if (!who || i < 0) return "";
    const pet = load(who), done = !!(S.checked[i] && S.times[i]);
    const rows = window.Month.peek(window.Month.now().m), row = rows && rows.find(x => x.name === who);
    const points = row ? row.points : S.points[i] || 0, rank = row ? row.rank : S.ranks[i] || "B";
    const next = rank === "VIP" ? null : window.Month.nextRank(points), run = streakOf(who, done);
    const place = done ? S.names.filter((n, k) => S.checked[k] && S.times[k] && S.times[k] < S.times[i]).length + 1 : 0;
    const say = speech || (done ? `Bạn chấm công lúc ${S.times[i]}, hạng ${place} hôm nay` : S.isChecklistLocked() ? "Hôm nay khoá rồi, mai mình dậy sớm nhé" : `${pet.name} còn đang ngủ. Chấm công để đánh thức`);
    return `<div class="pet-card${done ? " awake" : ""}">
      <button type="button" class="pet-cat" data-pet aria-label="Vuốt ve ${esc(pet.name)}">${catSVG(pet.coat, done, rank)}</button>
      <div class="pet-info"><div class="pet-name"><b>${esc(pet.name)}</b><span class="rank-badge rank-${esc(rank)}">${esc(rank)}</span>
          <button type="button" class="pet-edit" data-pet-edit aria-label="Đổi tên và màu lông">${UI.icon("edit")}</button></div>
        <p class="pet-say" aria-live="polite">${esc(say)}</p>
        <div class="pet-xp"><div class="bar"><i style="width:${next ? Math.max(4, Math.min(100, Math.round((points - next.from) * 100 / (next.to - next.from)))) : 100}%"></i></div>
          <span>${next ? `Còn ${next.need}đ lên ${next.rank}, ${esc(pet.name)} có ${GEAR[next.rank]}` : "Hạng cao nhất rồi, meo!"}</span></div></div>
      <dl class="pet-stats"><div><dt>Điểm tháng</dt><dd>${points.toLocaleString("vi-VN")}</dd></div>
        <div><dt>Hạng tháng</dt><dd>${row ? row.place : "…"}</dd></div>
        <div title="Số ngày làm liền trong tháng không quên chấm, không nghỉ không phép"><dt>Chuỗi ngày</dt><dd>${run}</dd></div></dl>
      ${done ? `<button type="button" class="landing-cta pet-shop" data-cta="shop">${UI.icon("gift")}Vào Shop đổi thưởng</button>` : ""}</div>`;
  }
  const paint = () => { if (window.LandingView) window.LandingView.renderPet(); };

  document.getElementById("question").addEventListener("click", async e => {
    const cat = e.target.closest("[data-pet]");
    if (cat) {
      window.Cheer.burst(cat, 6);
      if (navigator.vibrate) try { navigator.vibrate([12, 40, 12]); } catch (_) {}
      const awake = cat.closest(".awake");
      speech = awake ? PURRS[Math.floor(Math.random() * PURRS.length)] : "Suỵt… cho mèo ngủ thêm năm phút";
      paint();
      const now = document.querySelector("[data-pet]");
      now.classList.add("happy"); now.focus({ preventScroll: true });
      clearTimeout(speechTimer);
      speechTimer = setTimeout(() => { speech = ""; now.classList.remove("happy"); paint(); }, 2200);
      return;
    }
    if (!e.target.closest("[data-pet-edit]")) return;
    const who = me(), pet = load(who);
    const v = await UI.dialog({ title: "Mèo của bạn", text: "Tên và màu lông chỉ lưu trên máy này.", ok: "Lưu", fields: [
      { name: "name", label: "Tên mèo", value: pet.name, maxlength: 20 },
      { name: "coat", label: "Màu lông", value: pet.coat, options: Object.keys(COATS).map(k => [k, COATS[k].name]) }
    ], validate: x => x.name ? "" : "Mèo cần có tên chứ" });
    if (!v) return;
    try { localStorage.setItem("daomeo_pet_" + who, JSON.stringify(v)); }
    catch (_) { window.Toast.show("Máy này không cho lưu, mèo vẫn giữ tên và màu lông cũ", { type: "error", duration: 4000 }); }
    paint();
  });

  const refresh = force => { if (me()) window.Month.load(window.Month.now().m, force === true).catch(() => {}); };
  window.SRank.Auth.onChange(refresh);
  window.addEventListener("sb:score:changed", () => refresh(true));
  window.addEventListener("monthScore", paint);
  refresh();
  window.Pet = { html };
})();
