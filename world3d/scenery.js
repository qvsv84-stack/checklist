/* Scenery — Tang dynasty Chinese painting drawing helpers (Canvas 2D) */
(function(){
  "use strict";
  if (window.W3DScenery) return;

  const S = {};

  // ---- Seeded random (scenery reproducible) ----
  let _seed = 8821;
  function sr(){
    _seed = (_seed * 9301 + 49297) % 233280;
    return _seed / 233280;
  }
  function srnd(a, b){ return a + sr() * (b - a); }
  function spick(arr){ return arr[Math.floor(sr() * arr.length)]; }
  S.resetSeed = function(s){ _seed = s || 8821; };

  // ---- Ground line helper: buildings sit on Y = groundY ----
  // =======================================================
  //  SKY
  // =======================================================
  S.drawSky = function(ctx, W, H){
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.75);
    g.addColorStop(0,    '#d8c8a0');
    g.addColorStop(0.35, '#eee0c0');
    g.addColorStop(0.75, '#f0e4c8');
    g.addColorStop(1,    '#e6d4b0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H * 0.75);

    // Sun / mist disc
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
  };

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
  S.drawClouds = function(ctx, W, H){
    for (let i = 0; i < 18; i++){
      inkCloud(ctx, srnd(0, W), srnd(H * 0.08, H * 0.36), srnd(70, 190), srnd(16, 38));
    }
  };

  // =======================================================
  //  DISTANT INK MOUNTAINS (blue-gray wash, 3 ranges)
  // =======================================================
  S.drawDistantMountains = function(ctx, W, H){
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
  };

  // =======================================================
  //  MID MOUNTAINS (blue-green)
  // =======================================================
  S.drawMidMountains = function(ctx, W, H){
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
  };

  // =======================================================
  //  TANG CURVED ROOF (flying eaves)
  // =======================================================
  function tangRoof(ctx, cx, topY, w, h, color, ridgeColor){
    color = color || '#3f3a35';
    ridgeColor = ridgeColor || '#2a2620';
    const hw = w / 2;
    const eaveExt = w * 0.10;

    // Roof body (curved sides flare outward)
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

    // Roof tile lines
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

    // Ridge
    ctx.fillStyle = ridgeColor;
    ctx.fillRect(cx - hw - 3, topY - 6, w + 6, 8);

    // Ridge end ornaments (song-tai: 2 small vertical bits)
    ctx.fillRect(cx - hw - 8, topY - 14, 8, 16);
    ctx.fillRect(cx + hw,     topY - 14, 8, 16);
  }

  // =======================================================
  //  TANG HOUSE (single story, 1 or 2 bays)
  // =======================================================
  S.tangHouse = function(ctx, cx, baseY, w, wallH, roofH, opts){
    opts = opts || {};
    const wallColor   = opts.wallColor   || '#e6d8b8';
    const pillarColor = opts.pillarColor || '#8a2420';
    const roofColor   = opts.roofColor   || '#3f3a35';
    const doorColor   = opts.doorColor   || '#4a3828';
    const beamColor   = opts.beamColor   || '#6a4a2a';

    // Wall
    ctx.fillStyle = wallColor;
    ctx.fillRect(cx - w / 2, baseY - wallH, w, wallH);

    // Wall stain/tile lines
    ctx.strokeStyle = 'rgba(90, 70, 50, 0.12)';
    ctx.lineWidth = 1;
    for (let y = baseY - wallH + 12; y < baseY; y += 12){
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, y);
      ctx.lineTo(cx + w / 2, y);
      ctx.stroke();
    }

    // Top beam
    ctx.fillStyle = beamColor;
    ctx.fillRect(cx - w / 2 - 4, baseY - wallH - 4, w + 8, 6);

    // Vertical pillars
    const nPil = Math.max(2, Math.floor(w / 55));
    ctx.fillStyle = pillarColor;
    for (let i = 0; i < nPil; i++){
      const px = cx - w / 2 + i * (w / (nPil - 1));
      ctx.fillRect(px - 3, baseY - wallH, 6, wallH);
    }

    // Door + windows
    if (opts.door !== false){
      ctx.fillStyle = doorColor;
      const doorW = Math.min(42, w * 0.3);
      ctx.fillRect(cx - doorW / 2, baseY - wallH * 0.68, doorW, wallH * 0.68);
      // Lattice (panels)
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
      // 2 windows flanking the door
      ctx.fillRect(cx - w * 0.36, winY, winW, winH);
      ctx.fillRect(cx + w * 0.36 - winW, winY, winW, winH);
      // lattice lines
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

    // Roof
    tangRoof(ctx, cx, baseY - wallH - roofH, w * 1.22, roofH, roofColor);
  };

  // =======================================================
  //  PAGODA (multi-tier)
  // =======================================================
  S.pagoda = function(ctx, cx, baseY, w, tiers, tierH){
    tierH = tierH || 34;
    let curY = baseY;
    for (let i = 0; i < tiers; i++){
      const shrink = 1 - i * 0.11;
      const tw = w * shrink;
      S.tangHouse(ctx, cx, curY, tw, tierH * 0.72, tierH * 0.5, {
        wallColor: '#e0d0b0',
        pillarColor: '#7a1c14',
        roofColor: '#2f2a25',
        beamColor: '#5a3a1c',
        door: false, windows: true
      });
      curY -= tierH;
    }
    // Spire (stupa finial)
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.moveTo(cx, curY - 22);
    ctx.lineTo(cx - 6, curY);
    ctx.lineTo(cx + 6, curY);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 1, curY - 34, 2, 14);
    // 3 small rings
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 3; r++){
      ctx.beginPath();
      ctx.ellipse(cx, curY - 16 - r * 5, 5 - r, 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  // =======================================================
  //  WILLOW TREE (drooping branches)
  // =======================================================
  S.willow = function(ctx, cx, baseY, h, spread){
    h = h || 110; spread = spread || 40;
    // Trunk
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx - 4, baseY - h * 0.5, cx, baseY - h);
    ctx.stroke();

    // Branch cloud
    ctx.fillStyle = 'rgba(90, 130, 60, 0.75)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h, spread, spread * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 160, 80, 0.6)';
    ctx.beginPath();
    ctx.ellipse(cx - spread * 0.35, baseY - h - 8, spread * 0.55, spread * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + spread * 0.3,  baseY - h - 10, spread * 0.5,  spread * 0.5,  0, 0, Math.PI * 2);
    ctx.fill();

    // Drooping strands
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
  };

  // =======================================================
  //  PINE TREE
  // =======================================================
  S.pine = function(ctx, cx, baseY, h){
    h = h || 120;
    ctx.strokeStyle = '#3f2f1a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + 6, baseY - h * 0.6, cx - 4, baseY - h);
    ctx.stroke();

    // Pine foliage — stacked triangles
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
  };

  // =======================================================
  //  CHERRY / PEACH BLOOM
  // =======================================================
  S.cherryTree = function(ctx, cx, baseY, h){
    h = h || 100;
    ctx.strokeStyle = '#5a3a20';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx + 2, baseY - h * 0.5);
    ctx.lineTo(cx - 4, baseY - h);
    ctx.stroke();

    // Blossom puffs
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
  };

  // =======================================================
  //  ARCHED WOODEN BRIDGE
  // =======================================================
  S.archBridge = function(ctx, cx, baseY, w, h){
    w = w || 260; h = h || 60;
    // Deck (arched)
    ctx.fillStyle = '#6a4a2a';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6, cx + w / 2, baseY);
    ctx.lineTo(cx + w / 2, baseY - 10);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 10, cx - w / 2, baseY - 10);
    ctx.closePath();
    ctx.fill();

    // Railings (posts + top rail)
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
    // Top rail
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY - 32);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 32, cx + w / 2, baseY - 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY - 14);
    ctx.quadraticCurveTo(cx, baseY - h * 1.6 - 14, cx + w / 2, baseY - 14);
    ctx.stroke();

    // Stone abutments
    ctx.fillStyle = '#8a8070';
    ctx.fillRect(cx - w / 2 - 24, baseY, 28, 22);
    ctx.fillRect(cx + w / 2 - 4,  baseY, 28, 22);
  };

  // =======================================================
  //  MARKET STALL (with awning)
  // =======================================================
  S.marketStall = function(ctx, cx, baseY, w, h){
    w = w || 130; h = h || 55;
    // Table
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(cx - w / 2, baseY - h * 0.45, w, 6);
    ctx.fillRect(cx - w / 2, baseY - h * 0.45, 6, h * 0.45);
    ctx.fillRect(cx + w / 2 - 6, baseY - h * 0.45, 6, h * 0.45);

    // Goods on table (colourful dots)
    const goods = ['#c04030','#e0a040','#50a050','#a060a0','#e0c060'];
    for (let i = 0; i < 6; i++){
      ctx.fillStyle = goods[i % goods.length];
      ctx.beginPath();
      ctx.arc(cx - w / 2 + 18 + i * 18, baseY - h * 0.45 - 6, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Awning (striped fabric)
    const awnY = baseY - h - 14;
    ctx.fillStyle = '#c84a3a';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2 - 8, awnY);
    ctx.lineTo(cx + w / 2 + 8, awnY);
    ctx.lineTo(cx + w / 2 + 4, awnY + 18);
    ctx.lineTo(cx - w / 2 - 4, awnY + 18);
    ctx.closePath();
    ctx.fill();
    // stripes
    ctx.strokeStyle = '#f2d08a';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 6; i++){
      const px = cx - w / 2 - 6 + i * ((w + 12) / 6);
      ctx.beginPath();
      ctx.moveTo(px, awnY);
      ctx.lineTo(px, awnY + 18);
      ctx.stroke();
    }
    // support posts
    ctx.fillStyle = '#6a4a2a';
    ctx.fillRect(cx - w / 2 - 2, awnY + 18, 4, h * 0.37);
    ctx.fillRect(cx + w / 2 - 2, awnY + 18, 4, h * 0.37);
  };

  // =======================================================
  //  HANGING LANTERN
  // =======================================================
  S.lantern = function(ctx, cx, cy){
    // String
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26);
    ctx.lineTo(cx, cy - 14);
    ctx.stroke();
    // Body (oval)
    ctx.fillStyle = '#c83a28';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Inner glow
    ctx.fillStyle = 'rgba(255, 180, 80, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cap + tassel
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
  };

  // =======================================================
  //  SIGNBOARD (vertical banner / flag)
  // =======================================================
  S.banner = function(ctx, cx, cy, w, h, color){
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
    // Vertical character stripe (decor)
    ctx.fillStyle = 'rgba(255, 240, 200, 0.7)';
    ctx.fillRect(cx - 1, cy + 10, 2, h - 30);
    // Pole
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(cx - 1.5, cy - 20, 3, 26);
  };

  // =======================================================
  //  STONE LION
  // =======================================================
  S.stoneLion = function(ctx, cx, baseY){
    ctx.fillStyle = '#8a8070';
    // Base
    ctx.fillRect(cx - 18, baseY - 8, 36, 8);
    // Body
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 26, 14, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(cx, baseY - 48, 13, 0, Math.PI * 2);
    ctx.fill();
    // Mane dots
    ctx.fillStyle = '#6a6050';
    for (let i = 0; i < 8; i++){
      const a = i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 12, baseY - 48 + Math.sin(a) * 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Eyes
    ctx.fillStyle = '#2a2010';
    ctx.beginPath(); ctx.arc(cx - 5, baseY - 50, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 5, baseY - 50, 1.6, 0, Math.PI * 2); ctx.fill();
  };

  // =======================================================
  //  WATER CANAL
  // =======================================================
  S.canal = function(ctx, W, y, h){
    // Reflective water surface
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#a8c0d0');
    g.addColorStop(0.5, '#7a9cb8');
    g.addColorStop(1, '#5a7c98');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, h);
    // Ripple highlights
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 40; i++){
      const rx = srnd(0, W), ry = y + srnd(4, h - 8);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 20, ry - 2, rx + 40, ry);
      ctx.stroke();
    }
    // Bank stones
    ctx.fillStyle = '#8a7a60';
    ctx.fillRect(0, y - 4, W, 6);
  };

  // =======================================================
  //  COMPOSITE STREET SCENE (main layer)
  // =======================================================
  S.drawStreetScene = function(ctx, W, H){
    S.resetSeed(1337);
    const groundY = H * 0.82;
    const farY    = H * 0.68;

    // ---- Earth / grass strip ----
    const gg = ctx.createLinearGradient(0, farY - 20, 0, H);
    gg.addColorStop(0,    '#c8b478');
    gg.addColorStop(0.35, '#b89a58');
    gg.addColorStop(1,    '#a68848');
    ctx.fillStyle = gg;
    ctx.fillRect(0, farY - 20, W, H - farY + 20);

    // Subtle grass tufts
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

    // ---- Canal in the middle of the world ----
    const canalX = W * 0.31, canalW = W * 0.14;
    S.canal(ctx, W, H * 0.86, H * 0.12);

    // ---- Bridge over the canal ----
    S.archBridge(ctx, canalX + canalW / 2, H * 0.86, canalW * 0.95, 46);

    // ---- FAR ROW: small houses & pagoda tops ----
    // (silhouette row, placed just above the main row)
    const farRowY = farY + 6;
    for (let x = 80; x < W - 80; x += 260){
      const skip = (x > canalX - 160 && x < canalX + canalW + 60);
      if (skip) continue;
      S.tangHouse(ctx, x, farRowY, 130, 62, 34, {
        wallColor: '#d8c8a0', pillarColor: '#8a3a30',
        roofColor: '#3a3328', door: false, windows: true
      });
    }

    // ---- MAIN ROW: bigger, more detailed ----
    // Row A — left of canal (market & houses)
    S.pagoda(ctx, 420, groundY - 6, 70, 5, 34);

    S.tangHouse(ctx, 700, groundY, 200, 88, 46, {
      wallColor: '#ecd8a8', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    S.marketStall(ctx, 900, groundY, 140, 60);

    S.tangHouse(ctx, 1100, groundY, 220, 92, 48, {
      wallColor: '#e4cca0', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    S.marketStall(ctx, 1310, groundY, 130, 55);

    S.tangHouse(ctx, 1500, groundY, 180, 80, 42, {
      wallColor: '#d8c090', pillarColor: '#7a1c14',
      roofColor: '#2f2a25'
    });

    // Row B — right of canal (market, temple)
    S.marketStall(ctx, 2400, groundY, 150, 62);
    S.tangHouse(ctx, 2650, groundY, 210, 92, 48, {
      wallColor: '#ecd8a8', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });
    S.marketStall(ctx, 2870, groundY, 130, 55);

    S.tangHouse(ctx, 3050, groundY, 190, 84, 44, {
      wallColor: '#e4cca0', pillarColor: '#7a1c14',
      roofColor: '#2f2a25'
    });

    // Temple area
    S.tangHouse(ctx, 3400, groundY, 260, 110, 56, {
      wallColor: '#e8d4a4', pillarColor: '#8a1810',
      roofColor: '#2a2418', beamColor: '#5a3a1c'
    });
    S.pagoda(ctx, 3620, groundY - 4, 64, 4, 32);

    // Far right — pavilion & trees
    S.tangHouse(ctx, 4050, groundY, 200, 88, 46, {
      wallColor: '#e4cca0', pillarColor: '#8a2420',
      roofColor: '#3f3a35'
    });

    // ---- Trees scattered ----
    for (const [x, kind] of [
      [130, 'willow'], [560, 'cherry'], [1000, 'pine'],
      [1400, 'cherry'], [1800, 'willow'], [2100, 'pine'],
      [2380, 'cherry'], [2600, 'willow'], [2950, 'cherry'],
      [3300, 'pine'],  [3520, 'willow'], [3850, 'cherry'],
      [4200, 'pine'],  [4500, 'willow'], [4800, 'cherry'],
      [5200, 'pine'],  [5600, 'willow'], [5800, 'cherry'],
    ]){
      if (x > canalX - 60 && x < canalX + canalW + 40) continue;
      const ty = groundY + 4;
      if (kind === 'willow') S.willow(ctx, x, ty, 130, 44);
      else if (kind === 'pine') S.pine(ctx, x, ty, 130);
      else S.cherryTree(ctx, x, ty, 110);
    }

    // ---- Stone lions flanking gate (near the palace area) ----
    S.stoneLion(ctx, 3340, groundY);
    S.stoneLion(ctx, 3460, groundY);

    // ---- Lanterns hanging from eaves (main row) ----
    for (let x = 780; x < 4200; x += 380){
      if (x > canalX - 30 && x < canalX + canalW + 30) continue;
      S.lantern(ctx, x, groundY - 96);
    }

    // ---- Banners hanging ----
    for (const [x, color] of [
      [820, '#c84a3a'], [1250, '#3a78a8'],
      [2700, '#c88a3a'], [3120, '#3a78a8'],
      [4080, '#c84a3a']
    ]){
      S.banner(ctx, x, groundY - 150, 26, 78, color);
    }
  };

  // =======================================================
  //  FOREGROUND (fastest parallax — draws nearer to camera)
  //  (not currently used but kept for future)
  // =======================================================
  S.drawForeground = function(ctx, W, H){
    // nothing for now — foreground is done live each frame
  };

  window.W3DScenery = S;
})();