/* =========================================================
   CỜ TỶ PHÚ — mở game trong khung toàn màn hình của app
   Game là trang riêng (mã nguồn ở cotyphu/), dùng chung tài khoản:
   app gửi phiên đăng nhập, server game tự kiểm tra với Supabase.
   Tin nhắn hai bên khai báo ở cotyphu/protocol/src/index.ts.
   ========================================================= */
(function () {
  "use strict";
  const GAME = window.__SRANK_CONFIG.CO_TY_PHU_URL;
  const ORIGIN = new URL(GAME).origin;
  const SLOW_MS = 90000;
  let box = null, slow = 0, room = "";
  /* Phòng cần vào sau khi đăng nhập; null là không chờ gì, "" là chỉ mở game */
  let afterLogin = null;

  function open(code) {
    if (box) return;
    room = code || "";
    box = document.createElement("div");
    box.className = "ctp";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Cờ Tỷ Phú");
    box.innerHTML = '<div class="ctp-wait" role="status"><b>Đang mở Cờ Tỷ Phú…</b>'
      + '<p>Nếu lâu rồi chưa ai chơi, game cần khoảng một phút để khởi động.</p>'
      + '<button class="btn btn-soft" type="button">Đóng</button></div>'
      + '<iframe title="Cờ Tỷ Phú" allow="autoplay; clipboard-write"></iframe>';
    box.querySelector("button").addEventListener("click", close);
    document.body.appendChild(box);
    document.documentElement.classList.add("ctp-open");
    box.querySelector("button").focus({ preventScroll: true });
    history.pushState({ ctp: true }, "");

    /* Gói miễn phí tự ngủ khi vắng người. Đánh thức xong mới nạp game vào khung. */
    const mine = box, start = () => { if (box === mine) box.querySelector("iframe").src = GAME + (room ? "/r/" + room : "/"); };
    fetch(GAME + "/healthz", { mode: "no-cors" }).then(start, start);
    slow = setTimeout(() => {
      box.querySelector(".ctp-wait b").textContent = "Chưa mở được Cờ Tỷ Phú";
      box.querySelector(".ctp-wait p").textContent = "Bạn kiểm tra mạng rồi mở lại sau ít phút nhé.";
    }, SLOW_MS);
  }
  function remove() {
    clearTimeout(slow);
    box.remove();
    box = null;
    document.documentElement.classList.remove("ctp-open");
  }
  /* Bỏ mục lịch sử đã thêm lúc mở; popstate sẽ gỡ khung */
  function close() { if (box) history.back(); }
  window.addEventListener("popstate", () => { if (box) remove(); });

  async function session() {
    try { return (await window.__sb.auth.getSession()).data.session; } catch (_) { return null; }
  }
  window.addEventListener("message", async e => {
    const frame = box && box.querySelector("iframe");
    if (!frame || e.origin !== ORIGIN || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.ctp === "close") close();
    if (e.data.ctp === "login") {
      afterLogin = room;
      close();
      window.SRank.openLogin();
    }
    if (e.data.ctp === "ready") {
      const s = await session();
      e.source.postMessage({ ctp: "auth", token: s ? s.access_token : null }, ORIGIN);
      clearTimeout(slow);
      if (box) { box.classList.add("ready"); frame.focus(); }
    }
  });
  window.SRank.Auth.onChange(user => {
    if (!user || afterLogin === null) return;
    const code = afterLogin;
    afterLogin = null;
    open(code);
  });

  document.getElementById("monopolyBtn").addEventListener("click", () => open());

  /* Link mời: /?phong=ABC123 */
  const params = new URLSearchParams(location.search), asked = params.get("phong") || "";
  const invited = /^[A-Za-z0-9]{6}$/.test(asked) ? asked : "";
  if (params.has("phong")) {
    params.delete("phong");
    const rest = params.toString();
    history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
  }
  if (invited) open(invited);
})();
