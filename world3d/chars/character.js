/* Character — sprite từ avatar + flight orbit */
(function(){
  "use strict";
  if (window.W3DCharacter) return;

  function loadTexture(url, name){
    const THREE = window.THREE;
    return new Promise((resolve) => {
      if (!url) return resolve(makeFallback(name));
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timeout = setTimeout(() => resolve(makeFallback(name)), 5000);
      img.onload = () => {
        clearTimeout(timeout);
        const t = new THREE.Texture(img);
        t.needsUpdate = true;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearFilter;
        resolve(t);
      };
      img.onerror = () => { clearTimeout(timeout); resolve(makeFallback(name)); };
      img.src = url;
    });
  }

  function makeFallback(name){
    const THREE = window.THREE;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4fa370';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 72px -apple-system, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((name || '?')[0].toUpperCase(), 64, 68);
    return new THREE.CanvasTexture(c);
  }

  window.W3DCharacter = function(opts){
    const THREE = window.THREE;
    return {
      name: opts.name,
      displayName: opts.displayName,
      time: opts.time,
      sprite: null,
      texture: null,

      // Flight params
      baseAngle: Math.random() * Math.PI * 2,
      angularSpeed: 0.04 + Math.random() * 0.09,
      radius: 12 + Math.random() * 16,
      baseY: 6 + Math.random() * 12,
      yPhase: Math.random() * Math.PI * 2,
      yAmp: 1 + Math.random() * 2,
      breathPhase: Math.random() * Math.PI * 2,

      async init(){
        const tex = await loadTexture(opts.avatarUrl, opts.displayName);
        this.texture = tex;
        const mat = new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false, depthTest: true
        });
        this.sprite = new THREE.Sprite(mat);
        this.sprite.scale.set(4, 4, 1);
        const a = this.baseAngle;
        this.sprite.position.set(
          Math.cos(a) * this.radius, this.baseY, Math.sin(a) * this.radius
        );

        // Subtle glow behind
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          color: 0x88ffdd, transparent: true, opacity: 0.25,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        glow.scale.set(6, 6, 1);
        this.sprite.add(glow);

        return this.sprite;
      },

      update(dt, t){
        if (!this.sprite) return;
        const angle = this.baseAngle + this.angularSpeed * t;
        const x = Math.cos(angle) * this.radius;
        const z = Math.sin(angle) * this.radius;
        const y = this.baseY + Math.sin(t * 0.7 + this.yPhase) * this.yAmp;
        this.sprite.position.set(x, y, z);
        const breath = 1 + 0.05 * Math.sin(t * 1.5 + this.breathPhase);
        this.sprite.scale.set(4 * breath, 4 * breath, 1);
      },

      dispose(){
        if (this.sprite){
          this.sprite.traverse(o => {
            if (o.material){
              if (o.material.map) o.material.map.dispose();
              o.material.dispose();
            }
          });
        }
        this.sprite = null;
      }
    };
  };
})();
