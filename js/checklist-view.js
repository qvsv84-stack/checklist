/* =========================================================
   CHECKLIST VIEW — dữ liệu checklist: chấm công, gộp dữ liệu máy chủ
   với lượt đang chờ xác nhận, và báo khi có người vừa chấm.
   Load SAU main.js (cần SrankCore)
   ========================================================= */
(function(){
  "use strict";
  if (window.ChecklistView) return;

  const S = window.SrankCore;
  if (!S) {
    console.error('[ChecklistView] window.SrankCore chưa load — cần main.js load trước');
    return;
  }

  const Toast = window.Toast;

  /* ───── Module-local state ───── */
  const _pendingChecks = new Set();
  const _recentSelfChecks = new Map();

  const SELF_CHECK_IGNORE_MS = 20000;

  /* Danh sách trên trang Checklist do checklist-ui.js vẽ */
  const renderChecklist = () => { window.__clV6?.render?.(); };

  /* =========================================================
     SMOOTH UPDATE — diff server data vs local, giữ pending
     Return: { ok, changed: number, newlyChecked: [...] }
     ========================================================= */
  function smoothUpdateChecklist(newData) {
    const names = S.names;
    const checked = S.checked;
    const times = S.times;
    const points = S.points;
    const ranks = S.ranks;

    if (!names.length) return { ok: false };
    if (names.length !== newData.names.length) return { ok: false };
    if (names.some((n, i) => n !== newData.names[i])) return { ok: false };

    const oldChecked = checked.slice();
    const oldTimes = times.slice();
    const oldPoints = points.slice();
    const oldRanks = ranks.slice();
    const newlyChecked = [];
    const changedIdx = [];
    const mergedChecked = newData.checked.slice();
    const mergedTimes = newData.times.slice();

    for (let i = 0; i < names.length; i++) {
      if (_pendingChecks.has(names[i])) {
        mergedChecked[i] = oldChecked[i];
        mergedTimes[i] = oldTimes[i];
      }
      const checkedChanged = oldChecked[i] !== mergedChecked[i];
      const timeChanged = String(oldTimes[i] || '') !== String(mergedTimes[i] || '');
      const pointsChanged = oldPoints[i] !== newData.points[i];
      const rankChanged = oldRanks[i] !== newData.ranks[i];
      if (checkedChanged || timeChanged || pointsChanged || rankChanged) {
        changedIdx.push(i);
        if (!oldChecked[i] && mergedChecked[i]) {
          newlyChecked.push({ name: names[i], time: mergedTimes[i] || '' });
        }
      }
    }
    if (!changedIdx.length) return { ok: true, changed: 0, newlyChecked: [] };

    /* Ghi lại vào array gốc (giữ reference) */
    for (let i = 0; i < names.length; i++) {
      checked[i] = mergedChecked[i];
      times[i] = mergedTimes[i];
      points[i] = newData.points[i];
      ranks[i] = newData.ranks[i];
    }
    S.markFresh();

    renderChecklist();
    if (newlyChecked.length) notifyNewlyChecked(newlyChecked);

    return { ok: true, changed: changedIdx.length, newlyChecked };
  }

  /* =========================================================
     NOTIFY — toast khi có người check mới
     ========================================================= */
  function isRecentCheckMinute(hhmmStr, maxMin) {
    const m = String(hhmmStr || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!m) return false;
    const h = +m[1], mi = +m[2];
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date());
    const nowH = +(parts.find(p => p.type === 'hour')?.value || 0);
    const nowM = +(parts.find(p => p.type === 'minute')?.value || 0);
    let diff = nowH * 60 + nowM - (h * 60 + mi);
    if (diff < 0) diff += 1440;
    return diff <= maxMin;
  }

  function notifyNewlyChecked(list) {
    if (!Array.isArray(list) || !list.length) return;
    const now = Date.now();
    const filtered = list.filter(item => {
      const last = _recentSelfChecks.get(item.name);
      if (last && now - last < SELF_CHECK_IGNORE_MS) return false;
      return isRecentCheckMinute(item.time, 5);
    });
    if (!filtered.length) return;
    filtered.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

    /* Filtered dùng cho list đã check — nhưng dùng DN() để hiển thị */
    const _dn = n => (window.DN ? window.DN(n) : n);

    if (filtered.length === 1) {
      const p = filtered[0];
      Toast.show(`${_dn(p.name)} vừa check lúc ${p.time || '—'}`, { type: 'person', duration: 3200 });
    } else {
      Toast.show(`${_dn(filtered[0].name)} và ${filtered.length - 1} người khác vừa check`, { type: 'person', duration: 3200 });
    }
  }

  /* =========================================================
     CHECKIN — user action
     ========================================================= */
  async function checkin(name, index) {
    const names = S.names;
    const checked = S.checked;
    const times = S.times;
    const points = S.points;
    const ranks = S.ranks;

    if (checked[index] === true && times[index]) {
      S.setStatus(`Đã ghi ${times[index]} ✓`);
      return;
    }

    S.markUserAction?.();
    _recentSelfChecks.set(name, Date.now());
    if (_recentSelfChecks.size > 100) {
      const now = Date.now();
      for (const [k, v] of _recentSelfChecks) {
        if (now - v > SELF_CHECK_IGNORE_MS * 2) _recentSelfChecks.delete(k);
      }
    }
    _pendingChecks.add(name);

    const clientTime = S.hhmm();
    const prevChecked = checked[index];
    const prevTime = times[index];

    /* Optimistic update */
    times[index] = clientTime;
    checked[index] = true;
    S.markFresh();

    renderChecklist();
    if (!S.els.checklistPanel?.classList.contains('show')) {
      S.callbacks.renderLanding?.();
    }

    try {
      const r = await window.__srankApi('checkin', {
        name, clientTime, clientEpoch: String(Date.now())
      }, 12000);
      if (!r.ok) throw new Error(r.error || 'Checkin thất bại');

      if (r.data && Number.isFinite(Number(r.data.points))) {
        points[index] = Number(r.data.points);
        ranks[index] = S.normalizeServerRank(r.data.rank, points[index]);
      }
      if (r.data && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(r.data.time || ''))) {
        times[index] = String(r.data.time);
      }
      _pendingChecks.delete(name);
      S.markFresh();
      renderChecklist();
      S.setStatus(`Đã ghi ${times[index] || clientTime} ✓`);

      try {
        window.dispatchEvent(new CustomEvent('checkinDone', {
          detail: { name, time: times[index] || clientTime }
        }));
      } catch (_) {}
      try {
        localStorage.setItem('srank_last_checkin', JSON.stringify({
          name, time: times[index] || clientTime, date: S.todayKey()
        }));
      } catch (_) {}
    } catch (err) {
      _pendingChecks.delete(name);
      checked[index] = prevChecked;
      times[index] = prevTime;
      _recentSelfChecks.delete(name);
      S.markFresh();
      renderChecklist();
      if (!S.els.checklistPanel?.classList.contains('show')) {
        S.callbacks.renderLanding?.();
      }
      const msg = String(err?.message || '').trim();
      S.setStatus(msg ? `Không ghi được: ${msg}` : 'Không ghi được — kiểm tra mạng');
    }
  }

  /* =========================================================
     PUBLIC API — pending checks cần expose cho loadData
     ========================================================= */
  function hasPendingCheck(name) { return _pendingChecks.has(name); }
  function addPendingCheck(name) { _pendingChecks.add(name); }
  function removePendingCheck(name) { _pendingChecks.delete(name); }
  function markRecentSelfCheck(name) { _recentSelfChecks.set(name, Date.now()); }

  /* =========================================================
     EXPORT + ĐĂNG KÝ CALLBACKS
     ========================================================= */
  window.ChecklistView = {
    render: renderChecklist,
    smoothUpdate: smoothUpdateChecklist,
    notify: notifyNewlyChecked,
    checkin,

    /* Pending checks API — cho main.js.loadData */
    hasPendingCheck,
    addPendingCheck,
    removePendingCheck,
    markRecentSelfCheck
  };

  if (S.callbacks) {
    S.callbacks.renderChecklist = renderChecklist;
    S.callbacks.smoothUpdateChecklist = smoothUpdateChecklist;
    S.callbacks.checkin = checkin;
  }

  console.log('[ChecklistView] v1.0 ready ✓');
})();
