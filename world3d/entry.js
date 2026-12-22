/* Entry — FAB, open/close, wire to SrankCore + checkinDone */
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
    fab.setAttribute('aria-label', 'Vào bản đồ 3D');
    fab.innerHTML = '<span class="w3d-fab-icon">🌌</span><span class="w3d-fab-label">Bản đồ 3D</span>';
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
    overlay.innerHTML = `
      <div id="world3dCanvas"></div>
      <div id="world3dHud">
        <div id="world3dTitle">🌌 Bản đồ 3D</div>
        <div id="world3dStats"></div>
      </div>
      <button id="world3dClose" type="button" aria-label="Đóng">✕</button>
      <div id="world3dLoading">
        <div class="w3d-spinner"></div>
        <div class="w3d-loading-text">Đang tải thế giới 3D…</div>
      </div>
    `;
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    document.getElementById('world3dClose').addEventListener('click', close);

    try {
      await window.W3DLoader.loadThree();
      const container = document.getElementById('world3dCanvas');

      scene = new window.W3DScene({ container });
      scene.init();

      scene.add(window.W3DSky());
      scene.add(window.W3DStars());
      scene.add(window.W3DSea());
      scene.add(window.W3DFish());

      const people = getCheckedPeople();
      const statsEl = document.getElementById('world3dStats');

      if (people.length === 0){
        if (statsEl) statsEl.textContent = 'Chưa có ai check hôm nay 😿';
      } else {
        const limited = people.slice(0, 25);
        await Promise.all(limited.map(async (p) => {
          const ch = window.W3DCharacter(p);
          const sprite = await ch.init();
          scene.scene.add(sprite);
          scene.characters.push(ch);
        }));
        if (statsEl) statsEl.textContent = `${people.length} nhân vật đang bay lượn · ${people.length > 25 ? 'hiện 25' : 'đầy đủ'}`;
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
