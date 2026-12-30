/**
 * @file MiniGameView.js
 * @description Six polished HTML5 Canvas mini-games with crisp devicePixelRatio scaling,
 * comic/cartoon visuals, particle & floating hit feedback, mouse/touch + keyboard support,
 * and leak-free rAF/listener cleanup.
 * Games: dino_runner, green_zone_timing, puzzle_unlock, rhythm_catcher, mash_clash, lockpick_dial
 */

function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export class MiniGameView {
  constructor() {
    this.$ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
    this.arena = this.$('#minigameArena');
    this.canvas = this.$('#minigameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.titleEl = this.$('#minigameTitle');
    this.badgeEl = this.$('#minigameBadge');
    this.scoreEl = this.$('#minigameScore');
    this.timerEl = this.$('#minigameTimer');
    this.hintEl = this.$('#minigameHint');
    this.missionTitleEl = this.$('#minigameMissionTitle');
    this.objectiveHintEl = this.$('#minigameObjectiveHint');
    this.missionAvatarEl = this.$('#minigameMissionAvatar');
    this.heartsEl = this.$('#minigameHearts');
    this.startBtn = this.$('#minigameStart');
    this.skipBtn = this.$('#minigameSkip');

    this.currentGame = null;
    this.gameInstance = null;
    this.onComplete = null;
    this.onSkip = null;
    this._startKeyHandler = null;
    this._boundResizeCanvas = this._resizeCanvas.bind(this);
    this._resizeBound = false;

    this._bindUI();
  }

  _bindUI() {
    if (this.startBtn) this.startBtn.onclick = () => this._startCurrentGame();
    if (this.skipBtn) this.skipBtn.onclick = () => this._handleSkip();
  }

  start(gameKey, opts = {}) {
    this._cleanup();
    this.currentGame = GAME_CLASSES[gameKey] ? gameKey : 'dino_runner';
    this.onComplete = opts.onComplete || (() => {});
    this.onSkip = opts.onSkip || (() => {});

    const meta = GAME_META[this.currentGame] || GAME_META.dino_runner;
    const missionTitle = opts.missionTitle || meta.title;
    const objectiveHint = opts.objectiveHint || meta.hint;
    const characterImg = opts.characterImg || null;
    this._missionWinConsequence = opts.winConsequence || '';
    this._missionLoseConsequence = opts.loseConsequence || '';

    if (this.arena) this.arena.hidden = false;
    if (this.badgeEl) this.badgeEl.textContent = `🎯 ${meta.label}`;
    if (this.titleEl) this.titleEl.textContent = missionTitle;
    if (this.hintEl) this.hintEl.textContent = meta.controls;
    if (this.scoreEl) this.scoreEl.textContent = 'Score: 0';
    if (this.timerEl) this.timerEl.textContent = 'Time: 0s';
    if (opts.hearts !== undefined && opts.maxHearts !== undefined) {
      this.renderHearts(opts.hearts, opts.maxHearts);
    }
    if (this.startBtn) this.startBtn.hidden = false;
    if (this.skipBtn) this.skipBtn.hidden = false;

    this._renderMissionBanner(missionTitle, objectiveHint, characterImg);
    this._resizeCanvas();
    if (typeof window !== 'undefined' && !this._resizeBound) {
      window.addEventListener('resize', this._boundResizeCanvas);
      this._resizeBound = true;
    }

    this._showStartScreen(meta, missionTitle, objectiveHint);
  }

  renderHearts(hearts, maxHearts = 3) {
    if (!this.heartsEl) return;
    const h = Math.max(0, Math.floor(Number(hearts) || 0));
    const max = Math.max(1, Math.floor(Number(maxHearts) || 3));
    const filled = '❤️'.repeat(Math.min(h, max));
    const empty = '🖤'.repeat(Math.max(0, max - h));
    this.heartsEl.textContent = `${filled}${empty} ${h}/${max}`;
  }

  _renderMissionBanner(missionTitle, objectiveHint, characterImg) {
    if (this.missionTitleEl) this.missionTitleEl.textContent = missionTitle;
    if (this.objectiveHintEl) this.objectiveHintEl.textContent = objectiveHint;
    if (!this.missionAvatarEl) return;
    if (characterImg) {
      const img = document.createElement('img');
      img.src = characterImg;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;object-position:center 15%;border-radius:inherit;';
      img.onerror = () => { this.missionAvatarEl.hidden = true; };
      this.missionAvatarEl.replaceChildren(img);
      this.missionAvatarEl.hidden = false;
    } else {
      this.missionAvatarEl.replaceChildren();
      this.missionAvatarEl.hidden = true;
    }
  }

  _getLogicalSize() {
    if (!this.canvas) return { w: 640, h: 360 };
    const w = this.canvas.clientWidth || (this.canvas.getBoundingClientRect && this.canvas.getBoundingClientRect().width) || 640;
    const h = this.canvas.clientHeight || (this.canvas.getBoundingClientRect && this.canvas.getBoundingClientRect().height) || 360;
    return { w: Math.max(240, w), h: Math.max(180, h) };
  }

  _resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : { width: 640, height: 360 };
    const w = Math.max(280, Math.round(rect.width || this.canvas.clientWidth || 640));
    const h = Math.max(200, Math.round(rect.height || this.canvas.clientHeight || 360));
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    if (this.ctx.setTransform) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.gameInstance && typeof this.gameInstance._resize === 'function') {
      this.gameInstance._resize(w, h);
    }
  }

  _showStartScreen(meta, missionTitle, objectiveHint) {
    if (!this.ctx || !this.canvas) return;
    const { w, h } = this._getLogicalSize();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#181c38');
    grad.addColorStop(1, '#0c0f22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle radial glow
    const rg = ctx.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.45, w * 0.45);
    rg.addColorStop(0, 'rgba(250, 204, 21, 0.14)');
    rg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '800 26px Fredoka, Quicksand, Be Vietnam Pro, sans-serif';
    ctx.fillText(meta.title, w / 2, h * 0.27);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 15px Be Vietnam Pro, sans-serif';
    const sub = missionTitle && missionTitle.length > 58 ? missionTitle.slice(0, 55) + '…' : (missionTitle || meta.desc);
    ctx.fillText(sub, w / 2, h * 0.39);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 13px Be Vietnam Pro, sans-serif';
    const obj = objectiveHint && objectiveHint.length > 74 ? objectiveHint.slice(0, 71) + '…' : (objectiveHint || meta.hint);
    ctx.fillText(obj, w / 2, h * 0.49);

    // Pill button hint
    drawRoundedRect(ctx, w / 2 - 140, h * 0.62, 280, 42, 21);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b0e1d';
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = '800 15px Fredoka, Quicksand, sans-serif';
    ctx.fillText('PRESS START OR [SPACE]', w / 2, h * 0.62 + 26);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 12px Be Vietnam Pro, sans-serif';
    ctx.fillText(meta.controls, w / 2, h * 0.85);

    if (typeof window !== 'undefined') {
      this._startKeyHandler = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this._startCurrentGame();
        }
      };
      window.addEventListener('keydown', this._startKeyHandler);
    }
  }

  _startCurrentGame() {
    if (this._startKeyHandler) {
      window.removeEventListener('keydown', this._startKeyHandler);
      this._startKeyHandler = null;
    }
    if (this.startBtn) this.startBtn.hidden = true;
    if (this.skipBtn) this.skipBtn.hidden = false;

    this._resizeCanvas();
    const Ctor = GAME_CLASSES[this.currentGame] || DinoRunner;
    this.gameInstance = new Ctor(this.canvas, this.ctx, {
      onScore: (s) => { if (this.scoreEl) this.scoreEl.textContent = 'Score: ' + s; },
      onTime: (t) => { if (this.timerEl) this.timerEl.textContent = 'Time: ' + t + 's'; },
      onEnd: (result) => this._handleGameEnd(result)
    });
    this.gameInstance.start();
  }

  _handleGameEnd(result) {
    this._cleanup();
    if (this.arena) this.arena.hidden = true;
    if (this.onComplete) this.onComplete(result);
  }

  _handleSkip() {
    this._cleanup();
    if (this.arena) this.arena.hidden = true;
    if (this.onSkip) this.onSkip({ skipped: true });
  }

  _cleanup() {
    if (this._startKeyHandler && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._startKeyHandler);
      this._startKeyHandler = null;
    }
    if (this.gameInstance && typeof this.gameInstance.destroy === 'function') {
      this.gameInstance.destroy();
      this.gameInstance = null;
    }
    if (this._resizeBound && typeof window !== 'undefined') {
      window.removeEventListener('resize', this._boundResizeCanvas);
      this._resizeBound = false;
    }
    if (this.startBtn) this.startBtn.hidden = false;
    if (this.skipBtn) this.skipBtn.hidden = true;
  }
}

