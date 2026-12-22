/* Character — anime chibi: big sparkling eyes, spiky hair, dark outlines */
(function(){
  "use strict";
  if (window.W3DCharacter) return;

  const SHIRTS = [0xe94f4f,0x3f8cff,0xf2b632,0x9b59e8,0x22b58a,0xff7ab0,0xff8a3d,0x2bc4d8];
  const PANTS  = [0x2d3a5c,0x3b3b45,0x5a4030,0x1f4d4a];
  const HAIR   = [0x2b1d16,0x151515,0x6b3f22,0x8a5a2b,0xff4a8a,0x4a90e2,0x9b59e8,0xffb030];
  const EYES   = ['#4a90e2','#e94f4f','#22b58a','#9b59e8','#f2b632','#2bc4d8','#ff6b9d'];
  const SKINS  = ['#ffe0c8','#ffd8ba','#ffcfab'];
  const GROUND = 2, WALK_R = 11;

  function canvasTex(w, h, draw){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    return new window.THREE.CanvasTexture(c);
  }

  function drawAnimeFace(ctx, opts){
    opts = opts || {};
    const eyeColor   = opts.eyeColor   || '#4a90e2';
    const hairColor  = opts.hairColor  || '#3a2a1a';
    const skinColor  = opts.skinColor  || '#ffe0c8';

    // Nền da
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 256, 256);

    // Má hồng
    ctx.fillStyle = 'rgba(255, 140, 170, 0.45)';
    ctx.beginPath(); ctx.ellipse(44, 188, 28, 14, 0, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(212, 188, 28, 14, 0, 0, Math.PI*2); ctx.fill();

    // Hai mắt to kiểu anime
    const eyeY = 128;
    const eyes = [78, 178];
    for (const ex of eyes){
      // Tròng trắng
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 33, 44, 0, 0, Math.PI*2); ctx.fill();
      // Viền mắt
      ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 33, 44, 0, 0, Math.PI*2); ctx.stroke();
      // Lòng đen (iris)
      ctx.fillStyle = eyeColor;
      ctx.beginPath(); ctx.ellipse(ex, eyeY + 5, 23, 33, 0, 0, Math.PI*2); ctx.fill();
      // Gradient trong mắt
      const g = ctx.createRadialGradient(ex, eyeY - 5, 5, ex, eyeY + 5, 33);
      g.addColorStop(0,   'rgba(255,255,255,0.35)');
      g.addColorStop(0.7, 'rgba(0,0,0,0)');
      g.addColorStop(1,   'rgba(0,0,0,0.4)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(ex, eyeY + 5, 23, 33, 0, 0, Math.PI*2); ctx.fill();
      // Con ngươi
      ctx.fillStyle = '#1a1020';
      ctx.beginPath(); ctx.ellipse(ex, eyeY + 5, 10, 17, 0, 0, Math.PI*2); ctx.fill();
      // Điểm sáng lớn + nhỏ (long lanh)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex - 10, eyeY - 12, 10, 13, 0, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex + 10, eyeY + 16, 5, 6,   0, 0, Math.PI*2); ctx.fill();
      // Mí trên dày
      ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 36, eyeY - 40);
      ctx.quadraticCurveTo(ex, eyeY - 55, ex + 36, eyeY - 40);
      ctx.stroke();
      // Mí dưới mỏng
      ctx.strokeStyle = 'rgba(26, 16, 32, 0.4)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 30, eyeY + 44);
      ctx.quadraticCurveTo(ex, eyeY + 50, ex + 30, eyeY + 44);
      ctx.stroke();
    }

    // Lông mày (cùng màu tóc)
    ctx.strokeStyle = hairColor; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(52, 68);  ctx.quadraticCurveTo(78, 60, 104, 68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(152, 68); ctx.quadraticCurveTo(178, 60, 204, 68); ctx.stroke();

    // Mũi nhỏ
    ctx.fillStyle = 'rgba(160, 90, 70, 0.6)';
    ctx.beginPath(); ctx.ellipse(128, 178, 4, 3, 0, 0, Math.PI*2); ctx.fill();

    // Miệng mèo :3
    ctx.strokeStyle = '#a0432f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(108, 200);
    ctx.quadraticCurveTo(118, 216, 128, 206);
    ctx.quadraticCurveTo(138, 216, 148, 200);
    ctx.stroke();
  }

  function nameTag(name, time){
    const THREE = window.THREE;
    const tex = canvasTex(384, 96, x => {
      x.fillStyle = 'rgba(10,20,40,.78)'; x.fillRect(0, 0, 384, 96);
      x.textAlign = 'center'; x.fillStyle = '#fff';
      x.font = 'bold 40px sans-serif'; x.fillText(name, 192, 45, 360);
      x.fillStyle = '#ffe27a'; x.font = 'bold 28px sans-serif'; x.fillText(time, 192, 82, 360);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set(3.8, .95, 1); s.renderOrder = 10;
    return s;
  }
  const rand = a => a[Math.floor(Math.random() * a.length)];

  window.W3DCharacter = function(opts){
    const THREE = window.THREE;
    let root, body, head, t0 = Math.random() * 10;
    const arms = [], legs = [];
    let mode = 'idle', left = Math.random() * 2, tx = 0, tz = 0, phase = 0;

    const toon = c => new THREE.MeshToonMaterial({ color: c });
    function mesh(geo, mat, parent, x, y, z){
      const m = new THREE.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); parent.add(m); return m;
    }
    function joint(parent, x, y){
      const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g;
    }
    const tube = (r1, r2, len) => new THREE.CylinderGeometry(r1, r2, len, 10);
    const ball = r => new THREE.SphereGeometry(r, 12, 10);
    const box  = (a, b, c) => new THREE.BoxGeometry(a, b, c);

    return {
      name: opts.name,

      async init(){
        const eyeColor     = rand(EYES);
        const hairHex      = rand(HAIR);
        const hairColorStr = '#' + hairHex.toString(16).padStart(6, '0');
        const skinColorStr = rand(SKINS);

        const face = canvasTex(256, 256, ctx => drawAnimeFace(ctx, {
          eyeColor, hairColor: hairColorStr, skinColor: skinColorStr
        }));

        const shirt   = toon(rand(SHIRTS));
        const pants   = toon(rand(PANTS));
        const hairMat = toon(hairHex);
        const skin    = toon(parseInt(skinColorStr.slice(1), 16));
        const shoe    = toon(0xf4f4f4);
        const faceMat = new THREE.MeshBasicMaterial({ map: face });

        // Vật liệu viền đen (outline) dùng chung cho nhân vật này
        const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1020, side: THREE.BackSide });
        const addOutline = (m, scale) => {
          if (!m) return;
          const o = new THREE.Mesh(m.geometry, outlineMat);
          o.scale.setScalar(scale || 1.08);
          m.add(o);
          return o;
        };

        root = new THREE.Group();
        body = joint(root, 0, 0);

        // Thân mảnh (anime)
        const torso = mesh(tube(.42, .32, 1), shirt, body, 0, 1.8);
        addOutline(torso, 1.09);

        // Hông
        mesh(box(.7, .25, .45), pants, body, 0, 1.3);

        // Đầu to (chibi)
        head = joint(body, 0, 2.8);
        const headBox = mesh(
          box(1.25, 1.15, 1.1),
          [skin, skin, hairMat, skin, faceMat, hairMat],
          head
        );
        addOutline(headBox, 1.07);

        // Mũ tóc
        const cap = mesh(box(1.35, .3, 1.2), hairMat, head, 0, .67);
        addOutline(cap, 1.07);

        // Tóc spike (anime)
        const spikeGeo = new THREE.ConeGeometry(0.22, 0.6, 5);
        const spikes = [
          [-0.4, 1.05, 0.15, -0.3],
          [-0.2, 1.12, 0.0,  -0.15],
          [ 0.0, 1.15, -0.05, 0.0],
          [ 0.2, 1.12, 0.0,   0.15],
          [ 0.4, 1.05, 0.15,  0.3],
        ];
        for (const [x, y, z, rotZ] of spikes){
          const s = new THREE.Mesh(spikeGeo, hairMat);
          s.position.set(x, y, z);
          s.rotation.z = rotZ;
          head.add(s);
        }

        // Tóc mai hai bên
        const bangGeo = new THREE.BoxGeometry(0.18, 0.55, 0.18);
        for (const side of [-1, 1]){
          const b = new THREE.Mesh(bangGeo, hairMat);
          b.position.set(side * 0.58, 0.32, 0.55);
          b.rotation.z = side * 0.2;
          head.add(b);
          addOutline(b, 1.1);
        }

        // Tay chân
        for (const s of [-1, 1]){
          const sh = joint(body, s * .55, 2.15);
          mesh(ball(.18), shirt, sh);
          mesh(tube(.15, .13, .55), shirt, sh, 0, -.28);
          const el = joint(sh, 0, -.55);
          mesh(tube(.12, .10, .55), skin, el, 0, -.27);
          mesh(ball(.16), skin, el, 0, -.62);
          arms.push({ sh, el, s });

          const hip = joint(body, s * .22, 1.3);
          mesh(tube(.19, .16, .62), pants, hip, 0, -.31);
          const knee = joint(hip, 0, -.62);
          mesh(tube(.15, .12, .55), pants, knee, 0, -.28);
          mesh(box(.32, .22, .55), shoe, knee, 0, -.57, .1);
          legs.push({ hip, knee, s });
        }

        // Bóng đổ
        const shadow = mesh(
          new THREE.CircleGeometry(.75, 20),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .25, depthWrite: false }),
          root, 0, .03
        );
        shadow.rotation.x = -Math.PI / 2;

        // Bảng tên nâng lên trên mái tóc
        const tag = nameTag(opts.displayName || opts.name, opts.time || '');
        tag.position.y = 4.75;
        root.add(tag);

        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * WALK_R;
        root.position.set(Math.cos(a) * r, GROUND, Math.sin(a) * r);
        root.rotation.y = Math.random() * Math.PI * 2;
        return root;
      },

      update(dt, t){
        if (!root) return;
        left -= dt;
        if (left <= 0){
          const k = Math.random();
          if (mode !== 'idle' || k < .1){ mode = 'idle'; left = 1 + Math.random() * 2; }
          else if (k < .7){
            const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * WALK_R;
            tx = Math.cos(a) * r; tz = Math.sin(a) * r; mode = 'walk'; left = 6;
          }
          else { mode = k < .85 ? 'wave' : 'jump'; left = 2; }
        }
        let swing = 0, lift = 0;
        if (mode === 'walk'){
          const dx = tx - root.position.x, dz = tz - root.position.z, d = Math.hypot(dx, dz);
          if (d < .2) left = 0;
          else {
            const step = Math.min(d, 2.2 * dt);
            root.position.x += dx / d * step; root.position.z += dz / d * step;
            const diff = Math.atan2(dx, dz) - root.rotation.y;
            root.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 8);
            phase += dt * 7; swing = Math.sin(phase) * .7; lift = Math.abs(Math.cos(phase)) * .1;
          }
        }
        const hop = mode === 'jump' ? Math.abs(Math.sin(left * Math.PI * 1.5)) : 0;
        body.position.y = lift + hop + Math.sin((t + t0) * 2) * .025;
        head.rotation.y = mode === 'idle' ? Math.sin((t + t0) * .8) * .4 : 0;
        for (const l of legs){
          l.hip.rotation.x  = swing * l.s - hop * .4;
          l.knee.rotation.x = Math.max(0, -swing * l.s) * 1.1 + hop * .9;
        }
        for (const a of arms){
          a.sh.rotation.x = -swing * a.s * .9;
          a.sh.rotation.z = a.s * (.14 + hop * 2.2);
          a.el.rotation.x = -.25;
          a.el.rotation.z = 0;
          if (mode === 'wave' && a.s === 1){
            a.sh.rotation.z = 2.3;
            a.el.rotation.z = .5 + Math.sin(t * 10) * .5;
          }
        }
      },

      dispose(){ root = null; }
    };
  };
})();