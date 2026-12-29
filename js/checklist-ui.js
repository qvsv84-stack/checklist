/* =========================================================
   CHECKLIST PAGE — trang "Checklist hôm nay" (#clV6Page)
   Danh sách ai đã chấm công, điểm hôm nay, và xuất ảnh để lưu/chia sẻ.
   ========================================================= */
(function () {
  "use strict";
  if (window.__clV6) return;
  const $ = id => document.getElementById(id);
  const page = $("clV6Page");
  const esc = UI.esc;
  const REFRESH_MS = 25000, AVATAR_TIMEOUT = 5000;

  let data = null, loading = null, busy = false, lastHTML = "", enterTimer = 0;

  /* ---------- Khung trang ---------- */
  page.innerHTML = `
    <header class="page-head"><div class="wrap">
      <div class="page-title"><h1>Checklist</h1>
        <button type="button" class="round-btn" id="clv6Sync" aria-label="Đồng bộ">${UI.icon("sync")}</button></div>
      <div class="cl-today"><div class="cl-sum"><p id="clv6StatNum"></p><div><p id="clv6StatRest"></p><div class="punch" id="clv6Punch" aria-hidden="true"></div></div></div>
      <div class="cl-acts"><button type="button" class="chip-btn" id="clv6Save">${UI.icon("download")}Lưu ảnh</button>
        <button type="button" class="chip-btn" id="clv6Share">${UI.icon("share")}Chia sẻ</button></div></div>
      <div id="clv6RaceHead" class="rc-head"></div>
      <div class="tabs" role="tablist"><button type="button" role="tab" class="active" aria-selected="true" data-cl-tab="today">Hôm nay</button><button type="button" role="tab" aria-selected="false" data-cl-tab="race">Đua điểm tháng</button></div>
    </div></header>
    <div class="wrap page-body" id="clv6List"></div>
    <div class="wrap page-body" id="clv6Race"></div>`;

  /* ---------- Dữ liệu ---------- */
  function rows() {
    if (!data) return [];
    const list = data.names.map((name, i) => ({
      name, checked: !!(data.checks || [])[i], time: String((data.times || [])[i] || ""),
      points: Number((data.todayPoints || [])[i]) || 0, rank: (data.ranks || [])[i] || "B"
    }));
    const done = list.filter(x => x.checked).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
    done.forEach((x, i) => { x.place = i + 1; });
    return done.concat(list.filter(x => !x.checked));
  }

  function refresh() {
    if (!loading) {
      loading = (async () => {
        try {
          const r = await window.__srankApi("getData", { _ts: Date.now() }, 15000);
          if (r && r.ok && r.data && Array.isArray(r.data.names)) { data = r.data; render(); return true; }
        } catch (e) { console.warn("[CL6] getData:", e && e.message); }
        return false;
      })().finally(() => { loading = null; });
    }
    return loading;
  }

  /* ---------- Vẽ danh sách ---------- */
  const signed = p => (p > 0 ? "+" : "") + p + "đ";
  function rowHTML(x, i) {
    const pts = x.checked || x.points ? `<span class="clv6-pts${x.points > 0 ? " pos" : x.points < 0 ? " neg" : ""}">${signed(x.points)}</span>` : "";
    return `<li class="clv6-card${x.checked ? " checked" : ""}${x.place <= 3 ? " top" + x.place : ""}" data-name="${esc(x.name)}" style="--i:${i}">
      ${x.place ? `<span class="clv6-rank">${x.place}</span>` : ""}${UI.avatarHTML(x.name)}
      <span class="clv6-info"><b>${esc(UI.shownName(x.name))}</b><span><span class="rank-badge rank-${esc(x.rank)}" title="Hạng ${esc(x.rank)}">${esc(x.rank)}</span>${pts}${x.checked ? "" : "<span>Chưa chấm công</span>"}</span></span>
      ${x.checked ? `<span class="stamp"><small>Đã chấm</small><time>${esc(x.time) || "✓"}</time></span>` : ""}</li>`;
  }
  function render() {
    const listEl = $("clv6List");
    if (!data) { if (!lastHTML) listEl.innerHTML = '<p class="empty">Đang tải danh sách…</p>'; return; }
    const all = rows(), done = all.filter(x => x.checked), rest = all.filter(x => !x.checked);
    $("clv6StatNum").innerHTML = `<b>${done.length}</b>/${all.length} <span>người đã chấm công</span>`;
    $("clv6StatRest").textContent = !all.length ? "" : rest.length ? `Còn ${rest.length} người chưa chấm công` : "Hôm nay đã đủ mặt cả đảo";
    $("clv6Punch").innerHTML = all.map(x => `<i${x.checked ? ' class="on"' : ""}>${UI.icon("paw")}</i>`).join("");
    const section = (title, list, from) => list.length ? `<h2>${title}</h2><ol class="clv6-list">${list.map((x, i) => rowHTML(x, from + i)).join("")}</ol>` : "";
    const html = section("Đã chấm công", done, 0) + section("Chưa chấm công", rest, done.length) || '<p class="empty">Chưa có ai trong danh sách.</p>';
    if (html !== lastHTML) { lastHTML = html; listEl.innerHTML = html; }
    /* Hiệu ứng lần lượt chỉ chạy khi mở trang, không chạy lại mỗi lần đồng bộ */
    if (isOpen() && !enterTimer) enterTimer = setTimeout(() => listEl.classList.remove("enter"), 1500);
  }

  /* ---------- Xuất ảnh ---------- */
  function loadImage(url) {
    return new Promise(resolve => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      setTimeout(() => resolve(null), AVATAR_TIMEOUT);
      img.src = url;
    });
  }
  const RANK_COLORS = { VIP: ["#f7d154", "#5a3a00"], SSS: ["#c22f3d", "#fff"], SS: ["#8a3fb0", "#fff"], S: ["#d8470f", "#fff"], A: ["#1f66b5", "#fff"], B: ["#d3dec9", "#48594f"] };
  const PLACE_COLORS = [["#f7d154", "#5a3a00"], ["#cfd6ea", "#2f3263"], ["#e8a873", "#4d260c"]];

  async function drawCanvas() {
    const all = rows();
    if (!all.length) return null;
    await Promise.all([500, 700, 800].map(w => document.fonts.load(`${w} 16px "Be Vietnam Pro"`, "Đảo Mèo ả").catch(() => {})).concat(
      [document.fonts.load('26px "Yeseva One"', "Đảo Mèo ả").catch(() => {})],
      all.map(async x => { x.img = await loadImage(window.getAvatarUrl(x.name)); })));
    const W = 540, HEAD = 132, ROW = 62, FOOT = 48, PAD = 20, H = HEAD + all.length * ROW + FOOT + 8;
    const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    const canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const c = canvas.getContext("2d");
    c.scale(scale, scale);
    c.textBaseline = "middle";
    const text = (s, x, y, size, weight, color, align, max) => {
      c.font = weight === "display" ? `${size}px "Yeseva One", Georgia, serif` : `${weight} ${size}px "Be Vietnam Pro", system-ui, sans-serif`;
      c.fillStyle = color; c.textAlign = align || "left";
      if (max && c.measureText(s).width > max) {
        const chars = Array.from(s);
        while (chars.length > 1 && c.measureText(chars.join("") + "…").width > max) chars.pop();
        s = chars.join("") + "…";
      }
      c.fillText(s, x, y);
    };
    const pill = (x, y, w, h, r, color) => {
      c.beginPath(); c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
      c.closePath(); c.fillStyle = color; c.fill();
    };
    const circle = (x, y, r, color) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); };

    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#173d2c"; c.fillRect(0, 0, W, HEAD);
    const done = all.filter(x => x.checked).length, now = new Date();
    text("Checklist Đảo Mèo", PAD, 36, 27, "display", "#fff");
    text(now.toLocaleDateString("vi-VN"), W - PAD, 36, 14, 500, "#cfe0c3", "right");
    text(`${done}/${all.length} người đã chấm công`, PAD, 70, 15, 700, "#fff");
    pill(PAD, 94, W - PAD * 2, 10, 5, "rgba(255,255,255,.22)");
    if (done) pill(PAD, 94, Math.max(10, (W - PAD * 2) * done / all.length), 10, 5, "#f7d154");

    all.forEach((x, i) => {
      const y = HEAD + 8 + i * ROW, cy = y + ROW / 2;
      if (i) { c.fillStyle = "#d3dec9"; c.fillRect(PAD, y, W - PAD * 2, 1); }
      if (x.place) {
        const col = PLACE_COLORS[x.place - 1] || ["#dbe8cf", "#2f6a4a"];
        circle(PAD + 14, cy, 14, col[0]);
        text(String(x.place), PAD + 14, cy + 1, 13, 800, col[1], "center");
      }
      circle(PAD + 58, cy, 20, "#cfe0c3");
      if (x.img) {
        c.save(); c.beginPath(); c.arc(PAD + 58, cy, 20, 0, 7); c.clip();
        const s = Math.min(x.img.width, x.img.height);
        c.drawImage(x.img, (x.img.width - s) / 2, (x.img.height - s) / 2, s, s, PAD + 38, cy - 20, 40, 40);
        c.restore();
      } else text((UI.shownName(x.name)[0] || "?").toUpperCase(), PAD + 58, cy + 1, 16, 700, "#2f6a4a", "center");
      const col = RANK_COLORS[x.rank] || RANK_COLORS.B;
      pill(W - PAD - 44, cy - 12, 44, 24, 8, col[0]);
      text(x.rank, W - PAD - 22, cy + 1, 12, 800, col[1], "center");
      if (x.checked || x.points) text(signed(x.points), W - PAD - 58, cy + 1, 14, 700, x.points > 0 ? "#1b7a4c" : x.points < 0 ? "#b3261e" : "#536459", "right");
      const ink = x.checked ? "#17271e" : "#536459";
      text(UI.shownName(x.name), PAD + 90, cy - 9, 15, 700, ink, "left", 265);
      text(x.checked ? x.time || "Đã chấm" : "Chưa chấm công", PAD + 90, cy + 12, 13, 500, "#536459");
    });
    text("Cập nhật lúc " + now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }), W / 2, H - 22, 12, 500, "#536459", "center");
    return canvas;
  }

  async function exportImage(btn, share) {
    if (busy) return;
    busy = true; btn.disabled = true;
    const say = (msg, type) => window.Toast.show(msg, { type: type || "success", duration: 2600 });
    try {
      const canvas = await drawCanvas();
      if (!canvas) throw new Error("chưa có dữ liệu");
      const blob = await new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error("không tạo được ảnh")), "image/png"));
      const filename = "checklist-" + window.SrankCore.todayKey() + ".png";
      const file = new File([blob], filename, { type: "image/png" });
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: "Checklist Đảo Mèo" }); return; }
        catch (e) { if (e && e.name === "AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say(share ? "Máy này không chia sẻ trực tiếp được nên đã lưu ảnh" : "Đã lưu ảnh");
    } catch (e) {
      say("Không xuất được ảnh: " + (e.message || e), "error");
    } finally { busy = false; btn.disabled = false; }
  }

  /* ---------- Mở / đóng ---------- */
  const isOpen = () => page.classList.contains("show");
  function open() {
    page.classList.add("show");
    page.setAttribute("aria-hidden", "false");
    window.syncQuickTools();
    clearTimeout(enterTimer); enterTimer = 0;
    $("clv6List").classList.add("enter");
    render();
    refresh();
    window.Race.show(window.Race.isOn());
  }
  function close() {
    page.classList.remove("show");
    page.setAttribute("aria-hidden", "true");
    clearTimeout(enterTimer); enterTimer = 0;
    window.syncQuickTools();
    window.SrankCore.callbacks.renderLanding();
  }

  $("checklistBtn").addEventListener("click", open);
  $("clv6Sync").addEventListener("click", e => {
    const btn = e.currentTarget;
    btn.classList.add("spinning");
    Promise.all([refresh(), window.Race.isOn() && window.Race.refresh()]).finally(() => setTimeout(() => btn.classList.remove("spinning"), 400));
  });
  $("clv6Save").addEventListener("click", e => exportImage(e.currentTarget, false));
  $("clv6Share").addEventListener("click", e => exportImage(e.currentTarget, true));
  window.addEventListener("checkinDone", () => { if (isOpen()) setTimeout(refresh, 500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && isOpen()) refresh(); });
  ["displayNameUpdated", "avatarsLoaded", "avatarUpdated"].forEach(ev => window.addEventListener(ev, render));
  setInterval(() => { if (!document.hidden && isOpen()) refresh(); }, REFRESH_MS);

  window.__clV6 = { open, close, refresh, render, isOpen, draw: drawCanvas };
})();
