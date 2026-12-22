/* W3DScene — render loop + part system + dispose */
(function(){
  "use strict";
  if (window.W3DScene) return;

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
      this.renderer.setClearColor(0x0a1a2e, 1);
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 2500);
      this.camera.position.set(0, 8, 30);
      this.camera.lookAt(0, 8, 0);

      this.clock = new THREE.Clock();

      this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x4a5a3a, 0.75));
      const sun = new THREE.DirectionalLight(0xfff0d0, 0.65);
      sun.position.set(-20, 30, 15);
      this.scene.add(sun);
      this._buildIsland();
      this._bindControls();
    }

    _buildIsland(){
      const THREE = window.THREE;
      const add = (geo, color, x, y, z) => {
        const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
        m.position.set(x, y, z); this.scene.add(m); return m;
      };
      add(new THREE.CylinderGeometry(14.5, 17, 4, 40), 0xf0d9a0, 0, -0.3, 0); // cát, mặt y=1.7
      add(new THREE.CylinderGeometry(12.5, 13, 0.6, 40), 0x67c25a, 0, 1.7, 0); // cỏ, mặt y=2
      for (let i = 0; i < 9; i++){
        const a = i / 9 * Math.PI * 2 + 0.3;
        const x = Math.cos(a) * 13.2, z = Math.sin(a) * 13.2;
        add(new THREE.CylinderGeometry(0.3, 0.45, 2.4, 8), 0x8a5a32, x, 2.9, z);
        add(new THREE.ConeGeometry(1.7, 2.6, 8), 0x2f9e58, x, 5, z);
        add(new THREE.ConeGeometry(1.2, 2.1, 8), 0x3fb868, x, 6.4, z);
        add(new THREE.DodecahedronGeometry(0.6), 0x9aa0a8, Math.cos(a+0.35)*13.6, 2, Math.sin(a+0.35)*13.6);
      }
    }

    // 1 ngón: xoay camera · 2 ngón / lăn chuột: phóng to thu nhỏ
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
      this.parts = []; this.characters = [];
      this.scene = null; this.camera = null; this.renderer = null;
    }
  }

  window.W3DScene = W3DScene;
})();