/* ========================================================================
 * BASE MINI-GAME CLASS (Clean lifecycle, particles, popups & input)
 * ======================================================================== */
class BaseMiniGame {
  constructor(canvas, ctx, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.running = false;
    this._ended = false;
    this.score = 0;
    this.time = 0;
    this.startTime = 0;
    this.lastNow = null;
    this.animId = null;

    this.keys = new Set();
    this.touchActive = false;
    this.particles = [];
    this.popups = [];

    this._boundLoop = this._loop.bind(this);
    this._boundResize = this._onWindowResize.bind(this);
    this._boundKeyDown = this._onKeyDown.bind(this);
    this._boundKeyUp = this._onKeyUp.bind(this);
    this._boundTouchStart = this._onTouch.bind(this);
    this._boundTouchEnd = this._onTouch.bind(this);
    this._boundMouseDown = this._onMouse.bind(this);
    this._boundMouseMove = this._onMouse.bind(this);
    this._boundMouseUp = this._onMouse.bind(this);
  }

  _size() {
    const w = (this.canvas && (this.canvas.clientWidth || this.canvas.width)) || 640;
    const h = (this.canvas && (this.canvas.clientHeight || this.canvas.height)) || 360;
    return { w: Math.max(240, w), h: Math.max(180, h) };
  }

  start() {
    this.running = true;
    this._ended = false;
    this.score = 0;
    this.time = 0;
    this.lastNow = null;
    this.startTime = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this.particles = [];
    this.popups = [];
    this.keys.clear();
    this.touchActive = false;

    const { w, h } = this._size();
    this.w = w;
    this.h = h;
    this._init();

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._boundResize);
      window.addEventListener('keydown', this._boundKeyDown);
      window.addEventListener('keyup', this._boundKeyUp);
    }
    if (this.canvas && this.canvas.addEventListener) {
      this.canvas.addEventListener('touchstart', this._boundTouchStart, { passive: false });
      this.canvas.addEventListener('touchend', this._boundTouchEnd, { passive: false });
      this.canvas.addEventListener('mousedown', this._boundMouseDown);
      this.canvas.addEventListener('mousemove', this._boundMouseMove);
      this.canvas.addEventListener('mouseup', this._boundMouseUp);
    }
    if (typeof requestAnimationFrame !== 'undefined') {
      this.animId = requestAnimationFrame(this._boundLoop);
    }
  }

  destroy() {
    this.running = false;
    if (this.animId != null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('resize', this._boundResize);
      window.removeEventListener('keydown', this._boundKeyDown);
      window.removeEventListener('keyup', this._boundKeyUp);
    }
    if (this.canvas && this.canvas.removeEventListener) {
      this.canvas.removeEventListener('touchstart', this._boundTouchStart);
      this.canvas.removeEventListener('touchend', this._boundTouchEnd);
      this.canvas.removeEventListener('mousedown', this._boundMouseDown);
      this.canvas.removeEventListener('mousemove', this._boundMouseMove);
      this.canvas.removeEventListener('mouseup', this._boundMouseUp);
    }
  }

  _spawnParticles(x, y, count = 10, color = '#facc15', speed = 150) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65
      });
    }
  }

  _spawnPopup(x, y, text, color = '#4ade80') {
    this.popups.push({ x, y, text, color, life: 0.75, maxLife: 0.75 });
  }

  _updateEffects(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const pop of this.popups) {
      pop.y -= 42 * dt;
      pop.life -= dt;
    }
    this.popups = this.popups.filter(pop => pop.life > 0);
  }

  _drawEffects(ctx) {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '800 20px Fredoka, Quicksand, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0b0e1d';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  // Deterministic step hook usable by automated simulation tests
  tick(dt) {
    if (!this.running || this._ended) return;
    const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
    this.time += safeDt;
    if (this.callbacks.onTime) this.callbacks.onTime(Math.floor(this.time));
    this._update(safeDt);
    this._updateEffects(safeDt);
  }

  _onWindowResize() {
    const { w, h } = this._size();
    this.w = w;
    this.h = h;
    this._resize(w, h);
  }

  _init() {}
  _update(dt) {}
  _draw() {}
  _resize(w, h) { this.w = w; this.h = h; }

  _onKeyDown(e) {
    if (e && e.code) {
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && e.preventDefault) {
        e.preventDefault();
      }
    }
  }
  _onKeyUp(e) { if (e && e.code) this.keys.delete(e.code); }
  _onTouch(e) {
    if (e && e.preventDefault) e.preventDefault();
    this.touchActive = e && e.type === 'touchstart';
  }
  _onMouse(e) {
    if (e && e.type === 'mousedown') this.touchActive = true;
    else if (e && e.type === 'mouseup') this.touchActive = false;
  }

  _loop(now) {
    if (!this.running || this._ended) return;
    const dt = this.lastNow == null ? 0.016 : (now - this.lastNow) / 1000;
    this.lastNow = now;
    this.tick(dt);
    if (!this._ended && this.ctx) this._draw();
    if (this.running && !this._ended && typeof requestAnimationFrame !== 'undefined') {
      this.animId = requestAnimationFrame(this._boundLoop);
    }
  }

  _end(success, perfect = false) {
    if (this._ended) return;
    this._ended = true;
    this.running = false;
    if (this.animId != null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (this.callbacks.onEnd) {
      this.callbacks.onEnd({ success: Boolean(success), score: this.score, perfect: Boolean(perfect) });
    }
  }
}

