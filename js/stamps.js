/* =========================================================
   STAMPS — sổ con dấu thành tích của tháng, trong trang Chấm công
   Tính từ lịch chấm công và điểm tháng, không lưu gì thêm.
   ========================================================= */
(function () {
  "use strict";
  const box = document.getElementById("attendanceStamps"), M = window.Month;
  let view = null, last = "";

  function list(v, points) {
    const s = M.streak(v.days, v.year, v.month, v.upTo, v.todayDone).best;
    const tops = Object.values(v.top || {}).map(Number), kinds = new Set(tops.filter(x => x >= 1 && x <= 3)).size;
    const ot = v.ot;
    return [
      ["medal", "Vua Mèo", "Đứng hạng 1 một ngày", tops.filter(x => x === 1).length, 1],
      ["users", "Đủ bộ ba", "Từng đứng hạng 1, 2 và 3", kinds, 3],
      ["paw", "Khách quen", "5 lần lên bục", tops.length, 5],
      ["flame", "Tuần bền", "Chuỗi 6 ngày làm", s, 6],
      ["today", "Nửa tháng", "Chuỗi 15 ngày làm", s, 15],
      ["clock", "Cú đêm", "Tăng ca một ngày", ot, 1],
      ["gift", "Hạng S", "180 điểm trong tháng", points, 180],
      ["heart", "Hạng SSS", "340 điểm trong tháng", points, 340]
    ].map(x => ({ icon: x[0], name: x[1], how: x[2], have: Math.max(0, Math.min(x[3], x[4])), need: x[4], got: x[3] >= x[4] }));
  }
  function render() {
    if (!view || !view.name) { box.innerHTML = last = ""; return; }
    const rows = M.peek(view.month), row = rows && rows.find(x => x.name === view.name);
    const all = list(view, row ? row.points : 0), got = all.filter(x => x.got).length;
    const html = `<div class="sb-head"><h2>Sổ con dấu</h2><span>${got}/${all.length} dấu tháng ${view.month}</span></div>
      <ul>${all.map((x, i) => `<li class="${x.got ? "got" : ""}" style="--i:${i}"><span class="sb-seal">${UI.icon(x.icon)}</span><b>${x.name}</b><small>${x.how}</small>
        ${x.got ? '<span class="sb-n">Đã đóng dấu</span>' : `<span class="sb-n">${x.have}/${x.need}</span>`}</li>`).join("")}</ul>`;
    if (html !== last) { last = html; box.innerHTML = html; }
  }
  window.addEventListener("attendanceView", e => {
    view = e.detail;
    render();
    if (document.getElementById("attendancePage").classList.contains("show")) M.load(view.month).catch(() => {});
  });
  window.addEventListener("monthScore", render);
})();
