/* =========================================================
   SHOP VIEW — cửa hàng, bộ sưu tập và vòng quay.
   Nội dung #shopPage chỉ được dựng khi người dùng mở shop lần đầu.
   ========================================================= */
(function(){
  "use strict";
  if (window.__shopLoaded) return;
  window.__shopLoaded = true;

  const PAGE_ID = "shopPage";
  const REFRESH_MS = 60000;
  const $ = id => document.getElementById(id);
  const Toast = window.Toast;

  const SPIN_MAX_DAILY = 3;
  const SPIN_COST = 100;
  const SPIN_TOTAL = 20;

  const S = {
    items: [],
    categories: [],
    collection: [],
    equipped: null,
    balance: { points: 0, spent: 0, available: 0, detail: {} },
    currentUser: null,
    activeCategory: "",
    activeTab: "shop",
    spin: { used: 0, remaining: 3, max: 3, cost: 100, loaded: false, spinning: false, isAdminTest: false },
    loading: false,
    pageOpen: false,
    booted: false,
    pageCreated: false,
    timer: null
  };

  function log(...a) { console.log("[Shop]", ...a); }
  function setStatus(m) {
    try { if (window.SRank && window.SRank.setStatus) window.SRank.setStatus(m); } catch(_) {}
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function displayName(name) {
    try { if (window.DN) return window.DN(name) || name; } catch(_) {}
    return name || "";
  }
  function formatPoints(n) {
    const v = Number(n) || 0;
    return v.toLocaleString("vi-VN") + "đ";
  }
  function getMonthKey() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  function getMonthLabel() {
    const d = new Date();
    return "Tháng " + (d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function fmtDate(iso) {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.getDate().toString().padStart(2,"0") + "/"
        + (d.getMonth()+1).toString().padStart(2,"0") + "/"
        + d.getFullYear();
    } catch(_) { return ""; }
  }

  /* ═══════════════════════════════════════════════════════
     ENSURE PAGE — chỉ gọi khi user mở shop lần đầu
     ═══════════════════════════════════════════════════════ */
  function ensurePage() {
    const page = $(PAGE_ID);
    if (S.pageCreated) return page;
    page.innerHTML = `
      <header class="page-head"><div class="wrap">
        <div class="page-title"><h1>Shop thưởng</h1>
          <button class="round-btn" id="shopSync" type="button" aria-label="Đồng bộ">${UI.icon("sync")}</button></div>
        <div class="shop-wallet">
          <div id="shopUserAvatarWrap"><span class="avatar avatar-lg" id="shopUserAvatar"></span></div>
          <div class="shop-avail"><span>Điểm khả dụng</span><b id="shopPointsAvail">0đ</b></div>
          <dl class="shop-sums"><div><dt>Kiếm được</dt><dd id="shopPointsEarn">0đ</dd></div><div><dt>Đã tiêu</dt><dd id="shopPointsSpent">0đ</dd></div></dl>
        </div>
        <p class="shop-detail"><span id="shopUserMonth"></span><span id="shopPointsDetail"></span></p>
        <div class="tabs" id="shopTabs">
          <button class="shop-tab active" data-tab="shop" type="button">Cửa hàng</button>
          <button class="shop-tab" data-tab="collection" type="button">Bộ sưu tập <span id="shopCollectionCount"></span></button>
          <button class="shop-tab" data-tab="spin" type="button">Vòng quay</button>
        </div>
      </div></header>
      <div class="wrap page-body" id="shopBody">
        <div class="shop-filters" id="shopFilters"></div>
        <div class="shop-grid" id="shopGrid"></div>
        <div id="shopCollection" style="display:none"><div class="shop-collection-grid" id="shopCollectionGrid"></div></div>
        <div class="shop-spin" id="shopSpin" style="display:none">
          <div class="shop-spin-stage">
            <svg class="shop-spin-pointer" viewBox="0 0 36 44" aria-hidden="true"><path d="M18 42 4 18a16 16 0 1 1 28 0z" fill="#d8470f" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="18" cy="15" r="5" fill="#fff"/></svg>
            <svg class="shop-spin-wheel" id="shopSpinWheel" viewBox="0 0 400 400" role="img" aria-label="Vòng quay 20 ô, từ 10 đến 200 điểm">
              <circle cx="200" cy="200" r="196" fill="#0a5a6b"/><g id="shopSpinWheelG"></g>
              <circle cx="200" cy="200" r="42" fill="#fff" stroke="#0a5a6b" stroke-width="6"/>
              <g fill="#0b6e7f"><ellipse cx="200" cy="209" rx="14" ry="11"/><ellipse cx="183" cy="196" rx="5.5" ry="7"/><ellipse cx="193.5" cy="185" rx="5.5" ry="7.5"/><ellipse cx="206.5" cy="185" rx="5.5" ry="7.5"/><ellipse cx="217" cy="196" rx="5.5" ry="7"/></g>
            </svg>
          </div>
          <p class="shop-spin-status" id="shopSpinStatus">Đang tải…</p>
          <button class="btn btn-main" id="shopSpinBtn" type="button">Quay</button>
          <p class="note" id="shopSpinHint"></p>
        </div>
      </div>

      <div class="shop-modal sheet-overlay" id="shopModal" aria-hidden="true">
        <div class="sheet shop-result" role="dialog" aria-modal="true" aria-label="Đổi thành công">
          <div class="shop-modal-item-img" id="shopModalItemImg"></div>
          <h2>Đổi thành công</h2>
          <p><b id="shopModalItemName"></b> <span id="shopModalItemCost"></span></p>
          <button class="btn btn-main btn-block" id="shopModalEquip" type="button">Trang bị ngay</button>
          <button class="btn btn-soft btn-block" id="shopModalClose" type="button">Đóng</button>
        </div>
      </div>

      <div class="shop-modal sheet-overlay" id="shopRequestModal" aria-hidden="true">
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shopRequestTitle">
          <div class="sheet-head"><div><h2 id="shopRequestTitle">Gửi yêu cầu</h2><p id="shopRequestItemInfo"></p></div>
            <button class="round-btn" id="shopRequestClose" type="button" aria-label="Đóng">${UI.icon("x")}</button></div>
          <div id="shopRequestForm"></div>
          <div class="sheet-row"><button class="btn btn-soft" id="shopRequestCancel" type="button">Huỷ</button>
            <button class="btn btn-main" id="shopRequestSubmit" type="button">Gửi yêu cầu</button></div>
        </div>
      </div>

      <div class="shop-modal sheet-overlay" id="shopSpinModal" aria-hidden="true">
        <div class="sheet shop-result" role="dialog" aria-modal="true" aria-label="Kết quả quay">
          <h2>Trúng thưởng</h2>
          <div class="shop-spin-result-amount" id="shopSpinResultAmount">+100đ</div>
          <p id="shopSpinResultSub"></p>
          <button class="btn btn-main btn-block" id="shopSpinResultClose" type="button">Nhận điểm</button>
        </div>
      </div>
    `;
    page.querySelector("#shopSync").addEventListener("click", function(e) {
      const btn = e.currentTarget;
      btn.classList.add("spinning");
      sync().finally(function() {
        setTimeout(function() { btn.classList.remove("spinning"); }, 400);
      });
    });
    page.querySelectorAll(".shop-tab").forEach(function(btn) {
      btn.addEventListener("click", function() {
        setTab(btn.dataset.tab || "shop");
      });
    });
    const closeOnBackdrop = (sel, fn) => { const m = page.querySelector(sel); m.addEventListener("click", e => { if (e.target === m) fn(); }); };
    page.querySelector("#shopModalClose").addEventListener("click", closeModal);
    closeOnBackdrop("#shopModal", closeModal);
    page.querySelector("#shopRequestClose").addEventListener("click", closeRequestModal);
    page.querySelector("#shopRequestCancel").addEventListener("click", closeRequestModal);
    closeOnBackdrop("#shopRequestModal", closeRequestModal);
    page.querySelector("#shopRequestSubmit").addEventListener("click", submitRequest);
    page.querySelector("#shopSpinResultClose").addEventListener("click", closeSpinModal);
    closeOnBackdrop("#shopSpinModal", closeSpinModal);
    page.querySelector("#shopSpinBtn").addEventListener("click", doSpin);

    buildWheel();
    S.pageCreated = true;

    log("Page created ✓");
    return page;
  }

  const WHEEL_COLORS = ["#ffd25e", "#0f8296", "#ffffff", "#ef6a3a"];
  const WHEEL_INK = ["#5a3a00", "#ffffff", "#0b6e7f", "#ffffff"];

  function buildWheel() {
    const g = $("shopSpinWheelG");
    if (!g) return;
    g.innerHTML = "";

    const cx = 200, cy = 200, r = 184, labelR = 148;
    const sliceAngle = 360 / SPIN_TOTAL;

    for (let i = 0; i < SPIN_TOTAL; i++) {
      const startAngle = i * sliceAngle - 90;
      const endAngle = startAngle + sliceAngle;
      const startRad = startAngle * Math.PI / 180;
      const endRad = endAngle * Math.PI / 180;

      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);
      const largeArc = sliceAngle > 180 ? 1 : 0;

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d",
        "M " + cx + "," + cy + " L " + x1 + "," + y1 + " A " + r + "," + r + " 0 " + largeArc + " 1 " + x2 + "," + y2 + " Z"
      );
      path.setAttribute("fill", WHEEL_COLORS[i % 4]);
      g.appendChild(path);

      const midAngle = (startAngle + endAngle) / 2;
      const midRad = midAngle * Math.PI / 180;
      const lx = cx + labelR * Math.cos(midRad);
      const ly = cy + labelR * Math.sin(midRad);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", lx);
      text.setAttribute("y", ly);
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "middle");
      text.setAttribute("font-family", "Be Vietnam Pro, system-ui");
      text.setAttribute("font-size", "18");
      text.setAttribute("font-weight", "800");
      text.setAttribute("fill", WHEEL_INK[i % 4]);
      text.setAttribute("transform", "rotate(" + midAngle + ", " + lx + ", " + ly + ")");
      text.textContent = String((i + 1) * 10);
      g.appendChild(text);
    }
  }

  function setTab(tab) {
    S.activeTab = tab;
    const page = $(PAGE_ID);
    if (!page) return;
    page.querySelectorAll(".shop-tab").forEach(function(btn) {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });
    const filters = page.querySelector("#shopFilters");
    const shopGrid = page.querySelector("#shopGrid");
    const collection = page.querySelector("#shopCollection");
    const spin = page.querySelector("#shopSpin");

    if (tab === "shop") {
      if (filters) filters.style.display = "";
      if (shopGrid) shopGrid.style.display = "";
      if (collection) collection.style.display = "none";
      if (spin) spin.style.display = "none";
      renderItems();
    } else if (tab === "collection") {
      if (filters) filters.style.display = "none";
      if (shopGrid) shopGrid.style.display = "none";
      if (collection) collection.style.display = "";
      if (spin) spin.style.display = "none";
      renderCollection();
    } else if (tab === "spin") {
      if (filters) filters.style.display = "none";
      if (shopGrid) shopGrid.style.display = "none";
      if (collection) collection.style.display = "none";
      if (spin) spin.style.display = "";
      refreshSpinStatus();
    }
  }

  async function fetchItems() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return [];
    try {
      const res = await sb.rpc("rpc_shop_list_items");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không tải được");
      return Array.isArray(d.data) ? d.data : [];
    } catch(e) { return []; }
  }

  async function fetchCategories() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return [];
    try {
      const res = await sb.rpc("rpc_shop_list_categories");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) return [];
      const arr = Array.isArray(d.data) ? d.data : [];
      return arr.map(c => String(c || "").trim()).filter(c => c);
    } catch(_) { return []; }
  }

  async function fetchMyBalance() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return { points: 0, spent: 0, available: 0, detail: {} };
    try {
      const res = await sb.rpc("rpc_shop_my_balance", { p_month_key: getMonthKey() });
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Lỗi balance");
      const b = d.data || {};
      return {
        points: Number(b.points) || 0,
        spent: Number(b.spent) || 0,
        available: Number(b.available) || 0,
        display_name: b.display_name || "",
        month_key: b.month_key || getMonthKey(),
        detail: (b.detail && typeof b.detail === "object") ? b.detail : {},
        spin_spent: Number(b.spin_spent) || 0,
        spin_wins: Number(b.spin_wins) || 0
      };
    } catch(e) {
      return { points: 0, spent: 0, available: 0, detail: {} };
    }
  }

  async function fetchCollection() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return [];
    try {
      const res = await sb.rpc("rpc_shop_my_collection");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) return [];
      return Array.isArray(d.data) ? d.data : [];
    } catch(e) { return []; }
  }

  async function fetchEquipped() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return null;
    try {
      const res = await sb.rpc("rpc_shop_my_equipped");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) return null;
      return d.data || null;
    } catch(_) { return null; }
  }

  async function fetchSpinStatus() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return null;
    try {
      const res = await sb.rpc("rpc_shop_spin_status");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) return null;
      return d.data || null;
    } catch(_) { return null; }
  }

  function renderUserCard() {
    if (!S.pageCreated) return;
    const name = (S.currentUser && S.currentUser.displayName) || "";
    const wrap = $("shopUserAvatarWrap");
    UI.avatar($("shopUserAvatar"), name);
    if (window.AvatarEffect) window.AvatarEffect.apply(wrap, (S.equipped && S.equipped.effect_type) || null);
    $("shopPointsAvail").textContent = formatPoints(S.balance.available);
    $("shopPointsEarn").textContent = formatPoints(S.balance.points);
    $("shopPointsSpent").textContent = formatPoints(S.balance.spent);

    const labels = { V: "đi làm", T: "tăng ca", P: "phép", O: "nghỉ", Q: "quên chấm", X: "không phép" };
    const d = S.balance.detail || {};
    const order = Object.keys(labels).concat(Object.keys(d).filter(k => !labels[k]));
    const parts = order.filter(k => Number(d[k]) > 0).map(k => Number(d[k]) + " " + (labels[k] || k));
    if (S.balance.spin_wins > 0) parts.push("trúng quay " + formatPoints(S.balance.spin_wins));
    $("shopUserMonth").textContent = getMonthLabel() + (parts.length ? ": " : "");
    $("shopPointsDetail").textContent = parts.join(", ");
  }

  /* Ảnh vật phẩm; ảnh hỏng hoặc chưa có thì hiện biểu tượng */
  function itemImage(url, effect) {
    const fallback = UI.icon(effect === "fire_particles" ? "flame" : "gift");
    return url ? '<img src="' + escapeHtml(url) + '" alt="" loading="lazy" onerror="this.remove()">' + fallback : fallback;
  }

  function renderFilters() {
    const box = $("shopFilters");
    if (!box) return;
    const cats = S.categories.slice();
    const total = S.items.length;
    let html = '<button class="shop-filter'
      + (S.activeCategory === "" ? " active" : "")
      + '" data-cat="" type="button">Tất cả ' + total + '</button>';
    cats.forEach(function(c) {
      const n = S.items.filter(function(i) { return String(i.category || "") === c; }).length;
      html += '<button class="shop-filter'
        + (S.activeCategory === c ? " active" : "")
        + '" data-cat="' + escapeHtml(c) + '" type="button">'
        + escapeHtml(c) + ' ' + n + '</button>';
    });
    box.innerHTML = html;
    box.querySelectorAll(".shop-filter").forEach(function(btn) {
      btn.addEventListener("click", function() {
        S.activeCategory = btn.dataset.cat || "";
        renderFilters();
        renderItems();
      });
    });
  }

  function renderItems() {
    const grid = $("shopGrid");
    if (!grid) return;
    let list = S.items.slice();
    if (S.activeCategory) {
      list = list.filter(function(it) { return String(it.category || "") === S.activeCategory; });
    }
    if (!list.length) {
      grid.innerHTML =
        '<div class="empty">'
        + '<div class="empty-title">Chưa có vật phẩm</div>'
        + '<div class="empty-sub">Quản trị viên chưa thêm vật phẩm nào.</div>'
        + '</div>';
      return;
    }
    const balance = S.balance.available;
    grid.innerHTML = "";
    list.forEach(function(it) {
      const el = document.createElement("div");
      el.className = "shop-item" + (it.is_purchased ? " purchased" : "");
      const cost = Number(it.cost || 0);
      const canBuy = !it.is_purchased && balance >= cost;

      const imgHtml = itemImage(it.image_url, it.effect_type);
      const btnClass = it.is_purchased ? "purchased" : (canBuy ? "" : "disabled");
      const btnText = it.is_purchased ? "Đã đổi" : (canBuy ? "Đổi" : "Thiếu " + formatPoints(cost - balance));
      const sysTag = it.is_system
        ? '<div class="shop-item-cat">Hiệu ứng ảnh đại diện</div>'
        : (it.category ? '<div class="shop-item-cat">' + escapeHtml(it.category) + '</div>' : '');

      el.innerHTML =
        '<div class="shop-item-img">' + imgHtml + '</div>'
        + '<div class="shop-item-body">'
        +   '<div class="shop-item-name">' + escapeHtml(it.name || "") + '</div>'
        +   sysTag
        + '</div>'
        + '<div class="shop-item-footer">'
        +   '<div class="shop-item-cost">' + formatPoints(cost) + '</div>'
        +   '<button class="shop-item-btn ' + btnClass + '" data-id="' + escapeHtml(it.id) + '" type="button"' + (btnClass ? " disabled" : "") + '>' + btnText + '</button>'
        + '</div>';
      grid.appendChild(el);
    });
    grid.querySelectorAll(".shop-item-btn").forEach(function(btn) {
      btn.addEventListener("click", function() {
        if (btn.classList.contains("purchased") || btn.classList.contains("disabled")) return;
        const id = btn.dataset.id;
        if (id) purchase(id, btn);
      });
    });
  }

  function renderCollection() {
    const grid = $("shopCollectionGrid");
    const countEl = $("shopCollectionCount");
    if (!grid) return;
    if (countEl) countEl.textContent = S.collection.length ? String(S.collection.length) : "";

    if (!S.collection.length) {
      grid.innerHTML =
        '<div class="empty">'
        + '<div class="empty-title">Bộ sưu tập còn trống</div>'
        + '<div class="empty-sub">Vật phẩm bạn đổi sẽ nằm ở đây.</div>'
        + '</div>';
      return;
    }
    grid.innerHTML = "";
    S.collection.forEach(function(it) {
      const el = document.createElement("div");
      el.className = "shop-collection-item";
      if (it.is_equipped) el.classList.add("equipped");

      const imgHtml = itemImage(it.item_image_url, it.effect_type);

      const actionHtml = buildCollectionAction(it);

      el.innerHTML =
        '<div class="shop-collection-img">' + imgHtml
        + '</div>'
        + '<div class="shop-collection-body">'
        +   '<div class="shop-collection-name">' + escapeHtml(it.item_name || "") + '</div>'
        +   '<div class="shop-collection-date">' + (it.is_equipped ? 'Đang dùng' : 'Đổi ngày ' + fmtDate(it.purchased_at)) + '</div>'
        + '</div>'
        + actionHtml;
      grid.appendChild(el);
    });

    grid.querySelectorAll('[data-action="equip"]').forEach(function(btn) {
      btn.addEventListener("click", function() {
        const id = btn.dataset.itemId;
        const isEquipped = btn.classList.contains("equipped");
        if (isEquipped) equipBadge(null, btn);
        else equipBadge(id, btn);
      });
    });
    grid.querySelectorAll('[data-action="request"]').forEach(function(btn) {
      btn.addEventListener("click", function() {
        const purchaseId = btn.dataset.purchaseId;
        const actionType = btn.dataset.actionType;
        const itemName = btn.dataset.itemName || "";
        openRequestModal(purchaseId, actionType, itemName);
      });
    });
  }

  function buildCollectionAction(it) {
    const isRefunded = !!it.is_refunded;
    const hasEffect = !!it.effect_type;
    const hasAction = !!it.action_type;

    if (isRefunded) {
      return '<div class="shop-collection-action">'
        + '<div class="shop-collection-badge refunded">Đã hoàn điểm</div>'
        + '</div>';
    }

    if (hasEffect) {
      const eqBtnText = it.is_equipped ? "Bỏ trang bị" : "Trang bị";
      const eqBtnClass = it.is_equipped ? "equipped" : "";
      return '<div class="shop-collection-action">'
        + '<button class="shop-collection-btn ' + eqBtnClass
        + '" data-action="equip" data-item-id="' + escapeHtml(it.item_id) + '" type="button">'
        + eqBtnText
        + '</button>'
        + '</div>';
    }

    if (hasAction) {
      const req = it.request_id ? {
        id: it.request_id,
        status: it.request_status,
        note: it.request_admin_note,
        created_at: it.request_created_at
      } : null;

      if (req) {
        if (req.status === "pending") {
          return '<div class="shop-collection-action">'
            + '<div class="shop-collection-badge pending">Chờ duyệt</div>'
            + '<div class="shop-collection-note-sub">Gửi lúc ' + fmtDate(req.created_at) + '</div>'
            + '</div>';
        }
        if (req.status === "approved") {
          let h = '<div class="shop-collection-action">'
            + '<div class="shop-collection-badge approved">Đã duyệt</div>';
          if (req.note) h += '<div class="shop-collection-note">' + escapeHtml(req.note) + '</div>';
          h += '</div>';
          return h;
        }
        if (req.status === "rejected") {
          let h = '<div class="shop-collection-action">'
            + '<div class="shop-collection-badge rejected">Bị từ chối</div>';
          if (req.note) h += '<div class="shop-collection-note">' + escapeHtml(req.note) + '</div>';
          h += '<button class="shop-collection-btn retry"'
            + ' data-action="request"'
            + ' data-purchase-id="' + escapeHtml(it.purchase_id) + '"'
            + ' data-action-type="' + escapeHtml(it.action_type) + '"'
            + ' data-item-name="' + escapeHtml(it.item_name || "") + '"'
            + ' type="button">Thử lại</button>'
            + '</div>';
          return h;
        }
      }

      const label = it.button_label || "Sử dụng";
      return '<div class="shop-collection-action">'
        + '<button class="shop-collection-btn"'
        + ' data-action="request"'
        + ' data-purchase-id="' + escapeHtml(it.purchase_id) + '"'
        + ' data-action-type="' + escapeHtml(it.action_type) + '"'
        + ' data-item-name="' + escapeHtml(it.item_name || "") + '"'
        + ' type="button">' + escapeHtml(label) + '</button>'
        + '</div>';
    }

    return '<div class="shop-collection-action">'
      + '<div class="shop-collection-badge">Đã đổi</div>'
      + '</div>';
  }

  async function refreshSpinStatus() {
    const status = await fetchSpinStatus();
    if (status) {
      S.spin.used = status.spins_used;
      S.spin.remaining = status.spins_remaining;
      S.spin.max = status.max_per_day;
      S.spin.cost = status.cost;
      S.spin.isAdminTest = !!status.is_admin_test;
      S.spin.loaded = true;
    }
    renderSpinStatus();
  }

  function renderSpinStatus() {
    const statusEl = $("shopSpinStatus");
    const hintEl = $("shopSpinHint");
    const btn = $("shopSpinBtn");
    if (!statusEl) return;

    const used = S.spin.used;
    const max = S.spin.max;
    const remaining = S.spin.remaining;
    const cost = S.spin.cost;
    const avail = S.balance.available;
    const isTest = !!S.spin.isAdminTest;

    statusEl.innerHTML = isTest ? '<b>Chế độ thử của quản trị viên</b>, quay miễn phí'
      : 'Còn <b>' + remaining + '/' + max + '</b> lượt hôm nay';
    if (hintEl) hintEl.textContent = isTest ? '' : remaining <= 0 ? 'Bạn đã dùng hết lượt hôm nay, mai quay tiếp nhé.'
      : avail < cost ? 'Cần ' + formatPoints(cost) + ' để quay, bạn đang có ' + formatPoints(avail) + '.' : 'Giải cao nhất là 200đ.';

    if (btn) {
      if (S.spin.spinning) {
        btn.disabled = true;
        btn.textContent = 'Đang quay…';
      } else if (isTest) {
        btn.disabled = false;
        btn.textContent = 'Quay thử';
      } else if (remaining <= 0) {
        btn.disabled = true;
        btn.textContent = 'Hết lượt hôm nay';
      } else if (avail < cost) {
        btn.disabled = true;
        btn.textContent = 'Chưa đủ điểm';
      } else {
        btn.disabled = false;
        btn.textContent = 'Quay với ' + formatPoints(cost);
      }
    }
  }

  async function doSpin() {
    if (S.spin.spinning) return;
    if (!S.spin.isAdminTest && S.spin.remaining <= 0) {
      setStatus("Hôm nay đã hết lượt quay");
      return;
    }
    if (!S.spin.isAdminTest && S.balance.available < S.spin.cost) {
      setStatus("Không đủ điểm để quay");
      return;
    }

    const sb = window.__sb;
    if (!sb || !sb.rpc) return;

    S.spin.spinning = true;

    const isTest = !!S.spin.isAdminTest;
    const costToDeduct = isTest ? 0 : S.spin.cost;
    const prevAvail = S.balance.available;
    const prevSpent = S.balance.spent;
    if (costToDeduct > 0) {
      S.balance.available = Math.max(0, S.balance.available - costToDeduct);
      S.balance.spent = (S.balance.spent || 0) + costToDeduct;
      renderUserCard();
    }

    renderSpinStatus();

    try {
      const res = await sb.rpc("rpc_shop_spin");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không quay được");

      const prizeIndex = Number(d.data.prize_index) || 0;
      const prizeAmount = Number(d.data.prize_amount) || 0;

      log("spin result:", d.data);

      await animateWheelTo(prizeIndex);

      S.balance.available = S.balance.available + prizeAmount;
      S.balance.spin_wins = (S.balance.spin_wins || 0) + prizeAmount;
      renderUserCard();

      showSpinResult(prizeAmount, d.data);

      try {
        window.dispatchEvent(new CustomEvent("spinCompleted", {
          detail: { prize_amount: prizeAmount }
        }));
      } catch(_) {}

      S.spin.used = d.data.spins_used;
      S.spin.remaining = d.data.spins_remaining;

      await sync();
      refreshSpinStatus();
    } catch(e) {
      if (costToDeduct > 0) {
        S.balance.available = prevAvail;
        S.balance.spent = prevSpent;
        renderUserCard();
      }
      const msg = String((e && e.message) || e || "Lỗi");
      try { Toast && Toast.show && Toast.show("Lỗi: " + msg, { type: "error", duration: 3500 }); } catch(_) {}
    } finally {
      S.spin.spinning = false;
      renderSpinStatus();
    }
  }

  function animateWheelTo(prizeIndex) {
    return new Promise(function(resolve) {
      const wheel = $("shopSpinWheel");
      if (!wheel) return resolve();

      const sliceAngle = 360 / SPIN_TOTAL;
      const targetAngle = prizeIndex * sliceAngle + sliceAngle / 2;

      const speed = 2.9 + Math.random() * 0.2;
      const totalTurns = 9 + Math.floor(Math.random() * 3);
      const durationMs = Math.round((totalTurns / speed) * 1000);

      const finalAngle = 360 * totalTurns - targetAngle;

      wheel.style.transition = 'none';
      wheel.style.transform = 'rotate(0deg)';
      void wheel.offsetWidth;

      wheel.style.transition = 'transform ' + durationMs + 'ms cubic-bezier(0.15, 0.9, 0.25, 1)';
      wheel.style.transform = 'rotate(' + finalAngle + 'deg)';

      log('spin: ' + durationMs + 'ms, ' + totalTurns + ' vòng (~' + speed.toFixed(2) + ' v/s)');

      setTimeout(resolve, durationMs + 100);
    });
  }

  function showSpinResult(amount, data) {
    const modal = $("shopSpinModal");
    if (!modal) return;

    $("shopSpinResultAmount").textContent = "+" + formatPoints(amount);
    $("shopSpinResultSub").textContent = data.is_admin_test ? "Lượt quay thử, không tính điểm."
      : "Bạn còn " + data.spins_remaining + "/" + data.max_per_day + " lượt hôm nay.";

    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");

  }

  function closeSpinModal() {
    const modal = $("shopSpinModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
  }

  async function equipBadge(itemId, btn) {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return;
    const label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "…"; }
    try {
      const res = await sb.rpc("rpc_shop_equip_badge", { p_item_id: itemId });
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không trang bị được");
      try { Toast && Toast.show && Toast.show(itemId ? "Đã trang bị" : "Đã bỏ trang bị", { type: "success", duration: 2000 }); } catch(_) {}
      try {
        window.dispatchEvent(new CustomEvent("shopEquippedChanged", { detail: { itemId: itemId } }));
      } catch(_) {}
      await sync();
    } catch(e) {
      setStatus("Lỗi: " + (e.message || e));
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  async function purchase(itemId, btn) {
    const item = S.items.find(function(i) { return String(i.id) === String(itemId); });
    if (!item) return;
    if (!S.currentUser) { setStatus("Vui lòng đăng nhập"); return; }
    const cost = Number(item.cost) || 0;
    if (S.balance.available < cost) {
      try { Toast && Toast.show && Toast.show("Không đủ điểm", { type: "warning", duration: 3000 }); } catch(_) {}
      return;
    }
    const agreed = await UI.confirm("Đổi " + (item.name || "vật phẩm này") + "?",
      "Dùng " + formatPoints(cost) + ", bạn còn lại " + formatPoints(S.balance.available - cost) + ".", { ok: "Đổi ngay" });
    if (!agreed) return;
    btn.disabled = true;
    btn.textContent = "Đang đổi…";
    const sb = window.__sb;
    if (!sb || !sb.rpc) {
      setStatus("Chưa kết nối máy chủ");
      btn.disabled = false;
      btn.textContent = "Đổi";
      return;
    }
    try {
      const res = await sb.rpc("rpc_shop_purchase", {
        p_item_id: item.id,
        p_month_points: 0,
        p_month_key: getMonthKey()
      });
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không đổi được");

      showSuccessModal(item);
      await sync();
    } catch(e) {
      const msg = String((e && e.message) || e || "Lỗi");
      try { Toast && Toast.show && Toast.show("Lỗi: " + msg, { type: "error", duration: 4000 }); } catch(_) {}
      btn.disabled = false;
      btn.textContent = "Đổi";
    }
  }

  let _modalItemId = null;
  function showSuccessModal(item) {
    const modal = $("shopModal");
    if (!modal) return;
    _modalItemId = item.id;

    const imgEl = $("shopModalItemImg");
    const nameEl = $("shopModalItemName");
    const costEl = $("shopModalItemCost");
    const eqBtn = $("shopModalEquip");

    if (imgEl) imgEl.innerHTML = itemImage(item.image_url, item.effect_type);
    if (nameEl) nameEl.textContent = item.name || "";
    if (costEl) costEl.textContent = "−" + formatPoints(item.cost);

    if (eqBtn) {
      const isEffect = !!item.effect_type;
      const hasAction = !!item.action_type;
      if (isEffect) {
        eqBtn.style.display = "";
        eqBtn.textContent = "Trang bị ngay";
        const newBtn = eqBtn.cloneNode(true);
        eqBtn.parentNode.replaceChild(newBtn, eqBtn);
        newBtn.addEventListener("click", async function() {
          newBtn.disabled = true;
          newBtn.textContent = "Đang trang bị…";
          await equipBadge(_modalItemId, null);
          closeModal();
          setTab("collection");
        });
      } else if (hasAction) {
        eqBtn.style.display = "";
        const label = item.button_label || "Sử dụng";
        eqBtn.textContent = label + " ngay";
        const newBtn = eqBtn.cloneNode(true);
        eqBtn.parentNode.replaceChild(newBtn, eqBtn);
        newBtn.addEventListener("click", function() {
          closeModal();
          setTab("collection");
          setTimeout(function() { sync(); }, 200);
        });
      } else {
        eqBtn.style.display = "none";
      }
    }

    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");

  }

  function closeModal() {
    const modal = $("shopModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    _modalItemId = null;
  }

  let _reqPurchaseId = null;
  let _reqActionType = null;

  function openRequestModal(purchaseId, actionType, itemName) {
    const modal = $("shopRequestModal");
    if (!modal) return;

    _reqPurchaseId = purchaseId;
    _reqActionType = actionType;

    const titleEl = $("shopRequestTitle");
    const infoEl = $("shopRequestItemInfo");
    const formEl = $("shopRequestForm");
    const submitBtn = $("shopRequestSubmit");

    if (titleEl) {
      titleEl.textContent = actionType === "shipping" ? "Thông tin giao hàng" : "Xác nhận đổi thưởng";
    }
    if (infoEl) {
      infoEl.textContent = itemName;
    }
    if (formEl) {
      formEl.innerHTML = buildRequestFormHtml(actionType);
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Gửi yêu cầu";
    }

    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
  }

  function buildRequestFormHtml(actionType) {
    if (actionType === "phone") {
      return ''
        + '<label class="field">'
        +   '<span>Số điện thoại</span>'
        +   '<input id="shopReqPhone" type="tel" inputmode="tel"'
        +     ' placeholder="Ví dụ: 0912345678" maxlength="30" autocomplete="tel">'
        + '</label>'
        + '<label class="field">'
        +   '<span>Ghi chú (không bắt buộc)</span>'
        +   '<textarea id="shopReqNote"'
        +     ' placeholder="Ví dụ: nạp sau 18h" maxlength="500" rows="2"></textarea>'
        + '</label>';
    }
    if (actionType === "shipping") {
      return ''
        + '<label class="field">'
        +   '<span>Tên người nhận</span>'
        +   '<input id="shopReqName" type="text"'
        +     ' placeholder="Ví dụ: Nguyễn Văn A" maxlength="100" autocomplete="name">'
        + '</label>'
        + '<label class="field">'
        +   '<span>Số điện thoại</span>'
        +   '<input id="shopReqPhone" type="tel" inputmode="tel"'
        +     ' placeholder="Ví dụ: 0912345678" maxlength="30" autocomplete="tel">'
        + '</label>'
        + '<label class="field">'
        +   '<span>Địa chỉ nhận hàng</span>'
        +   '<textarea id="shopReqAddress"'
        +     ' placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" maxlength="300" rows="3"></textarea>'
        + '</label>'
        + '<label class="field">'
        +   '<span>Ghi chú (không bắt buộc)</span>'
        +   '<textarea id="shopReqNote"'
        +     ' placeholder="Ví dụ: giao buổi chiều" maxlength="500" rows="2"></textarea>'
        + '</label>';
    }
    return ''
      + ''
      + '<label class="field">'
      +   '<span>Ghi chú (không bắt buộc)</span>'
      +   '<textarea id="shopReqNote"'
      +     ' placeholder="" maxlength="500" rows="2"></textarea>'
      + '</label>';
  }

  function closeRequestModal() {
    const modal = $("shopRequestModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    _reqPurchaseId = null;
    _reqActionType = null;
  }

  async function submitRequest() {
    const btn = $("shopRequestSubmit");
    if (!_reqPurchaseId || !_reqActionType) return;

    const phone = ($("shopReqPhone") && $("shopReqPhone").value || "").trim();
    const name = ($("shopReqName") && $("shopReqName").value || "").trim();
    const address = ($("shopReqAddress") && $("shopReqAddress").value || "").trim();
    const note = ($("shopReqNote") && $("shopReqNote").value || "").trim();

    if (_reqActionType === "phone") {
      if (!phone) { setStatus("Vui lòng nhập số điện thoại"); return; }
      if (phone.length > 30) { setStatus("Số điện thoại quá dài"); return; }
    }
    if (_reqActionType === "shipping") {
      if (!name) { setStatus("Vui lòng nhập tên"); return; }
      if (!phone) { setStatus("Vui lòng nhập số điện thoại"); return; }
      if (!address) { setStatus("Vui lòng nhập địa chỉ"); return; }
      if (name.length > 100) { setStatus("Tên tối đa 100 ký tự"); return; }
      if (phone.length > 30) { setStatus("Số điện thoại quá dài"); return; }
      if (address.length > 300) { setStatus("Địa chỉ tối đa 300 ký tự"); return; }
    }
    if (note.length > 500) { setStatus("Ghi chú tối đa 500 ký tự"); return; }

    const formData = {};
    if (phone) formData.phone = phone;
    if (name) formData.name = name;
    if (address) formData.address = address;
    if (note) formData.note = note;

    const sb = window.__sb;
    if (!sb || !sb.rpc) { setStatus("Chưa kết nối máy chủ"); return; }

    if (btn) { btn.disabled = true; btn.textContent = "Đang gửi…"; }

    try {
      const res = await sb.rpc("rpc_shop_submit_request", {
        p_purchase_id: _reqPurchaseId,
        p_form_data: formData
      });
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không gửi được");

      try { Toast && Toast.show && Toast.show("Đã gửi yêu cầu đổi thưởng", { type: "success", duration: 2500 }); } catch(_) {}

      closeRequestModal();
      await sync();
    } catch(e) {
      const msg = String((e && e.message) || e || "Lỗi");
      try { Toast && Toast.show && Toast.show("Lỗi: " + msg, { type: "error", duration: 3500 }); } catch(_) {}
      if (btn) { btn.disabled = false; btn.textContent = "Gửi yêu cầu"; }
    }
  }

  /* ⭐ v2.5: Guard — skip nếu shop chưa tạo DOM */
  async function sync() {
    if (S.loading) return;
    if (!S.pageCreated) return;
    S.loading = true;
    try {
      S.currentUser = (window.SRank && window.SRank.Auth && window.SRank.Auth.getCurrentUser)
        ? window.SRank.Auth.getCurrentUser()
        : null;
      const [items, cats, collection, equipped, balance] = await Promise.all([
        fetchItems(),
        fetchCategories(),
        fetchCollection(),
        fetchEquipped(),
        fetchMyBalance()
      ]);
      S.items = items;
      S.categories = cats;
      S.collection = collection;
      S.equipped = equipped;
      S.balance = balance;

      renderUserCard();
      renderFilters();
      if (S.activeTab === "shop") renderItems();
      else if (S.activeTab === "collection") renderCollection();
      else if (S.activeTab === "spin") {
        renderSpinStatus();
        refreshSpinStatus();
      }
    } finally {
      S.loading = false;
    }
  }

  function openPage() {
    const u = window.SRank && window.SRank.Auth && window.SRank.Auth.getCurrentUser
      ? window.SRank.Auth.getCurrentUser()
      : null;
    if (!u) {
      setStatus("Vui lòng đăng nhập để vào shop");
      try { if (window.SRank && window.SRank.openLogin) window.SRank.openLogin(); } catch(_) {}
      return;
    }
    const page = ensurePage();
    S.currentUser = u;
    S.pageOpen = true;
    page.classList.add("show");
    page.setAttribute("aria-hidden", "false");
    try { if (typeof window.syncQuickTools === "function") window.syncQuickTools(); } catch(_) {}
    S.activeTab = "shop";
    setTab("shop");
    renderUserCard();
    sync();
  }

  function closePage() {
    const page = $(PAGE_ID);
    if (!page) return;
    closeModal();
    closeRequestModal();
    closeSpinModal();
    page.classList.remove("show");
    page.setAttribute("aria-hidden", "true");
    S.pageOpen = false;
    try { if (typeof window.syncQuickTools === "function") window.syncQuickTools(); } catch(_) {}
  }

  function startTimer() {
    if (S.timer) clearInterval(S.timer);
    S.timer = setInterval(function() {
      if (document.hidden || !S.pageOpen) return;
      sync();
    }, REFRESH_MS);
  }

  /* ⭐ v2.5: boot KHÔNG tạo DOM — chỉ register global functions */
  function boot() {
    if (S.booted) return;
    S.booted = true;

    window.__openShop = openPage;
    window.__closeShop = closePage;
    window.ShopView = {
      open: openPage, close: closePage, sync: sync,
      state: S, equip: equipBadge, setTab: setTab
    };

    window.addEventListener("displayNameUpdated", function() {
      if (S.pageOpen) sync();
    });
    window.addEventListener("avatarUpdated", function() {
      if (S.pageOpen) renderUserCard();
    });
    window.addEventListener("checkinDone", function() {
      if (S.pageOpen) sync();
    });
    window.addEventListener("shopRequestReviewed", function() {
      if (S.pageOpen) sync();
    });

    startTimer();
    log("v2.5 ready ✓ (lazy init — DOM chỉ tạo khi mở shop)");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function() { setTimeout(boot, 200); }, { once: true });
  } else {
    setTimeout(boot, 200);
  }
})();