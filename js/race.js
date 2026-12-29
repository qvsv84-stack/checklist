/* =========================================================
   RACE — đường đua điểm tháng, là mục thứ hai của trang Checklist
   ========================================================= */
(function () {
  "use strict";
  const esc = UI.esc, M = window.Month;
  const page = document.getElementById("clV6Page"), box = page.querySelector("#clv6Race"), head = page.querySelector("#clv6RaceHead");
  const tabs = [...page.querySelectorAll("[data-cl-tab]")];
  let month = M.now().m, on = false, error = "", last = "", timer = 0;
  const me = () => { const u = window.SRank.Auth.getCurrentUser(); return u ? String(u.displayName || "").trim() : ""; };

  function headHTML(rows, mine) {
    if (!rows || !rows.length) return `<p class="rc-big">Tháng ${month}</p><p>${rows ? "Chưa có điểm tháng này" : error ? "Chưa tải được bảng điểm" : "Đang tải bảng điểm…"}</p>`;
    if (!mine) return `<p class="rc-big"><b>${esc(UI.shownName(rows[0].name))}</b></p><p>đang dẫn đầu tháng ${month} với ${rows[0].points.toLocaleString("vi-VN")}đ</p>`;
    const ahead = rows.filter(x => x.points > mine.points).pop();
    return `<p class="rc-big"><b>${mine.place}</b>/${rows.length} <span>hạng của bạn, tháng ${month}</span></p>
      <p>${ahead ? `Kém ${esc(UI.shownName(ahead.name))} ${ahead.points - mine.points}đ` : "Bạn đang dẫn đầu cả đảo"}</p>`;
  }
  function render() {
    if (!on) return;
    const rows = M.peek(month), mine = rows && rows.find(x => x.name === me());
    head.innerHTML = headHTML(rows, mine);
    const nav = `<div class="rc-month"><button type="button" class="round-btn" data-step="-1" aria-label="Tháng trước"${month <= 1 ? " disabled" : ""}>${UI.icon("left")}</button><h2>Tháng ${month}</h2>
      <button type="button" class="round-btn" data-step="1" aria-label="Tháng sau"${month >= M.now().m ? " disabled" : ""}>${UI.icon("right")}</button></div>`;
    let body;
    if (!rows) body = error ? `<div class="empty"><p class="empty-title">Chưa tải được bảng điểm</p><p>${esc(error)}</p><button type="button" class="btn btn-soft" data-retry>Tải lại</button></div>` : '<p class="empty">Đang tải đường đua…</p>';
    else if (!rows.length) body = '<div class="empty"><p class="empty-title">Chưa ai xuất phát</p><p>Chấm công để ghi những điểm đầu tiên của tháng.</p></div>';
    else {
      const max = Math.max(340, rows[0].points), pct = p => Math.max(0, Math.min(1, p / max));
      const goals = M.RANKS.slice(1);
      const lines = goals.map(g => `<i style="--p:${pct(g[1])}"></i>`).join("");
      body = `<div class="race"><div class="rc-goals" aria-hidden="true">${goals.map(g => `<span style="--p:${pct(g[1])}">${g[0]}<small>${g[1]}</small></span>`).join("")}</div>
        <ol>${rows.map((x, i) => `<li class="${x.name === me() ? "me" : ""}${x.place <= 3 ? " top" : ""}" style="--i:${i};--p:${pct(x.points)}">
          <span class="rc-place">${x.place}</span>
          <div class="rc-lane"><div class="rc-who"><b>${esc(UI.shownName(x.name))}</b><span class="rank-badge rank-${esc(x.rank)}">${esc(x.rank)}</span><span class="rc-pts">${x.points.toLocaleString("vi-VN")}đ</span></div>
            <div class="rc-track" aria-hidden="true">${lines}<u></u>${UI.avatarHTML(x.name)}</div></div></li>`).join("")}</ol></div>
        <p class="note">Vạch trên đường là mốc điểm lên hạng A, S, SS và SSS.</p>`;
    }
    const html = nav + body;
    if (html !== last) { last = html; box.innerHTML = html; }
  }
  function load(force) {
    const asked = month;
    error = "";
    return M.load(asked, force).catch(e => { if (asked === month) error = String((e && e.message) || e); }).then(render);
  }
  function replay() { box.classList.add("enter"); clearTimeout(timer); timer = setTimeout(() => box.classList.remove("enter"), 1600); }

  function show(race) {
    on = race;
    page.classList.toggle("race-on", on);
    tabs.forEach(t => { const a = (t.dataset.clTab === "race") === on; t.classList.toggle("active", a); t.setAttribute("aria-selected", String(a)); });
    if (on) { replay(); render(); load(false); }
  }
  page.querySelector(".tabs").addEventListener("click", e => { const t = e.target.closest("[data-cl-tab]"); if (t) show(t.dataset.clTab === "race"); });
  box.addEventListener("click", e => {
    if (e.target.closest("[data-retry]")) { load(true); render(); return; }
    const b = e.target.closest("[data-step]");
    if (!b) return;
    month = Math.max(1, Math.min(M.now().m, month + Number(b.dataset.step)));
    replay(); render(); load(false);
    const again = box.querySelector(`[data-step="${b.dataset.step}"]:not(:disabled)`);
    if (again) again.focus({ preventScroll: true });
  });
  ["monthScore", "displayNameUpdated", "avatarsLoaded"].forEach(ev => window.addEventListener(ev, render));
  window.SRank.Auth.onChange(render);
  window.addEventListener("sb:score:changed", () => { if (on && page.classList.contains("show")) load(true); });
  window.Race = { show, refresh: () => load(true), isOn: () => on };
})();
