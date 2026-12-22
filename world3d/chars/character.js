/* Character — 2D Tang-dynasty style figure; walks, works, fights (Xian Ni style) */
(function(){
  "use strict";
  if (window.W3DCharacter) return;

  const ROBES = [
    '#8a3a3a','#3a5a8a','#5a8a3a','#8a6a3a',
    '#a04560','#4a4a5a','#6a3a5a','#3a6a6a',
    '#a8704a','#7a4a2a','#5a3a6a','#8a7a4a'
  ];
  const SKINS = ['#e8c8a0','#e0b888','#f0d0b0','#d8b080'];
  const HAIRS = ['#1a1a1a','#2a1a10','#3a2a1a','#1a1208'];
  const ROLES = ['scholar','merchant','lady','farmer','soldier','monk','craftsman','child'];

  function rand(a){ return a[Math.floor(Math.random() * a.length)]; }

  class W3DCharacter {
    constructor(opts){
      this.opts = opts;
      this.name = opts.name;
      this.displayName = opts.displayName || opts.name;
      this.time = opts.time || '';
      this.avatarUrl = opts.avatarUrl || '';

      this.x = 0;
      this.groundY = 0;
      this.homeX = 0;

      this.dir = Math.random() < 0.5 ? 1 : -1;
      this.state = 'idle';
      this.activity = null;
      this.timer = 0;
      this.walkPhase = 0;
      this.bobPhase = Math.random() * Math.PI * 2;
      this.tx = 0;
      this.homeTimer = 4 + Math.random() * 8;

      this.robeColor = rand(ROBES);
      this.skinColor = rand(SKINS);
      this.hairColor = rand(HAIRS);
      this.role = rand(ROLES);
      this.height   = 0.85 + Math.random() * 0.2;
      this.nameTagVisible = true;

      this.avatarImg = null;
      this.avatarLoaded = false;

      // Combat state
      this.combatEnabled = false;
      this.hp = 100;
      this.maxHp = 100;
      this.mana = 100;
      this.attackCooldown = Math.random() * 1.2;
      this.respawnFlash = 0;
      this.castPose = 0;
      this.lastSpell = '';
      this.team = 0;
      this.combatTarget = null;

      // NEW: motion state (Xian Ni mobility)
      this.yOffset = 0;           // current height above ground
      this.targetYOffset = 0;     // target height (for fly/jump)
      this.vx = 0;                // horizontal dash velocity
      this.dashTrail = [];        // afterimage positions
      this.isFlying = false;
      this.flyTimer = 0;
      this.dodgeCooldown = 0;
    }

    async init(){
      if (this.avatarUrl){
        await this._loadAvatar();
      }
      this.state = 'idle';
      this.timer = 2 + Math.random() * 3;
      return this;
    }

    _loadAvatar(){
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timeout = setTimeout(() => resolve(), 5000);
        img.onload = () => {
          clearTimeout(timeout);
          this.avatarImg = img;
          this.avatarLoaded = true;
          resolve();
        };
        img.onerror = () => {
          clearTimeout(timeout);
          resolve();
        };
        img.src = this.avatarUrl;
      });
    }

    update(dt, time){
      if (this.combatEnabled){
        this._updateCombatMotion(dt, time);
        return;
      }
      this.timer -= dt;
      this.bobPhase += dt;

      if (this.state === 'idle'){
        if (this.timer <= 0){
          if (Math.random() < 0.55){
            const range = 160;
            this.tx = Math.max(0, Math.min(
              this.homeX + (Math.random() - 0.5) * range * 2,
              this.x + (Math.random() - 0.5) * range * 2
            ));
            this.state = 'walk';
            this.dir = this.tx >= this.x ? 1 : -1;
            this.timer = 6;
          } else {
            this.state = 'work';
            this.activity = this.role;
            this.timer = 2 + Math.random() * 3;
          }
        }
      } else if (this.state === 'walk'){
        const speed = this.role === 'monk' ? 20 : 32;
        const dx = this.tx - this.x;
        const d = Math.abs(dx);
        if (d < 2){
          this.x = this.tx;
          this.state = 'idle';
          this.timer = 2 + Math.random() * 3;
        } else {
          this.x += this.dir * speed * dt;
          this.walkPhase += dt * 8;
          if (this.timer <= 0){
            this.state = 'idle';
            this.timer = 2 + Math.random() * 3;
          }
        }
      } else if (this.state === 'work'){
        if (this.timer <= 0){
          this.state = 'idle';
          this.timer = 2 + Math.random() * 3;
          this.activity = null;
        }
      }
    }

    draw(ctx){
      const x = this.x;
      const groundY = this.groundY;
      const y = this.groundY - this.yOffset;   // elevated body
      const s = this.height;
      const role = this.role;

      // Dash afterimage (behind body)
      if (this.dashTrail.length){
        this._drawDashTrail(ctx, groundY, s);
      }

      // Ground shadow stays on ground even when flying
      const shadowScale = 1 - Math.min(0.75, this.yOffset / 260);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * shadowScale})`;
      ctx.beginPath();
      ctx.ellipse(x, groundY, 16 * s * shadowScale, 5 * s * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      let bodyLift = 0;
      let armSwing = 0;
      let legSwing = 0;
      let bendAmount = 0;
      let toolAngle = 0;

      if (this.state === 'walk'){
        const ph = this.walkPhase;
        bodyLift = Math.abs(Math.sin(ph)) * 1.6;
        armSwing = Math.sin(ph) * 6;
        legSwing = Math.sin(ph) * 5;
      } else if (this.state === 'work'){
        const t = this.bobPhase;
        if (this.activity === 'scholar')      armSwing = -20;
        else if (this.activity === 'merchant') armSwing = Math.sin(t * 3) * 8 - 10;
        else if (this.activity === 'lady')     armSwing = Math.sin(t * 2) * 5 - 8;
        else if (this.activity === 'farmer'){
          bendAmount = 0.55 + Math.sin(t * 3) * 0.15;
          toolAngle  = Math.sin(t * 3) * 0.5;
        }
        else if (this.activity === 'soldier')  armSwing = 0;
        else if (this.activity === 'monk')     armSwing = -14;
        else if (this.activity === 'craftsman'){
          armSwing = Math.sin(t * 5) * 14 - 6;
          toolAngle = Math.sin(t * 5) * 0.8;
        }
        else if (this.activity === 'child')    armSwing = Math.sin(t * 4) * 10;
      }

      const isLady = role === 'lady';
      const isChild = role === 'child';
      const isMonk = role === 'monk';
      const isSoldier = role === 'soldier';

      const scale = s * (isChild ? 0.72 : 1);

      // Legs
      ctx.fillStyle = '#3a2a1a';
      const legH = 14 * scale;
      if (!isLady){
        const lx1 = x - 6 * scale + legSwing * 0.7 * scale;
        const lx2 = x + 4 * scale - legSwing * 0.7 * scale;
        ctx.fillRect(lx1, y - legH, 5 * scale, legH);
        ctx.fillRect(lx2, y - legH, 5 * scale, legH);
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(lx1 - 1 * scale, y - 3 * scale, 7 * scale, 3 * scale);
        ctx.fillRect(lx2 - 1 * scale, y - 3 * scale, 7 * scale, 3 * scale);
        ctx.fillStyle = '#3a2a1a';
      }

      // Body robe
      const bodyTopY = y - legH - 44 * scale - bodyLift;
      const bodyBotY = y - legH + 4 * scale - bodyLift;
      const robeColor = isSoldier ? '#4a4a5a' : this.robeColor;

      ctx.fillStyle = robeColor;
      ctx.beginPath();
      const shoulderW = 12 * scale;
      const hemW = 18 * scale;
      ctx.moveTo(x - shoulderW, bodyTopY + 6 * scale);
      ctx.lineTo(x + shoulderW, bodyTopY + 6 * scale);
      ctx.lineTo(x + hemW,      bodyBotY);
      ctx.lineTo(x - hemW,      bodyBotY);
      ctx.closePath();
      ctx.fill();

      // Collar
      ctx.strokeStyle = 'rgba(255, 250, 230, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 2 * scale, bodyTopY + 10 * scale);
      ctx.lineTo(x + 6 * scale, bodyBotY - 8 * scale);
      ctx.stroke();

      // Sash
      ctx.fillStyle = 'rgba(80, 50, 30, 0.85)';
      ctx.fillRect(x - hemW * 0.85, bodyTopY + 26 * scale, hemW * 1.7, 4 * scale);

      // Arms
      ctx.fillStyle = robeColor;
      ctx.beginPath();
      ctx.moveTo(x - shoulderW + 1 * scale, bodyTopY + 8 * scale);
      ctx.lineTo(x - shoulderW - 7 * scale, bodyTopY + 30 * scale + armSwing * scale);
      ctx.lineTo(x - shoulderW - 3 * scale, bodyTopY + 33 * scale + armSwing * scale);
      ctx.lineTo(x - shoulderW + 3 * scale, bodyTopY + 22 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + shoulderW - 1 * scale, bodyTopY + 8 * scale);
      ctx.lineTo(x + shoulderW + 7 * scale, bodyTopY + 30 * scale - armSwing * scale);
      ctx.lineTo(x + shoulderW + 3 * scale, bodyTopY + 33 * scale - armSwing * scale);
      ctx.lineTo(x + shoulderW - 3 * scale, bodyTopY + 22 * scale);
      ctx.closePath();
      ctx.fill();

      // Hands
      ctx.fillStyle = this.skinColor;
      ctx.beginPath();
      ctx.arc(x - shoulderW - 5 * scale, bodyTopY + 32 * scale + armSwing * scale, 3 * scale, 0, Math.PI * 2);
      ctx.arc(x + shoulderW + 5 * scale, bodyTopY + 32 * scale - armSwing * scale, 3 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Prop
      if (this.state === 'work'){
        this._drawProp(ctx, x, bodyTopY, bodyBotY, scale, toolAngle);
      }

      // Head
      const headR = 11 * scale;
      const headX = x + bendAmount * 6 * scale;
      const headY = bodyTopY - headR + 3 * scale - bendAmount * 4 * scale;

      ctx.fillStyle = this.skinColor;
      ctx.fillRect(x - 3 * scale, headY + headR * 0.55, 6 * scale, headR * 0.65);

      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fillStyle = this.skinColor;
      ctx.fill();

      this._drawHair(ctx, headX, headY, headR, scale, isLady, isMonk);

      if (this.avatarLoaded && this.avatarImg){
        ctx.save();
        ctx.beginPath();
        ctx.arc(headX, headY + 1 * scale, headR * 0.82, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.avatarImg,
          headX - headR, headY + 1 * scale - headR,
          headR * 2, headR * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#1a1a1a';
        ctx.beginPath();
        ctx.arc(headX - 3.5 * scale, headY, 1.6 * scale, 0, Math.PI * 2);
        ctx.arc(headX + 3.5 * scale, headY, 1.6 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a0432f';
        ctx.lineWidth = 1.2 * scale;
        ctx.beginPath();
        ctx.arc(headX, headY + 3 * scale, 3 * scale, 0.3, Math.PI - 0.3);
        ctx.stroke();
      }

      this._drawNameTag(ctx, x, headY - headR - 14 * scale);
    }

    /* NEW: dash afterimage trail */
    _drawDashTrail(ctx, groundY, s){
      for (const t of this.dashTrail){
        const a = (t.life / 0.3) * 0.55;
        const tw = 10 * s;
        const th = 36 * s;
        const ty = groundY - t.y - th * 0.6;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.fillStyle = this.team === 0 ? '#57d9ff' : '#ff5a9d';
        ctx.beginPath();
        ctx.ellipse(t.x, ty, tw, th * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a * 1.6;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(t.x, ty, tw * 0.5, th * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _updateCombatMotion(dt, time){
      this.bobPhase += dt * 2.8;
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      this.respawnFlash = Math.max(0, this.respawnFlash - dt);
      this.castPose = Math.max(0, this.castPose - dt * 2.5);
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);

      // Apply dash velocity (friction)
      if (Math.abs(this.vx) > 3){
        this.x += this.vx * dt;
        this.vx *= Math.pow(0.01, dt);
        // Record trail positions
        if (this.dashTrail.length === 0 ||
            Math.abs(this.dashTrail[this.dashTrail.length - 1].x - this.x) > 12){
          this.dashTrail.push({ x: this.x, y: this.yOffset, life: 0.3 });
          if (this.dashTrail.length > 10) this.dashTrail.shift();
        }
      } else {
        this.vx = 0;
      }

      // Decay trail
      for (let i = this.dashTrail.length - 1; i >= 0; i--){
        this.dashTrail[i].life -= dt;
        if (this.dashTrail[i].life <= 0) this.dashTrail.splice(i, 1);
      }

      // Smooth vertical flight
      const dy = this.targetYOffset - this.yOffset;
      if (Math.abs(dy) > 0.5){
        this.yOffset += dy * Math.min(1, dt * 8);
      } else {
        this.yOffset = this.targetYOffset;
      }

      // Auto-descend after flight (unless dead)
      if (this.isFlying && this.hp > 0){
        this.flyTimer += dt;
        if (this.flyTimer > 3.5){
          this.isFlying = false;
          this.targetYOffset = 0;
          this.flyTimer = 0;
        }
      }

      // Dead → return to ground
      if (this.hp <= 0){
        this.targetYOffset = 0;
        this.isFlying = false;
      }

      // Combat auto-move (skip during dash)
      if (this.combatTarget && this.hp > 0 && Math.abs(this.vx) < 20){
        const dx = this.combatTarget.x - this.x;
        const distance = Math.abs(dx);
        this.dir = dx >= 0 ? 1 : -1;
        if (distance > 112){
          const speed = 155 + Math.sin(time * 5 + this.x) * 24;
          this.x += this.dir * speed * dt;
          this.state = 'walk';
          this.walkPhase += dt * 17;
        } else if (distance < 58 && Math.sin(time * 3 + this.x) > 0.2){
          this.x -= this.dir * 82 * dt;
          this.state = 'walk';
          this.walkPhase += dt * 20;
        } else {
          this.state = 'cast';
        }
      }
      this.x = Math.max(48, Math.min(5952, this.x));
    }

    _drawBattleOverlay(ctx){
      if (!this.combatEnabled) return;
      const x = this.x;
      const y = this.groundY - this.yOffset;   // HP bar follows body
      const s = this.height;
      const pulse = 0.5 + Math.sin(this.bobPhase * 4) * 0.5;
      const color = this.team === 0 ? '#57d9ff' : '#ff5a9d';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const aura = ctx.createRadialGradient(x, y - 30*s, 2, x, y - 30*s, 35*s);
      aura.addColorStop(0, color + '55');
      aura.addColorStop(1, color + '00');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.ellipse(x, y - 30*s, 35*s, 48*s, 0, 0, Math.PI*2); ctx.fill();
      if (this.castPose > 0.02){
        const handX = x + this.dir * 25*s, handY = y - 43*s;
        ctx.strokeStyle = color; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(handX, handY, (8 + pulse*5)*s, 0, Math.PI*2);
        ctx.stroke();
        for(let i=0;i<6;i++){
          const a = this.bobPhase*5 + i*Math.PI/3;
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(handX+Math.cos(a)*13*s, handY+Math.sin(a)*13*s, 1.8*s, 0, Math.PI*2); ctx.fill();
        }
      }
      ctx.restore();

      // HP bar
      const bw = 42*s, by = y - 76*s;
      ctx.fillStyle = 'rgba(8,12,25,.78)'; ctx.fillRect(x-bw/2, by, bw, 5*s);
      ctx.fillStyle = this.hp > 55 ? '#5cffad' : this.hp > 25 ? '#ffd45c' : '#ff496c';
      ctx.fillRect(x-bw/2, by, bw*Math.max(0,this.hp/this.maxHp), 5*s);
      if (this.respawnFlash > 0){
        ctx.strokeStyle = `rgba(255,255,255,${this.respawnFlash})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y-30*s, 30*s + (1-this.respawnFlash)*20, 0, Math.PI*2); ctx.stroke();
      }
    }

    _drawHair(ctx, hx, hy, r, s, isLady, isMonk){
      if (isMonk) return;
      ctx.fillStyle = this.hairColor;
      ctx.beginPath();
      ctx.arc(hx, hy, r + 1 * s, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx - r * 0.8, hy - r * 0.2, r * 0.4, 0, Math.PI * 2);
      ctx.arc(hx + r * 0.8, hy - r * 0.2, r * 0.4, 0, Math.PI * 2);
      ctx.fill();

      if (isLady){
        ctx.beginPath();
        ctx.arc(hx, hy - r * 1.15, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(hx - r * 0.6, hy - r * 1.2);
        ctx.lineTo(hx + r * 0.6, hy - r * 1.4);
        ctx.stroke();
        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        ctx.arc(hx + r * 0.6, hy - r * 1.4, 2 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(hx, hy - r * 1.05, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawProp(ctx, x, topY, botY, s, toolAngle){
      const role = this.activity;
      if (role === 'scholar'){
        ctx.fillStyle = '#e0d0a0';
        ctx.fillRect(x + 6 * s, topY + 20 * s, 14 * s, 10 * s);
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 6 * s, topY + 20 * s, 14 * s, 10 * s);
      } else if (role === 'farmer'){
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.moveTo(x + 8 * s, topY + 22 * s);
        ctx.lineTo(x + 26 * s + toolAngle * 8 * s, botY - 4 * s);
        ctx.stroke();
        ctx.fillStyle = '#5a5a5a';
        ctx.beginPath();
        ctx.moveTo(x + 26 * s + toolAngle * 8 * s, botY - 4 * s);
        ctx.lineTo(x + 32 * s + toolAngle * 8 * s, botY - 4 * s);
        ctx.lineTo(x + 30 * s + toolAngle * 8 * s, botY + 4 * s);
        ctx.closePath();
        ctx.fill();
      } else if (role === 'craftsman'){
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.moveTo(x + 10 * s, topY + 22 * s);
        ctx.lineTo(x + 20 * s + toolAngle * 5 * s, topY + 6 * s + toolAngle * 4 * s);
        ctx.stroke();
        ctx.fillStyle = '#6a6a6a';
        ctx.fillRect(x + 18 * s + toolAngle * 5 * s, topY + 2 * s + toolAngle * 4 * s, 8 * s, 5 * s);
      } else if (role === 'merchant'){
        ctx.fillStyle = '#8a6a3a';
        ctx.beginPath();
        ctx.ellipse(x + 14 * s, botY - 8 * s, 8 * s, 6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();
      } else if (role === 'lady'){
        const fx = x + 12 * s, fy = topY + 20 * s;
        const a = Math.sin(this.bobPhase * 2) * 0.4;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(a);
        ctx.fillStyle = '#f0e0c0';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 12 * s, -0.7, 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#8a3a20';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      } else if (role === 'soldier'){
        ctx.strokeStyle = '#3a2a1a';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(x + 14 * s, botY);
        ctx.lineTo(x + 14 * s, topY - 10 * s);
        ctx.stroke();
        ctx.fillStyle = '#a0a0a0';
        ctx.beginPath();
        ctx.moveTo(x + 14 * s, topY - 10 * s);
        ctx.lineTo(x + 11 * s, topY + 2 * s);
        ctx.lineTo(x + 17 * s, topY + 2 * s);
        ctx.closePath();
        ctx.fill();
      } else if (role === 'monk'){
        ctx.fillStyle = '#5a3a1a';
        for (let i = 0; i < 6; i++){
          ctx.beginPath();
          ctx.arc(x - 5 * s + i * 2 * s, topY + 10 * s, 1.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawNameTag(ctx, x, y){
      if (!this.nameTagVisible) return;

      const sub = this.time ? ` 🕐 ${this.time}` : '';
      const text = this.displayName + sub;

      ctx.save();
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const metrics = ctx.measureText(text);
      const padX = 6;
      const boxW = Math.min(180, metrics.width + padX * 2 + 24);
      const boxH = 20;

      ctx.fillStyle = 'rgba(30, 20, 12, 0.72)';
      const r = 5;
      const bx = x - boxW / 2;
      const by = y - boxH;
      ctx.beginPath();
      ctx.moveTo(bx + r, by);
      ctx.lineTo(bx + boxW - r, by);
      ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
      ctx.lineTo(bx + boxW, by + boxH - r);
      ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
      ctx.lineTo(bx + r, by + boxH);
      ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - r);
      ctx.lineTo(bx, by + r);
      ctx.quadraticCurveTo(bx, by, bx + r, by);
      ctx.closePath();
      ctx.fill();

      let textX = x;
      if (this.avatarLoaded && this.avatarImg){
        const ax = bx + boxH * 0.5;
        const ay = by + boxH * 0.5;
        const ar = boxH * 0.4;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ax, ay, ar, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.avatarImg, ax - ar, ay - ar, ar * 2, ar * 2);
        ctx.restore();
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ax, ay, ar, 0, Math.PI * 2);
        ctx.stroke();
        textX = ax + ar + 8 + (boxW - boxH - 12) / 2;
      }

      ctx.fillStyle = '#f5ebd7';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(text, textX, by + boxH / 2 + 1);

      ctx.restore();
    }

    dispose(){ /* nothing to free */ }
  }

  const _drawCharacter = W3DCharacter.prototype.draw;
  W3DCharacter.prototype.draw = function(ctx){
    _drawCharacter.call(this, ctx);
    this._drawBattleOverlay(ctx);
  };

  window.W3DCharacter = W3DCharacter;
})();
