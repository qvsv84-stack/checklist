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

  let data = null, loading = null, busy = false, lastHTML = "";

  /* ---------- Khung trang ---------- */
  page.innerHTML = `
    <header class="page-head"><div class="wrap">
      <div class="page-title"><h1>Checklist</h1>
        <button type="button" class="round-btn" id="clv6Sync" aria-label="Đồng bộ">${UI.icon("sync")}</button></div>
      <div class="cl-sum"><p id="clv6StatNum"><b>0</b>/0 <span>người đã chấm công hôm nay</span></p>
        <div class="bar"><i id="clv6Bar"></i></div></div>
      <div class="cl-acts"><button type="button" class="chip-btn" id="clv6Save">${UI.icon("download")}Lưu ảnh</button>
        <button type="button" class="chip-btn" id="clv6Share">${UI.icon("share")}Chia sẻ</button></div>
    </div></header>
    <div class="wrap page-body" id="clv6List"></div>`;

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
  function rowHTML(x) {
    const pts = x.checked || x.points ? `<span class="clv6-pts${x.points > 0 ? " pos" : x.points < 0 ? " neg" : ""}">${signed(x.points)}</span>` : "";
    return `<li class="clv6-card${x.checked ? " checked" : ""}${x.place <= 3 ? " top" + x.place : ""}" data-name="${esc(x.name)}">
      <span class="clv6-rank">${x.place || ""}</span>${UI.avatarHTML(x.name)}
      <span class="clv6-info"><b>${esc(UI.shownName(x.name))}</b><span>${x.checked ? esc(x.time) || "Đã chấm" : "Chưa chấm công"}</span></span>
      ${pts}<span class="rank-badge rank-${esc(x.rank)}" title="Hạng ${esc(x.rank)}">${esc(x.rank)}</span></li>`;
  }
  function render() {
    if (!data) { if (!lastHTML) $("clv6List").innerHTML = '<p class="empty">Đang tải danh sách…</p>'; return; }
    const all = rows(), done = all.filter(x => x.checked), rest = all.filter(x => !x.checked);
    $("clv6StatNum").innerHTML = `<b>${done.length}</b>/${all.length} <span>người đã chấm công hôm nay</span>`;
    $("clv6Bar").style.width = (all.length ? done.length * 100 / all.length : 0) + "%";
    const section = (title, list) => list.length ? `<h2>${title}</h2><ol class="clv6-list">${list.map(rowHTML).join("")}</ol>` : "";
    const html = section("Đã chấm công", done) + section(`Chưa chấm công (${rest.length})`, rest) || '<p class="empty">Chưa có ai trong danh sách.</p>';
    if (html !== lastHTML) { lastHTML = html; $("clv6List").innerHTML = html; }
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
  const RANK_COLORS = { VIP: ["#ffd25e", "#5a3a00"], SSS: ["#c22f3d", "#fff"], SS: ["#8a3fb0", "#fff"], S: ["#d8470f", "#fff"], A: ["#1f66b5", "#fff"], B: ["#dfe9ec", "#43606b"] };
  const PLACE_COLORS = [["#ffd25e", "#5a3a00"], ["#cfd6ea", "#2f3263"], ["#e8a873", "#4d260c"]];

  async function drawCanvas() {
    const all = rows();
    if (!all.length) return null;
    await Promise.all([500, 700, 800].map(w => document.fonts.load(`${w} 16px "Be Vietnam Pro"`, "Đảo Mèo ả").catch(() => {})).concat(
      all.map(async x => { x.img = await loadImage(window.getAvatarUrl(x.name)); })));
    const W = 540, HEAD = 132, ROW = 62, FOOT = 48, PAD = 20, H = HEAD + all.length * ROW + FOOT + 8;
    const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    const canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const c = canvas.getContext("2d");
    c.scale(scale, scale);
    c.textBaseline = "middle";
    const text = (s, x, y, size, weight, color, align, max) => {
      c.font = `${weight} ${size}px "Be Vietnam Pro", system-ui, sans-serif`;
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
    c.fillStyle = "#0a5a6b"; c.fillRect(0, 0, W, HEAD);
    const done = all.filter(x => x.checked).length, now = new Date();
    text("Checklist Đảo Mèo", PAD, 36, 22, 800, "#fff");
    text(now.toLocaleDateString("vi-VN"), W - PAD, 36, 14, 500, "#cfeaf0", "right");
    text(`${done}/${all.length} người đã chấm công`, PAD, 70, 15, 700, "#fff");
    pill(PAD, 94, W - PAD * 2, 10, 5, "rgba(255,255,255,.22)");
    if (done) pill(PAD, 94, Math.max(10, (W - PAD * 2) * done / all.length), 10, 5, "#ffd25e");

    all.forEach((x, i) => {
      const y = HEAD + 8 + i * ROW, cy = y + ROW / 2;
      if (i) { c.fillStyle = "#dfe9ec"; c.fillRect(PAD, y, W - PAD * 2, 1); }
      if (x.place) {
        const col = PLACE_COLORS[x.place - 1] || ["#e3f1f4", "#0b6e7f"];
        circle(PAD + 14, cy, 14, col[0]);
        text(String(x.place), PAD + 14, cy + 1, 13, 800, col[1], "center");
      }
      circle(PAD + 58, cy, 20, "#d5e8ec");
      if (x.img) {
        c.save(); c.beginPath(); c.arc(PAD + 58, cy, 20, 0, 7); c.clip();
        const s = Math.min(x.img.width, x.img.height);
        c.drawImage(x.img, (x.img.width - s) / 2, (x.img.height - s) / 2, s, s, PAD + 38, cy - 20, 40, 40);
        c.restore();
      } else text((UI.shownName(x.name)[0] || "?").toUpperCase(), PAD + 58, cy + 1, 16, 700, "#0b6e7f", "center");
      const col = RANK_COLORS[x.rank] || RANK_COLORS.B;
      pill(W - PAD - 44, cy - 12, 44, 24, 8, col[0]);
      text(x.rank, W - PAD - 22, cy + 1, 12, 800, col[1], "center");
      if (x.checked || x.points) text(signed(x.points), W - PAD - 58, cy + 1, 14, 700, x.points > 0 ? "#1b7a4c" : x.points < 0 ? "#b3261e" : "#5c7681", "right");
      const ink = x.checked ? "#0d2f3d" : "#5c7681";
      text(UI.shownName(x.name), PAD + 90, cy - 9, 15, 700, ink, "left", 265);
      text(x.checked ? x.time || "Đã chấm" : "Chưa chấm công", PAD + 90, cy + 12, 13, 500, "#5c7681");
    });
    text("Cập nhật lúc " + now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }), W / 2, H - 22, 12, 500, "#5c7681", "center");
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
    render();
    refresh();
  }
  function close() {
    page.classList.remove("show");
    page.setAttribute("aria-hidden", "true");
    window.syncQuickTools();
    window.SrankCore.callbacks.renderLanding();
  }

  $("checklistBtn").addEventListener("click", open);
  $("clv6Sync").addEventListener("click", e => {
    const btn = e.currentTarget;
    btn.classList.add("spinning");
    refresh().finally(() => setTimeout(() => btn.classList.remove("spinning"), 400));
  });
  $("clv6Save").addEventListener("click", e => exportImage(e.currentTarget, false));
  $("clv6Share").addEventListener("click", e => exportImage(e.currentTarget, true));
  window.addEventListener("checkinDone", () => { if (isOpen()) setTimeout(refresh, 500); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && isOpen()) refresh(); });
  ["displayNameUpdated", "avatarsLoaded", "avatarUpdated"].forEach(ev => window.addEventListener(ev, render));
  setInterval(() => { if (!document.hidden && isOpen()) refresh(); }, REFRESH_MS);

  window.__clV6 = { open, close, refresh, render, isOpen, draw: drawCanvas };
})();
