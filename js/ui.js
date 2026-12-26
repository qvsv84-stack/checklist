/* =========================================================
   UI — các mảnh giao diện dùng chung
   - UI.icon(tên)      → SVG từ bộ biểu tượng đầu index.html
   - UI.avatar(el, tênGốc) → ảnh đại diện, chưa có ảnh thì hiện chữ cái đầu
   - UI.dialog / UI.confirm / UI.prompt → hộp thoại thay cho prompt()/confirm()
   ========================================================= */
(function () {
  "use strict";
  if (window.UI) return;

  const esc = s => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const icon = (name, cls) =>
    `<svg class="i${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const shownName = name => (window.DN ? window.DN(name) : name) || "";
  const initial = name => (shownName(name).trim()[0] || "?").toUpperCase();
  const avatarUrl = name => (window.getAvatarUrl && window.getAvatarUrl(name)) || "";

  function avatar(el, name) {
    const url = name ? avatarUrl(name) : "";
    const key = url || "#" + (name ? initial(name) : "");
    if (el.dataset.av === key) return;
    el.dataset.av = key;
    el.style.backgroundImage = url ? `url("${url.replace(/["\\\n]/g, encodeURIComponent)}")` : "";
    el.innerHTML = url ? "" : name ? esc(initial(name)) : icon("user");
  }

  const avatarHTML = (name, cls) => {
    const url = avatarUrl(name);
    return `<span class="avatar${cls ? " " + cls : ""}"${url ? ` style="background-image:url(&quot;${esc(url)}&quot;)"` : ""}>${url ? "" : esc(initial(name))}</span>`;
  };

  function fieldHTML(f, i) {
    const id = "uiField" + i;
    const attrs = `id="${id}" name="${esc(f.name)}"` +
      (f.maxlength ? ` maxlength="${f.maxlength}"` : "") +
      (f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : "");
    let input;
    if (f.options) {
      input = `<select ${attrs}>` + f.options.map(o =>
        `<option value="${esc(o[0])}"${o[0] === (f.value || "") ? " selected" : ""}>${esc(o[1])}</option>`).join("") + "</select>";
    } else if (f.rows) {
      input = `<textarea ${attrs} rows="${f.rows}">${esc(f.value)}</textarea>`;
    } else {
      input = `<input ${attrs} type="text" value="${esc(f.value)}" autocomplete="off"${f.inputmode ? ` inputmode="${f.inputmode}"` : ""}>`;
    }
    return `<div class="field"><label for="${id}">${esc(f.label)}</label>${input}${f.hint ? `<p>${esc(f.hint)}</p>` : ""}</div>`;
  }

  /* Trả về {tên ô: giá trị} khi bấm đồng ý, null khi huỷ.
     validate(values) trả về chuỗi lỗi thì hộp thoại giữ nguyên và hiện lỗi đó. */
  function dialog(opt) {
    return new Promise(resolve => {
      const before = document.activeElement;
      const root = document.createElement("div");
      root.className = "sheet-overlay ui-dialog show";
      root.innerHTML = `<form class="sheet" role="dialog" aria-modal="true" aria-labelledby="uiDialogTitle" novalidate>
        <h2 id="uiDialogTitle">${esc(opt.title)}</h2>
        ${opt.text ? `<p class="ui-text">${esc(opt.text)}</p>` : ""}
        ${(opt.fields || []).map(fieldHTML).join("")}
        <p class="ui-error" role="alert"></p>
        <div class="sheet-row">
          <button type="button" class="btn btn-soft" data-cancel>${esc(opt.cancel || "Huỷ")}</button>
          <button type="submit" class="btn ${opt.danger ? "btn-danger" : "btn-main"}">${esc(opt.ok || "Đồng ý")}</button>
        </div></form>`;
      const form = root.firstElementChild;

      function close(result) {
        document.removeEventListener("keydown", onKey, true);
        root.remove();
        if (before && before.focus) before.focus({ preventScroll: true });
        resolve(result);
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(null); return; }
        if (e.key !== "Tab") return;
        const items = [...form.querySelectorAll("input,select,textarea,button")];
        const edge = e.shiftKey ? items[0] : items[items.length - 1];
        if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? items[items.length - 1] : items[0]).focus(); }
      }
      form.addEventListener("submit", e => {
        e.preventDefault();
        const values = {};
        (opt.fields || []).forEach(f => { values[f.name] = String(form.elements[f.name].value).trim(); });
        const error = opt.validate ? opt.validate(values) : "";
        if (error) { form.querySelector(".ui-error").textContent = error; return; }
        close(values);
      });
      form.querySelector("[data-cancel]").addEventListener("click", () => close(null));
      root.addEventListener("click", e => { if (e.target === root) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(root);
      const first = form.querySelector("input,textarea,select") || form.querySelector("[type=submit]");
      first.focus();
      if (first.select) first.select();
    });
  }

  window.UI = {
    esc, icon, avatar, avatarHTML, shownName, dialog,
    confirm: (title, text, opt) => dialog(Object.assign({ title, text }, opt)).then(Boolean),
    prompt: (title, field, opt) =>
      dialog(Object.assign({ title, fields: [Object.assign({ name: "value" }, field)] }, opt)).then(v => v && v.value)
  };
})();
