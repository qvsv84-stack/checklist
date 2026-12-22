/* W3DScene — anime island: cherry blossoms, torii gate, falling petals */
(function(){
  "use strict";
  if (window.W3DScene) return;

  function canvasTex(w, h, draw){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    return new window.THREE.CanvasTexture(c);
  }

  class W3DScene {
    constructor(opts){
      this.container = opts.container;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.clock = null;
      this.running = false;
      this.parts = [];
      this.characters = [];
      this.petals = [];
      this.timeOffset = 0;
      this.raf = null;
    }

    init(){
      const THREE = window.THREE;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;

      this.renderer = new THREE.WebGLRenderer({
        antialias: true, alpha: false, powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(w, h);
      this.renderer.setClearColor(0x1a1030, 1);  // tím đêm anime
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 2500);
      this.camera.position.set(0, 8, 30);
      this.camera.lookAt(0, 8, 0);

      this.clock = new THREE.Clock();

      // Ánh sáng pastel kiểu anime
      this.scene.add(new THREE.HemisphereLight(0xffe0f0, 0x8060a0, 0.85));
      const sun = new THREE.DirectionalLight(0xfff5e0, 0.75);
      sun.position.set(-20, 30, 15);
      this.scene.add(sun);
      const rim = new THREE.DirectionalLight(0xff90c0, 0.35);
      rim.position.set(15, 10, -20);
      this.scene.add(rim);

      this._buildIsland();
      this._buildPetals();
      this._bindControls();
    }

    _buildIsland(){
      const THREE = window.THREE;
      const toon = c => new THREE.MeshToonMaterial({ color: c });
      const add = (geo, mat, x, y, z) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z); this.scene.add(m); return m;
      };

      // Cát & cỏ màu pastel
      add(new THREE.CylinderGeometry(14.5, 17, 4, 40), toon(0xffeed8), 0, -0.3, 0);
      add(new THREE.CylinderGeometry(12.5, 13, 0.6, 40), toon(0x8ae06a), 0, 1.7, 0);

      // Vườn hoa anh đào
      const trunkMat  = toon(0x6b3f22);
      const pinkLight = toon(0xffc4dc);
      const pinkDark  = toon(0xff9ec4);
      for (let i = 0; i < 9; i++){
        const a = i / 9 * Math.PI * 2 + 0.3;
        const x = Math.cos(a) * 13.2, z = Math.sin(a) * 13.2;
        add(new THREE.CylinderGeometry(0.28, 0.45, 2.6, 8), trunkMat, x, 3.3, z);
        add(new THREE.SphereGeometry(1.5, 10, 8), pinkLight, x, 5.6, z);
        add(new THREE.SphereGeometry(1.1, 10, 8), pinkDark,  x + 0.9, 5.1, z);
        add(new THREE.SphereGeometry(1.1, 10, 8), pinkDark,  x - 0.9, 5.2, z);
        add(new THREE.SphereGeometry(1.0, 10, 8), pinkLight, x + 0.3, 6.5, z + 0.4);
        add(new THREE.SphereGeometry(0.9, 10, 8), pinkDark,  x - 0.4, 6.7, z - 0.3);
      }

      // Đá trang trí
      for (let i = 0; i < 6; i++){
        const a = i / 6 * Math.PI * 2 + 0.7;
        add(new THREE.DodecahedronGeometry(0.55), toon(0xd8c8b8),
            Math.cos(a) * 14, 2, Math.sin(a) * 14);
      }

      // Cổng torii đỏ
      this._buildTorii(0, 9);
    }

    _buildTorii(x, z){
      const THREE = window.THREE;
      const red  = new THREE.MeshToonMaterial({ color: 0xe43a2f });
      const dark = new THREE.MeshToonMaterial({ color: 0x1a1020 });
      const add = (geo, mat, px, py, pz) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz); this.scene.add(m); return m;
      };
      // Hai cột
      const postGeo = new THREE.CylinderGeometry(0.22, 0.28, 4, 10);
      add(postGeo, red, x - 1.3, 4, z);
      add(postGeo, red, x + 1.3, 4, z);
      // Xà trên + xà giữa + xà dưới
      add(new THREE.BoxGeometry(4.4, 0.35, 0.55), dark, x, 6.2, z);
      add(new THREE.BoxGeometry(3.8, 0.30, 0.45), red,  x, 5.9, z);
      add(new THREE.BoxGeometry(3.2, 0.25, 0.40), red,  x, 4.6, z);
      // Bảng giữa
      add(new THREE.BoxGeometry(0.45, 0.55, 0.12), dark, x, 5.25, z + 0.15);
    }

    _buildPetals(){
      const THREE = window.THREE;
      // Vẽ cánh hoa anh đào lên canvas
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffc0d8';
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.bezierCurveTo(48, 18, 48, 42, 32, 58);
      ctx.bezierCurveTo(16, 42, 16, 18, 32, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 250, 0.7)';
      ctx.beginPath();
      ctx.moveTo(32, 18);
      ctx.bezierCurveTo(40, 26, 40, 40, 32, 50);
      ctx.bezierCurveTo(24, 40, 24, 26, 32, 18);
      ctx.fill();

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, side: THREE.DoubleSide,
        depthWrite: false, opacity: 0.9
      });
      const geo = new THREE.PlaneGeometry(0.35, 0.35);

      this.petals = [];
      for (let i = 0; i < 55; i++){
        const p = new THREE.Mesh(geo, mat);
        p.position.set(
          (Math.random() - 0.5) * 30,
          Math.random() * 18 + 2,
          (Math.random() - 0.5) * 30
        );
        p.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        p.scale.setScalar(0.6 + Math.random() * 0.8);
        p.userData.spin  = (Math.random() - 0.5) * 2;
        p.userData.fall  = 0.4 + Math.random() * 0.6;
        p.userData.drift = (Math.random() - 0.5) * 0.8;
        p.userData.phase = Math.random() * Math.PI * 2;
        this.scene.add(p);
        this.petals.push(p);
      }
    }

    _bindControls(){
      const el = this.renderer.domElement;
      this.cam = { yaw: 0, pitch: 0.42, dist: this.camera.aspect < 1 ? 36 : 28, idle: 9 };
      el.style.touchAction = 'none';
      const pts = new Map();
      const zoom = k => { this.cam.dist = Math.max(14, Math.min(75, this.cam.dist * k)); this.cam.idle = 0; };
      const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      el.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId);
        if (!p) return;
        const before = pts.size === 2 ? gap() : 0;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        p.x = e.clientX; p.y = e.clientY;
        if (pts.size === 2){ const now = gap(); if (now > 0 && before > 0) zoom(before / now); return; }
        this.cam.yaw -= dx * 0.008;
        this.cam.pitch = Math.max(0.12, Math.min(1.2, this.cam.pitch + dy * 0.005));
        this.cam.idle = 0;
      });
      const up = e => pts.delete(e.pointerId);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    }

    resize(){
      if (!this.renderer || !this.camera) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    add(part){
      if (typeof part.init === 'function') part.init(this);
      this.parts.push(part);
      if (part.object) this.scene.add(part.object);
      return part;
    }

    start(){
      if (this.running) return;
      this.running = true;
      this.clock.start();
      this._loop();
    }

    _loop(){
      if (!this.running) return;
      const dt = Math.min(this.clock.getDelta(), 0.1);
      this.timeOffset += dt;
      const t = this.timeOffset;

      for (let i = 0; i < this.parts.length; i++){
        const p = this.parts[i];
        if (typeof p.update === 'function') p.update(dt, t, this);
      }
      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.update) ch.update(dt, t);
      }

      // Cánh hoa rơi
      for (let i = 0; i < this.petals.length; i++){
        const p = this.petals[i];
        p.position.y -= p.userData.fall * dt;
        p.position.x += Math.sin(t * 1.5 + p.userData.phase) * p.userData.drift * dt;
        p.rotation.x += p.userData.spin * dt;
        p.rotation.z += p.userData.spin * 0.7 * dt;
        if (p.position.y < 2.3){
          p.position.y = 18 + Math.random() * 4;
          p.position.x = (Math.random() - 0.5) * 30;
          p.position.z = (Math.random() - 0.5) * 30;
        }
      }

      const c = this.cam;
      c.idle += dt;
      if (c.idle > 4) c.yaw += dt * 0.06;
      const flat = Math.cos(c.pitch) * c.dist;
      this.camera.position.set(Math.sin(c.yaw) * flat, 3.5 + Math.sin(c.pitch) * c.dist, Math.cos(c.yaw) * flat);
      this.camera.lookAt(0, 3.5, 0);

      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(() => this._loop());
    }

    stop(){
      this.running = false;
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    }

    dispose(){
      this.stop();
      for (let i = 0; i < this.parts.length; i++){
        if (this.parts[i].dispose) { try { this.parts[i].dispose(); } catch(_){} }
      }
      for (let i = 0; i < this.characters.length; i++){
        if (this.characters[i].dispose) { try { this.characters[i].dispose(); } catch(_){} }
      }
      if (this.scene) this.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        [].concat(o.material || []).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
      if (this.renderer){
        this.renderer.dispose();
        try { this.renderer.forceContextLoss(); } catch(_){}
        const el = this.renderer.domElement;
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }
      this.parts = []; this.characters = []; this.petals = [];
      this.scene = null; this.camera = null; this.renderer = null;
    }
  }

  window.W3DScene = W3DScene;
})();