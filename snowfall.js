/*! Snowfall.js v1.0.0 - canvas snowfall with procedural six-fold crystals. No dependencies. @author Rakesh Gangani */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Snowfall = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULTS = {
    density: 1,          // multiplier on flake count (set at creation / resize)
    maxFlakes: 500,
    speed: 1,            // fall speed multiplier
    wind: 0.3,           // negative = left, positive = right
    color: '#f2f9ff',
    glow: '#9fd4ff',
    accumulate: true,    // snow piles up at the bottom
    maxPile: 0.22,       // max pile height, as a fraction of container height
    pileColors: ['#ffffff', '#a9c4e8'],
    followPointer: true, // pointer position steers the wind
    clickToGrow: false,  // click drops a large crystal
    shakeKey: null,      // e.g. 'Space' clears the pile
    zIndex: 9999,        // used when covering the whole page
    respectReducedMotion: true,
  };

  const STEP = 4; // width of one snow-pile column
  const rand = (a, b) => a + Math.random() * (b - a);
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

  // One arm with random branches, repeated six times
  function makeCrystal(r, color, glow) {
    const size = Math.ceil(r * 2 + 8);
    const img = document.createElement('canvas');
    const dpr = pixelRatio();
    img.width = img.height = size * dpr;
    const g = img.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(size / 2, size / 2);
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.shadowColor = glow;
    g.shadowBlur = 4;

    const count = Math.floor(rand(2, 5));
    const branches = Array.from({ length: count }, (_, i) => ({
      at: r * (0.25 + 0.65 * (i + rand(0.1, 0.8)) / count),
      len: r * rand(0.12, 0.42),
    }));
    const angle = rand(0.7, 1.1);
    const core = r * rand(0.12, 0.3);
    const line = (x1, y1, x2, y2) => {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    };

    for (let arm = 0; arm < 6; arm++) {
      g.lineWidth = Math.max(0.8, r / 22);
      line(0, 0, r, 0);
      g.lineWidth = Math.max(0.6, r / 34);
      for (const b of branches) {
        const len = Math.min(b.len, (r - b.at) * 1.4);
        for (const side of [-1, 1]) {
          line(b.at, 0, b.at + Math.cos(angle) * len, side * Math.sin(angle) * len);
        }
      }
      line(core, 0, core / 2, core * 0.866);
      g.rotate(Math.PI / 3);
    }
    return { img, size };
  }

  class Snowfall {
    /**
     * @param {Element|string} [target=document.body] element or selector to snow over
     * @param {object} [options] see DEFAULTS
     */
    constructor(target = document.body, options = {}) {
      this.target = typeof target === 'string' ? document.querySelector(target) : target;
      if (!this.target) throw new Error('Snowfall: target not found');
      this.options = { ...DEFAULTS, ...options };
      this.running = false;

      const o = this.options;
      const full = this.target === document.body;
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      // pointer-events: none keeps the page underneath fully clickable
      Object.assign(this.canvas.style, {
        position: full ? 'fixed' : 'absolute',
        left: '0', top: '0', width: '100%', height: '100%',
        pointerEvents: 'none',
        zIndex: full ? String(o.zIndex) : '',
      });
      this._oldPosition = this.target.style.position;
      if (!full && getComputedStyle(this.target).position === 'static') {
        this.target.style.position = 'relative';
      }
      this.target.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');

      this.calm = o.respectReducedMotion &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.sprites = Array.from({ length: 24 }, () => makeCrystal(26, o.color, o.glow));
      this.wind = 0;
      this.targetWind = o.wind;
      this.W = this.H = 0;
      this.flakes = [];
      this.crystals = [];
      this.pile = [];

      this._frame = this._frame.bind(this);
      this._abort = new AbortController();
      this._listen(full ? window : this.target);

      this._resize();
      if (window.ResizeObserver) {
        this._observer = new ResizeObserver(() => this._resize());
        this._observer.observe(this.canvas);
      } else {
        window.addEventListener('resize', () => this._resize(), { signal: this._abort.signal });
      }
      this.start();
    }

    // ---- public API ----
    start() {
      if (this.running || !this.canvas) return this;
      this.running = true;
      this._last = null;
      this._raf = requestAnimationFrame(this._frame);
      return this;
    }

    stop() {
      this.running = false;
      cancelAnimationFrame(this._raf);
      return this;
    }

    setWind(value) {
      this.targetWind = value;
      return this;
    }

    /** Drop a large crystal; coordinates are relative to the target. */
    grow(x = this.W / 2, y = this.H / 2) {
      if (!this.canvas) return this;
      const { color, glow } = this.options;
      const r = rand(40, Math.max(45, Math.min(110, this.W / 7)));
      this.crystals.push({
        s: makeCrystal(r, color, glow), x, y, a: rand(0, 7), age: this.calm ? 1 : 0,
      });
      if (this.crystals.length > 20) this.crystals.shift();
      return this;
    }

    /** Clear the piled snow. */
    shake() {
      this.pile.fill(0);
      return this;
    }

    destroy() {
      if (!this.canvas) return;
      this.stop();
      this._abort.abort();
      if (this._observer) this._observer.disconnect();
      this.canvas.remove();
      if (this.target !== document.body) this.target.style.position = this._oldPosition;
      this.canvas = this.ctx = null;
      this.flakes = this.crystals = this.pile = this.sprites = [];
    }

    // ---- internals ----
    _listen(el) {
      const signal = this._abort.signal;
      const point = e => {
        const b = this.canvas.getBoundingClientRect();
        return [e.clientX - b.left, e.clientY - b.top];
      };
      el.addEventListener('pointermove', e => {
        if (this.options.followPointer && this.W) {
          this.targetWind = (point(e)[0] / this.W - 0.5) * 3;
        }
      }, { signal });
      el.addEventListener('pointerdown', e => {
        if (this.options.clickToGrow) this.grow(...point(e));
      }, { signal });
      window.addEventListener('keydown', e => {
        if (!this.options.shakeKey || e.code !== this.options.shakeKey) return;
        if (e.target.closest && e.target.closest('input,textarea,select,button,[contenteditable]')) return;
        e.preventDefault();
        this.shake();
      }, { signal });
    }

    _resize() {
      const W = this.canvas.clientWidth;
      const H = this.canvas.clientHeight;
      const dpr = pixelRatio();
      if (W === this.W && H === this.H && dpr === this._dpr) return;
      this.W = W; this.H = H; this._dpr = dpr;
      this.canvas.width = W * dpr;
      this.canvas.height = H * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // keep whatever has already piled up
      const old = this.pile;
      this.pile = Array.from({ length: Math.ceil(W / STEP) + 1 }, (_, i) => old[i] || 0);

      const { density, maxFlakes } = this.options;
      let n = Math.min(maxFlakes, Math.floor(W * H / 2800 * density));
      if (this.calm) n = Math.floor(n / 3);
      this.flakes = Array.from({ length: n }, () => this._newFlake(true));
    }

    _newFlake(anywhere) {
      const z = Math.random() ** 2; // depth: mostly far away
      return {
        x: rand(0, this.W),
        y: anywhere ? rand(0, this.H) : rand(-60, -10),
        z,
        r: 1 + z * 11,
        vy: 0.35 + z * 1.6,
        phase: rand(0, 7),
        spin: rand(-0.02, 0.02),
        a: rand(0, 7),
        sprite: z > 0.25 ? this.sprites[Math.floor(rand(0, this.sprites.length))] : null,
      };
    }

    _addSnow(x, amount) {
      if (!this.options.accumulate) return;
      const max = this.H * this.options.maxPile;
      const i = Math.round(x / STEP);
      for (let k = -4; k <= 4; k++) {
        const j = i + k;
        if (j >= 0 && j < this.pile.length && this.pile[j] < max) {
          this.pile[j] += amount * (1 - Math.abs(k) / 5);
        }
      }
    }

    _ground(x) {
      return this.H - (this.pile[Math.round(x / STEP)] || 0);
    }

    _sprite(s, x, y, d, a, alpha) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.drawImage(s.img, -d / 2, -d / 2, d, d);
      ctx.restore();
    }

    _frame(t) {
      if (!this.running) return;
      // dt = 1 at 60fps, so speed is the same on 120Hz screens
      const dt = this._last === null ? 1 : Math.min(3, (t - this._last) / (1000 / 60));
      this._last = t;
      const { ctx, W, H } = this;
      const { speed, color } = this.options;

      ctx.clearRect(0, 0, W, H);
      this.wind += (this.targetWind - this.wind) * 0.02 * dt;

      for (let i = 0; i < this.flakes.length; i++) {
        const f = this.flakes[i];
        f.y += f.vy * speed * dt;
        f.x += (this.wind * (0.4 + f.z * 1.8) + Math.sin(t / 900 + f.phase) * 0.35) * dt;
        f.a += f.spin * dt;
        if (f.x > W + 20) f.x = -20;
        if (f.x < -20) f.x = W + 20;

        if (f.y > this._ground(f.x)) {
          this._addSnow(f.x, f.r * 0.07);
          this.flakes[i] = this._newFlake(false);
          continue;
        }
        if (f.sprite) {
          this._sprite(f.sprite, f.x, f.y, f.r * 2.4, f.a, 0.5 + f.z * 0.5);
        } else {
          ctx.globalAlpha = Math.min(1, 0.3 + f.z * 1.6);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      this.crystals = this.crystals.filter(c => {
        c.age = Math.min(1, c.age + 0.025 * dt);
        c.y += 0.6 * speed * dt;
        c.x += this.wind * 0.5 * dt;
        c.a += 0.004 * dt;
        const d = c.s.size * (1 - (1 - c.age) ** 3);
        this._sprite(c.s, c.x, c.y, d, c.a, 1);
        if (c.y + d / 3 > this._ground(c.x)) { this._addSnow(c.x, 6); return false; }
        return c.x > -150 && c.x < W + 150;
      });

      if (this.options.accumulate) this._drawPile();
      this._raf = requestAnimationFrame(this._frame);
    }

    _drawPile() {
      const { ctx, pile, W, H } = this;
      // let steep heaps slide into their neighbours
      for (let i = 0; i < pile.length - 1; i++) {
        const d = pile[i] - pile[i + 1];
        if (Math.abs(d) > 1.5) { pile[i] -= d * 0.2; pile[i + 1] += d * 0.2; }
      }
      const [top, bottom] = this.options.pileColors;
      const grad = ctx.createLinearGradient(0, H * (1 - this.options.maxPile), 0, H);
      grad.addColorStop(0, top);
      grad.addColorStop(1, bottom);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, H);
      pile.forEach((h, i) => ctx.lineTo(i * STEP, H - h));
      ctx.lineTo(W, H);
      ctx.fill();
    }
  }

  return Snowfall;
});
