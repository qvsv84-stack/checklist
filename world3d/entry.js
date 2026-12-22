/* Entry — FAB, open/close, wire to SrankCore + checkinDone (2D painting world) */
(function(){
  "use strict";
  if (window.World3D) return;

  let scene = null;
  let overlay = null;
  let fab = null;

  function getCheckedPeople(){
    try {
      const S = window.SrankCore;
      if (!S) return [];
      const names = S.names || [], checked = S.checked || [], times = S.times || [];
      const out = [];
      for (let i = 0; i < names.length; i++){
        if (checked[i]){
          const n = names[i];
          out.push({
            name: n,
            displayName: window.DN ? window.DN(n) : n,
            avatarUrl: window.getAvatarUrl ? window.getAvatarUrl(n) : '',
            time: times[i] || ''
          });
        }
      }
      out.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      return out;
    } catch(_){ return []; }
  }

  function isUserCheckedToday(){
    try {
      const u = window.SRank?.Auth?.getCurrentUser?.();
      if (!u || !u.displayName) return false;
      const S = window.SrankCore;
      if (!S) return false;
      const idx = (S.names || []).indexOf(u.displayName);
      return idx >= 0 && (S.checked || [])[idx] === true;
    } catch(_){ return false; }
  }

  function createFab(){
    if (fab) return;
    fab = document.createElement('button');
    fab.id = 'world3dFab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Vào bức tranh thời Đường');
    fab.innerHTML = '<span class="w3d-fab-icon">🖼️</span><span class="w3d-fab-label">Tranh 3D</span>';
    fab.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(); });
    document.body.appendChild(fab);
    requestAnimationFrame(() => fab.classList.add('show'));
  }
  function showFab(){ if (!fab) createFab(); fab.classList.add('show'); }
  function hideFab(){ if (fab) fab.classList.remove('show'); }

  async function open(){
    if (overlay) return;

    overlay = document.createElement('div');
    overlay.id = 'world3dOverlay';
    if (!document.getElementById('w3dBattleStyle')){
      const style=document.createElement('style'); style.id='w3dBattleStyle';
      style.textContent=`
        #world3dCamera{display:flex;gap:7px;justify-content:center;margin-top:9px;pointer-events:auto}
        #world3dCamera button{border:1px solid rgba(255,255,255,.28);background:rgba(9,16,34,.72);color:#e8f4ff;border-radius:18px;padding:7px 12px;font:700 10px/1.1 system-ui;letter-spacing:.5px;cursor:pointer;backdrop-filter:blur(8px)}
        #world3dCamera button.active{background:linear-gradient(120deg,#087ea4,#7542ad);border-color:#a9eaff;box-shadow:0 0 18px #42c9ff66}
        #world3dStats{color:#dff7ff;text-shadow:0 1px 8px #000}
      `;
      document.head.appendChild(style);
    }
    overlay.innerHTML = `
      <div id="world3dCanvas"></div>
      <div id="world3dHud">
        <div id="world3dTitle">🖼️ Bức tranh thời Đường</div>
        <div id="world3dStats"></div>
        <div id="world3dHint">⚔️ Đấu trường pháp thuật · Nhân vật tự giao chiến và hồi sinh</div>
        <div id="world3dCamera">
          <button type="button" data-camera="auto" class="active">CAM AUTO</button>
          <button type="button" data-camera="focus">THEO TRẬN</button>
          <button type="button" data-camera="orbit">XOAY CẢNH</button>
        </div>
      </div>
      <button id="world3dClose" type="button" aria-label="Đóng">✕</button>
      <div id="world3dLoading">
        <div class="w3d-spinner"></div>
        <div class="w3d-loading-text">Đang vẽ bức tranh…</div>
      </div>
    `;
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    document.getElementById('world3dClose').addEventListener('click', close);

    try {
      const container = document.getElementById('world3dCanvas');
      scene = new window.W3DScene({ container });

      // FIX: wire camera buttons
      const camBtns = overlay.querySelectorAll('#world3dCamera button');
      camBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!scene) return;
          camBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          scene.setCameraMode(btn.dataset.camera || 'auto');
        });
      });

      await scene.init();

      const people = getCheckedPeople();
      const statsEl = document.getElementById('world3dStats');

      if (people.length === 0){
        if (statsEl) statsEl.textContent = 'Chưa có ai bước vào tranh hôm nay 🌸';
      } else {
        const limited = people.slice(0, 25);
        await Promise.all(limited.map(async (p) => {
          const ch = new window.W3DCharacter(p);
          await ch.init();
          scene.addCharacter(ch);
        }));
        if (statsEl) statsEl.textContent = `🎋 ${people.length} nhân vật trong tranh · ${people.length > 25 ? 'hiện 25' : 'đầy đủ'}`;
      }

      window.addEventListener('resize', onResize);
      scene.start();

      const loadEl = document.getElementById('world3dLoading');
      if (loadEl) loadEl.classList.add('hide');
    } catch (e){
      console.error('[W3D] open error:', e);
      const loadEl = document.getElementById('world3dLoading');
      if (loadEl) loadEl.innerHTML = `<div class="w3d-loading-text" style="color:#ff7a7a">Lỗi: ${e.message}</div>`;
    }
  }

  function onResize(){ if (scene) scene.resize(); }

  function close(){
    if (!overlay) return;
    window.removeEventListener('resize', onResize);
    if (scene){ try { scene.dispose(); } catch(_){} scene = null; }
    overlay.remove();
    overlay = null;
    document.body.style.overflow = '';
  }

  function checkAndShowFab(){
    if (isUserCheckedToday()) showFab();
    else hideFab();
  }

  window.addEventListener('checkinDone', () => { setTimeout(checkAndShowFab, 500); });
  window.addEventListener('displayNameUpdated', checkAndShowFab);
  window.addEventListener('checklistReset', checkAndShowFab);

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', () => setTimeout(checkAndShowFab, 1500));
  } else {
    setTimeout(checkAndShowFab, 1500);
  }

  window.World3D = {
    open, close,
    isOpen: () => !!overlay,
    isUserCheckedToday,
    refreshFab: checkAndShowFab
  };

  console.log('[W3D] entry ready ✓');
})();
