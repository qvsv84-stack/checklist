/* W3DScene — 2D canvas renderer with Tang dynasty painting scenery (self-contained) */
(function(){
  "use strict";
  if (window.W3DScene) return;

  // =======================================================
  //  SEEDED RANDOM (private)
  // =======================================================
  let _seed = 8821;
  function sr(){
    _seed = (_seed * 9301 + 49297) % 233280;
    return _seed / 233280;
  }
  function srnd(a, b){ return a + sr() * (b - a); }
  function resetSeed(s){ _seed = s || 8821; }

  // =======================================================
  //  SKY
  // =======================================================
  function drawSky(ctx, W, H){
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.75);
    g.addColorStop(0,    '#d8c8a0');
    g.addColorStop(0.35, '#eee0c0');
    g.addColorStop(0.75, '#f0e4c8');
    g.addColorStop(1,    '#e6d4b0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H * 0.75);

    const sunX = W * 0.72, sunY = H * 0.18;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 140);
    sg.addColorStop(0,   'rgba(210, 110, 70, 0.45)');
    sg.addColorStop(0.5, 'rgba(210, 140, 90, 0.15)');
    sg.addColorStop(1,   'rgba(210, 140, 90, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190, 70, 40, 0.5)';
    ctx.fill();
  }

  // =======================================================
  //  INK CLOUDS
  // =======================================================
  function inkCloud(ctx, cx, cy, w, h){
    ctx.fillStyle = 'rgba(190, 180, 165, 0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160, 150, 140, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.3, cy - h * 0.3, w * 0.55, h * 0.65, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.25, cy - h * 0.4, w * 0.45, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawClouds(ctx, W, H){
    for (let i = 0; i < 18; i++){
      inkCloud(ctx, srnd(0, W), srnd(H * 0.08, H * 0.36), srnd(70, 190), srnd(16, 38));
    }
  }

  // =======================================================
  //  DISTANT INK MOUNTAINS
  // =======================================================
  function drawDistantMountains(ctx, W, H){
    const baseY = H * 0.52;
    for (let layer = 0; layer < 3; layer++){
      const alpha = 0.14 + layer * 0.10;
      const yOff  = layer * 26;
      ctx.fillStyle = `rgba(85, 105, 130, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, baseY + yOff);
      let x = 0;
      while (x < W){
        const pw = srnd(260, 620);
        const ph = srnd(80, 190) * (1 - layer * 0.18);
        const px = x + pw / 2;
        ctx.lineTo(px - pw / 2, baseY + yOff);
        ctx.quadraticCurveTo(px - pw * 0.18, baseY + yOff - ph * 0.72,
                            px,               baseY + yOff - ph);
        ctx.quadraticCurveTo(px + pw * 0.18, baseY + yOff - ph * 0.72,
                            px + pw / 2,      baseY + yOff);
        x += pw;
      }
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  // =======================================================
  //  MID MOUNTAINS
  // =======================================================
  function drawMidMountains(ctx, W, H){
    const baseY = H * 0.60;
    for (let layer = 0; layer < 2; layer++){
      const alpha = 0.42 + layer * 0.22;
      const yOff  = layer * 36;
      ctx.fillStyle = layer === 0
        ? `rgba(108, 138, 96, ${alpha})`
        : `rgba(72, 102, 72,  ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, baseY + yOff);
      let x = 0;
      while (x < W){
        const hw = srnd(320, 720);
        const hh = srnd(60, 140);
        const hx = x + hw / 2;
        ctx.lineTo(hx - hw / 2, baseY + yOff);
        ctx.quadraticCurveTo(hx - hw * 0.28, baseY + yOff - hh * 0.8,
                            hx,               baseY + yOff - hh);
        ctx.quadraticCurveTo(hx + hw * 0.28, baseY + yOff - hh * 0.8,
                            hx + hw / 2,      baseY + yOff);
        x += hw;
      }
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  // =======================================================
  //  TANG CURVED ROOF
  // =======================================================
  function tangRoof(ctx, cx, topY, w, h, color, ridgeColor){
    color = color || '#3f3a35';
    ridgeColor = ridgeColor || '#2a2620';
    const hw = w / 2;
    const eaveExt = w * 0.10;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - hw, topY);
    ctx.lineTo(cx + hw, topY);
    ctx.quadraticCurveTo(cx + hw + eaveExt, topY + h * 0.4,
                        cx + hw + eaveExt, topY + h);
    ctx.lineTo(cx - hw - eaveExt, topY + h);
    ctx.quadraticCurveTo(cx - hw - eaveExt, topY + h * 0.4,
                        cx - hw, topY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    const nLines = Math.max(4, Math.floor(w / 22));
    for (let i = 1; i < nLines; i++){
      const t = i / nLines;
      const lx1 = cx - hw + t * w;
      const lx2 = cx - hw - eaveExt + t * (w + 2 * eaveExt);
      ctx.beginPath();
      ctx.moveTo(lx1, topY + 2);
      ctx.lineTo(lx2, topY + h - 2);
      ctx.stroke();
    }

    ctx.fillStyle = ridgeColor;
    ctx.fillRect(cx - hw - 3, topY - 6, w + 6, 8);
    ctx.fillRect(cx - hw - 8, topY - 14, 8, 16);
    ctx.fillRect(cx + hw,     topY - 14, 8, 16);
  }

  // =======================================================
  //  TANG HOUSE
  // =======================================================
  function tangHouse(ctx, cx, baseY, w, wallH, roofH, opts){
    opts = opts || {};
    const wallColor   = opts.wallColor   || '#e6d8b8';
    const pillarColor = opts.pillarColor || '#8a2420';
    const roofColor   = opts.roofColor   || '#3f3a35';
    const doorColor   = opts.doorColor   || '#4a3828';
    const beamColor   = opts.beamColor   || '#6a4a2a';

    ctx.fillStyle = wallColor;
    ctx.fillRect(cx - w / 2, baseY - wallH, w, wallH);

    ctx.strokeStyle = 'rgba(90, 70, 50, 0.12)';
    ctx.lineWidth = 1;
    for (let y = baseY - wallH + 12; y < baseY; y += 12){
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, y);
      ctx.lineTo(cx + w / 2, y);
      ctx.stroke();
    }

    ctx.fillStyle = beamColor;
    ctx.fillRect(cx - w / 2 - 4, baseY - wallH - 4, w + 8, 6);

    const nPil = Math.max(2, Math.floor(w / 55));
    ctx.fillStyle = pillarColor;
    for (let i = 0; i < nPil; i++){
      const px = cx - w / 2 + i * (w / (nPil - 1));
      ctx.fillRect(px - 3, baseY - wallH, 6, wallH);
    }

    if (opts.door !== false){
      ctx.fillStyle = doorColor;
      const doorW = Math.min(42, w * 0.3);
      ctx.fillRect(cx - doorW / 2, baseY - wallH * 0.68, doorW, wallH * 0.68);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - doorW / 2 + 2, baseY - wallH * 0.66, doorW - 4, wallH * 0.6);
      ctx.beginPath();
      ctx.moveTo(cx, baseY - wallH * 0.66);
      ctx.lineTo(cx, baseY - wallH * 0.06);
      ctx.stroke();
    }

    if (opts.windows !== false){
      ctx.fillStyle = '#b89a6a';
      const winY = baseY - wallH * 0.7;
      const winH = wallH * 0.35;
      const winW = Math.min(28, w * 0.16);
      ctx.fillRect(cx - w * 0.36, winY, winW, winH);
      ctx.fillRect(cx + w * 0.36 - winW, winY, winW, winH);
      ctx.strokeStyle = 'rgba(60,40,20,0.5)';
      ctx.lineWidth = 1;
      for (const wx of [cx - w * 0.36, cx + w * 0.36 - winW]){
        for (let i = 1; i < 3; i++){
          ctx.beginPath();
          ctx.moveTo(wx, winY + i * winH / 3);
          ctx.lineTo(wx + winW, winY + i * winH / 3);
          ctx.stroke();
        }
      }
    }

    tangRoof(ctx, cx, baseY - wallH - roofH, w * 1.22, roofH, roofColor);
  }

  // =======================================================
  //  PAGODA
  // =======================================================
  function pagoda(ctx, cx, baseY, w, tiers, tierH){
    tierH = tierH || 34;
    let curY = baseY;
    for (let i = 0; i < tiers; i++){
      const shrink = 1 - i * 0.11;
      const tw = w * shrink;
      tangHouse(ctx, cx, curY, tw, tierH * 0.72, tierH * 0.5, {
        wallColor: '#e0d0b0',
        pillarColor: '#7a1c14',
        roofColor: '#2f2a25',
        beamColor: '#5a3a1c',
        door: false, windows: true
      });
      curY -= tierH;
    }
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.moveTo(cx, curY - 22);
    ctx.lineTo(cx - 6, curY);
    ctx.lineTo(cx + 6, curY);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 1, curY - 34, 2, 14);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 3; r++){
      ctx.beginPath();
      ctx.ellipse(cx, curY - 16 - r * 5, 5 - r, 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // =======================================================
  //  WILLOW / PINE / CHERRY
  // =======================================================
  function willow(ctx, cx, baseY, h, spread){
    h = h || 110; spread = spread || 40;
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx - 4, baseY - h * 0.5, cx, baseY - h);
    ctx.stroke();

    ctx.fillStyle = 'rgba(90, 130, 60, 0.75)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h, spread, spread * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 160, 80, 0.6)';
    ctx.beginPath();
    ctx.ellipse(cx - spread * 0.35, baseY - h - 8, spread * 0.55, spread * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + spread * 0.3,  baseY - h - 10, spread * 0.5,  spread * 0.5,  0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(90, 130, 60, 0.65)';
    ctx.lineWidth = 1.3;
    for (let i = -5; i <= 5; i++){
      const sx = cx + i * spread * 0.18;
      const sy = baseY - h + Math.abs(i) * 4;
      const len = h * srnd(0.55, 0.85);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + i * 2, sy + len * 0.5, sx + i * 3, sy + len);
      ctx.stroke();
    }
  }

  function pine(ctx, cx, baseY, h){
    h = h || 120;
    ctx.strokeStyle = '#3f2f1a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + 6, baseY - h * 0.6, cx - 4, baseY - h);
    ctx.stroke();

    const cols = ['#2f6a3a', '#3a7a44', '#2a5a30'];
    for (let i = 0; i < 5; i++){
      const y = baseY - h + i * h * 0.18;
      const r = 36 - i * 4;
      ctx.fillStyle = cols[i % 3];
      ctx.beginPath();
      ctx.moveTo(cx, y - 22);
      ctx.lineTo(cx - r, y);
      ctx.lineTo(cx + r, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function cherryTree(ctx, cx, baseY, h){
    h = h || 100;
    ctx.strokeStyle = '#5a3a20';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx + 2, baseY - h * 0.5);
    ctx.lineTo(cx - 4, baseY - h);
    ctx.stroke();

    const puffs = [
      [cx - 22, baseY - h + 10, 26],
      [cx + 22, baseY - h + 12, 24],
      [cx,       baseY - h - 4,  30],
      [cx + 10,  baseY - h + 26, 22],
      [cx - 12,  baseY - h + 28, 20],
    ];
    for (const [px, py, pr] of puffs){
      ctx.fillStyle = 'rgba(255, 190, 214, 0.85)';
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 220, 232, 0.6)';
      ctx.beginPath(); ctx.arc(px - pr * 0.25, py - pr * 0.25, pr * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // =======================================================
  //  ARCHED BRIDGE
  // =======================================================
  function archBridge(ctx, cx, baseY, w, h){
    w = w || 260; h = h || 60;
    ctx.fillStyle = '#6a4a2a';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6, cx + w / 2, baseY);
    ctx.lineTo(cx + w / 2, baseY - 10);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 10, cx - w / 2, baseY - 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 3;
    const nPosts = 10;
    for (let i = 0; i <= nPosts; i++){
      const t = i / nPosts;
      const px = cx - w / 2 + t * w;
      const py = baseY - 10 - Math.sin(t * Math.PI) * h * 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - 22);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY - 32);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 32, cx + w / 2, baseY - 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY - 14);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 14, cx + w / 2, baseY - 14);
    ctx.stroke();

    ctx.fillStyle = '#8a8070';
    ctx.fillRect(cx - w / 2 - 24, baseY, 28, 22);
    ctx.fillRect(cx + w / 2 - 4,  baseY, 28, 22);
  }

  // =======================================================
  //  MARKET STALL
  // =======================================================
  function marketStall(ctx, cx, baseY, w, h){
    w = w || 130; h = h || 55;
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(cx - w / 2, baseY - h * 0.45, w, 6);
    ctx.fillRect(cx - w / 2, baseY - h * 0.45, 6, h * 0.45);
    ctx.fillRect(cx + w / 2 - 6, baseY - h * 0.45, 6, h * 0.45);

    const goods = ['#c04030','#e0a040','#50a050','#a060a0','#e0c060'];
    for (let i = 0; i < 6; i++){
      ctx.fillStyle = goods[i % goods.length];
      ctx.beginPath();
      ctx.arc(cx - w / 2 + 18 + i * 18, baseY - h * 0.45 - 6, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    const awnY = baseY - h - 14;
    ctx.fillStyle = '#c84a3a';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 - 8, awnY);
    ctx.lineTo(cx + w / 2 + 8, awnY);
    ctx.lineTo(cx + w / 2 + 4, awnY + 18);
    ctx.lineTo(cx - w / 2 - 4, awnY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f2d08a';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 6; i++){
      const px = cx - w / 2 - 6 + i * ((w + 12) / 6);
      ctx.beginPath();
      ctx.moveTo(px, awnY);
      ctx.lineTo(px, awnY + 18);
      ctx.stroke();
    }
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(cx - w / 2 - 2, awnY + 18, 4, h * 0.37);
    ctx.fillRect(cx + w / 2 - 2, awnY + 18, 4, h * 0.37);
  }

  // =======================================================
  //  LANTERN / BANNER
  // =======================================================
  function lantern(ctx, cx, cy){
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26);
    ctx.lineTo(cx, cy - 14);
    ctx.stroke();
    ctx.fillStyle = '#c83a28';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 180, 80, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(cx - 5, cy - 16, 10, 3);
    ctx.fillRect(cx - 5, cy + 13, 10, 3);
    ctx.beginPath();
    ctx.moveTo(cx, cy + 16);
    ctx.lineTo(cx - 2, cy + 26);
    ctx.lineTo(cx + 2, cy + 26);
    ctx.closePath();
    ctx.fillStyle = '#d4af37';
    ctx.fill();
  }

  function banner(ctx, cx, cy, w, h, color){
    color = color || '#c84a3a';
    w = w || 26; h = h || 80;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy);
    ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx + w / 2, cy + h - 10);
    ctx.lineTo(cx,        cy + h);
    ctx.lineTo(cx - w / 2, cy + h - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 200, 0.7)';
    ctx.fillRect(cx - 1, cy + 10, 2, h - 30);
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(cx - 1.5, cy - 20, 3, 26);
  }

  // =======================================================
  //  STONE LION
  // =======================================================
  function stoneLion(ctx, cx, baseY){
    ctx.fillStyle = '#8a8070';
    ctx.fillRect(cx - 18, baseY - 8, 36, 8);
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 26, 14, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, baseY - 48, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6a6050';
    for (let i = 0; i < 8; i++){
      const a = i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 12, baseY - 48 + Math.sin(a) * 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2a2010';
    ctx.beginPath(); ctx.arc(cx - 5, baseY - 50, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 5, baseY - 50, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  // =======================================================
  //  WATER CANAL
  // =======================================================
  function canal(ctx, W, y, h){
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0,   '#a8c0d0');
    g.addColorStop(0.5, '#7a9cb8');
    g.addColorStop(1,   '#5a7c98');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 40; i++){
      const rx = srnd(0, W), ry = y + srnd(4, h - 8);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 20, ry - 2, rx + 40, ry);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a7a60';
    ctx.fillRect(0, y - 4, W, 6);
  }

  // =======================================================
  //  WATCHTOWER / CITY GATE / CITY WALL
  // =======================================================
  function watchtower(ctx, cx, baseY){
    ctx.fillStyle = '#c8a878';
    ctx.fillRect(cx - 32, baseY - 70, 64, 70);

    ctx.strokeStyle = 'rgba(60, 40, 20, 0.25)';
    ctx.lineWidth = 1;
    for (let y = baseY - 64; y < baseY; y += 8){
      ctx.beginPath();
      ctx.moveTo(cx - 32, y);
      ctx.lineTo(cx + 32, y);
      ctx.stroke();
    }

    tangRoof(ctx, cx, baseY - 100, 82, 30, '#3f3a35');

    ctx.fillStyle = '#c8a878';
    for (let x = -28; x <= 28; x += 12){
      ctx.fillRect(cx + x, baseY - 80, 8, 12);
    }

    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(cx - 5, baseY - 40, 10, 16);
  }

  function cityGate(ctx, cx, baseY, wallH){
    const gateW = 60, gateH = wallH * 0.9;

    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.moveTo(cx - gateW / 2, baseY + wallH);
    ctx.lineTo(cx - gateW / 2, baseY + wallH - gateH * 0.5);
    ctx.quadraticCurveTo(cx, baseY + wallH - gateH * 1.1,
                         cx + gateW / 2, baseY + wallH - gateH * 0.5);
    ctx.lineTo(cx + gateW / 2, baseY + wallH);
    ctx.closePath();
    ctx.fill();

    tangRoof(ctx, cx, baseY + wallH - gateH * 1.1, gateW * 1.6, 28, '#3f3a35');

    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(cx - gateW / 2 + 4, baseY + wallH - gateH * 0.4, gateW / 2 - 4, gateH * 0.4);
    ctx.fillRect(cx + 2,               baseY + wallH - gateH * 0.4, gateW / 2 - 4, gateH * 0.4);

    ctx.fillStyle = '#d4af37';
    for (let i = 0; i < 4; i++){
      ctx.beginPath();
      ctx.arc(cx - gateW / 4, baseY + wallH - gateH * 0.3 + i * 8, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + gateW / 4, baseY + wallH - gateH * 0.3 + i * 8, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCityWall(ctx, W, H){
    const wallY = H * 0.62;
    const wallH = H * 0.09;

    const wg = ctx.createLinearGradient(0, wallY, 0, wallY + wallH);
    wg.addColorStop(0, '#c8a878');
    wg.addColorStop(1, '#987850');
    ctx.fillStyle = wg;
    ctx.fillRect(0, wallY, W, wallH);

    ctx.strokeStyle = 'rgba(60, 40, 20, 0.25)';
    ctx.lineWidth = 1;
    for (let y = wallY + 8; y < wallY + wallH; y += 9){
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const merlonW = 28, merlonH = 14, merlonGap = 14;
    ctx.fillStyle = '#c8a878';
    for (let x = 0; x < W; x += merlonW + merlonGap){
      ctx.fillRect(x, wallY - merlonH, merlonW, merlonH);
    }
    ctx.strokeStyle = 'rgba(60, 40, 20, 0.35)';
    for (let x = 0; x < W; x += merlonW + merlonGap){
      ctx.beginPath();
      ctx.moveTo(x + merlonW / 2, wallY - merlonH);
      ctx.lineTo(x + merlonW / 2, wallY);
      ctx.stroke();
    }

    for (let x = 600; x < W; x += 1400){
      watchtower(ctx, x, wallY);
    }

    cityGate(ctx, 1600, wallY, wallH);
    cityGate(ctx, 4400, wallY, wallH);
  }

  // =======================================================
  //  STREET SCENE (composite)
  // =======================================================
  function drawStreetScene(ctx, W, H){
    resetSeed(1337);
    const groundY = H * 0.82;
    const farY    = H * 0.68;

    const gg = ctx.createLinearGradient(0, farY - 20, 0, H);
    gg.addColorStop(0,    '#c8b478');
    gg.addColorStop(0.35, '#b89a58');
    gg.addColorStop(1,    '#a68848');
    ctx.fillStyle = gg;
    ctx.fillRect(0, farY - 20, W, H - farY + 20);

    ctx.strokeStyle = 'rgba(100, 130, 60, 0.4)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 240; i++){
      const gx = srnd(0, W), gy = srnd(farY, H);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 6);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx,     gy - 8);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 3, gy - 6);
      ctx.stroke();
    }

    const canalX = W * 0.31, canalW = W * 0.14;
    canal(ctx, W, H * 0.86, H * 0.12);
    archBridge(ctx, canalX + canalW / 2, H * 0.86, canalW * 0.95, 46);

    const farRowY = farY + 6;
    for (let x = 80; x < W - 80; x += 260){
      if (x > canalX - 160 && x < canalX + canalW + 60) continue;
      tangHouse(ctx, x, farRowY, 130, 62, 34, {
        wallColor: '#d8c8a0', pillarColor: '#8a3a30',
        roofColor: '#3a3328', door: false, windows: true
      });
    }

    pagoda(ctx, 420, groundY - 6, 70, 5, 34);

    tangHouse(ctx, 700, groundY, 200, 88, 46, {
      wallColor: '#ecd8a8', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    marketStall(ctx, 900, groundY, 140, 60);

    tangHouse(ctx, 1100, groundY, 220, 92, 48, {
      wallColor: '#e4cca0', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    marketStall(ctx, 1310, groundY, 130, 55);

    tangHouse(ctx, 1500, groundY, 180, 80, 42, {
      wallColor: '#d8c090', pillarColor: '#7a1c14',
      roofColor: '#2f2a25'
    });

    marketStall(ctx, 2400, groundY, 150, 62);
    tangHouse(ctx, 2650, groundY, 210, 92, 48, {
      wallColor: '#ecd8a8', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    marketStall(ctx, 2870, groundY, 130, 55);

    tangHouse(ctx, 3050, groundY, 190, 84, 44, {
      wallColor: '#e4cca0', pillarColor: '#7a1c14',
      roofColor: '#2f2a25'
    });

    tangHouse(ctx, 3400, groundY, 260, 110, 56, {
      wallColor: '#e8d4a4', pillarColor: '#8a1810',
      roofColor: '#2a2418', beamColor: '#5a3a1c'
    });
    pagoda(ctx, 3620, groundY - 4, 64, 4, 32);

    tangHouse(ctx, 4050, groundY, 200, 88, 46, {
      wallColor: '#e4cca0', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });

    const trees = [
      [130, 'willow'], [560, 'cherry'], [1000, 'pine'],
      [1400, 'cherry'], [1800, 'willow'], [2100, 'pine'],
      [2380, 'cherry'], [2600, 'willow'], [2950, 'cherry'],
      [3300, 'pine'],  [3520, 'willow'], [3850, 'cherry'],
      [4200, 'pine'],  [4500, 'willow'], [4800, 'cherry'],
      [5200, 'pine'],  [5600, 'willow'], [5800, 'cherry'],
    ];
    for (const [x, kind] of trees){
      if (x > canalX - 60 && x < canalX + canalW + 40) continue;
      const ty = groundY + 4;
      if (kind === 'willow')     willow(ctx, x, ty, 130, 44);
      else if (kind === 'pine')  pine(ctx, x, ty, 130);
      else                       cherryTree(ctx, x, ty, 110);
    }

    stoneLion(ctx, 3340, groundY);
    stoneLion(ctx, 3460, groundY);

    for (let x = 780; x < 4200; x += 380){
      if (x > canalX - 30 && x < canalX + canalW + 30) continue;
      lantern(ctx, x, groundY - 96);
    }

    for (const [x, color] of [
      [820, '#c84a3a'], [1250, '#3a78a8'],
      [2700, '#c88a3a'], [3120, '#3a78a8'],
      [4080, '#c84a3a']
    ]){
      banner(ctx, x, groundY - 150, 26, 78, color);
    }
  }

  // =======================================================
  //  W3DScene CLASS
  // =======================================================
  class W3DScene {
    constructor(opts){
      this.container = opts.container;
      this.canvas = null;
      this.ctx = null;

      this.worldWidth = 6000;
      this.viewW = 0;
      this.viewH = 0;

      this.camera = { x: 0, targetX: 0, autoSpeed: 22 };
      this.dragging = false;
      this.dragStartX = 0;
      this.dragStartCam = 0;
      this.userIdle = 0;
      this.autoPanEnabled = true;

      this.bgFar  = null;
      this.bgMain = null;

      this.characters = [];
      this.birds = [];
      this.clouds = [];
      this.time = 0;

      this.running = false;
      this.raf = null;
      this.lastTime = 0;

      // Battle simulation
      this.battleEnabled = true;
      this.projectiles = [];
      this.bursts = [];
      this.spellFeed = [];
      this.battleClock = 0;
      this.cameraMode = 'auto'; // auto | focus | orbit
      this.orbitAngle = 0;
      this.focusX = 0;

      this._onKeyDown = null;
    }

    /* ------------------------------------------------ */
    async init(){
      const c = document.createElement('canvas');
      c.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;user-select:none;touch-action:none';
      this.container.appendChild(c);
      this.canvas = c;
      this.ctx = c.getContext('2d', { alpha: false });

      this._resize();
      await this._prerender();
      this._bindControls();

      this._spawnBirds();
      this._spawnClouds();
    }

    _resize(){
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      this.canvas.width  = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width  = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.viewW = w;
      this.viewH = h;
    }

    async _prerender(){
      const W = this.worldWidth, H = this.viewH;

      this.bgFar = this._makeLayer(W, H, (ctx) => {
        resetSeed(111);
        drawSky(ctx, W, H);
        drawDistantMountains(ctx, W, H);
        drawClouds(ctx, W, H);
      });
      await this._yield();

      this.bgMain = this._makeLayer(W, H, (ctx) => {
        resetSeed(222);
        drawMidMountains(ctx, W, H);
        drawCityWall(ctx, W, H);
        drawStreetScene(ctx, W, H);
      });
      await this._yield();
    }

    _makeLayer(W, H, fn){
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      fn(ctx);
      return c;
    }

    _yield(){ return new Promise(r => setTimeout(r, 0)); }

    /* ------------------------------------------------ */
    _bindControls(){
      const el = this.canvas;

      const onDown = (e) => {
        this.dragging = true;
        this.dragStartX = e.clientX;
        this.dragStartCam = this.camera.targetX;
        el.style.cursor = 'grabbing';
        this.userIdle = 0;
        if (el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch(_){}
        }
      };
      const onMove = (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.dragStartX;
        this.camera.targetX = Math.max(0, Math.min(this.worldWidth - this.viewW, this.dragStartCam - dx));
        this.userIdle = 0;
      };
      const onUp = (e) => {
        this.dragging = false;
        el.style.cursor = 'grab';
        if (el.releasePointerCapture) {
          try { el.releasePointerCapture(e.pointerId); } catch(_){}
        }
      };
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);

      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY)) ? e.deltaX : e.deltaY;
        this.camera.targetX = Math.max(0, Math.min(this.worldWidth - this.viewW, this.camera.targetX + delta));
        this.userIdle = 0;
      }, { passive: false });

      this._onKeyDown = (e) => {
        if (!this.running) return;
        if (e.key === 'ArrowLeft')  { this.camera.targetX = Math.max(0, this.camera.targetX - 120); this.userIdle = 0; }
        if (e.key === 'ArrowRight') { this.camera.targetX = Math.min(this.worldWidth - this.viewW, this.camera.targetX + 120); this.userIdle = 0; }
      };
      window.addEventListener('keydown', this._onKeyDown);
    }

    /* ------------------------------------------------ */
    addCharacter(ch){
      const groundY = this.viewH * 0.92;
      ch.x = Math.random() * this.worldWidth;
      ch.groundY = groundY;
      ch.homeX = ch.x;
      ch.homeRange = 160;

      // FIX: bật combat + chia team xen kẽ để có đối thủ
      ch.combatEnabled = true;
      ch.team = this.characters.length % 2;

      this.characters.push(ch);
      this.characters.sort((a, b) => a.groundY - b.groundY);
    }

    _spawnBirds(){
      this.birds = [];
      for (let i = 0; i < 6; i++){
        this.birds.push({
          x: Math.random() * this.worldWidth,
          y: this.viewH * (0.08 + Math.random() * 0.22),
          speed: 30 + Math.random() * 40,
          phase: Math.random() * Math.PI * 2,
          wingPhase: Math.random() * Math.PI * 2
        });
      }
    }

    _spawnClouds(){
      this.clouds = [];
      for (let i = 0; i < 10; i++){
        this.clouds.push({
          x: Math.random() * this.worldWidth,
          y: this.viewH * (0.06 + Math.random() * 0.28),
          w: 70 + Math.random() * 160,
          h: 16 + Math.random() * 26,
          speed: 2 + Math.random() * 4
        });
      }
    }

    /* ------------------------------------------------ */
    start(){
      if (this.running) return;
      this.running = true;
      this.lastTime = performance.now();
      this._loop();
    }

    stop(){
      this.running = false;
      if (this.raf){ cancelAnimationFrame(this.raf); this.raf = null; }
    }

    _loop(){
      if (!this.running) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      this.time += dt;

      // FIX: chạy battle simulation TRƯỚC khi update nhân vật
      if (this.battleEnabled) this._updateBattle(dt);

      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.update) ch.update(dt, this.time);
        // Nhân vật combat đã tự clamp trong _updateCombatMotion, không wrap
        if (!ch.combatEnabled){
          if (ch.x < -80) ch.x = this.worldWidth + 80;
          if (ch.x > this.worldWidth + 80) ch.x = -80;
        }
      }

      for (const b of this.birds){
        b.x += b.speed * dt;
        if (b.x > this.worldWidth + 60) b.x = -60;
      }

      for (const c of this.clouds){
        c.x += c.speed * dt;
        if (c.x > this.worldWidth + c.w) c.x = -c.w;
      }

      if (!this.dragging){
        this.userIdle += dt;
        if (this.autoPanEnabled && this.userIdle > 3){
          this.camera.targetX += this.camera.autoSpeed * dt;
          if (this.camera.targetX > this.worldWidth - this.viewW){
            this.camera.targetX = this.worldWidth - this.viewW;
            this.camera.autoSpeed = -Math.abs(this.camera.autoSpeed);
          }
          if (this.camera.targetX < 0){
            this.camera.targetX = 0;
            this.camera.autoSpeed = Math.abs(this.camera.autoSpeed);
          }
        }
      }
      if (this.cameraMode === 'focus' && this.characters.length){
        const alive = this.characters.filter(c => c.hp > 0);
        const target = alive.length ? alive.reduce((a,b)=>a.x<b.x?a:b) : this.characters[0];
        this.camera.targetX = Math.max(0, Math.min(this.worldWidth-this.viewW, target.x-this.viewW*0.5));
      } else if (this.cameraMode === 'orbit'){
        this.orbitAngle += dt * 0.22;
        const center = this.worldWidth * 0.5 + Math.sin(this.orbitAngle) * this.worldWidth * 0.28;
        this.camera.targetX = Math.max(0, Math.min(this.worldWidth-this.viewW, center-this.viewW*0.5));
      }
      this.camera.x += (this.camera.targetX - this.camera.x) * Math.min(1, dt * 4);

      this._render();
      this.raf = requestAnimationFrame(() => this._loop());
    }


    _updateBattle(dt){
      this.battleClock += dt;
      const fighters = this.characters.filter(c => c.hp > 0);
      for (const ch of fighters){
        let target = null, best = Infinity;
        for (const other of fighters){
          if (other === ch || other.team === ch.team) continue;
          const d = Math.abs(other.x-ch.x);
          if (d < best){ best=d; target=other; }
        }
        ch.combatTarget = target;
        if (!target) continue;
        if (ch.attackCooldown <= 0 && best < 390){
          const spells = [
            {name:'THIÊN LÔI · CỬU TRỌNG', color:'#65dfff', damage:19, speed:520, kind:'bolt'},
            {name:'HỒNG LIÊN · PHẦN THIÊN', color:'#ff668c', damage:23, speed:390, kind:'orb'},
            {name:'HẮC NGUYỆT · PHÁ GIỚI', color:'#b58aff', damage:17, speed:610, kind:'blade'},
            {name:'LONG MẠCH · CHẤN ẤN', color:'#ffd36a', damage:27, speed:330, kind:'seal'}
          ];
          const spell = spells[Math.floor(Math.random()*spells.length)];
          ch.attackCooldown = 0.85 + Math.random()*1.15;
          ch.castPose = 1;
          ch.lastSpell = spell.name;
          this.projectiles.push({
            x:ch.x+ch.dir*24, y:ch.groundY-43*ch.height,
            vx:ch.dir*spell.speed, target, owner:ch,
            color:spell.color, damage:spell.damage, name:spell.name,
            kind:spell.kind, life:1.5, phase:Math.random()*6
          });
          this._announceSpell(ch, spell.name, spell.color);
        }
      }
      for (let i=this.projectiles.length-1;i>=0;i--){
        const p=this.projectiles[i];
        p.life-=dt; p.x+=p.vx*dt; p.phase+=dt*9;
        if (p.target && p.target.hp>0 && Math.abs(p.x-p.target.x)<22 && Math.abs(p.y-(p.target.groundY-40*p.target.height))<55){
          p.target.hp-=p.damage;
          this._makeBurst(p.target.x,p.target.groundY-38,p.color,1.25);
          if(p.target.hp<=0){
            p.target.hp=0;
            p.target.state='down';
            p.target.respawnTimer=2.0+Math.random()*1.5;
            this._announceSpell(p.owner, 'LINH HỒN TAN BIẾN', '#fff');
          }
          this.projectiles.splice(i,1);
        } else if(p.life<=0 || p.x<0 || p.x>this.worldWidth){
          this.projectiles.splice(i,1);
        }
      }
      for(const ch of this.characters){
        if(ch.hp<=0){
          ch.respawnTimer=(ch.respawnTimer||2)-dt;
          if(ch.respawnTimer<=0){
            ch.hp=ch.maxHp; ch.mana=100;
            ch.x=Math.max(80,Math.min(this.worldWidth-80,ch.x+(Math.random()-.5)*500));
            ch.respawnFlash=1.4; ch.attackCooldown=.5+Math.random();
            ch.state='idle';
            this._makeBurst(ch.x,ch.groundY-30,'#fff1a8',2);
            this._announceSpell(ch,'TÁI SINH · PHỤC NGUYÊN','#fff1a8');
          }
        }
      }
      for(let i=this.spellFeed.length-1;i>=0;i--){
        this.spellFeed[i].life-=dt;
        if(this.spellFeed[i].life<=0)this.spellFeed.splice(i,1);
      }
      for(let i=this.bursts.length-1;i>=0;i--){
        const b=this.bursts[i]; b.life-=dt;
        if(b.life<=0)this.bursts.splice(i,1);
      }
    }

    _announceSpell(ch,name,color){
      this.spellFeed.unshift({text:`${ch.displayName}: ${name}`,color,life:2.1});
      if(this.spellFeed.length>5)this.spellFeed.length=5;
    }

    _makeBurst(x,y,color,power){
      this.bursts.push({x,y,color,life:.72,power,phase:Math.random()*6});
    }

    setCameraMode(mode){
      if(!['auto','focus','orbit'].includes(mode)) return;
      this.cameraMode=mode;
      this.autoPanEnabled=mode==='auto';
      this.userIdle=99;
    }

    _drawMagic(ctx,camX){
      ctx.save();
      ctx.translate(-camX,0);
      for(const p of this.projectiles){
        ctx.save(); ctx.translate(p.x,p.y);
        ctx.globalCompositeOperation='lighter';
        ctx.shadowBlur=18; ctx.shadowColor=p.color;
        ctx.fillStyle=p.color;
        ctx.beginPath(); ctx.arc(0,0,p.kind==='seal'?11:7,0,Math.PI*2); ctx.fill();
        ctx.strokeStyle=p.color; ctx.lineWidth=2;
        for(let layer=0;layer<3;layer++){
          const r=13+layer*7;
          ctx.save(); ctx.rotate(p.phase*(layer%2?-.7:1));
          ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.stroke();
          ctx.beginPath();
          const sides=layer===1?8:6;
          for(let k=0;k<=sides;k++){
            const a=k*Math.PI*2/sides;
            const xx=Math.cos(a)*r, yy=Math.sin(a)*r;
            if(k===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);
          }
          ctx.stroke();
          for(let k=0;k<12;k++){
            const a=k*Math.PI/6;
            ctx.beginPath();ctx.moveTo(Math.cos(a)*(r-3),Math.sin(a)*(r-3));
            ctx.lineTo(Math.cos(a)*(r+4),Math.sin(a)*(r+4));ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      }
      for(const b of this.bursts){
        const t=1-b.life/.72, r=(18+t*75)*b.power;
        ctx.save();ctx.globalAlpha=Math.max(0,b.life/.72);ctx.globalCompositeOperation='lighter';
        ctx.strokeStyle=b.color;ctx.lineWidth=3;
        for(let k=0;k<3;k++){
          ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.phase+k*2.1+t*4);
          ctx.beginPath();ctx.arc(0,0,r*(.65+k*.18),0,Math.PI*2);ctx.stroke();
          ctx.beginPath();
          for(let j=0;j<6;j++){
            const a=j*Math.PI/3,rr=r*(.65+k*.18);
            if(!j)ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);else ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);
          }
          ctx.closePath();ctx.stroke();ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore();

      // Spell feed HUD
      for(let i=0;i<this.spellFeed.length;i++){
        const f=this.spellFeed[i];
        ctx.save();ctx.globalAlpha=Math.min(1,f.life/.35);
        ctx.font='bold 12px sans-serif';ctx.textAlign='center';
        ctx.shadowColor=f.color;ctx.shadowBlur=12;ctx.fillStyle=f.color;
        ctx.fillText(f.text,this.viewW*.5,this.viewH*.13+i*19);ctx.restore();
      }
    }

    /* ------------------------------------------------ */
    _render(){
      const ctx = this.ctx;
      const W = this.viewW, H = this.viewH;
      const camX = this.camera.x;

      ctx.fillStyle = '#f0e4c8';
      ctx.fillRect(0, 0, W, H);

      this._blitLayer(this.bgFar, camX * 0.3, ctx, W, H);
      this._drawDriftingClouds(ctx, camX, W, H);
      this._blitLayer(this.bgMain, camX, ctx, W, H);
      this._drawBirds(ctx, camX);

      ctx.save();
      ctx.translate(-camX, 0);
      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.draw) ch.draw(ctx);
      }
      ctx.restore();

      // FIX: vẽ projectile / burst / spell feed
      if (this.battleEnabled) this._drawMagic(ctx, camX);

      const vg = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.4, W/2, H/2, Math.max(W,H)*0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(30, 20, 10, 0.35)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    _blitLayer(layer, offsetX, ctx, W, H){
      if (!layer) return;
      const W_world = layer.width;
      const availW = Math.min(W, W_world - offsetX);
      if (availW <= 0) return;
      ctx.drawImage(layer, offsetX, 0, availW, layer.height, 0, 0, availW, H);
      if (availW < W){
        ctx.fillStyle = '#f0e4c8';
        ctx.fillRect(availW, 0, W - availW, H);
      }
    }

    _drawDriftingClouds(ctx, camX, W, H){
      for (const c of this.clouds){
        const sx = c.x - camX * 0.4;
        if (sx + c.w < -20 || sx - c.w > W + 20) continue;
        ctx.fillStyle = 'rgba(210, 200, 185, 0.35)';
        ctx.beginPath();
        ctx.ellipse(sx, c.y, c.w, c.h, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(180, 170, 160, 0.22)';
        ctx.beginPath();
        ctx.ellipse(sx - c.w * 0.3, c.y - c.h * 0.3, c.w * 0.55, c.h * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawBirds(ctx, camX){
      for (const b of this.birds){
        const sx = b.x - camX;
        if (sx < -30 || sx > this.viewW + 30) continue;
        const flap = Math.sin(this.time * 8 + b.wingPhase) * 4;
        ctx.strokeStyle = 'rgba(30, 20, 15, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx - 8, b.y - flap);
        ctx.quadraticCurveTo(sx - 3, b.y - 2, sx, b.y);
        ctx.quadraticCurveTo(sx + 3, b.y - 2, sx + 8, b.y - flap);
        ctx.stroke();
      }
    }

    /* ------------------------------------------------ */
    resize(){
      if (!this.canvas || !this.ctx) return;
      this._resize();
      this._prerender().then(() => {
        const groundY = this.viewH * 0.92;
        for (const ch of this.characters) ch.groundY = groundY;
      });
    }

    dispose(){
      this.stop();
      if (this._onKeyDown){
        window.removeEventListener('keydown', this._onKeyDown);
        this._onKeyDown = null;
      }
      this.characters = [];
      this.birds = [];
      this.clouds = [];
      this.projectiles = [];
      this.bursts = [];
      this.spellFeed = [];
      this.bgFar = null;
      this.bgMain = null;
      if (this.canvas && this.canvas.parentNode){
        this.canvas.parentNode.removeChild(this.canvas);
      }
      this.canvas = null;
      this.ctx = null;
    }
  }

  window.W3DScene = W3DScene;
})();
