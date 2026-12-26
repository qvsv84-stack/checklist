/* =========================================================
   MENU — thanh điều hướng cố định và bảng "Thêm"
   Mỗi nút giữ id gốc và tự mở trang của nó; file này chỉ lo
   đóng trang đang mở, đánh dấu nút đang chọn, và thẻ tài khoản.
   ========================================================= */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const nav = $("mainNav"), sheet = $("menuOverlay"), toggle = $("menuToggle");

  const PAGES = {
    checklist: { el: $("clV6Page"), close: () => window.__clV6 && window.__clV6.close() },
    attendance: { el: $("attendancePage"), close: () => window.__closeAttendancePage && window.__closeAttendancePage() },
    shop: { el: $("shopPage"), close: () => window.__closeShop && window.__closeShop() },
    admin: { el: $("adminPage"), close: () => window.AdminView && window.AdminView.close() }
  };
  const isOpen = key => PAGES[key].el.classList.contains("show");
  const closeOthers = keep => Object.keys(PAGES).forEach(k => { if (k !== keep && isOpen(k)) PAGES[k].close(); });

  /* ---------- Điều hướng ---------- */
  function mark() {
    const open = Object.keys(PAGES).find(isOpen);
    const current = sheet.classList.contains("show") || open === "admin" ? "more" : open || "home";
    nav.querySelectorAll("button").forEach(b => {
      if (b.dataset.page === current) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    document.documentElement.classList.toggle("page-open", !!open);
  }
  const watch = new MutationObserver(mark);
  Object.values(PAGES).forEach(p => watch.observe(p.el, { attributes: true, attributeFilter: ["class"] }));

  /* Chạy trước (capture) để trang cũ đóng xong thì nút mới mở trang của nó */
  nav.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn || btn === toggle) return;
    closeSheet();
    closeOthers(btn.dataset.page);
    if (btn.dataset.page === "home") window.scrollTo({ top: 0 });
  }, true);
  $("shopBtn").addEventListener("click", () => window.__openShop && window.__openShop());
  $("adminBtn").addEventListener("click", () => closeOthers("admin"), true);

  /* ---------- Bảng "Thêm" ---------- */
  function openSheet() {
    syncUser();
    sheet.classList.add("show");
    sheet.setAttribute("aria-hidden", "false");
    toggle.setAttribute("aria-expanded", "true");
    mark();
    sheet.querySelector(".menu-close").focus({ preventScroll: true });
  }
  function closeSheet() {
    if (!sheet.classList.contains("show")) return;
    sheet.classList.remove("show");
    sheet.setAttribute("aria-hidden", "true");
    toggle.setAttribute("aria-expanded", "false");
    mark();
  }
  toggle.addEventListener("click", () => sheet.classList.contains("show") ? closeSheet() : openSheet());
  $("homeUserBtn").addEventListener("click", openSheet);
  sheet.addEventListener("click", e => {
    /* Bấm nền, nút đóng, hoặc một mục bất kỳ đều đóng bảng */
    if (e.target === sheet || e.target.closest("button")) closeSheet();
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || !sheet.classList.contains("show")) return;
    e.stopImmediatePropagation();
    closeSheet();
    toggle.focus();
  }, true);

  $("menuLoginBtn").addEventListener("click", () => window.SRank.openLogin());
  $("monopolyBtn").addEventListener("click", () => window.openMonopolyGame());
  $("editTitleBtn").addEventListener("click", () => window.__bdTitle.openTitleEditor());
  $("editContentBtn").addEventListener("click", () => window.__bdTitle.openLyricsEditor());

  /* ---------- Tài khoản ---------- */
  function syncUser() {
    const user = window.SRank.Auth.getCurrentUser();
    const name = user ? String(user.displayName || user.username || "").trim() : "";
    const admin = !!user && window.Role.isAdmin(user);
    document.querySelectorAll("[data-me-avatar]").forEach(el => UI.avatar(el, name));
    $("menuUserName").textContent = name ? UI.shownName(name) : "Khách";
    $("menuUserRole").textContent = !user ? "Chưa đăng nhập" : admin ? "Quản trị viên" : window.Role.get(user).label;
    $("menuLoginBtn").hidden = !!user;
    $("menuAccount").hidden = !user;
    $("displayNameBtn").hidden = !user;
    ["adminBtn", "editContentBtn", "editTitleBtn"].forEach(id => { $(id).hidden = !admin; });
  }
  window.SRank.Auth.onChange(syncUser);
  ["avatarsLoaded", "avatarUpdated", "displayNameUpdated"].forEach(ev => window.addEventListener(ev, syncUser));
  syncUser();

  fetch("/version.json").then(r => r.json())
    .then(v => { $("appVersion").textContent = "phiên bản " + v.v; }).catch(() => {});
})();
