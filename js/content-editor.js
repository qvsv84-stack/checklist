/* =========================================================
   CONTENT EDITOR - v2.2.1
   ---------------------------------------------------------
   v2.2.1:
   - FIX: TikTok extract qua TikWM (cobalt.tools da chet)
   - Ho tro vt.tiktok.com, vm.tiktok.com (link rut gon)
   - YouTube: bao loi ro rang (can API rieng)
   v2.2:
   - BO upload file, chuyen sang nhap LINK nhac
   - Luu ca sourceUrl (link goc) va url (link phat truc tiep)
   v2.1: Upload XHR (da bo)
   v2.0: ultra-safe ES5
   ========================================================= */
(function () {
  "use strict";
  if (window.__bdTitle) return;

  window.__bdTitleBuild = "v2.2.1";
  console.log("[bdTitle] BUILD=" + window.__bdTitleBuild);

  var CACHE_TITLE = "srank_ct_v3";
  var CACHE_LYR   = "srank_cl_v3";
  var CACHE_MUSIC = "srank_cm_v3";

  var KEY_TITLE   = "site_title";
  var KEY_LYR     = "site_lyrics";
  var KEY_MUSIC   = "site_music";


  var RPC_GET     = "rpc_get_site_setting";
  var RPC_SET     = "rpc_set_site_setting";

  var LONG_PRESS_MS   = 650;
  var RPC_TIMEOUT     = 15000;
  var EXTRACT_TIMEOUT = 30000;

  /* 0 là giá trị hợp lệ (tắt tiếng), chỉ dùng 0.4 khi chưa có số */
  function volumeOf(v) { var n = parseFloat(v); return isFinite(n) ? n : 0.4; }

  var state = {
    title:  { line1: "", line2: "" },
    lyrics: { raw: "" },
    music:  { url: "", sourceUrl: "", volume: 0.4, updatedAt: 0 }
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function emit(name) {
    try { window.dispatchEvent(new Event(name)); } catch (e) {}
  }

  function safeParse(s, fallback) {
    if (s == null) return fallback;
    try {
      var v = JSON.parse(s);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error("Timeout: " + (label || "op") + " (" + (ms / 1000) + "s)"));
      }, ms);
      promise.then(
        function (v) { clearTimeout(timer); resolve(v); },
        function (e) { clearTimeout(timer); reject(e); }
      );
    });
  }

  function shortUrl(u) {
    var s = String(u || "");
    try {
      var url = new URL(s);
      var p = url.pathname.split("/").filter(Boolean).pop() || "";
      p = p.length > 24 ? p.slice(0, 24) + "..." : p;
      return url.hostname + (p ? "/" + p : "");
    } catch (e) {
      return s.length > 50 ? s.slice(0, 50) + "..." : s;
    }
  }

  // ---- TITLE ----
  function getTitleHTML() {
    var h = "";
    var l1 = String(state.title.line1 || "").trim();
    var l2 = String(state.title.line2 || "").trim();
    if (l1) h += '<span class="rainbow-line">' + esc(l1) + "</span>";
    if (l2) h += '<span class="rainbow-line">' + esc(l2) + "</span>";
    return h;
  }

  function loadTitleCache() {
    var o = safeParse(localStorage.getItem(CACHE_TITLE), null);
    if (!o || typeof o.line1 !== "string") return false;
    state.title.line1 = o.line1;
    state.title.line2 = typeof o.line2 === "string" ? o.line2 : "";
    return true;
  }

  function saveTitleCache() {
    try {
      localStorage.setItem(CACHE_TITLE, JSON.stringify({
        line1: state.title.line1, line2: state.title.line2
      }));
    } catch (e) {}
  }

  function loadTitleFromServer() {
    return rpcLoad(KEY_TITLE, function (o) {
      if (!o || typeof o.line1 !== "string") return false;
      var n1 = o.line1;
      var n2 = typeof o.line2 === "string" ? o.line2 : "";
      var changed = (n1 !== state.title.line1) || (n2 !== state.title.line2);
      state.title.line1 = n1;
      state.title.line2 = n2;
      saveTitleCache();
      return changed;
    });
  }

  function saveTitleToServer() {
    return rpcSave(KEY_TITLE, JSON.stringify({
      line1: String(state.title.line1 || "").trim(),
      line2: String(state.title.line2 || "").trim()
    }));
  }

  // ---- LYRICS ----
  function getLyricsRaw() { return String(state.lyrics.raw || ""); }

  function getLyricsPhrases() {
    var raw = String(state.lyrics.raw || "").trim();
    if (!raw) return [];
    var parts = raw.split(/[.\u3002]/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var t = parts[i].trim();
      if (t.length > 0) out.push(t);
    }
    return out;
  }

  function loadLyricsCache() {
    var o = safeParse(localStorage.getItem(CACHE_LYR), null);
    if (!o || typeof o.raw !== "string") return false;
    state.lyrics.raw = o.raw;
    return true;
  }

  function saveLyricsCache() {
    try {
      localStorage.setItem(CACHE_LYR, JSON.stringify({ raw: state.lyrics.raw }));
    } catch (e) {}
  }

  function loadLyricsFromServer() {
    return rpcLoad(KEY_LYR, function (o) {
      if (!o || typeof o.raw !== "string") return false;
      var changed = o.raw !== state.lyrics.raw;
      state.lyrics.raw = o.raw;
      saveLyricsCache();
      return changed;
    });
  }

  function saveLyricsToServer() {
    return rpcSave(KEY_LYR, JSON.stringify({ raw: String(state.lyrics.raw || "").trim() }));
  }

  // ---- MUSIC ----
  function getMusic() {
    return {
      url: String(state.music.url || ""),
      sourceUrl: String(state.music.sourceUrl || ""),
      volume: volumeOf(state.music.volume),
      updatedAt: Number(state.music.updatedAt) || 0
    };
  }

  function loadMusicCache() {
    var o = safeParse(localStorage.getItem(CACHE_MUSIC), null);
    if (!o || typeof o.url !== "string") return false;
    state.music.url = o.url;
    state.music.sourceUrl = typeof o.sourceUrl === "string" ? o.sourceUrl : "";
    state.music.volume = volumeOf(o.volume);
    state.music.updatedAt = Number(o.updatedAt) || 0;
    return true;
  }

  function saveMusicCache() {
    try {
      localStorage.setItem(CACHE_MUSIC, JSON.stringify({
        url: state.music.url,
        sourceUrl: state.music.sourceUrl,
        volume: state.music.volume,
        updatedAt: state.music.updatedAt
      }));
    } catch (e) {}
  }

  function loadMusicFromServer() {
    return rpcLoad(KEY_MUSIC, function (o) {
      if (!o || typeof o.url !== "string") return false;
      var nu = o.url;
      var ns = typeof o.sourceUrl === "string" ? o.sourceUrl : "";
      var nv = volumeOf(o.volume);
      var nt = Number(o.updatedAt) || 0;
      var changed = (nu !== state.music.url) || (ns !== state.music.sourceUrl) ||
                    (nv !== state.music.volume) || (nt !== state.music.updatedAt);
      state.music.url = nu;
      state.music.sourceUrl = ns;
      state.music.volume = nv;
      state.music.updatedAt = nt;
      saveMusicCache();
      return changed;
    });
  }

  function saveMusicToServer() {
    return rpcSave(KEY_MUSIC, JSON.stringify({
      url: state.music.url,
      sourceUrl: state.music.sourceUrl,
      volume: state.music.volume,
      updatedAt: state.music.updatedAt
    }));
  }

  // ---- MUSIC URL EXTRACT ----
  function isDirectAudio(u) {
    return /\.(mp3|m4a|aac|ogg|wav|flac|opus)(\?.*)?$/i.test(u);
  }

  function isTikTok(u) {
    return /tiktok\.com\//.test(u);
  }

  function isYouTube(u) {
    return /(?:youtube\.com|youtu\.be)\//.test(u);
  }

  /**
   * Tra ve { directUrl, sourceUrl }.
   * - Link truc tiep (mp3, m4a...) -> giu nguyen
   * - TikTok (ke ca vt.tiktok.com) -> extract qua TikWM
   * - YouTube -> bao loi (can API rieng)
   * - Khac -> coi nhu link truc tiep
   */
  function extractMusicUrl(inputUrl) {
    var url = String(inputUrl || "").trim();
    if (!url) return Promise.resolve({ directUrl: "", sourceUrl: "" });

    if (isDirectAudio(url)) {
      return Promise.resolve({ directUrl: url, sourceUrl: "" });
    }

    if (isTikTok(url)) {
      return withTimeout(
        fetch("https://tikwm.com/api/", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "url=" + encodeURIComponent(url) + "&hd=1"
        })
          .then(function (r) {
            if (!r.ok) throw new Error("Dịch vụ lấy nhạc TikTok báo lỗi " + r.status);
            return r.json();
          })
          .then(function (data) {
            if (!data || data.code !== 0) {
              throw new Error((data && data.msg) || "TikTok không cho lấy nhạc từ link này");
            }
            var musicUrl = data.data && data.data.music;
            if (!musicUrl) throw new Error("Không tìm thấy nhạc trong video này");
            return { directUrl: musicUrl, sourceUrl: url };
          }),
        EXTRACT_TIMEOUT,
        "extract_tiktok"
      );
    }

    if (isYouTube(url)) {
      return Promise.reject(
        new Error("Chưa hỗ trợ link YouTube. Hãy dán link TikTok hoặc link .mp3.")
      );
    }

    return Promise.resolve({ directUrl: url, sourceUrl: "" });
  }

  // ---- SUPABASE ----
  function getBaseUrl() {
    var sb = window.__sb;
    if (sb && sb.supabaseUrl) return String(sb.supabaseUrl).replace(/\/+$/, "");
    if (sb && sb.restUrl) return String(sb.restUrl).replace(/\/rest\/v1\/?$/, "");
    return "https://tumjcsaexddioecwjolp.supabase.co";
  }

  function getAccessToken() {
    return new Promise(function (resolve) {
      var sb = window.__sb;
      if (!sb || !sb.auth || typeof sb.auth.getSession !== "function") return resolve("");
      withTimeout(sb.auth.getSession(), 5000, "auth")
        .then(function (r) {
          resolve((r && r.data && r.data.session && r.data.session.access_token) || "");
        })
        .catch(function () { resolve(""); });
    });
  }

  // ---- RPC ----
  function rpcLoad(key, applyFn) {
    var sb = window.__sb;
    if (!sb || typeof sb.rpc !== "function") return Promise.resolve(false);
    return withTimeout(sb.rpc(RPC_GET, { p_key: key }), RPC_TIMEOUT, "rpc_get:" + key)
      .then(function (res) {
        if (!res || res.error) return false;
        if (!res.data) return false;
        var o = typeof res.data === "string" ? safeParse(res.data, null) : res.data;
        if (!o) return false;
        return applyFn(o);
      })
      .catch(function () { return false; });
  }

  function rpcSave(key, value) {
    var sb = window.__sb;
    if (!sb || typeof sb.rpc !== "function") {
      return Promise.reject(new Error("Chưa kết nối máy chủ"));
    }
    return withTimeout(sb.rpc(RPC_SET, { p_key: key, p_value: value }), RPC_TIMEOUT, "rpc_set:" + key)
      .then(function (res) {
        if (!res || res.error) {
          throw new Error((res && res.error && res.error.message) || "Máy chủ từ chối");
        }
        return true;
      });
  }

  // ---- ADMIN ----
  function isAdmin() {
    try {
      var u = null;
      if (window.SRank && window.SRank.Auth && window.SRank.Auth.getCurrentUser) {
        u = window.SRank.Auth.getCurrentUser();
      }
      if (!u) return false;
      if (window.Role && typeof window.Role.isAdmin === "function") {
        try { return !!window.Role.isAdmin(u); } catch (e) {}
      }
      var am = u.app_metadata || {};
      var um = u.user_metadata || {};
      var r = am.role || um.role || am.roles || um.roles || "";
      var arr = Array.isArray(r) ? r : [r];
      for (var i = 0; i < arr.length; i++) {
        if (String(arr[i]).toLowerCase().indexOf("admin") >= 0) return true;
      }
      if (am.is_admin === true || um.is_admin === true) return true;
      var un = String(u.username || "").toLowerCase();
      return un === "minhquan" || un === "admin";
    } catch (e) { return false; }
  }

  function closeOverlay(id) {
    var el = document.getElementById(id);
    if (el) el.remove();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var ov = document.getElementById("bdContentEditorOverlay") || document.getElementById("bdTitleEditorOverlay");
    if (!ov) return;
    e.stopImmediatePropagation();
    ov.remove();
  }, true);

  // ---- CONTENT DIALOG ----
  function openContentEditor() {
    if (!isAdmin()) return;
    closeOverlay("bdContentEditorOverlay");

    var ov = document.createElement("div");
    ov.id = "bdContentEditorOverlay";
    ov.className = "sheet-overlay ui-dialog show";
    ov.innerHTML =
      '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="bdContentTitle">' +
      '<h2 id="bdContentTitle">Lời chạy và nhạc nền</h2><p class="ui-text">Áp dụng cho mọi người ở trang chủ.</p>' +
      '<div class="field"><label for="bdLyricsRaw">Lời chạy</label>' +
      '<textarea id="bdLyricsRaw" rows="4" placeholder="Yêu em nhiều lắm. Anh nhớ em vô cùng."></textarea>' +
      '<p>Mỗi câu kết thúc bằng dấu chấm. Để trống thì hiện đồng hồ đếm ngược.</p><p id="bdLyricsPreview"></p></div>' +
      '<div class="field"><label for="bdMusicUrlInput">Nhạc nền</label>' +
      '<input id="bdMusicUrlInput" type="text" placeholder="Link TikTok hoặc link .mp3" autocomplete="off">' +
      '<p id="bdMusicStatus"></p><p>Nhạc lấy từ TikTok có thể hết hạn sau vài giờ. Nếu nhạc tắt, mở lại đây và bấm Lưu.</p>' +
      '<button id="bdMusicClearBtn" type="button" class="text-btn">Bỏ nhạc</button></div>' +
      '<div class="field"><label for="bdMusicVolume">Âm lượng <span id="bdMusicVolLabel">40%</span></label>' +
      '<input id="bdMusicVolume" type="range" min="0" max="100" step="5" value="40"></div>' +
      '<p id="bdContentMsg" class="ui-error" role="alert"></p>' +
      '<div class="sheet-row"><button id="bdContentCancel" type="button" class="btn btn-soft">Huỷ</button>' +
      '<button id="bdContentSave" type="button" class="btn btn-main">Lưu</button></div></div>';

    document.body.appendChild(ov);

    var ta        = ov.querySelector("#bdLyricsRaw");
    var prev      = ov.querySelector("#bdLyricsPreview");
    var msg       = ov.querySelector("#bdContentMsg");
    var btnSave   = ov.querySelector("#bdContentSave");
    var btnCancel = ov.querySelector("#bdContentCancel");
    var statusEl  = ov.querySelector("#bdMusicStatus");
    var urlInput  = ov.querySelector("#bdMusicUrlInput");
    var clearBtn  = ov.querySelector("#bdMusicClearBtn");
    var volInput  = ov.querySelector("#bdMusicVolume");
    var volLabel  = ov.querySelector("#bdMusicVolLabel");

    ta.value = state.lyrics.raw || "";
    urlInput.value = state.music.sourceUrl || state.music.url || "";
    volInput.value = Math.round(volumeOf(state.music.volume) * 100);
    volLabel.textContent = volInput.value + "%";

    function updateLyricsPreview() {
      var raw = String(ta.value || "").trim();
      if (!raw) {
        prev.textContent = "";
        return;
      }
      var parts = raw.split(/[.\u3002]/);
      var arr = [];
      for (var i = 0; i < parts.length; i++) {
        var t = parts[i].trim();
        if (t.length > 0) arr.push(t);
      }
      if (arr.length === 0) { prev.textContent = ""; return; }
      var sample = arr[0];
      prev.textContent = arr.length + ' câu, ví dụ: "' + sample.slice(0, 40) + (sample.length > 40 ? "..." : "") + '"';
    }

    function updateMusicStatus() {
      if (state.music.sourceUrl && state.music.url && state.music.sourceUrl !== state.music.url) {
        statusEl.innerHTML =
          "Đang dùng: <b>" + esc(shortUrl(state.music.sourceUrl)) + "</b>";
      } else if (state.music.url) {
        statusEl.innerHTML = "Đang dùng: <b>" + esc(shortUrl(state.music.url)) + "</b>";
      } else {
        statusEl.textContent = "Chưa có nhạc.";
      }
    }

    ta.addEventListener("input", updateLyricsPreview);
    updateLyricsPreview();
    updateMusicStatus();

    volInput.addEventListener("input", function () {
      volLabel.textContent = volInput.value + "%";
    });

    clearBtn.onclick = function () {
      urlInput.value = "";
      urlInput.focus();
    };

    btnCancel.onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };

    btnSave.onclick = function () {
      var raw = String(ta.value || "").trim();
      var vol = Math.max(0, Math.min(1, parseInt(volInput.value, 10) / 100));
      var newUrl = String(urlInput.value || "").trim();

      btnSave.disabled = true;
      btnSave.textContent = "Đang lưu…";
      msg.textContent = "";

      var backup = {
        lyrics: state.lyrics.raw,
        volume: state.music.volume,
        url: state.music.url,
        sourceUrl: state.music.sourceUrl,
        updatedAt: state.music.updatedAt
      };

      var urlChanged = (newUrl !== state.music.sourceUrl) && (newUrl !== state.music.url);
      var extractPromise;

      if (!newUrl) {
        extractPromise = (state.music.url || state.music.sourceUrl)
          ? Promise.resolve({ directUrl: "", sourceUrl: "" })
          : Promise.resolve(null);
      } else if (urlChanged) {
        msg.textContent = "Đang xử lý link nhạc…";
        extractPromise = extractMusicUrl(newUrl);
      } else {
        extractPromise = Promise.resolve(null);
      }

      extractPromise
        .then(function (result) {
          if (result) {
            state.music.url = result.directUrl;
            state.music.sourceUrl = result.sourceUrl;
            state.music.updatedAt = Date.now();
          }
          state.lyrics.raw = raw;
          state.music.volume = vol;
          return saveLyricsToServer();
        })
        .then(function () {
          saveLyricsCache();
          return saveMusicToServer();
        })
        .then(function () {
          saveMusicCache();
          emit("bdLyricsChanged");
          emit("bdMusicChanged");
          msg.textContent = "Đã lưu";
          setTimeout(function () { ov.remove(); }, 700);
        })
        .catch(function (e) {
          state.lyrics.raw = backup.lyrics;
          state.music.volume = backup.volume;
          state.music.url = backup.url;
          state.music.sourceUrl = backup.sourceUrl;
          state.music.updatedAt = backup.updatedAt;
          msg.textContent = "Lỗi: " + (e && e.message ? e.message : "không lưu được");
          btnSave.disabled = false;
          btnSave.textContent = "Lưu";
        });
    };
  }

  // ---- TITLE DIALOG ----
  function openTitleEditor() {
    if (!isAdmin()) return;
    closeOverlay("bdTitleEditorOverlay");

    var ov = document.createElement("div");
    ov.id = "bdTitleEditorOverlay";
    ov.className = "sheet-overlay ui-dialog show";
    ov.innerHTML =
      '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="bdTitleHead">' +
      '<h2 id="bdTitleHead">Tiêu đề trang chủ</h2><p class="ui-text">Áp dụng cho mọi người. Để trống cả hai dòng thì hiện lời chào theo giờ.</p>' +
      '<div class="field"><label for="bdTitleL1">Dòng 1</label><input id="bdTitleL1" type="text" maxlength="40" autocomplete="off"></div>' +
      '<div class="field"><label for="bdTitleL2">Dòng 2</label><input id="bdTitleL2" type="text" maxlength="40" autocomplete="off"></div>' +
      '<p id="bdTitleMsg" class="ui-error" role="alert"></p>' +
      '<div class="sheet-row"><button id="bdTitleCancel" type="button" class="btn btn-soft">Huỷ</button>' +
      '<button id="bdTitleSave" type="button" class="btn btn-main">Lưu</button></div></div>';

    document.body.appendChild(ov);

    var inp1 = ov.querySelector("#bdTitleL1");
    var inp2 = ov.querySelector("#bdTitleL2");
    var msg  = ov.querySelector("#bdTitleMsg");
    var btnS = ov.querySelector("#bdTitleSave");
    var btnC = ov.querySelector("#bdTitleCancel");

    inp1.value = state.title.line1 || "";
    inp2.value = state.title.line2 || "";
    setTimeout(function () { inp1.focus(); inp1.select(); }, 60);

    btnC.onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };

    btnS.onclick = function () {
      var l1 = inp1.value.trim();
      var l2 = inp2.value.trim();
      btnS.disabled = true;
      btnS.textContent = "Đang lưu…";
      msg.textContent = "";

      var backup = { line1: state.title.line1, line2: state.title.line2 };
      state.title.line1 = l1;
      state.title.line2 = l2;

      saveTitleToServer()
        .then(function () {
          saveTitleCache();
          emit("bdTitleChanged");
          msg.textContent = (!l1 && !l2) ? "Đã xoá tiêu đề" : "Đã lưu";
          setTimeout(function () { ov.remove(); }, 700);
        })
        .catch(function (e) {
          state.title.line1 = backup.line1;
          state.title.line2 = backup.line2;
          msg.textContent = "Lỗi: " + (e && e.message ? e.message : "không lưu được");
          btnS.disabled = false;
          btnS.textContent = "Lưu";
        });
    };
  }

  // ---- LONG-PRESS ----
  function bindLongPress(selector, callback) {
    var timer = null, target = null, sx = 0, sy = 0;

    function cancel() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (target) { target.style.transform = ""; target = null; }
    }

    document.addEventListener("pointerdown", function (e) {
      if (!isAdmin()) return;
      var t = e.target && e.target.closest ? e.target.closest(selector) : null;
      if (!t) return;
      target = t;
      sx = e.clientX;
      sy = e.clientY;
      t.style.transition = "transform .15s";
      t.style.transform = "scale(0.97)";
      timer = setTimeout(function () {
        timer = null;
        if (target) {
          target.style.transform = "";
          if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e2) {} }
          callback();
          target = null;
        }
      }, LONG_PRESS_MS);
    }, { passive: true });

    document.addEventListener("pointerup", cancel);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("pointermove", function (e) {
      if (!timer) return;
      var dx = e.clientX - sx;
      var dy = e.clientY - sy;
      if (Math.sqrt(dx * dx + dy * dy) > 10) cancel();
    }, { passive: true });

    document.addEventListener("contextmenu", function (e) {
      if (!isAdmin()) return;
      if (e.target && e.target.closest && e.target.closest(selector)) {
        e.preventDefault();
        callback();
      }
    });
  }

  function bindAllLongPress() {
    bindLongPress(".landing-title.rainbow-birthday", openTitleEditor);
    bindLongPress(".landing-lyric, .birthday-countdown", openContentEditor);
  }

  // ---- SELF TEST ----
  window.__bdTitleSelfTest = function () {
    console.log("=== bdTitle SELF TEST ===");
    console.log("build:", window.__bdTitleBuild);
    console.log("isAdmin:", isAdmin());
    console.log("title:", state.title);
    console.log("lyrics:", getLyricsPhrases().length, "cau");
    console.log("music:", state.music);
    console.log("sb.rpc:", typeof (window.__sb && window.__sb.rpc));
    console.log("=== END ===");
  };

  // Test TikTok extractor thu cong
  window.__bdTestExtract = function (url) {
    console.log("[bdTitle] test extract:", url);
    return extractMusicUrl(url).then(
      function (r) { console.log("OK:", r); return r; },
      function (e) { console.error("FAIL:", e.message); throw e; }
    );
  };

  // ---- INIT ----
  function init() {
    loadTitleCache();
    loadLyricsCache();
    loadMusicCache();
    bindAllLongPress();

    Promise.all([
      loadTitleFromServer(),
      loadLyricsFromServer(),
      loadMusicFromServer()
    ]).then(function (r) {
      if (r[0]) emit("bdTitleChanged");
      if (r[1]) emit("bdLyricsChanged");
      if (r[2]) emit("bdMusicChanged");
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) return;
      Promise.all([
        loadTitleFromServer(),
        loadLyricsFromServer(),
        loadMusicFromServer()
      ]).then(function (r) {
        if (r[0]) emit("bdTitleChanged");
        if (r[1]) emit("bdLyricsChanged");
        if (r[2]) emit("bdMusicChanged");
      });
    });
  }

  window.__bdTitle = {
    getHTML: getTitleHTML,
    getLines: function () {
      return { line1: state.title.line1 || "", line2: state.title.line2 || "" };
    },
    openTitleEditor: openTitleEditor,
    getLyricsRaw: getLyricsRaw,
    getLyricsPhrases: getLyricsPhrases,
    openLyricsEditor: openContentEditor,
    getMusic: getMusic,
    isAdmin: isAdmin,
    build: window.__bdTitleBuild,
    extractMusicUrl: extractMusicUrl,
    reload: function () {
      return Promise.all([
        loadTitleFromServer(),
        loadLyricsFromServer(),
        loadMusicFromServer()
      ]).then(function (r) {
        if (r[0]) emit("bdTitleChanged");
        if (r[1]) emit("bdLyricsChanged");
        if (r[2]) emit("bdMusicChanged");
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    setTimeout(init, 0);
  }

  console.log("[bdTitle] ready " + window.__bdTitleBuild);
})();