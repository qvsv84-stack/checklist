/* =========================================================
   CHEER — chạm vào một người để cổ vũ, ai đang mở app cũng thấy.
   Tin chỉ đi qua kênh realtime của Supabase, không ghi vào cơ sở dữ liệu.
   Không có mạng realtime thì hiệu ứng vẫn chạy trên máy mình.
   ========================================================= */
(function () {
  "use strict";
  const S = window.SrankCore, sb = window.__sb, SEND_GAP = 500, MAX_PER_SEC = 6;
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  let channel = null, live = false, lastSend = 0, seen = [], lastToast = 0;

  /* Tim và dấu chân bay lên từ một phần tử */
  function burst(el, n) {
    if (!el || document.hidden) return;
    const r = el.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
    for (let i = 0; i < (calm() ? 1 : n || 7); i++) {
      const s = document.createElement("span");
      s.className = "cheer-bit" + (i % 3 ? "" : " paw");
      s.innerHTML = UI.icon(i % 3 ? "heart" : "paw");
      const x = r.left + r.width * (.25 + Math.random() * .5), y = r.top + Math.min(r.height, 170) * .45;
      s.style.left = x + "px"; s.style.top = y + "px";
      document.body.appendChild(s);
      const dx = (Math.random() - .5) * 90, up = 70 + Math.random() * 80, k = .8 + Math.random() * .7;
      const a = s.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [
        { transform: "translate(-50%,-50%) scale(.2)", opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * .4}px),calc(-50% - ${up * .4}px)) scale(${k})`, opacity: 1, offset: .25 },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% - ${up}px)) scale(${k * .8}) rotate(${dx / 3}deg)`, opacity: 0 }
      ], { duration: 900 + Math.random() * 500, delay: i * 45, easing: "ease-out", fill: "both" });
      a.finished.catch(() => {}).then(() => s.remove());
    }
  }
  const cardOf = name => [...document.querySelectorAll("#question [data-name]")].find(c => c.dataset.name === name);
  const targetOf = card => card.querySelector(".ac-figure") || card;
  const me = () => { const u = window.SRank.Auth.getCurrentUser(); return u ? String(u.displayName || "").trim() : ""; };

  function cheer(name) {
    const card = cardOf(name), from = me();
    if (card) burst(targetOf(card));
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {}
    if (!live || !from || from === name || Date.now() - lastSend < SEND_GAP) return;
    lastSend = Date.now();
    channel.send({ type: "broadcast", event: "cheer", payload: { to: name, from } });
  }
  /* Tin đến từ máy khác: chỉ nhận tên có trong danh sách và giới hạn số lượng */
  function receive(p) {
    const to = String((p && p.to) || ""), from = String((p && p.from) || ""), t = Date.now();
    if (!S.names.includes(to) || !S.names.includes(from)) return;
    seen = seen.filter(x => t - x < 1000);
    if (seen.length >= MAX_PER_SEC) return;
    seen.push(t);
    if (!document.documentElement.classList.contains("page-open")) { const c = cardOf(to); if (c) burst(targetOf(c)); }
    if (to === me() && t - lastToast > 5000) {
      lastToast = t;
      window.Toast.show(`${UI.shownName(from)} vừa cổ vũ bạn`, { type: "person", duration: 3200 });
    }
  }

  /* Một máy mở nhiều tab vẫn chỉ tính là một */
  function deviceKey() {
    const fresh = Math.random().toString(36).slice(2);
    try { const k = localStorage.getItem("daomeo_device") || fresh; localStorage.setItem("daomeo_device", k); return k; } catch (_) { return fresh; }
  }
  const chip = document.getElementById("onlineChip");
  function showOnline() {
    const n = live ? Object.keys(channel.presenceState()).length : 0;
    chip.hidden = n < 2;
    chip.querySelector("b").textContent = n;
  }
  function connect() {
    if (!sb || !sb.channel) return;
    try {
      channel = sb.channel("dao-meo-cheer", { config: { broadcast: { self: false }, presence: { key: deviceKey() } } });
      channel.on("broadcast", { event: "cheer" }, m => receive(m && m.payload))
        .on("presence", { event: "sync" }, showOnline)
        .subscribe(status => {
          live = status === "SUBSCRIBED";
          if (live) channel.track({ on: 1 });
          showOnline();
        });
    } catch (e) { console.warn("[cheer] realtime:", e && e.message); }
  }

  document.getElementById("question").addEventListener("click", e => {
    const b = e.target.closest("[data-cheer]");
    if (b) cheer(b.closest("[data-name]").dataset.name);
  });
  connect();
  window.Cheer = { burst };
})();
