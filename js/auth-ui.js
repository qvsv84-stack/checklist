/* =========================================================
   SRANK AUTH UI — đăng nhập, đăng xuất và nút chính ở trang chủ
   ========================================================= */
(function(){
  "use strict";

  const Auth = window.SRank && window.SRank.Auth;
  if (!Auth) { console.error("[AUTH-UI] SRank.Auth chưa load"); return; }

  const $ = id => document.getElementById(id);
  const overlay = $("loginOverlay");
  const closeBtn = $("loginClose");
  const userInput = $("loginUsername");
  const passInput = $("loginPassword");
  const msgEl = $("loginMsg");
  const submitBtn = $("loginSubmit");
  const logoutBtn = $("logoutBtn");
  const logoutName = $("logoutName");
  const avatarBtn = $("avatarBtn");
  const question = $("question");
  const rememberCheckbox = $("loginRemember");
  const CRED_KEY = "srank_saved_credentials_v1";

  if (!overlay) { console.warn("[AUTH-UI] thiếu DOM"); return; }

  let currentUser = null;
  let submitting = false;

  /* ============ HELPERS ============ */
  function isChecklistLocked(){
    try {
      const p = new Intl.DateTimeFormat("en-US",{
        timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",hour12:!1
      }).formatToParts(new Date());
      const h = +(p.find(x => x.type === "hour")?.value || 0);
      const m = +(p.find(x => x.type === "minute")?.value || 0);
      const lockStr = localStorage.getItem("srank_checklist_lock_time_v1") || "21:00";
      const [lh, lm] = lockStr.split(":").map(Number);
      return h * 60 + m >= (lh || 21) * 60 + (lm || 0);
    } catch(_) { return false; }
  }

  function findUserIndex(name){
    if (!name) return -1;
    try {
      const list = window.__getChecklistNames ? window.__getChecklistNames() : [];
      return list.indexOf(name);
    } catch(_) { return -1; }
  }

  /* action: login | checkin | shop | locked | mismatch | loading */
  function getCtaInfo(){
    if (!currentUser) return { text: "Đăng nhập để chấm công", action: "login", locked: false };

    const st = window.SRank.getCurrentState();
    if (!st.names.length) return { text: "Đang tải danh sách…", action: "loading", locked: true };

    const idx = st.names.indexOf(currentUser.displayName);
    if (idx < 0) return { text: "Tên không khớp checklist", action: "mismatch", locked: true };
    if (st.checked[idx] && st.times[idx]) return { text: "Vào Shop", action: "shop", locked: false };
    if (isChecklistLocked()) return { text: "Checklist đang khoá", action: "locked", locked: true };
    return { text: "Chấm công", action: "checkin", locked: false };
  }
  window.__getCtaInfo = getCtaInfo;

  /* ============ KICKER CONFIG ============ */
  const MINO_USERNAME = 'thaouyen';
  const KICKER_BOSS = '🕶️ BOSS TỔ CHỨC ÁO ĐEN';
  const KICKER_MINO = '🎀 MINO ÁO HỒNG';

  function isMinoMode(){
    if (!currentUser) return false;
    const un = String(currentUser.username || '').trim().toLowerCase();
    return un === MINO_USERNAME;
  }

  function isBossMode(){
    if (!currentUser) return false;
    if (!window.Role) return false;
    try { return window.Role.isAdmin(currentUser); } catch(_) { return false; }
  }

  function splitGraphemes(text){
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter){
        const seg = new Intl.Segmenter('vi', { granularity: 'grapheme' });
        return Array.from(seg.segment(text), s => s.segment);
      }
    } catch(_) {}
    return Array.from(text);
  }

  /* Từng chữ nhún lên lần lượt: cùng một keyframe, chỉ khác độ trễ */
  function buildWaveHtml(text){
    const chars = splitGraphemes(text);
    const total = chars.length * 0.12 + 1.6;
    return '<span class="boss-wave" role="img" aria-label="' + UI.esc(text) + '">' + chars.map(function(c, i){
      return c.trim() ? '<span class="bw-c" style="animation-duration:' + total.toFixed(2) + 's;animation-delay:' + (i * 0.12).toFixed(2) + 's">' + UI.esc(c) + '</span>' : '&nbsp;';
    }).join('') + '</span>';
  }

  function getKickerRender(){
    if (isMinoMode()) return { html: buildWaveHtml(KICKER_MINO) };
    if (isBossMode()) return { html: buildWaveHtml(KICKER_BOSS) };
    return null;
  }

  window.__getKickerRender = getKickerRender;

  /* ============ CTA HANDLER ============ */
  async function handleCheckin(cta){
    if (!currentUser) return;
    const idx = findUserIndex(currentUser.displayName);
    if (idx < 0){
      if (window.SRank.setStatus) window.SRank.setStatus("Tên không khớp checklist");
      return;
    }
    if (typeof window.SRank.requestCheckin !== "function"){
      if (window.SRank.setStatus) window.SRank.setStatus("Chức năng chưa sẵn sàng");
      return;
    }

    if (window.__ctaMorph && typeof window.__ctaMorph.start === "function" && cta) {
      try { await window.__ctaMorph.start(cta); return; }
      catch(err) { console.error("[AUTH-UI] morph failed, fallback:", err); }
    }

    try { await window.SRank.requestCheckin(currentUser.displayName); }
    catch(err){ console.error("[AUTH-UI] checkin error:", err); }
  }

  if (question) question.addEventListener("click", function(e){
    const cta = e.target.closest(".landing-cta");
    if (!cta) return;
    const info = getCtaInfo();
    if (info.action === "shop") document.getElementById("shopBtn").click();
    else if (info.action === "login") openLoginForm();
    else if (info.action === "checkin") handleCheckin(cta);
  });

  /* ============ LOGIN FORM ============ */
  function loadSavedCredentials(){
    try {
      const raw = localStorage.getItem(CRED_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      if (!obj.username || !obj.password) return null;
      return { username: String(obj.username), password: String(obj.password) };
    } catch (_) { return null; }
  }

  function saveCredentials(username, password){
    try {
      localStorage.setItem(CRED_KEY, JSON.stringify({
        username: String(username || ""),
        password: String(password || ""),
        savedAt: Date.now()
      }));
    } catch (_) {}
  }

  function clearCredentials(){
    try { localStorage.removeItem(CRED_KEY); } catch (_) {}
  }

  function openLoginForm(){
    overlay.classList.add("show");
    overlay.setAttribute("aria-hidden", "false");
    msgEl.textContent = "";
    msgEl.classList.remove("ok");
    const saved = loadSavedCredentials();
    if (saved){
      if (!userInput.value) userInput.value = saved.username;
      if (!passInput.value) passInput.value = saved.password;
      if (rememberCheckbox) rememberCheckbox.checked = true;
    } else {
      if (rememberCheckbox) rememberCheckbox.checked = false;
    }
    setTimeout(function(){
      if (userInput.value && passInput.value) passInput.focus();
      else userInput.focus();
    }, 60);
  }

  function closeLoginForm(){
    overlay.classList.remove("show");
    overlay.setAttribute("aria-hidden", "true");
    userInput.value = "";
    passInput.value = "";
    msgEl.textContent = "";
    msgEl.classList.remove("ok");
  }

  function setMsg(text, ok){
    msgEl.textContent = text || "";
    msgEl.classList.toggle("ok", !!ok);
  }

  async function handleLoginSubmit(){
    if (submitting) return;
    const u = userInput.value.trim();
    const p = passInput.value;
    if (!u){ setMsg("Vui lòng nhập tên đăng nhập"); userInput.focus(); return; }
    if (!p){ setMsg("Vui lòng nhập mật khẩu"); passInput.focus(); return; }
    submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Đang đăng nhập…";
    setMsg("");
    try {
      await Auth.login(u, p);
      if (rememberCheckbox && rememberCheckbox.checked) {
        saveCredentials(u, p);
      } else {
        clearCredentials();
      }
      setMsg("Đăng nhập thành công", true);
      setTimeout(closeLoginForm, 350);
    } catch(err){
      setMsg(err.message || "Đăng nhập thất bại");
      passInput.value = "";
      passInput.focus();
    } finally {
      submitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = "Đăng nhập";
    }
  }

  if (closeBtn) closeBtn.addEventListener("click", closeLoginForm);
  overlay.addEventListener("click", function(e){
    if (e.target === overlay) closeLoginForm();
  });
  if (submitBtn) submitBtn.addEventListener("click", handleLoginSubmit);
  if (passInput) passInput.addEventListener("keydown", function(e){
    if (e.key === "Enter") handleLoginSubmit();
  });
  if (userInput) userInput.addEventListener("keydown", function(e){
    if (e.key === "Enter") passInput.focus();
  });

  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && overlay.classList.contains("show")){
      e.preventDefault();
      e.stopImmediatePropagation();
      closeLoginForm();
    }
  }, true);

  /* ============ LOGOUT ============ */
  function updateLogoutBtn(){
    logoutBtn.hidden = !currentUser;
    avatarBtn.hidden = !currentUser;
    logoutName.textContent = currentUser ? currentUser.displayName || currentUser.username || "" : "";
  }

  async function handleLogout(){
    if (!await UI.confirm("Đăng xuất khỏi tài khoản?", "", { ok: "Đăng xuất" })) return;
    try { await Auth.logout(); } catch(_) {}
    try {
      if (window.AdminSession && typeof window.AdminSession.clear === "function") {
        window.AdminSession.clear();
      }
    } catch(_) {}
  }

  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

  /* ⭐ Verify user còn tồn tại */
  let _userCheckInFlight = false;
  let _userCheckPassed = false;
  let _userCheckRetries = 0;
  const MAX_USER_CHECK_RETRIES = 3;

  async function verifyUserExists(user){
    if (!user || !user.displayName) return true;
    if (_userCheckPassed) return true;
    if (_userCheckInFlight) return true;

    const sb = window.__sb;
    if (!sb || !sb.rpc) {
      if (_userCheckRetries < MAX_USER_CHECK_RETRIES) {
        _userCheckRetries++;
        setTimeout(() => { verifyUserExists(user); }, 800);
      }
      return true;
    }

    _userCheckInFlight = true;
    try {
      const res = await sb.rpc('rpc_check_user_exists', { p_display_name: user.displayName });
      if (res.error) throw res.error;
      const d = res.data || {};
      if (d.ok === true) {
        if (d.exists === false) {
          console.warn('[AUTH-UI] user không tồn tại trong employees → force logout');
          try { window.Toast?.show('Tài khoản đã bị xoá — tự động đăng xuất', { type: 'warning', duration: 4000 }); } catch(_) {}
          try { await Auth.logout(); } catch(_) {}
          _userCheckPassed = false;
          return false;
        }
        _userCheckPassed = true;
        _userCheckRetries = 0;
      }
    } catch(e) {
      console.warn('[AUTH-UI] verify user failed:', e?.message);
    } finally {
      _userCheckInFlight = false;
    }
    return true;
  }

  Auth.onChange(function(user){
    const changed = (user && user.displayName) !== (currentUser && currentUser.displayName);
    currentUser = user;
    updateLogoutBtn();

    if (!user || changed) {
      _userCheckPassed = false;
      _userCheckRetries = 0;
    }

    if (user && user.displayName && !_userCheckPassed) {
      setTimeout(() => { verifyUserExists(user); }, 500);
    }

    if (window.SRank && typeof window.SRank.rerenderLanding === "function"){
      try { window.SRank.rerenderLanding(); } catch(_) {}
    }
  });

  currentUser = Auth.getCurrentUser();
  updateLogoutBtn();

  if (currentUser && currentUser.displayName && !_userCheckPassed) {
    setTimeout(() => { verifyUserExists(currentUser); }, 1500);
  }

  if (window.SRank && typeof window.SRank.rerenderLanding === "function"){
    try { window.SRank.rerenderLanding(); } catch(_) {}
  }

  window.SRank.openLogin = openLoginForm;

})();