/* ========================================================================
 * 1. DINO RUNNER — Crisp parallax endless runner
 * ======================================================================== */
class DinoRunner extends BaseMiniGame {
  _init() {
    this.groundY = this.h - 46;
    this.dino = { x: 72, y: this.groundY - 46, vy: 0, h: 46, w: 34, onGround: true };
    this.obstacles = [];
    this.spawnTimer = 0.9;
    this.speed = 290;
    this.bgOffset = 0;
    this.winTime = 14;
    this.jumpBuffer = 0;
  }

  _resize(w, h) {
    this.w = w;
    this.h = h;
    this.groundY = h - 46;
    if (this.dino && this.dino.y > this.groundY - this.dino.h) {
      this.dino.y = this.groundY - this.dino.h;
      this.dino.onGround = true;
    }
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (e && ['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
      this.jumpBuffer = 0.14;
    }
  }

  _onTouch(e) {
    super._onTouch(e);
    if (e && e.type === 'touchstart') this.jumpBuffer = 0.14;
  }

  _onMouse(e) {
    super._onMouse(e);
    if (e && e.type === 'mousedown') this.jumpBuffer = 0.14;
  }

  _update(dt) {
    this.bgOffset = (this.bgOffset + this.speed * dt * 0.35) % 1000;
    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;

    const wantsJump = this.jumpBuffer > 0 || this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.touchActive;
    if (wantsJump && this.dino.onGround) {
      this.dino.vy = -480;
      this.dino.onGround = false;
      this.jumpBuffer = 0;
      this._spawnParticles(this.dino.x + 12, this.groundY, 8, '#38bdf8', 110);
    }

    this.dino.vy += 1180 * dt;
    this.dino.y += this.dino.vy * dt;
    if (this.dino.y >= this.groundY - this.dino.h) {
      if (!this.dino.onGround) {
        this._spawnParticles(this.dino.x + 16, this.groundY, 5, '#facc15', 70);
      }
      this.dino.y = this.groundY - this.dino.h;
      this.dino.vy = 0;
      this.dino.onGround = true;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const h = 28 + Math.random() * 28;
      const w = 22 + Math.random() * 12;
      this.obstacles.push({
        x: this.w + 24,
        y: this.groundY - h,
        w, h,
        type: Math.random() > 0.5 ? 'crystal' : 'spike',
        passed: false
      });
      this.spawnTimer = Math.max(0.75, 1.35 - this.time * 0.025) + Math.random() * 0.55;
    }

    for (const obs of this.obstacles) {
      obs.x -= this.speed * dt;
      if (!obs.passed && obs.x + obs.w < this.dino.x) {
        obs.passed = true;
        this.score += 10;
        this._spawnPopup(this.dino.x + 20, this.dino.y - 12, '+10', '#4ade80');
        if (this.callbacks.onScore) this.callbacks.onScore(this.score);
      }
      // Slightly forgiving hitbox inset for fair comic feel
      if (this._aabb(
        { x: this.dino.x + 5, y: this.dino.y + 4, w: this.dino.w - 10, h: this.dino.h - 6 },
        { x: obs.x + 3, y: obs.y + 4, w: obs.w - 6, h: obs.h - 4 }
      )) {
        this._spawnParticles(this.dino.x + 16, this.dino.y + 20, 18, '#fb7185', 200);
        this._end(false, false);
        return;
      }
    }
    this.obstacles = this.obstacles.filter(o => o.x + o.w > -50);
    this.speed += dt * 11;

    if (this.time >= this.winTime) {
      this._end(true, this.score >= 60);
    }
  }

  _draw() {
    const { w, h } = this;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, this.groundY);
    sky.addColorStop(0, '#12183a');
    sky.addColorStop(0.65, '#1f2554');
    sky.addColorStop(1, '#31234d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Moon
    ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.beginPath();
    ctx.arc(w - 86, 62, 24, 0, Math.PI * 2);
    ctx.fill();

    // Parallax stars
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 73) - this.bgOffset * 0.25 + 4000) % w;
      const sy = (i * 29) % (this.groundY * 0.6);
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Parallax hills
    ctx.fillStyle = '#1b1d3d';
    ctx.beginPath();
    ctx.moveTo(0, this.groundY);
    for (let x = 0; x <= w + 60; x += 60) {
      const py = this.groundY - 26 - Math.sin((x + this.bgOffset * 0.5) * 0.015) * 18;
      ctx.lineTo(x, py);
    }
    ctx.lineTo(w, this.groundY);
    ctx.closePath();
    ctx.fill();

