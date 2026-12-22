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

      // Gentle camera drift
      this.camera.position.x = Math.sin(t * 0.05) * 2;
      this.camera.position.y = 8 + Math.sin(t * 0.08) * 1.5;
      this.camera.position.z = 30 + Math.cos(t * 0.04) * 2;
      this.camera.lookAt(0, 8, 0);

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
