/* Fish — sprite arc pool */
(function(){
  "use strict";
  if (window.W3DFish) return;

  window.W3DFish = function(){
    let group = null;
    const pool = [];

    return {
      get object(){ return group; },
      init(scene){
        const THREE = window.THREE;

        // Fish texture via canvas
        const c = document.createElement('canvas');
        c.width = 96; c.height = 48;
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#ff9a56';
        ctx.beginPath();
        ctx.ellipse(48, 24, 30, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(18, 24);
        ctx.lineTo(4, 10);
        ctx.lineTo(4, 38);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e85a2a';
        ctx.beginPath();
        ctx.moveTo(48, 9);
        ctx.lineTo(38, 2);
        ctx.lineTo(58, 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ff6b3d';
        ctx.beginPath();
        ctx.moveTo(42, 12);
        ctx.lineTo(46, 36);
        ctx.lineTo(52, 36);
        ctx.lineTo(48, 12);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(70, 20, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(71, 20, 2.2, 0, Math.PI * 2);
        ctx.fill();

        const baseTex = new THREE.CanvasTexture(c);
        baseTex.magFilter = THREE.LinearFilter;

        group = new THREE.Group();

        for (let i = 0; i < 8; i++){
          const mat = new THREE.SpriteMaterial({
            map: baseTex, transparent: true, depthWrite: false
          });
          const sprite = new THREE.Sprite(mat);
          sprite.scale.set(4.2, 2.1, 1);
          sprite.visible = false;
          group.add(sprite);
          pool.push({
            sprite,
            active: false, t: 0, duration: 1.4, height: 4,
            cooldown: Math.random() * 4 + i * 0.6,
            x: 0, z: 0, dirX: 0, dirZ: 0
          });
        }
      },
      update(dt){
        for (let i = 0; i < pool.length; i++){
          const f = pool[i];
          if (!f.active){
            f.cooldown -= dt;
            if (f.cooldown <= 0){
              f.active = true;
              f.t = 0;
              f.duration = 1.4 + Math.random() * 1.6;
              f.height = 3 + Math.random() * 4;
              const a = Math.random() * Math.PI * 2;
              const r = 15 + Math.random() * 25;
              f.x = Math.cos(a) * r;
              f.z = Math.sin(a) * r;
              const dir = Math.random() * Math.PI * 2;
              f.dirX = Math.cos(dir) * 3;
              f.dirZ = Math.sin(dir) * 3;
              f.sprite.visible = true;
            }
            continue;
          }
          f.t += dt;
          const p = f.t / f.duration;
          if (p >= 1){
            f.active = false;
            f.sprite.visible = false;
            f.cooldown = 3 + Math.random() * 6;
            continue;
          }
          const y = f.height * Math.sin(p * Math.PI);
          const x = f.x + f.dirX * p;
          const z = f.z + f.dirZ * p;
          f.sprite.position.set(x, y, z);
          const velY = f.height * Math.PI * Math.cos(p * Math.PI) / f.duration;
          f.sprite.material.rotation = -Math.atan2(velY, 3);
        }
      },
      dispose(){
        if (group){
          group.traverse(o => {
            if (o.material){
              if (o.material.map) o.material.map.dispose();
              o.material.dispose();
            }
          });
        }
        pool.length = 0;
        group = null;
      }
    };
  };
})();
