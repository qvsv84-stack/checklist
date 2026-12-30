/* =========================================================
   AUTO CHECKIN — tab "Tự chấm" trong Quản trị, chỉ tienloi thấy
   Chỉ đặt lịch. Máy chủ (supabase/tu-cham-cong.sql) mới là nơi chấm,
   nên không cần mở app lúc đến giờ.
   Load SAU admin-data.js (dùng AdminData.isOwner)
   ========================================================= */
(function () {
  "use strict";
  const S = window.SrankCore, UI = window.UI;
  const nav = document.getElementById("adminPageNav"), content = document.getElementById("adminPageContent");
  if (!S || !UI || !nav || !content) return;

  const $ = id => document.getElementById(id);
  const esc = UI.esc;
  const pad = n => String(n).padStart(2, "0");
  const isOwner = () => !!(window.AdminData && window.AdminData.isOwner());
  /* Lịch chạy theo giờ Việt Nam, kể cả khi máy đang ở múi giờ khác */
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const shortDate = d => d.slice(8) + "/" + d.slice(5, 7);
  const RUN = {
    done: ["Đã chấm", "ok"], already: ["Đã tự chấm trước đó", ""],
    off: ["Bỏ qua vì đang ghi nghỉ", ""], error: ["Lỗi", "bad"]
  };

  let tab, view, schedules = [], editing = null, month = "";
  const picked = new Set(), days = new Set();

  function build() {
    tab = document.createElement("button");
    tab.type = "button";
    tab.className = "admin-tab";
    tab.dataset.adminTab = "auto";
    tab.textContent = "Tự chấm";
    tab.addEventListener("click", () => window.AdminView.switchTab("auto"));
    nav.appendChild(tab);

    view = document.createElement("div");
    view.className = "admin-panel-view";
    view.dataset.adminView = "auto";
    view.innerHTML = `
      <h2>Tự chấm công</h2>
      <p class="note">Chỉ bạn thấy mục này. Đến giờ, máy chủ tự chấm mà không cần mở app. Ai đang ghi phép, nghỉ hoặc không phép hôm đó thì được bỏ qua.</p>
      <div id="autoRows" class="admin-list"></div>
      <details class="panel" id="autoForm"><summary>${UI.icon("plus")}<span id="autoFormTitle">Thêm lịch</span></summary><div class="form">
        <div class="field"><span>Người được chấm</span>
          <div class="auto-pick-head"><span id="autoPickCount" class="note"></span><button id="autoPickAll" class="text-btn" type="button"></button></div>
          <div id="autoPeople" class="auto-people" role="group" aria-label="Người được chấm"></div></div>
        <div class="field"><label for="autoTime">Giờ chấm</label><input id="autoTime" type="time" value="08:00" required></div>
        <div class="field"><span>Ngày chấm</span>
          <div class="admin-filters auto-mode"><button type="button" data-mode="daily">Mỗi ngày</button><button type="button" data-mode="dates">Ngày cụ thể</button></div>
          <div id="autoCal" class="auto-cal"></div></div>
        <div id="autoStatus" class="admin-status" role="status"></div>
        <div class="btn-row"><button id="autoSave" class="btn btn-main" type="button">Lưu lịch</button><button id="autoCancel" class="btn btn-soft" type="button">Huỷ</button></div>
      </div></details>
      <h2 class="auto-log-title">Lần chạy gần đây</h2>
      <div id="autoRuns" class="admin-list"></div>`;
    content.appendChild(view);
    S.els.adminTabs.push(tab);
    S.els.adminViews.push(view);

    $("autoPeople").addEventListener("change", e => {
      e.target.checked ? picked.add(e.target.value) : picked.delete(e.target.value);
      renderCount();
    });
    $("autoPickAll").addEventListener("click", () => {
      const all = people(), full = all.every(n => picked.has(n));
      all.forEach(n => full ? picked.delete(n) : picked.add(n));
      renderPeople();
    });
    view.querySelector(".auto-mode").addEventListener("click", e => {
      if (e.target.dataset.mode) setMode(e.target.dataset.mode);
    });
    $("autoCal").addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.step) {
        const [y, m] = month.split("-").map(Number), d = new Date(y, m - 1 + Number(b.dataset.step), 1);
        month = d.getFullYear() + "-" + pad(d.getMonth() + 1);
      } else {
        const d = b.dataset.date;
        days.has(d) ? days.delete(d) : days.add(d);
      }
      const focus = b.dataset.step ? `[data-step="${b.dataset.step}"]` : `[data-date="${b.dataset.date}"]`;
      renderCal();
      $("autoCal").querySelector(focus)?.focus();
    });
    $("autoRows").addEventListener("click", e => {
      const b = e.target.closest("button[data-act]");
      const s = b && schedules.find(x => String(x.id) === b.dataset.id);
      if (!s) return;
      if (b.dataset.act === "edit") edit(s);
      else if (b.dataset.act === "toggle") act(b, "rpc_auto_checkin_toggle", { p_id: s.id, p_active: !s.active }, s.active ? "Đã tắt lịch" : "Đã bật lịch");
      else remove(s, b);
    });
    $("autoSave").addEventListener("click", save);
    $("autoCancel").addEventListener("click", () => { resetForm(); $("autoForm").open = false; });
    resetForm();
  }

  /* Người đã chọn mà không còn trong danh sách vẫn hiện, để bỏ chọn được */
  const people = () => [...new Set([...S.names, ...picked])];

  function renderPeople() {
    $("autoPeople").innerHTML = people().map(n =>
      `<label class="auto-person"><input type="checkbox" value="${esc(n)}"${picked.has(n) ? " checked" : ""}>${UI.avatarHTML(n)}<span>${esc(UI.shownName(n))}</span></label>`
    ).join("") || '<p class="note">Chưa có danh sách người</p>';
    renderCount();
  }
  function renderCount() {
    const all = people();
    $("autoPickCount").textContent = `Đã chọn ${picked.size}/${all.length}`;
    $("autoPickAll").textContent = all.length && all.every(n => picked.has(n)) ? "Bỏ chọn tất cả" : "Chọn tất cả";
  }

  const mode = () => view.querySelector(".auto-mode .active").dataset.mode;
  function setMode(m) {
    view.querySelectorAll(".auto-mode button").forEach(b => {
      b.classList.toggle("active", b.dataset.mode === m);
      b.setAttribute("aria-pressed", b.dataset.mode === m);
    });
    $("autoCal").hidden = m !== "dates";
    renderCal();
  }

  function renderCal() {
    const [y, m] = month.split("-").map(Number), now = today();
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, last = new Date(y, m, 0).getDate();
    let cells = "";
    for (let d = 1; d <= last; d++) {
      const date = month + "-" + pad(d), on = days.has(date);
      cells += `<button type="button" data-date="${date}" aria-pressed="${on}" aria-label="Ngày ${d} tháng ${m} năm ${y}"${date === now ? ' class="is-today"' : ""}${date < now && !on ? " disabled" : ""}>${d}</button>`;
    }
    $("autoCal").innerHTML = `
      <div class="auto-cal-head"><button class="round-btn" type="button" data-step="-1" aria-label="Tháng trước"${month <= now.slice(0, 7) ? " disabled" : ""}>${UI.icon("left")}</button>
        <b>Tháng ${m}/${y}</b><button class="round-btn" type="button" data-step="1" aria-label="Tháng sau">${UI.icon("right")}</button></div>
      <div class="auto-cal-grid">${["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(x => `<i>${x}</i>`).join("")}${"<span></span>".repeat(lead)}${cells}</div>
      <p class="note">${days.size ? "Đã chọn: " + [...days].sort().map(shortDate).join(", ") : "Chạm vào từng ngày để chọn"}</p>`;
  }

  function resetForm() {
    editing = null;
    picked.clear();
    days.clear();
    month = today().slice(0, 7);
    $("autoTime").value = "08:00";
    $("autoFormTitle").textContent = "Thêm lịch";
    setStatus("");
    setMode("daily");
    renderPeople();
  }

  function edit(s) {
    resetForm();
    editing = s.id;
    s.names.forEach(n => picked.add(n));
    (s.dates || []).forEach(d => days.add(d));
    const next = (s.dates || []).find(d => d >= today());
    if (next) month = next.slice(0, 7);
    $("autoTime").value = s.time;
    $("autoFormTitle").textContent = "Sửa lịch";
    setMode(s.dates ? "dates" : "daily");
    renderPeople();
    $("autoForm").open = true;
    $("autoForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setStatus(msg, bad) {
    $("autoStatus").textContent = msg;
    $("autoStatus").classList.toggle("error", !!bad);
  }
  const toast = (msg, type) => window.Toast?.show(msg, { type: type || "success", duration: type ? 4000 : 2500 });

  async function rpc(fn, args) {
    const { data, error } = await window.__sb.rpc(fn, args);
    if (error) {
      if (error.code === "PGRST202") throw new Error("Máy chủ chưa được cài phần tự chấm công (tệp supabase/tu-cham-cong.sql)");
      throw new Error(error.message || "Không kết nối được máy chủ");
    }
    if (!data || data.ok !== true) throw new Error((data && data.error) || "Máy chủ từ chối");
    return data.data;
  }

  const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

  async function save() {
    const time = $("autoTime").value.slice(0, 5), daily = mode() === "daily";
    const reset = S.resetTime || "00:00";
    if (!picked.size) return setStatus("Chọn ít nhất một người", true);
    if (!time) return setStatus("Chọn giờ chấm", true);
    /* Checklist làm mới sẽ xoá lượt chấm trước nó */
    if (minutes(time) < minutes(reset)) return setStatus(`Chọn giờ từ giờ làm mới checklist (${reset}) trở đi`, true);
    const now = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
    if (!daily && ![...days].some(d => d > today() || (d === today() && time >= now)))
      return setStatus(days.has(today()) ? `Hôm nay đã qua ${time}, chọn thêm ngày khác hoặc giờ muộn hơn` : "Chọn ít nhất một ngày từ hôm nay trở đi", true);
    $("autoSave").disabled = true;
    setStatus("Đang lưu…");
    try {
      await rpc("rpc_auto_checkin_save", { p_id: editing, p_names: [...picked], p_time: time, p_dates: daily ? null : [...days].sort() });
      resetForm();
      $("autoForm").open = false;
      toast("Đã lưu lịch tự chấm");
      await load();
    } catch (e) {
      setStatus("Không lưu được: " + e.message, true);
    } finally {
      $("autoSave").disabled = false;
    }
  }

  async function act(btn, fn, args, done) {
    btn.disabled = true;
    try {
      await rpc(fn, args);
      toast(done);
      await load();
    } catch (e) {
      btn.disabled = false;
      toast(e.message, "error");
    }
  }

  async function remove(s, btn) {
    if (!await UI.confirm("Xoá lịch " + s.time + "?", "Các lượt đã chấm vẫn được giữ, chỉ nhật ký của lịch này bị xoá.", { ok: "Xoá", danger: true })) return;
    if (editing === s.id) { resetForm(); $("autoForm").open = false; }
    act(btn, "rpc_auto_checkin_delete", { p_id: s.id }, "Đã xoá lịch");
  }

  function when(s) {
    if (!s.dates) return "Mỗi ngày";
    const left = s.dates.filter(d => d >= today());
    if (!left.length) return "Đã qua hết ngày";
    return "Ngày " + left.slice(0, 5).map(shortDate).join(", ") + (left.length > 5 ? ` và ${left.length - 5} ngày nữa` : "");
  }

  async function load() {
    try {
      const d = await rpc("rpc_auto_checkin_list");
      schedules = d.schedules;
      $("autoRows").innerHTML = schedules.map(s => {
        const b = (name, label, cls) => `<button class="admin-row-btn${cls || ""}" data-act="${name}" data-id="${s.id}" type="button">${label}</button>`;
        return `<div class="admin-row-item auto-row${s.active ? "" : " is-off"}"><b class="auto-time">${esc(s.time)}</b>
          <span class="admin-row-info"><span class="admin-row-name">${esc(s.names.map(UI.shownName).join(", "))}</span><span class="admin-row-time">${esc(when(s))}${s.active ? "" : ", đang tắt"}</span></span>
          <span class="admin-row-acts">${b("edit", "Sửa")}${b("toggle", s.active ? "Tắt" : "Bật")}${b("delete", "Xoá", " danger")}</span></div>`;
      }).join("") || '<div class="admin-list-empty">Chưa có lịch nào</div>';
      $("autoRuns").innerHTML = d.runs.map(r => {
        const [label, cls] = RUN[r.status] || [r.status, ""];
        return `<div class="admin-row-item">${UI.avatarHTML(r.name)}<span class="admin-row-info"><span class="admin-row-name">${esc(UI.shownName(r.name))}</span><span class="auto-run ${cls}">${esc(label + (r.detail ? ": " + r.detail : ""))}</span></span><span class="note">${esc(r.at)}</span></div>`;
      }).join("") || '<div class="admin-list-empty">Chưa chạy lần nào</div>';
    } catch (e) {
      $("autoRows").innerHTML = `<div class="admin-banner">${esc(e.message)}</div>`;
      $("autoRuns").innerHTML = "";
    }
  }

  async function render() {
    if (!isOwner()) return;
    renderPeople();
    if (!schedules.length) $("autoRows").innerHTML = '<div class="admin-list-empty">Đang tải…</div>';
    await load();
  }

  /* Tài khoản khác thì tab không tồn tại trong trang */
  function sync() {
    const owner = isOwner();
    if (owner && !tab) build();
    else if (!owner && tab) {
      const wasOpen = tab.classList.contains("active");
      S.els.adminTabs.splice(S.els.adminTabs.indexOf(tab), 1);
      S.els.adminViews.splice(S.els.adminViews.indexOf(view), 1);
      tab.remove();
      view.remove();
      tab = view = null;
      schedules = [];
      if (wasOpen) window.AdminView.switchTab("checklist");
    }
  }

  S.callbacks.renderAdminAuto = render;
  sync();
  window.SRank?.Auth?.onChange?.(sync);
})();
