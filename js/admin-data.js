/* =========================================================
   ADMIN DATA — Tab TikTok Links
   ---------------------------------------------------------
   v1.1 FIX (mở link bị tab trắng trên iOS):
   ✅ Dùng location.href thay window.open
   ✅ Mở universal link trực tiếp từ tab hiện tại
   ✅ Đóng app TikTok → quay lại đúng tab Data, giữ nguyên state
   v1.0:
   - Self-contained: auto inject CSS, tab, view
   - Chỉ user tienloi thấy tab
   - CRUD link TikTok
   ========================================================= */
(function(){
  "use strict";
  if (window.__adminDataLoaded) return;
  window.__adminDataLoaded = true;

  const S = window.SrankCore;
  if (!S) { console.error("[AdminData] thiếu SrankCore"); return; }

  const $ = id => document.getElementById(id);
  const Toast = window.Toast;
  const OWNER_USERNAME = 'tienloi';

  const state = { items: [], loading: false, wired: false, injected: false };

  function log(...a) { console.log("[AdminData]", ...a); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function isOwner() {
    try {
      const u = window.SRank?.Auth?.getCurrentUser?.();
      if (!u) return false;
      return String(u.username || '').toLowerCase() === OWNER_USERNAME;
    } catch(_) { return false; }
  }
  function setStatus(msg, isError) {
    const el = $("adminDataStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.remove("error", "warn");
    if (isError) el.classList.add("error");
  }

  /* ═══════════════════════════════════════════════════════
     OPEN TIKTOK — v1.1 fix tab trắng
     ═══════════════════════════════════════════════════════ */
  function openTikTok(url) {
    let u = String(url || '').trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;

    /* ⭐ v1.1 FIX: không dùng window.open
       - window.open tạo tab trắng, mất state khi quay lại
       - location.href mở universal link từ tab hiện tại
       - Đóng app TikTok → quay lại đúng tab Data */
    try {
      window.location.href = u;
    } catch (_) {}
  }

  /* ═══════════════════════════════════════════════════════
     INJECT TAB + VIEW
     ═══════════════════════════════════════════════════════ */
  function injectUI() {
    if (state.injected) return true;

    const nav = document.getElementById("adminPageNav");
    const content = document.getElementById("adminPageContent");
    if (!nav || !content) return false;

    /* Tab button */
    if (!nav.querySelector('.admin-tab[data-admin-tab="data"]')) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "admin-tab";
      btn.dataset.adminTab = "data";
      btn.style.display = "none";
      btn.textContent = "TikTok";
      nav.appendChild(btn);

      btn.addEventListener("click", function() {
        try { window.AdminView?.switchTab?.("data"); } catch(_) {}
      });

      try {
        if (S.els && Array.isArray(S.els.adminTabs)) {
          S.els.adminTabs.push(btn);
        }
      } catch(_) {}
    }

    /* View */
    if (!content.querySelector('.admin-panel-view[data-admin-view="data"]')) {
      const view = document.createElement("div");
      view.className = "admin-panel-view";
      view.dataset.adminView = "data";
      const field = (id, label, attrs) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" autocomplete="off" ${attrs}></div>`;
      view.innerHTML = `
        <h2>Link TikTok</h2>
        <p class="note">Chỉ bạn thấy mục này. Bấm Mở để vào ứng dụng TikTok.</p>
        <div id="adminDataRows" class="admin-list"></div>
        <details class="panel" id="adminDataForm"><summary>${UI.icon("plus")}Thêm link</summary><div class="form">
          ${field("adminDataTitle", "Tên link", 'type="text" maxlength="200" placeholder="Tên gợi nhớ"')}
          ${field("adminDataUrl", "Địa chỉ TikTok", 'type="url" maxlength="1000" placeholder="https://www.tiktok.com/…"')}
          ${field("adminDataCategory", "Phân loại (không bắt buộc)", 'type="text" maxlength="50" placeholder="Video"')}
          ${field("adminDataSort", "Thứ tự, số nhỏ hiện trước", 'type="text" inputmode="numeric" maxlength="4" placeholder="0"')}
          <div id="adminDataStatus" class="admin-status"></div>
          <div class="btn-row"><button id="adminDataSaveBtn" class="btn btn-main" type="button">Thêm link</button>
            <button id="adminDataCancelBtn" class="btn btn-soft" type="button">Huỷ</button></div>
        </div></details>`;
      content.appendChild(view);

      try {
        if (S.els && Array.isArray(S.els.adminViews)) {
          S.els.adminViews.push(view);
        }
      } catch(_) {}
    }

    state.injected = true;
    return true;
  }

  /* ═══════════════════════════════════════════════════════
     VISIBILITY
     ═══════════════════════════════════════════════════════ */
  function updateVisibility() {
    const tab = document.querySelector('.admin-tab[data-admin-tab="data"]');
    const view = document.querySelector('.admin-panel-view[data-admin-view="data"]');
    const owner = isOwner();
    if (tab) tab.style.display = owner ? '' : 'none';
    if (!owner && view) view.classList.remove('active');
  }

  function wireVisibility() {
    const adminPage = $("adminPage");
    if (!adminPage) return;

    const obs = new MutationObserver(function() {
      if (adminPage.classList.contains("show")) {
        injectUI();
        updateVisibility();
      }
    });
    obs.observe(adminPage, { attributes: true, attributeFilter: ["class"] });

    try {
      if (window.SRank?.Auth?.onChange) {
        window.SRank.Auth.onChange(function() {
          injectUI();
          updateVisibility();
        });
      }
    } catch(_) {}
  }

  /* ═══════════════════════════════════════════════════════
     RPC
     ═══════════════════════════════════════════════════════ */
  async function fetchList() {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return [];
    try {
      const res = await sb.rpc("rpc_tiktok_list");
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok !== true) throw new Error(d.error || "Không tải được");
      return Array.isArray(d.data) ? d.data : [];
    } catch(e) {
      setStatus("Lỗi tải: " + (e.message || e), true);
      return [];
    }
  }
  async function createItem(payload) {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return { ok: false, error: "Chưa kết nối" };
    try {
      const res = await sb.rpc("rpc_tiktok_create", {
        p_title: payload.title,
        p_url: payload.url,
        p_category: payload.category || null,
        p_sort_order: payload.sortOrder || 0
      });
      if (res.error) throw res.error;
      return res.data || { ok: false };
    } catch(e) {
      return { ok: false, error: e.message || String(e) };
    }
  }
  async function updateItem(id, payload) {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return { ok: false, error: "Chưa kết nối" };
    try {
      const res = await sb.rpc("rpc_tiktok_update", {
        p_id: id,
        p_title: payload.title,
        p_url: payload.url,
        p_category: payload.category || null,
        p_sort_order: payload.sortOrder || 0
      });
      if (res.error) throw res.error;
      return res.data || { ok: false };
    } catch(e) {
      return { ok: false, error: e.message || String(e) };
    }
  }
  async function deleteItem(id) {
    const sb = window.__sb;
    if (!sb || !sb.rpc) return { ok: false, error: "Chưa kết nối" };
    try {
      const res = await sb.rpc("rpc_tiktok_delete", { p_id: id });
      if (res.error) throw res.error;
      return res.data || { ok: false };
    } catch(e) {
      return { ok: false, error: e.message || String(e) };
    }
  }

  /* ═══════════════════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════════════════ */
  function renderList() {
    const box = $("adminDataRows");
    if (!box) return;

    if (state.loading) {
      box.innerHTML = '<div class="admin-list-empty">Đang tải…</div>';
      return;
    }
    if (!state.items.length) {
      box.innerHTML = '<div class="admin-list-empty">Chưa có link nào</div>';
      return;
    }

    box.innerHTML = "";
    state.items.forEach(function(it) {
      const row = document.createElement("div");
      row.className = "admin-row-item";
      const act = (cls, label) => '<button class="admin-row-btn ' + cls + '" data-id="' + esc(it.id) + '" type="button">' + label + '</button>';
      row.innerHTML = '<span class="admin-row-info"><span class="admin-row-name">' + esc(it.title) + '</span>'
        + '<span class="admin-row-time">' + esc((it.category ? it.category + ", " : "") + it.url) + '</span></span>'
        + '<span class="admin-row-acts">' + act("admin-data-open", "Mở") + act("admin-data-edit", "Sửa") + act("admin-data-del danger", "Xoá") + '</span>';
      box.appendChild(row);
    });

    box.querySelectorAll('.admin-data-open').forEach(function(btn) {
      btn.addEventListener("click", function() {
        const it = state.items.find(x => String(x.id) === String(btn.dataset.id));
        if (it) openTikTok(it.url);
      });
    });
    box.querySelectorAll('.admin-data-edit').forEach(function(btn) {
      btn.addEventListener("click", function() {
        const it = state.items.find(x => String(x.id) === String(btn.dataset.id));
        if (it) editItem(it);
      });
    });
    box.querySelectorAll('.admin-data-del').forEach(function(btn) {
      btn.addEventListener("click", function() {
        const it = state.items.find(x => String(x.id) === String(btn.dataset.id));
        if (it) deleteWithConfirm(it);
      });
    });
  }

  function resetForm() {
    ["adminDataTitle", "adminDataUrl", "adminDataCategory", "adminDataSort"].forEach(function(id){
      const el = $(id);
      if (el) el.value = "";
    });
    const btn = $("adminDataSaveBtn");
    if (btn) {
      btn.textContent = "Thêm link";
      delete btn.dataset.editingId;
    }
  }

  async function handleSave() {
    const title = String($("adminDataTitle")?.value || "").trim();
    const url = String($("adminDataUrl")?.value || "").trim();
    const category = String($("adminDataCategory")?.value || "").trim();
    const sortOrder = parseInt(String($("adminDataSort")?.value || "0").replace(/\D/g, ""), 10) || 0;
    const editingId = $("adminDataSaveBtn")?.dataset?.editingId || "";

    if (!title) return setStatus("Thiếu tên link", true);
    if (title.length > 200) return setStatus("Tên tối đa 200 ký tự", true);
    if (!url) return setStatus("Thiếu URL", true);
    if (url.length > 1000) return setStatus("URL tối đa 1000 ký tự", true);
    if (category.length > 50) return setStatus("Phân loại tối đa 50 ký tự", true);

    const btn = $("adminDataSaveBtn");
    if (btn) btn.disabled = true;
    setStatus(editingId ? "Đang cập nhật…" : "Đang lưu…");

    try {
      const payload = { title, url, category, sortOrder };
      const res = editingId ? await updateItem(editingId, payload) : await createItem(payload);
      if (!res.ok) throw new Error(res.error || "Không lưu được");
      setStatus(editingId ? "Đã cập nhật" : "Đã thêm");
      try { Toast?.show?.(editingId ? "Đã cập nhật" : "Đã thêm link", { type: "success", duration: 2000 }); } catch(_) {}
      resetForm();
      await render();
    } catch(e) {
      setStatus("Lỗi: " + (e.message || e), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function editItem(it) {
    $("adminDataForm").open = true;
    $("adminDataTitle").value = it.title || "";
    $("adminDataUrl").value = it.url || "";
    $("adminDataCategory").value = it.category || "";
    $("adminDataSort").value = String(it.sort_order || 0);
    const btn = $("adminDataSaveBtn");
    if (btn) {
      btn.textContent = "Lưu thay đổi";
      btn.dataset.editingId = String(it.id);
    }
    setStatus("Đang sửa: " + (it.title || ""));
    $("adminDataTitle").scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => $("adminDataTitle")?.focus(), 400);
  }

  async function deleteWithConfirm(it) {
    if (!await UI.confirm('Xoá link ' + (it.title || '') + '?', 'Không hoàn tác được.', { ok: 'Xoá', danger: true })) return;
    setStatus("Đang xoá…");
    try {
      const res = await deleteItem(it.id);
      if (!res.ok) throw new Error(res.error || "Không xoá được");
      setStatus("Đã xoá");
      try { Toast?.show?.("Đã xoá link", { type: "success", duration: 2000 }); } catch(_) {}
      await render();
    } catch(e) {
      setStatus("Lỗi: " + (e.message || e), true);
    }
  }

  async function render() {
    if (!isOwner()) return;
    if (!injectUI()) return;
    wireEvents();
    state.loading = true;
    renderList();
    state.items = await fetchList();
    state.loading = false;
    renderList();
  }

  function wireEvents() {
    if (state.wired) return;
    const btn = $("adminDataSaveBtn");
    const cancelBtn = $("adminDataCancelBtn");
    if (btn) btn.addEventListener("click", handleSave);
    if (cancelBtn) cancelBtn.addEventListener("click", function() {
      resetForm();
      setStatus("");
    });
    state.wired = true;
  }

  /* ═══════════════════════════════════════════════════════
     BOOT
     ═══════════════════════════════════════════════════════ */
  function boot() {
    injectUI();

    if (S.callbacks) S.callbacks.renderAdminData = render;

    wireVisibility();
    updateVisibility();

    log("v1.1 ready ✓ (fix tab trắng)");
  }

  /* Đợi adminPage tồn tại rồi boot */
  let tries = 0;
  (function wait() {
    const adminPage = document.getElementById("adminPage");
    const adminNav = document.getElementById("adminPageNav");
    const adminView = document.getElementById("adminPageContent");
    if (adminPage && adminNav && adminView) {
      boot();
      return;
    }
    if (++tries > 60) {
      console.warn("[AdminData] không tìm thấy #adminPage");
      return;
    }
    setTimeout(wait, 100);
  })();

  window.AdminData = { render, isOwner, openTikTok };
})();