/* =========================================================
   LEAF — tờ lịch bloc: xem lớn, kéo xuống để xé, có âm lịch và câu trong ngày
   ========================================================= */
(function () {
  "use strict";
  const L = window.Lunar, KEY = "daomeo_torn_day";
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isFresh = () => { try { return localStorage.getItem(KEY) !== String(L.today()); } catch (_) { return false; } };
  const kind = jd => ["sun", "", "", "", "", "", "sat"][L.weekday(jd)];

  /* Tờ nhỏ trên trang chủ */
  function smallHTML() {
    const jd = L.today(), s = L.solarOf(jd), l = L.lunarOf(jd);
    return `<button type="button" class="leaf ${kind(jd)}${isFresh() ? " fresh" : ""}" data-leaf aria-label="Mở tờ lịch ${L.WEEKDAYS[L.weekday(jd)]} ngày ${s.d} tháng ${s.m}">
      <span class="leaf-top">Tháng ${s.m}</span><b>${s.d}</b><span class="leaf-day">${L.WEEKDAYS[L.weekday(jd)]}</span><small>${l.d}/${l.m} âm</small></button>`;
  }

  function pageHTML(jd) {
    const s = L.solarOf(jd), l = L.lunarOf(jd), feast = L.holiday(jd), next = L.nextHoliday(jd + 1);
    return `<div class="tl-top">Tháng ${s.m} <span>${s.y}</span></div>
      <div class="tl-num">${s.d}</div><div class="tl-day">${L.WEEKDAYS[L.weekday(jd)]}</div>
      ${feast ? `<div class="tl-feast">${feast}</div>` : ""}
      <p class="tl-say">${L.saying(jd)}</p>
      <div class="tl-lunar"><b>${l.d}</b><span>Tháng ${l.m}${l.leap ? " nhuận" : ""} âm lịch<br>Ngày ${L.dayName(jd)}, năm ${L.yearName(l.y)}</span></div>
      ${next ? `<div class="tl-next">Còn ${next.days + 1} ngày đến ${next.name}</div>` : ""}`;
  }

  let root = null, jd = 0, busy = false, before = null;
  function paint(el, day) { el.className = "tl-page " + kind(day); el.innerHTML = pageHTML(day); }

  function sync() {
    const t = L.today(), hint = root.querySelector(".tl-hint");
    root.querySelector("[data-now]").hidden = jd === t;
    hint.textContent = jd === t - 1 ? "Kéo tờ hôm qua xuống để xé" : jd === t ? "Hôm nay" : jd > t ? `${jd - t} ngày nữa` : `${t - jd} ngày trước`;
    if (jd === t) { try { localStorage.setItem(KEY, String(t)); } catch (_) {} window.dispatchEvent(new Event("leafTorn")); }
  }
  /* Xé tờ đang nằm trên, tờ kế tiếp đã nằm sẵn bên dưới */
  async function tear(from) {
    if (busy) return;
    busy = true;
    const mine = root;
    const top = root.querySelector(".tl-front"), under = root.querySelector(".tl-under");
    const start = from || { x: 0, y: 0, r: 0 };
    top.classList.add("torn");
    if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) {}
    if (!calm()) {
      const side = start.x < 0 ? -1 : 1;
      await Promise.race([top.animate([
        { transform: `translate(${start.x}px,${start.y}px) rotate(${start.r}deg)` },
        { transform: `translate(${start.x + side * 50}px,${start.y + 90}px) rotate(${start.r + side * 14}deg)`, offset: .35 },
        { transform: `translate(${start.x + side * 130}px,${window.innerHeight}px) rotate(${side * 46}deg)` }
      ], { duration: 620, easing: "cubic-bezier(.45,.05,.8,.6)" }).finished.catch(() => {}), new Promise(r => setTimeout(r, 900))]);
    }
    if (root !== mine) return; /* đã đóng, có thể đã mở lại: lượt xé này bỏ */
    jd++;
    paint(top.firstElementChild, jd); top.classList.remove("torn"); top.style.transform = "";
    paint(under.firstElementChild, jd + 1);
    busy = false; sync();
  }
  function jump(day) {
    if (busy) return;
    jd = day;
    paint(root.querySelector(".tl-front").firstElementChild, jd);
    paint(root.querySelector(".tl-under").firstElementChild, jd + 1);
    sync();
  }

  function open() {
    if (root) return;
    before = document.activeElement;
    jd = L.today() - (isFresh() ? 1 : 0);
    root = document.createElement("div");
    root.className = "sheet-overlay tl show";
    root.innerHTML = `<section role="dialog" aria-modal="true" aria-label="Lịch xé">
      <div class="tl-bar"><p class="tl-hint" aria-live="polite"></p><button type="button" class="round-btn" data-close aria-label="Đóng">${UI.icon("x")}</button></div>
      <div class="tl-block"><div class="tl-under" aria-hidden="true"><div></div></div><div class="tl-front"><div></div></div><i class="tl-spine" aria-hidden="true"></i></div>
      <div class="tl-acts"><button type="button" class="round-btn" data-prev aria-label="Ngày trước">${UI.icon("left")}</button>
        <button type="button" class="btn btn-main" data-tear>Xé tờ này</button>
        <button type="button" class="chip-btn" data-now>Hôm nay</button></div></section>`;
    document.body.appendChild(root);
    jump(jd);
    root.querySelector("[data-tear]").focus({ preventScroll: true });

    root.addEventListener("click", e => {
      if (e.target === root || e.target.closest("[data-close]")) close();
      else if (e.target.closest("[data-prev]")) jump(jd - 1);
      else if (e.target.closest("[data-now]")) jump(L.today());
      else if (e.target.closest("[data-tear]")) tear();
    });
    const front = root.querySelector(".tl-front");
    let drag = null;
    front.addEventListener("pointerdown", e => { if (!busy && e.button === 0) { drag = { x: e.clientX, y: e.clientY }; front.setPointerCapture(e.pointerId); } });
    front.addEventListener("pointermove", e => {
      if (!drag) return;
      const x = (e.clientX - drag.x) * .7, y = Math.max(0, e.clientY - drag.y);
      drag.now = { x, y, r: x / 16 };
      front.style.transform = `translate(${x}px,${y}px) rotate(${x / 16}deg)`;
    });
    const end = e => {
      if (!drag) return;
      const p = drag.now; drag = null;
      if (p && e.type === "pointerup" && p.y > 70) { tear(p); return; }
      if (p) { front.style.transform = ""; if (!calm()) front.animate([{ transform: `translate(${p.x}px,${p.y}px) rotate(${p.r}deg)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.4,.4,1)" }); }
    };
    front.addEventListener("pointerup", end);
    front.addEventListener("pointercancel", end);
    document.addEventListener("keydown", onKey, true);
  }
  function close() {
    if (!root) return;
    document.removeEventListener("keydown", onKey, true);
    root.remove(); root = null; busy = false;
    const back = before && before.isConnected ? before : document.querySelector("[data-leaf]");
    if (back) back.focus({ preventScroll: true });
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const items = [...root.querySelectorAll("button:not([hidden])")], i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-leaf]")) open(); });

  window.Leaf = { smallHTML, open };
})();