    // Ground
    ctx.fillStyle = '#252a4a';
    ctx.fillRect(0, this.groundY, w, h - this.groundY);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, this.groundY, w, 4);

    // Ground dashes
    ctx.fillStyle = '#3b4270';
    for (let x = -(this.bgOffset * 2 % 48); x < w; x += 48) {
      ctx.fillRect(x, this.groundY + 18, 22, 4);
    }

    // Obstacles
    for (const obs of this.obstacles) {
      const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x, this.groundY);
      grad.addColorStop(0, obs.type === 'crystal' ? '#ff4fa3' : '#fb7185');
      grad.addColorStop(1, '#9f1239');
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, obs.x, obs.y, obs.w, obs.h, 6);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0b0e1d';
      ctx.stroke();

      // Top highlight spike
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(obs.x + 4, obs.y + 4);
      ctx.lineTo(obs.x + obs.w / 2, obs.y - 8);
      ctx.lineTo(obs.x + obs.w - 4, obs.y + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Dino shadow
    const shadowScale = Math.max(0.35, 1 - (this.groundY - this.dino.h - this.dino.y) / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(this.dino.x + this.dino.w / 2, this.groundY + 3, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dino body
    const dGrad = ctx.createLinearGradient(this.dino.x, this.dino.y, this.dino.x, this.dino.y + this.dino.h);
    dGrad.addColorStop(0, '#4ade80');
    dGrad.addColorStop(1, '#16a34a');
    ctx.fillStyle = dGrad;
    drawRoundedRect(ctx, this.dino.x, this.dino.y, this.dino.w, this.dino.h - 6, 9);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0b0e1d';
    ctx.stroke();

    // Scarf
    ctx.fillStyle = '#facc15';
    ctx.fillRect(this.dino.x - 10, this.dino.y + 19, 18, 6);
    // Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.dino.x + 23, this.dino.y + 12, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0e1d';
    ctx.beginPath();
    ctx.arc(this.dino.x + 24.5, this.dino.y + 12, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Animated legs
    const legSwing = Math.floor(this.time * 12) % 2;
    ctx.fillStyle = '#15803d';
    ctx.fillRect(this.dino.x + 6, this.dino.y + this.dino.h - (this.dino.onGround && legSwing ? 10 : 6), 8, this.dino.onGround && legSwing ? 10 : 6);
    ctx.fillRect(this.dino.x + 20, this.dino.y + this.dino.h - (this.dino.onGround && !legSwing ? 10 : 6), 8, this.dino.onGround && !legSwing ? 10 : 6);

    // Survival progress bar
    const prog = Math.min(1, this.time / this.winTime);
    drawRoundedRect(ctx, 18, 16, 180, 14, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    if (prog > 0) {
      drawRoundedRect(ctx, 18, 16, Math.max(12, 180 * prog), 14, 7);
      ctx.fillStyle = '#4ade80';
      ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 12px Fredoka, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`GOAL ${Math.ceil(Math.max(0, this.winTime - this.time))}s`, 208, 27);
    ctx.fillStyle = '#facc15';
    ctx.font = '800 18px Fredoka, sans-serif';
    ctx.fillText(`Score: ${this.score}`, 18, 54);

    this._drawEffects(ctx);
  }

  _aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
}

/* ========================================================================
 * 2. GREEN ZONE TIMING — Wrapped shortest-arc needle duel
 * ======================================================================== */
class GreenZoneTiming extends BaseMiniGame {
  _init() {
    this.needleAngle = -Math.PI / 2;
    this.needleSpeed = Math.PI * 1.45;
    this.zoneHalf = 0.38;
    this.targetAngle = 0;
    this.round = 0;
    this.maxRounds = 5;
    this.successCount = 0;
    this.cooldown = 0;
    this.pressLatch = false;
    this.ringPulse = 0;
  }

  _triggerHit() {
    if (!this.running || this._ended || this.cooldown > 0) return;
    const diff = Math.abs(normalizeAngle(this.needleAngle - this.targetAngle));
    const cx = this.w / 2;
    const cy = this.h * 0.56;

    if (diff <= this.zoneHalf) {
      const isPerfect = diff <= this.zoneHalf * 0.42;
      this.successCount++;
      this.score += isPerfect ? 150 : 100;
      this.ringPulse = 1;
      this._spawnParticles(cx, cy, isPerfect ? 18 : 10, isPerfect ? '#facc15' : '#4ade80', 180);
      this._spawnPopup(cx, cy - 36, isPerfect ? 'PERFECT!' : 'GOOD!', isPerfect ? '#facc15' : '#4ade80');
      if (this.callbacks.onScore) this.callbacks.onScore(this.score);
    } else {
      this._spawnPopup(cx, cy - 36, 'MISS!', '#fb7185');
    }

    this.round++;
    this.cooldown = 0.42;
    this.needleSpeed += 0.32;
    this.zoneHalf = Math.max(0.24, this.zoneHalf - 0.025);
    this.targetAngle = normalizeAngle((Math.random() - 0.5) * Math.PI * 1.6);

    if (this.round >= this.maxRounds) {
      this._end(this.successCount >= 3, this.successCount === this.maxRounds);
    }
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (e && e.code === 'Space' && !e.repeat) {
      this._triggerHit();
    }
  }

  _onTouch(e) {
    super._onTouch(e);
    if (e && e.type === 'touchstart') this._triggerHit();
  }

  _onMouse(e) {
    super._onMouse(e);
    if (e && e.type === 'mousedown') this._triggerHit();
  }

  _update(dt) {
    if (this.ringPulse > 0) this.ringPulse = Math.max(0, this.ringPulse - dt * 2.5);
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return;
    }
    this.needleAngle = normalizeAngle(this.needleAngle + this.needleSpeed * dt);
  }

  _draw() {
    const { w, h } = this;
    const cx = w / 2;
    const cy = h * 0.56;
    const r = Math.min(w, h) * 0.31;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141936');
    bg.addColorStop(1, '#0c0f22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Outer glow pulse
    if (this.ringPulse > 0) {
      ctx.strokeStyle = `rgba(74, 222, 128, ${this.ringPulse * 0.7})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 14 + (1 - this.ringPulse) * 28, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Track
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#262d52';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Target green zone + gold core
    ctx.lineCap = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(cx, cy, r, this.targetAngle - this.zoneHalf, this.targetAngle + this.zoneHalf);
    ctx.stroke();

    ctx.lineWidth = 12;
    ctx.strokeStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx, cy, r, this.targetAngle - this.zoneHalf * 0.38, this.targetAngle + this.zoneHalf * 0.38);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Needle (drawn along angle directly so visual === angle math)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.needleAngle);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0b0e1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r + 12, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Center hub
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();

    // Round pips
    for (let i = 0; i < this.maxRounds; i++) {
      const px = cx - (this.maxRounds - 1) * 14 + i * 28;
      ctx.beginPath();
      ctx.arc(px, 66, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < this.successCount ? '#4ade80' : i < this.round ? '#fb7185' : '#334155';
      ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GREEN ZONE TIMING', cx, 40);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px Be Vietnam Pro, sans-serif';
    ctx.fillText(`Round ${Math.min(this.round + 1, this.maxRounds)} / ${this.maxRounds} · [Space] or Tap`, cx, h - 18);

    this._drawEffects(ctx);
  }
}

/* ========================================================================
 * 3. PUZZLE UNLOCK — Fixed tileSize initialization + glossy comic 3x3
 * ======================================================================== */
class PuzzleUnlock extends BaseMiniGame {
  _init() {
    this.gridSize = 3;
    this.tiles = [];
    this.emptyIndex = 8;
    this.solved = false;
    this.moves = 0;
    this.maxMoves = 60;
    this._computeLayout();
    this._shuffle();
  }

  _computeLayout() {
    const avail = Math.min(this.w * 0.68, this.h - 110);
    this.tileSize = Math.max(48, Math.floor(avail / this.gridSize));
    this.boardX = Math.floor((this.w - this.tileSize * 3) / 2);
    this.boardY = Math.floor(62 + (this.h - 102 - this.tileSize * 3) / 2);
  }

  _resize(w, h) {
    this.w = w;
    this.h = h;
    this._computeLayout();
  }

  _shuffle() {
    this.tiles = [...Array(9).keys()];
    this.emptyIndex = 8;
    // Perform 24 valid random slides so puzzle is ALWAYS solvable & never already solved
    let lastIdx = -1;
    for (let step = 0; step < 24; step++) {
      const ex = this.emptyIndex % 3;
      const ey = Math.floor(this.emptyIndex / 3);
      const neighbors = [];
      if (ex > 0) neighbors.push(this.emptyIndex - 1);
      if (ex < 2) neighbors.push(this.emptyIndex + 1);
      if (ey > 0) neighbors.push(this.emptyIndex - 3);
      if (ey < 2) neighbors.push(this.emptyIndex + 3);
      const choices = neighbors.filter(n => n !== lastIdx);
      const pick = choices[Math.floor(Math.random() * choices.length)] ?? neighbors[0];
      lastIdx = this.emptyIndex;
      [this.tiles[this.emptyIndex], this.tiles[pick]] = [this.tiles[pick], this.tiles[this.emptyIndex]];
      this.emptyIndex = pick;
    }
    if (this._checkSolved()) {
      [this.tiles[this.emptyIndex], this.tiles[this.emptyIndex - 1]] = [this.tiles[this.emptyIndex - 1], this.tiles[this.emptyIndex]];
      this.emptyIndex--;
    }
    this.solved = false;
    this.moves = 0;
  }

  _checkSolved() {
    for (let i = 0; i < 9; i++) {
      if (this.tiles[i] !== i) return false;
    }
    return true;
  }

  _trySlide(tileIndex) {
    if (this.solved || this._ended || tileIndex < 0 || tileIndex > 8) return false;
    const tx = tileIndex % 3;
    const ty = Math.floor(tileIndex / 3);
    const ex = this.emptyIndex % 3;
    const ey = Math.floor(this.emptyIndex / 3);
    if (Math.abs(tx - ex) + Math.abs(ty - ey) !== 1) return false;

    [this.tiles[this.emptyIndex], this.tiles[tileIndex]] = [this.tiles[tileIndex], this.tiles[this.emptyIndex]];
    this.emptyIndex = tileIndex;
    this.moves++;
    this.score = Math.max(0, 300 - this.moves * 4);
    if (this.callbacks.onScore) this.callbacks.onScore(this.score);

    const px = this.boardX + ex * this.tileSize + this.tileSize / 2;
    const py = this.boardY + ey * this.tileSize + this.tileSize / 2;
    this._spawnParticles(px, py, 5, '#38bdf8', 90);

    if (this._checkSolved()) {
      this.solved = true;
      this._spawnPopup(this.w / 2, this.h / 2, 'UNLOCKED!', '#4ade80');
      this._end(true, this.moves <= 28);
    } else if (this.moves >= this.maxMoves) {
      this._end(false, false);
    }
    return true;
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (this.solved || !e) return;
    const ex = this.emptyIndex % 3;
    const ey = Math.floor(this.emptyIndex / 3);
    const dirs = {
      ArrowUp: [0, 1], KeyW: [0, 1],
      ArrowDown: [0, -1], KeyS: [0, -1],
      ArrowLeft: [1, 0], KeyA: [1, 0],
      ArrowRight: [-1, 0], KeyD: [-1, 0]
    };
    const d = dirs[e.code];
    if (d) {
      const tx = ex + d[0];
      const ty = ey + d[1];
      if (tx >= 0 && tx < 3 && ty >= 0 && ty < 3) {
        this._trySlide(ty * 3 + tx);
      }
    }
  }

  _handlePointer(clientX, clientY) {
    if (!this.canvas || !this.canvas.getBoundingClientRect) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const gx = Math.floor((x - this.boardX) / this.tileSize);
    const gy = Math.floor((y - this.boardY) / this.tileSize);
    if (gx >= 0 && gx < 3 && gy >= 0 && gy < 3) {
      this._trySlide(gy * 3 + gx);
    }
  }

  _onTouch(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.type === 'touchstart' && e.touches && e.touches[0]) {
      this._handlePointer(e.touches[0].clientX, e.touches[0].clientY);
    }
  }

  _onMouse(e) {
    if (e && e.type === 'mousedown') {
      this._handlePointer(e.clientX, e.clientY);
    }
  }

  _draw() {
    const { w, h } = this;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141936');
    bg.addColorStop(1, '#0b0e1d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Board frame
    const boardSize = this.tileSize * 3;
    drawRoundedRect(ctx, this.boardX - 8, this.boardY - 8, boardSize + 16, boardSize + 16, 14);
    ctx.fillStyle = '#0f1329';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.stroke();

    const palette = ['#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fb7185', '#fb923c', '#facc15', '#4ade80'];

    for (let i = 0; i < 9; i++) {
      const val = this.tiles[i];
      if (val === 8) continue;
      const dx = this.boardX + (i % 3) * this.tileSize + 3;
      const dy = this.boardY + Math.floor(i / 3) * this.tileSize + 3;
      const s = this.tileSize - 6;
      const inPlace = val === i;

      drawRoundedRect(ctx, dx, dy, s, s, 10);
      ctx.fillStyle = palette[val % palette.length];
      ctx.fill();
      ctx.lineWidth = inPlace ? 3 : 2;
      ctx.strokeStyle = inPlace ? '#ffffff' : '#0b0e1d';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${Math.floor(s * 0.42)}px Fredoka, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val + 1), dx + s / 2, dy + s / 2 + 1);
    }

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px Fredoka, sans-serif';
    ctx.fillText('PUZZLE UNLOCK (1 → 8)', w / 2, 34);

    ctx.fillStyle = '#facc15';
    ctx.font = '700 14px Be Vietnam Pro, sans-serif';
    ctx.fillText(`Moves: ${this.moves} / ${this.maxMoves}`, w / 2, h - 18);

    this._drawEffects(ctx);
  }
}

/* ========================================================================
 * 4. RHYTHM CATCHER — Fixed laneKeys collision with BaseMiniGame.keys Set!
 * ======================================================================== */
class RhythmCatcher extends BaseMiniGame {
  _init() {
    this.lanes = 4;
    this.laneKeys = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
    this.laneLabels = ['D', 'F', 'J', 'K'];
    this.laneColors = ['#38bdf8', '#c084fc', '#facc15', '#ff4fa3'];
    this.laneFlash = [0, 0, 0, 0];
    this.notes = [];
    this.spawnTimer = 0.45;
    this.noteSpeed = 240;
    this.hitLineY = this.h * 0.78;
    this.hits = 0;
    this.misses = 0;
    this.combo = 0;
    this.maxNotes = 18;
    this.spawned = 0;
  }

  _resize(w, h) {
    this.w = w;
    this.h = h;
    this.hitLineY = h * 0.78;
  }

  _pressLane(laneIdx) {
    if (!this.running || this._ended || laneIdx < 0 || laneIdx >= this.lanes) return;
    this.laneFlash[laneIdx] = 1;
    const laneW = this.w / this.lanes;
    const x = laneIdx * laneW + laneW / 2;

    let best = null;
    let bestDist = Infinity;
    for (const n of this.notes) {
      if (n.lane === laneIdx && !n.hit && !n.missed) {
        const d = Math.abs(n.y - this.hitLineY);
        if (d < bestDist) {
          bestDist = d;
          best = n;
        }
      }
    }

    if (best && bestDist <= 46) {
      best.hit = true;
      this.hits++;
      this.combo++;
      const isPerfect = bestDist <= 18;
      this.score += (isPerfect ? 120 : 80) + Math.min(40, this.combo * 4);
      if (this.callbacks.onScore) this.callbacks.onScore(this.score);
      this._spawnParticles(x, this.hitLineY, isPerfect ? 14 : 8, this.laneColors[laneIdx], 150);
      this._spawnPopup(x, this.hitLineY - 26, isPerfect ? 'PERFECT!' : 'GOOD!', isPerfect ? '#4ade80' : '#facc15');
    } else {
      this.combo = 0;
    }
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (!e || e.repeat) return;
    const idx = this.laneKeys.indexOf(e.code);
    if (idx >= 0) this._pressLane(idx);
  }

  _onTouch(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.type === 'touchstart' && e.touches && e.touches[0] && this.canvas && this.canvas.getBoundingClientRect) {
      const rect = this.canvas.getBoundingClientRect();
      const laneIdx = Math.floor(((e.touches[0].clientX - rect.left) / rect.width) * this.lanes);
      this._pressLane(laneIdx);
    }
  }

  _onMouse(e) {
    if (e && e.type === 'mousedown' && this.canvas && this.canvas.getBoundingClientRect) {
      const rect = this.canvas.getBoundingClientRect();
      const laneIdx = Math.floor(((e.clientX - rect.left) / rect.width) * this.lanes);
      this._pressLane(laneIdx);
    }
  }

  _update(dt) {
    for (let i = 0; i < this.lanes; i++) {
      if (this.laneFlash[i] > 0) this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 5);
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spawned < this.maxNotes) {
      this.notes.push({ lane: Math.floor(Math.random() * this.lanes), y: -24, hit: false, missed: false });
      this.spawned++;
      this.spawnTimer = 0.5 + Math.random() * 0.35;
    }

    const laneW = this.w / this.lanes;
    for (const note of this.notes) {
      if (note.hit || note.missed) continue;
      note.y += this.noteSpeed * dt;
      if (note.y > this.hitLineY + 52) {
        note.missed = true;
        this.misses++;
        this.combo = 0;
        this._spawnPopup(note.lane * laneW + laneW / 2, this.hitLineY - 12, 'MISS', '#fb7185');
      }
    }

    this.notes = this.notes.filter(n => !n.hit && !n.missed);

    if (this.spawned >= this.maxNotes && this.notes.length === 0) {
      this._end(this.hits >= Math.ceil(this.maxNotes * 0.55), this.misses === 0);
    }
  }

  _draw() {
    const { w, h } = this;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0c0f22';
    ctx.fillRect(0, 0, w, h);

    const laneW = w / this.lanes;
    for (let i = 0; i < this.lanes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#151936' : '#11142c';
      ctx.fillRect(i * laneW, 0, laneW, h);

      if (this.laneFlash[i] > 0) {
        ctx.fillStyle = this.laneColors[i];
        ctx.globalAlpha = this.laneFlash[i] * 0.25;
        ctx.fillRect(i * laneW, 0, laneW, h);
        ctx.globalAlpha = 1;
      }

      // Target ring on hit line
      const cx = i * laneW + laneW / 2;
      ctx.strokeStyle = this.laneColors[i];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, this.hitLineY, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '800 16px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.laneLabels[i], cx, h - 18);
    }

    // Hit line
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, this.hitLineY);
    ctx.lineTo(w, this.hitLineY);
    ctx.stroke();

    // Notes
    for (const note of this.notes) {
      const cx = note.lane * laneW + laneW / 2;
      const col = this.laneColors[note.lane];
      ctx.fillStyle = col;
      ctx.strokeStyle = '#0b0e1d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, note.y, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0b0e1d';
      ctx.font = '800 14px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.laneLabels[note.lane], cx, note.y);
    }
    ctx.textBaseline = 'alphabetic';

    // Top HUD
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`RHYTHM CATCHER · Hits ${this.hits}/${this.maxNotes} · Miss ${this.misses}`, w / 2, 30);

    this._drawEffects(ctx);
  }
}

/* ========================================================================
 * 5. MASH CLASH — Anti-repeat comic power mash
 * ======================================================================== */
class MashClash extends BaseMiniGame {
  _init() {
    this.targetTaps = 48;
    this.taps = 0;
    this.maxTime = 8;
    this.shake = 0;
  }

  _registerTap() {
    if (!this.running || this._ended) return;
    this.taps++;
    this.score = this.taps * 10;
    this.shake = 1;
    if (this.callbacks.onScore) this.callbacks.onScore(this.score);
    this._spawnParticles(this.w / 2, this.h * 0.52, 6, Math.random() > 0.5 ? '#facc15' : '#ff4fa3', 180);
    if (this.taps >= Math.ceil(this.targetTaps * 1.25)) {
      this._end(true, true);
    }
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (e && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) {
      this._registerTap();
    }
  }

  _onTouch(e) {
    super._onTouch(e);
    if (e && e.type === 'touchstart') this._registerTap();
  }

  _onMouse(e) {
    super._onMouse(e);
    if (e && e.type === 'mousedown') this._registerTap();
  }

  _update(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 6);
    if (this.time >= this.maxTime) {
      this._end(this.taps >= this.targetTaps, this.taps >= Math.ceil(this.targetTaps * 1.25));
    }
  }

  _draw() {
    const { w, h } = this;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const sx = (Math.random() - 0.5) * 8 * this.shake;
    const sy = (Math.random() - 0.5) * 8 * this.shake;

    ctx.save();
    ctx.translate(sx, sy);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1236');
    bg.addColorStop(1, '#0c0f22');
    ctx.fillStyle = bg;
    ctx.fillRect(-10, -10, w + 20, h + 20);

    const progress = Math.min(1, this.taps / this.targetTaps);
    const barW = Math.min(460, w * 0.78);
    const barH = 38;
    const barX = (w - barW) / 2;
    const barY = h * 0.5;

    // Bar frame
    drawRoundedRect(ctx, barX, barY, barW, barH, 19);
    ctx.fillStyle = '#1e2442';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b0e1d';
    ctx.stroke();

    if (progress > 0) {
      drawRoundedRect(ctx, barX + 3, barY + 3, Math.max(16, (barW - 6) * progress), barH - 6, 16);
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#fb7185');
      grad.addColorStop(0.5, '#facc15');
      grad.addColorStop(1, '#4ade80');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 28px Fredoka, sans-serif';
    ctx.fillText('MASH CLASH!', w / 2, 54);

    ctx.fillStyle = '#facc15';
    ctx.font = '800 24px Fredoka, sans-serif';
    ctx.fillText(`${this.taps} / ${this.targetTaps} TAPS`, w / 2, barY - 22);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 20px Fredoka, sans-serif';
    ctx.fillText(`${Math.ceil(Math.max(0, this.maxTime - this.time))}s LEFT`, w / 2, barY + barH + 40);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px Be Vietnam Pro, sans-serif';
    ctx.fillText('Mash [Space] / [Enter] / Tap rapidly!', w / 2, h - 22);

    this._drawEffects(ctx);
    ctx.restore();
  }
}

/* ========================================================================
 * 6. LOCKPICK DIAL — Aligned angle math + smooth mouse/key aiming
 * ======================================================================== */
class LockpickDial extends BaseMiniGame {
  _init() {
    this.targetAngle = normalizeAngle((Math.random() - 0.5) * Math.PI * 1.4);
    this.pickAngle = 0;
    this.tension = 0;
    this.maxTension = 100;
    this.unlocked = false;
    this.attempts = 0;
    this.maxAttempts = 3;
    this.pinsHit = 0;
  }

  _tryUnlock() {
    if (!this.running || this._ended || this.unlocked) return;
    const diff = Math.abs(normalizeAngle(this.pickAngle - this.targetAngle));
    const cx = this.w / 2;
    const cy = this.h * 0.52;

    if (diff <= 0.34) {
      const gain = Math.round(38 + (0.34 - diff) * 90);
      this.tension = Math.min(this.maxTension, this.tension + gain);
      this.pinsHit++;
      this.score += gain * 2;
      if (this.callbacks.onScore) this.callbacks.onScore(this.score);
      this._spawnParticles(cx, cy, 16, '#4ade80', 170);
      this._spawnPopup(cx, cy - 30, 'CLICK!', '#4ade80');
      this.targetAngle = normalizeAngle((Math.random() - 0.5) * Math.PI * 1.6);

      if (this.tension >= this.maxTension) {
        this.unlocked = true;
        this._end(true, this.attempts === 0);
      }
    } else {
      this.attempts++;
      this.tension = Math.max(0, this.tension - 15);
      this._spawnParticles(cx, cy, 10, '#fb7185', 130);
      this._spawnPopup(cx, cy - 30, 'JAMMED!', '#fb7185');
      if (this.attempts >= this.maxAttempts) {
        this._end(false, false);
      }
    }
  }

  _update(dt) {
    if (this.unlocked || this._ended) return;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) {
      this.pickAngle = normalizeAngle(this.pickAngle - 2.4 * dt);
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) {
      this.pickAngle = normalizeAngle(this.pickAngle + 2.4 * dt);
    }
  }

  _aimAtPointer(clientX, clientY) {
    if (!this.canvas || !this.canvas.getBoundingClientRect) return;
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height * 0.52;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    // Matches draw() where pick tip points along +X rotated by pickAngle
    this.pickAngle = normalizeAngle(Math.atan2(y - cy, x - cx));
  }

  _onKeyDown(e) {
    super._onKeyDown(e);
    if (!e || this.unlocked) return;
    if (e.code === 'Space' && !e.repeat) {
      this._tryUnlock();
    }
  }

  _onTouch(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.touches && e.touches[0]) {
      this._aimAtPointer(e.touches[0].clientX, e.touches[0].clientY);
    }
    if (e && e.type === 'touchend') this._tryUnlock();
  }

  _onMouse(e) {
    if (!e) return;
    if (e.type === 'mousemove' || e.type === 'mousedown') {
      this._aimAtPointer(e.clientX, e.clientY);
    }
    if (e.type === 'mouseup') this._tryUnlock();
  }

  _draw() {
    const { w, h } = this;
    const cx = w / 2;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.28;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141936');
    bg.addColorStop(1, '#0b0e1d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const diff = Math.abs(normalizeAngle(this.pickAngle - this.targetAngle));
    const closeness = Math.max(0, 1 - diff / 0.9);

    // Metallic lock ring
    ctx.fillStyle = '#1e2442';
    ctx.strokeStyle = closeness > 0.65 ? '#4ade80' : '#475569';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sweet-spot glow arc (subtle cue when close)
    if (closeness > 0.2) {
      ctx.save();
      ctx.strokeStyle = `rgba(74, 222, 128, ${0.2 + closeness * 0.7})`;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 14, this.targetAngle - 0.34, this.targetAngle + 0.34);
      ctx.stroke();
      ctx.restore();
    }

    // Dial tick marks
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.strokeStyle = i % 4 === 0 ? '#facc15' : '#475569';
      ctx.lineWidth = i % 4 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
      ctx.lineTo(cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2));
      ctx.stroke();
    }

    // Pick pointer (+X axis rotated by pickAngle)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.pickAngle);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r + 24, 0);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(r + 24, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center keyhole
    ctx.fillStyle = '#0b0e1d';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();

    // Tension progress bar
    const barW = Math.min(260, w * 0.65);
    const barX = (w - barW) / 2;
    const barY = h - 46;
    drawRoundedRect(ctx, barX, barY, barW, 14, 7);
    ctx.fillStyle = '#1e2442';
    ctx.fill();
    if (this.tension > 0) {
      drawRoundedRect(ctx, barX, barY, Math.max(12, barW * (this.tension / this.maxTension)), 14, 7);
      ctx.fillStyle = '#4ade80';
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px Fredoka, sans-serif';
    ctx.fillText('LOCKPICK DIAL', w / 2, 34);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px Be Vietnam Pro, sans-serif';
    ctx.fillText(`Attempts Left: ${this.maxAttempts - this.attempts} · ←/→ or Aim · [Space]/Click`, w / 2, h - 14);

    this._drawEffects(ctx);
  }
}

/* ========================================================================
 * REGISTRY
 * ======================================================================== */
const GAME_CLASSES = {
  dino_runner: DinoRunner,
  green_zone_timing: GreenZoneTiming,
  puzzle_unlock: PuzzleUnlock,
  rhythm_catcher: RhythmCatcher,
  mash_clash: MashClash,
  lockpick_dial: LockpickDial
};

const GAME_META = {
  dino_runner: {
    label: 'Dino Runner',
    title: '🦖 DINO RUNNER',
    desc: 'Jump over obstacles and survive the timeline!',
    hint: 'Survive 14 seconds to win!',
    controls: '[Space] / [↑] / Tap = Jump'
  },
  green_zone_timing: {
    label: 'Green Zone Timing',
    title: '🎯 GREEN ZONE TIMING',
    desc: 'Stop the needle inside the green arc.',
    hint: 'Hit 3 out of 5 rounds to win.',
    controls: '[Space] / Tap = Stop Needle'
  },
  puzzle_unlock: {
    label: 'Puzzle Unlock',
    title: '🧩 PUZZLE UNLOCK',
    desc: 'Slide the numbered tiles into order (1 → 8).',
    hint: 'Click/Tap adjacent tiles or use Arrow/WASD keys.',
    controls: 'Click / Tap / Arrows = Slide Tile'
  },
  rhythm_catcher: {
    label: 'Rhythm Catcher',
    title: '🎵 RHYTHM CATCHER',
    desc: 'Catch falling notes as they cross the green ring.',
    hint: 'Hit at least 55% of notes on beat.',
    controls: 'D / F / J / K or Tap Lane'
  },
  mash_clash: {
    label: 'Mash Clash',
    title: '💥 MASH CLASH',
    desc: 'Fill the power meter before time runs out!',
    hint: '48 taps in 8 seconds.',
    controls: '[Space] / [Enter] / Tap = Mash'
  },
  lockpick_dial: {
    label: 'Lockpick Dial',
    title: '🔐 LOCKPICK DIAL',
    desc: 'Find the glowing sweet spot and lock the pins.',
    hint: 'Fill tension to 100% within 3 misses.',
    controls: '←/→ or Aim · [Space]/Click = Pick'
  }
};

export default MiniGameView;
export { GAME_CLASSES, GAME_META, normalizeAngle };
