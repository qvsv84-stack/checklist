/* =========================================================
   MONTH — điểm tháng và chuỗi ngày, dùng chung cho mèo, đường đua, sổ dấu
   ========================================================= */
(function () {
  "use strict";
  let gen = 0; /* tăng khi có điểm mới, để kết quả tải dở từ trước không ghi đè */
  const TTL = 60000, cache = new Map(), inflight = new Map();
  const RANKS = [["B", 0], ["A", 100], ["S", 180], ["SS", 240], ["SSS", 340]];
  const vnDate = () => new Date(Date.now() + 7 * 3600e3);
  const now = () => { const d = vnDate(); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const rankOf = p => RANKS.reduce((r, x) => p >= x[1] ? x[0] : r, "B");

  /* Bảng điểm một tháng, xếp từ cao xuống thấp. null khi chưa tải được lần nào. */
  const peek = month => { const c = cache.get(month); return c ? c.rows : null; };
  function load(month, force) {
    const c = cache.get(month);
    if (!force && c && Date.now() - c.at < TTL) return Promise.resolve(c.rows);
    if (inflight.has(month)) return inflight.get(month);
    const born = gen;
    const job = (async () => {
      const r = await window.__srankApi("scoreLeaderboard", { month }, 15000);
      if (!r || !r.ok) throw new Error((r && r.error) || "Không tải được điểm tháng");
      const raw = Array.isArray(r.data) ? r.data : (r.data && r.data.rows) || [];
      const rows = raw.map(x => ({ name: String((x && x.name) || "").trim(), points: Number(x && x.points) || 0, rank: String((x && x.rank) || "").trim().toUpperCase() }))
        .filter(x => x.name).sort((a, b) => b.points - a.points);
      rows.forEach((x, i) => { x.rank = x.rank || rankOf(x.points); x.place = i && rows[i - 1].points === x.points ? rows[i - 1].place : i + 1; });
      if (born !== gen) return load(month);
      cache.set(month, { at: Date.now(), rows });
      window.dispatchEvent(new CustomEvent("monthScore", { detail: { month } }));
      return rows;
    })().finally(() => { if (inflight.get(month) === job) inflight.delete(month); });
    inflight.set(month, job);
    return job;
  }

  /* Hạng kế tiếp cần bao nhiêu điểm; null khi đã ở hạng cao nhất */
  function nextRank(points) {
    points = Math.max(0, points);
    const i = RANKS.findIndex(x => x[1] > points);
    return i < 0 ? null : { rank: RANKS[i][0], need: RANKS[i][1] - points, from: RANKS[i - 1] ? RANKS[i - 1][1] : 0, to: RANKS[i][1] };
  }

  /* days: {"5":"P",…}. Ngày thường trống là đi làm (cùng cách tính với lịch).
     Ngày nghỉ, phép và Chủ nhật không làm đứt chuỗi; quên chấm và nghỉ không phép thì đứt. */
  function streak(days, y, m, upTo, todayDone) {
    let run = 0, best = 0;
    const t = now(), isNow = t.y === y && t.m === m;
    for (let d = 1; d <= upTo; d++) {
      const s = String((days || {})[d] || "").toUpperCase();
      if (s === "Q" || s === "X") run = 0;
      else if (s === "P" || s === "O") continue;
      else if (!s && new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) continue;
      else if (!s && isNow && d === t.d && !todayDone) continue;
      else run++;
      best = Math.max(best, run);
    }
    return { run, best };
  }

  window.addEventListener("checkinDone", () => { gen++; cache.clear(); inflight.clear(); load(now().m).catch(() => {}); });
  window.Month = { RANKS, now, load, peek, nextRank, streak };
})();
