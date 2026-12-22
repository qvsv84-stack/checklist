/* W3DScene — 2D canvas renderer with parallax + characters */
(function(){
  "use strict";
  if (window.W3DScene) return;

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

    /* ------------------------------------------------ */
    async _prerender(){
      const S = window.W3DScenery;
      if (!S){
        throw new Error('W3DScenery chưa nạp — cần scenery.js trước scene.js');
      }
      const W = this.worldWidth, H = this.viewH;

      // Layer xa — trời, núi xa, mây tĩnh
      this.bgFar = this._makeLayer(W, H, (ctx) => {
        S.resetSeed(111);
        S.drawSky(ctx, W, H);
        S.drawDistantMountains(ctx, W, H);
        S.drawClouds(ctx, W, H);
      });
      await this._yield();

      // Layer chính — núi giữa, tường thành, phố phường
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

      window.addEventListener('keydown', (e) => {
        if (!this.running) return;
        if (e.key === 'ArrowLeft')  { this.camera.targetX = Math.max(0, this.camera.targetX - 120); this.userIdle = 0; }
        if (e.key === 'ArrowRight') { this.camera.targetX = Math.min(this.worldWidth - this.viewW, this.camera.targetX + 120); this.userIdle = 0; }
      });
    }

    /* ------------------------------------------------ */
    addCharacter(ch){
      const groundY = this.viewH * 0.92;
      ch.x = Math.random() * this.worldWidth;
      ch.groundY = groundY;
      ch.homeX = ch.x;
      ch.homeRange = 160;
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

      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.update) ch.update(dt, this.time);
        if (ch.x < -80) ch.x = this.worldWidth + 80;
        if (ch.x > this.worldWidth + 80) ch.x = -80;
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
      this.camera.x += (this.camera.targetX - this.camera.x) * Math.min(1, dt * 4);

      this._render();
      this.raf = requestAnimationFrame(() => this._loop());
    }

    /* ------------------------------------------------ */
    _render(){
      const ctx = this.ctx;
      const W = this.viewW, H = this.viewH;
      const camX = this.camera.x;

      ctx.fillStyle = '#f0e4c8';
      ctx.fillRect(0, 0, W, H);

      // Layer xa (parallax 0.3)
      this._blitLayer(this.bgFar, camX * 0.3, ctx, W, H);

      // Mây trôi động
      this._drawDriftingClouds(ctx, camX, W, H);

      // Layer chính (parallax 1.0)
      this._blitLayer(this.bgMain, camX, ctx, W, H);

      // Chim
      this._drawBirds(ctx, camX);

      // Nhân vật
      ctx.save();
      ctx.translate(-camX, 0);
      for (let i = 0; i < this.characters.length; i++){
        const ch = this.characters[i];
        if (ch.draw) ch.draw(ctx);
      }
      ctx.restore();

      // Vignette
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
      this._resize();
      this._prerender().then(() => {
        const groundY = this.viewH * 0.92;
        for (const ch of this.characters) ch.groundY = groundY;
      });
    }

    dispose(){
      this.stop();
      this.characters = [];
      this.birds = [];
      this.clouds = [];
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