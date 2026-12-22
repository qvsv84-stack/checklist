/* Character — nhân vật 3D có đầu, thân, tay, chân; đi dạo, vẫy, nhảy trên đảo */
(function(){
  "use strict";
  if (window.W3DCharacter) return;

  const SHIRTS = [0xe94f4f,0x3f8cff,0xf2b632,0x9b59e8,0x22b58a,0xff7ab0,0xff8a3d,0x2bc4d8];
  const PANTS  = [0x2d3a5c,0x3b3b45,0x5a4030,0x1f4d4a];
  const HAIR   = [0x2b1d16,0x151515,0x6b3f22,0x8a5a2b];
  const SKIN = 0xffd2ad, GROUND = 2, WALK_R = 11;

  function canvasTex(w, h, draw){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    return new window.THREE.CanvasTexture(c);
  }
  function drawFace(x){
    x.fillStyle = '#ffd2ad'; x.fillRect(0,0,128,128);
    x.fillStyle = '#222';
    x.beginPath(); x.arc(42,60,9,0,7); x.arc(86,60,9,0,7); x.fill();
    x.strokeStyle = '#a0432f'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.arc(64,76,22,.4,2.74); x.stroke();
  }
  // Avatar cắt vuông giữa; lỗi/CORS/quá 5s thì dùng mặt vẽ
  function faceTexture(url){
    return new Promise((resolve) => {
      const fallback = () => resolve(canvasTex(128,128,drawFace));
      if (!url) return fallback();
      const img = new Image(); img.crossOrigin = 'anonymous';
      const timer = setTimeout(fallback, 5000);
      img.onerror = () => { clearTimeout(timer); fallback(); };
      img.onload = () => {
        clearTimeout(timer);
        const s = Math.min(img.width, img.height) || 128;
        resolve(canvasTex(256,256, x => x.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,256,256)));
      };
      img.src = url;
    });
  }
  function nameTag(name, time){
    const THREE = window.THREE;
    const tex = canvasTex(384,96, x => {
      x.fillStyle = 'rgba(10,20,40,.78)'; x.fillRect(0,0,384,96);
      x.textAlign = 'center'; x.fillStyle = '#fff';
      x.font = 'bold 40px sans-serif'; x.fillText(name, 192, 45, 360);
      x.fillStyle = '#ffe27a'; x.font = 'bold 28px sans-serif'; x.fillText(time, 192, 82, 360);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set(3.8, .95, 1); s.renderOrder = 10;
    return s;
  }
  const rand = a => a[Math.floor(Math.random()*a.length)];

  window.W3DCharacter = function(opts){
    const THREE = window.THREE;
    let root, body, head, t0 = Math.random()*10;
    const arms = [], legs = [];
    let mode = 'idle', left = Math.random()*2, tx = 0, tz = 0, phase = 0;

    const toon = c => new THREE.MeshToonMaterial({ color: c });
    function mesh(geo, mat, parent, x, y, z){
      const m = new THREE.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); parent.add(m); return m;
    }
    function joint(parent, x, y){
      const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g;
    }
    const tube = (r1, r2, len) => new THREE.CylinderGeometry(r1, r2, len, 10);
    const ball = r => new THREE.SphereGeometry(r, 12, 10);
    const box = (a,b,c) => new THREE.BoxGeometry(a,b,c);

    return {
      name: opts.name,

      async init(){
        const face = await faceTexture(opts.avatarUrl);
        const shirt = toon(rand(SHIRTS)), pants = toon(rand(PANTS)), hair = toon(rand(HAIR));
        const skin = toon(SKIN), shoe = toon(0xf4f4f4);
        root = new THREE.Group(); body = joint(root, 0, 0);

        mesh(tube(.46,.36,1), shirt, body, 0, 1.8);
        mesh(box(.74,.25,.48), pants, body, 0, 1.3);

        head = joint(body, 0, 2.85);
        // mặt trước hộp đầu = avatar
        mesh(box(1.1,1.05,1), [skin,skin,hair,skin,new THREE.MeshBasicMaterial({ map: face }),hair], head);
        mesh(box(1.18,.22,1.08), hair, head, 0, .6);

        for (const s of [-1, 1]){
          const sh = joint(body, s*.6, 2.18);
          mesh(ball(.2), shirt, sh);
          mesh(tube(.17,.15,.55), shirt, sh, 0, -.28);
          const el = joint(sh, 0, -.55);
          mesh(tube(.13,.11,.55), skin, el, 0, -.27);
          mesh(ball(.17), skin, el, 0, -.62);
          arms.push({ sh, el, s });

          const hip = joint(body, s*.24, 1.3);
          mesh(tube(.2,.17,.62), pants, hip, 0, -.31);
          const knee = joint(hip, 0, -.62);
          mesh(tube(.16,.13,.55), pants, knee, 0, -.28);
          mesh(box(.34,.22,.55), shoe, knee, 0, -.57, .1);
          legs.push({ hip, knee, s });
        }

        const shadow = mesh(new THREE.CircleGeometry(.75, 20),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .28, depthWrite: false }),
          root, 0, .03);
        shadow.rotation.x = -Math.PI/2;

        const tag = nameTag(opts.displayName || opts.name, opts.time || '');
        tag.position.y = 4.15; root.add(tag);

        const a = Math.random()*Math.PI*2, r = Math.sqrt(Math.random())*WALK_R;
        root.position.set(Math.cos(a)*r, GROUND, Math.sin(a)*r);
        root.rotation.y = Math.random()*Math.PI*2;
        return root;
      },

      update(dt, t){
        if (!root) return;
        left -= dt;
        if (left <= 0){
          const k = Math.random();
          if (mode !== 'idle' || k < .1){ mode = 'idle'; left = 1 + Math.random()*2; }
          else if (k < .7){
            const a = Math.random()*Math.PI*2, r = Math.sqrt(Math.random())*WALK_R;
            tx = Math.cos(a)*r; tz = Math.sin(a)*r; mode = 'walk'; left = 6;
          }
          else { mode = k < .85 ? 'wave' : 'jump'; left = 2; }
        }
        let swing = 0, lift = 0;
        if (mode === 'walk'){
          const dx = tx - root.position.x, dz = tz - root.position.z, d = Math.hypot(dx, dz);
          if (d < .2) left = 0;
          else {
            const step = Math.min(d, 2.2*dt);
            root.position.x += dx/d*step; root.position.z += dz/d*step;
            const diff = Math.atan2(dx, dz) - root.rotation.y;
            root.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff))*Math.min(1, dt*8);
            phase += dt*7; swing = Math.sin(phase)*.7; lift = Math.abs(Math.cos(phase))*.1;
          }
        }
        const hop = mode === 'jump' ? Math.abs(Math.sin(left*Math.PI*1.5)) : 0;
        body.position.y = lift + hop + Math.sin((t+t0)*2)*.025;
        head.rotation.y = mode === 'idle' ? Math.sin((t+t0)*.8)*.4 : 0;
        for (const l of legs){
          l.hip.rotation.x = swing*l.s - hop*.4;
          l.knee.rotation.x = Math.max(0, -swing*l.s)*1.1 + hop*.9;
        }
        for (const a of arms){
          a.sh.rotation.x = -swing*a.s*.9;
          a.sh.rotation.z = a.s*(.14 + hop*2.2);
          a.el.rotation.x = -.25;
          a.el.rotation.z = 0;
          if (mode === 'wave' && a.s === 1){
            a.sh.rotation.z = 2.3;
            a.el.rotation.z = .5 + Math.sin(t*10)*.5;
          }
        }
      },

      dispose(){ root = null; }  // scene.dispose() giải phóng geometry/material
    };
  };
})();
