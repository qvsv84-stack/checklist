/* W3DWorld — 2D canvas renderer with parallax + characters */
(function(){
  "use strict";
  if (window.W3DWorld) return;

  class W3DWorld {
    constructor(opts){
      this.container = opts.container;
      this.canvas = null;
      this.ctx = null;

      // World dimensions
      this.worldWidth = 6000;
      this.viewW = 0;
      this.viewH = 0;

      // Camera
      this.camera = { x: 0, targetX: 0, autoSpeed: 22 };
      this.dragging = false;
      this.dragStartX = 0;
      this.dragStartCam = 0;
      this.userIdle = 0;
      this.autoPanEnabled = true;

      // Layers
      this.bgFar  = null;   // parallax 0.3
      this.bgMain = null;   // parallax 1.0

      // Contents
      this.characters = [];
      this.birds = [];
      this.clouds = [];
      this.time = 0;

      // Render loop
      this.running = false;
      this.raf = null;
      this.lastTime = 0;
    }

    /* ------------------------------------------------ */
    async init(){
      // Create canvas
      const c = document.createElement('canvas');
      c.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;user-select:none;touch-action:none';
      this.container.appendChild(c);
      this.canvas = c;
      this.ctx = c.getContext('2d', { alpha: false });

      this._resize();
      await this._prerender();
      this._bindControls();

      // Seed dynamic elements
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

    /* ------------------------------------------------ */
    async _prerender(){
      const S = window.W3DScenery;
      const W = this.worldWidth, H = this.viewH;

      // Far layer — sky, clouds, distant mountains
      this.bgFar = this._makeLayer(W, H, (ctx) => {
        S.resetSeed(111);
        S.drawSky(ctx, W, H);
        S.drawDistantMountains(ctx, W, H);
        S.drawClouds(ctx, W, H);
      });
      await this._yield();

      // Main layer — mid mountains, city wall, street, everything
      this.bgMain = this._makeLayer(W, H, (ctx) => {
        S.resetSeed(222);
        S.drawMidMountains(ctx, W, H);
        S.drawCityWall(ctx, W, H);
        S.drawStreetScene(ctx, W, H);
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

      // Keyboard arrows
      window.addEventListener('keydown', (e) => {
        if (!this.running) return;
        if (e.key === 'ArrowLeft')  { this.camera.targetX = Math.max(0, this.camera.targetX - 120); this.userIdle = 0; }
        if (e.key === 'ArrowRight') { this.camera.targetX = Math.min(this.worldWidth - this.viewW, this.camera.targetX + 120); this.userIdle = 0; }
      });
    }

    /* ------------------------------------------------ */
    addCharacter(ch){
      // Assign character position within the world street
      const groundY = this.viewH * 0.92;
      ch.x = Math.random() * this.worldWidth;
      ch.groundY = groundY;
      // Give each character a "home" area (for work activities)
      ch.homeX = ch.x;
      ch.homeRange = 160;
      this.characters.push(ch);
      // Sort characters by y so lower y draws behind higher y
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

      // Update characters
      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.update) ch.update(dt, this.time);
        // Wrap around world edges
        if (ch.x < -80) ch.x = this.worldWidth + 80;
        if (ch.x > this.worldWidth + 80) ch.x = -80;
      }

      // Update birds
      for (const b of this.birds){
        b.x += b.speed * dt;
        if (b.x > this.worldWidth + 60) b.x = -60;
      }

      // Update clouds
      for (const c of this.clouds){
        c.x += c.speed * dt;
        if (c.x > this.worldWidth + c.w) c.x = -c.w;
      }

      // Camera smoothing
      if (!this.dragging){
        // Auto-pan when idle
        this.userIdle += dt;
        if (this.autoPanEnabled && this.userIdle > 3){
          this.camera.targetX += this.camera.autoSpeed * dt;
          if (this.camera.targetX > this.worldWidth - this.viewW){
            this.camera.targetX = this.worldWidth - this.viewW;
            // Reverse direction after reaching end
            this.camera.autoSpeed = -Math.abs(this.camera.autoSpeed);
          }
          if (this.camera.targetX < 0){
            this.camera.targetX = 0;
            this.camera.autoSpeed = Math.abs(this.camera.autoSpeed);
          }
        }
      }
      this.camera.x += (this.camera.targetX - this.camera.x) * Math.min(1, dt * 4);

      this._render();
      this.raf = requestAnimationFrame(() => this._loop());
    }

    /* ------------------------------------------------ */
    _render(){
      const ctx = this.ctx;
      const W = this.viewW, H = this.viewH;
      const camX = this.camera.x;

      // Clear
      ctx.fillStyle = '#f0e4c8';
      ctx.fillRect(0, 0, W, H);

      // --- FAR LAYER (parallax 0.3) ---
      this._blitLayer(this.bgFar, camX * 0.3, ctx, W, H);

      // --- DYNAMIC CLOUDS (on top of far sky, before mountains finish?) ---
      // Skip drawing clouds here — they're already baked into far. Add drifting clouds instead.
      this._drawDriftingClouds(ctx, camX, W, H);

      // --- MAIN LAYER (parallax 1.0) ---
      this._blitLayer(this.bgMain, camX, ctx, W, H);

      // --- BIRDS ---
      this._drawBirds(ctx, camX);

      // --- CHARACTERS (world space) ---
      ctx.save();
      ctx.translate(-camX, 0);
      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.draw) ch.draw(ctx);
      }
      ctx.restore();

      // --- SUBTLE VIGNETTE ---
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
      // If layer doesn't cover the whole viewport, fill remainder with paper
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
        ctx.beginPath(); ctx.ellipse(sx, c.y, c.w, c.h, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(180, 170, 160, 0.22)';
        ctx.beginPath();
        ctx.ellipse(sx-c.w*.3,c.y-c.h*.3,c.w*.55,c.h*.65,0,0,Math.PI*2); ctx.fill();
      }
    }

    _drawBirds(ctx, camX){
      for(const b of this.birds){
        const sx=b.x-camX;
        if(sx < -30 || sx > this.viewW+30) continue;
        const flap=Math.sin(this.time*8+b.wingPhase)*4;
        ctx.strokeStyle='rgba(30,20,15,.55)'; ctx.lineWidth=1.6; ctx.lineCap='round';
        ctx.beginPath(); ctx.moveTo(sx-8,b.y-flap);
        ctx.quadraticCurveTo(sx-3,b.y-2,sx,b.y);
        ctx.quadraticCurveTo(sx+3,b.y-2,sx+8,b.y-flap); ctx.stroke();
      }
    }

    resize(){
      if(!this.canvas || !this.ctx) return;
      this._resize();
      this._prerender().then(()=>{
        const groundY=this.viewH*.92;
        for(const ch of this.characters) ch.groundY=groundY;
      });
    }

    dispose(){
      this.stop();
      this.characters=[]; this.birds=[]; this.clouds=[];
      this.bgFar=null; this.bgMain=null;
      if(this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
      this.canvas=null; this.ctx=null;
    }
  }
  window.W3DWorld=W3DWorld;
})();
