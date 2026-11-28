(() => {
  const RAMP = " .,:;-~=+*oO#%@";
  const RAMP_MAX = RAMP.length - 1;
  const RAMP_LOOKUP = Object.create(null);
  for (let i = 0; i < RAMP.length; i++) {
    RAMP_LOOKUP[RAMP[i]] = i;
  }

  const pieces = Array.isArray(window.MUSE_GALLERY) ? [...window.MUSE_GALLERY] : [];

  const galleryGrid = document.getElementById("gallery-grid");
  const modeButtons = document.querySelectorAll("[data-mode-btn]");
  const rippleToggleBtn = document.getElementById("toggle-ripples");
  const soundToggleBtn = document.getElementById("toggle-sound");
  const yearEl = document.getElementById("year");

  // Lightbox elements
  const lightbox = document.getElementById("lightbox");
  const lightboxMeta = document.getElementById("lightbox-meta");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxSubtitle = document.getElementById("lightbox-subtitle");
  const lightboxArt = document.getElementById("lightbox-art");
  const copyAsciiBtn = document.getElementById("copy-ascii");
  const downloadAsciiBtn = document.getElementById("download-ascii");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");

  // Studio elements
  const studioModal = document.getElementById("studio-modal");
  const openStudioBtn = document.getElementById("open-studio");
  const studioFile = document.getElementById("studio-file");
  const studioWidth = document.getElementById("studio-width");
  const studioWidthVal = document.getElementById("studio-width-val");
  const studioContrast = document.getElementById("studio-contrast");
  const studioContrastVal = document.getElementById("studio-contrast-val");
  const studioEmpty = document.getElementById("studio-empty");
  const studioPreview = document.getElementById("studio-preview");
  const studioAddBtn = document.getElementById("studio-add");
  const studioCopyBtn = document.getElementById("studio-copy");

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const savedRipples = localStorage.getItem("muse-ripples");
  const savedSound = localStorage.getItem("muse-sound");

  let currentMode = localStorage.getItem("muse-mode") || "color";
  let ripplesEnabled = savedRipples !== null ? savedRipples === "true" : !prefersReducedMotion;
  let soundEnabled = savedSound !== null ? savedSound === "true" : true;
  let activeIndex = -1;
  let studioImage = null;
  let studioResult = null;

  const gallerySurfaces = [];
  let lightboxSurface = null;
  let studioSurface = null;

  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) * 0.5;

    if (max === min) {
      return { h: 0, s: 0, l };
    }

    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === rn) {
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    return { h: h * 60, s, l };
  }

  // Melodic formant synthesizer: sings "worm" at a pitch mapped to the hovered pixel's color (HSL)
  class ColorRippleSynth {
    constructor() {
      // Vocal-range D major pentatonic (A2 -> B4) so F1/F2/F3 "worm" formants stay crisp & clear
      this.scaleMidi = [45, 47, 50, 52, 54, 57, 59, 62, 64, 66, 69, 71];
      this.ctx = null;
      this.master = null;
      this.dryBus = null;
      this.wetBus = null;
      this.lastNoteTime = 0;
      this.lastScaleIndex = -1;
    }

    _ensureContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.006;
        compressor.release.value = 0.2;

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 0.82;

        this.wetBus = this.ctx.createGain();
        this.wetBus.gain.value = 0.34;

        const reverb = this.ctx.createConvolver();
        reverb.buffer = this._createReverbImpulse(1.45, 2.9);

        this.dryBus.connect(compressor);
        this.wetBus.connect(reverb);
        reverb.connect(compressor);
        compressor.connect(this.master);
        this.master.connect(this.ctx.destination);
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx.state === "running";
    }

    unlock() {
      if (!soundEnabled) return;
      this._ensureContext();
    }

    _createReverbImpulse(duration, decay) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * duration);
      const impulse = this.ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const env = Math.pow(1 - i / length, decay);
          const white = Math.random() * 2 - 1;
          lp = lp * 0.65 + white * 0.35;
          data[i] = lp * env;
        }
      }
      return impulse;
    }

    _midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    _colorToScaleIndex(r, g, b) {
      const { h, s, l } = rgbToHsl(r, g, b);
      // Lightness selects the vocal register; hue selects the pentatonic note degree
      const register = l < 0.34 ? 0 : l < 0.67 ? 1 : 2;
      const degree =
        s < 0.08
          ? Math.min(4, Math.floor(l * 5))
          : Math.floor(((h + 18) % 360) / 72);
      const index = clamp(register * 4 + degree, 0, this.scaleMidi.length - 1);
      return { index, h, s, l };
    }

    _triggerVoice(freq, { startTime, duration, gain, saturation, lightness, pan, isDrop }) {
      const ctx = this.ctx;
      const t0 = startTime;
      // Phoneme timing for "wor-my" (/w/ -> /ɜː/ -> /r/ -> /m/ -> /i/)
      const tW = t0 + duration * 0.13;
      const tEr = t0 + duration * 0.36;
      const tR = t0 + duration * 0.49;
      const tM = t0 + duration * 0.58;
      const tMRel = t0 + duration * 0.66;
      const tEe = t0 + duration * 0.72;
      const tEnd = t0 + duration;

      // Glottal pulse source (sawtooth) with natural singing vibrato
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      const startPitch = isDrop ? freq * 0.94 : freq * 0.97;
      osc.frequency.setValueAtTime(startPitch, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, tW);

      const vibrato = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vibrato.frequency.value = 5.4;
      vibGain.gain.setValueAtTime(0, t0);
      vibGain.gain.linearRampToValueAtTime(freq * 0.006, tEr);
      vibrato.connect(vibGain);
      vibGain.connect(osc.frequency);

      // Glottal spectral tilt: high enough to let /i/ ("ee") F2/F3 shine clearly
      const tilt = ctx.createBiquadFilter();
      tilt.type = "lowpass";
      tilt.frequency.setValueAtTime(3400 + saturation * 1200 + lightness * 600, t0);
      tilt.Q.value = 0.7;
      osc.connect(tilt);

      // Three parallel vocal-tract formant filters shaping "w — er — r — m — ee"
      const f1 = ctx.createBiquadFilter();
      const f2 = ctx.createBiquadFilter();
      const f3 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f2.type = "bandpass";
      f3.type = "bandpass";
      f1.Q.value = 5.2;
      f2.Q.value = 7.4;
      f3.Q.value = 9.0;

      // F1: /w/ 280 -> /ɜː/ 495 -> /r/ 455 -> /m/ 260 -> /i/ 290 Hz
      f1.frequency.setValueAtTime(280, t0);
      f1.frequency.linearRampToValueAtTime(495, tW);
      f1.frequency.linearRampToValueAtTime(455, tR);
      f1.frequency.linearRampToValueAtTime(260, tM);
      f1.frequency.setValueAtTime(260, tMRel);
      f1.frequency.linearRampToValueAtTime(290, tEe);

      // F2: /w/ 610 -> /ɜː/ 1350 -> /r/ 1220 -> /m/ 900 -> /i/ 2280 Hz (bright "ee")
      f2.frequency.setValueAtTime(610, t0);
      f2.frequency.linearRampToValueAtTime(1350, tW);
      f2.frequency.linearRampToValueAtTime(1220, tR);
      f2.frequency.linearRampToValueAtTime(900, tM);
      f2.frequency.setValueAtTime(900, tMRel);
      f2.frequency.linearRampToValueAtTime(2280, tEe);

      // F3: /w/ 2250 -> /ɜː/ 1700 -> /r/ 1540 (rhotic dip) -> /m/ 2150 -> /i/ 2950 Hz
      f3.frequency.setValueAtTime(2250, t0);
      f3.frequency.linearRampToValueAtTime(1700, tW);
      f3.frequency.linearRampToValueAtTime(1540, tR);
      f3.frequency.linearRampToValueAtTime(2150, tM);
      f3.frequency.setValueAtTime(2150, tMRel);
      f3.frequency.linearRampToValueAtTime(2950, tEe);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const g3 = ctx.createGain();
      const bright = 0.85 + saturation * 0.3;

      g1.gain.setValueAtTime(1.15, t0);
      g1.gain.setValueAtTime(1.05, tR);
      g1.gain.linearRampToValueAtTime(0.95, tM);
      g1.gain.setValueAtTime(0.95, tMRel);
      g1.gain.linearRampToValueAtTime(1.05, tEe);

      g2.gain.setValueAtTime(0.42 * bright, t0);
      g2.gain.linearRampToValueAtTime(0.88 * bright, tW);
      g2.gain.setValueAtTime(0.82 * bright, tR);
      // Lip closure for /m/ dampens upper formants, then opens brightly into /i/
      g2.gain.linearRampToValueAtTime(0.12, tM);
      g2.gain.setValueAtTime(0.12, tMRel);
      g2.gain.linearRampToValueAtTime(0.95 * bright, tEe);

      g3.gain.setValueAtTime(0.22 * bright, t0);
      g3.gain.linearRampToValueAtTime(0.56 * bright, tW);
      g3.gain.linearRampToValueAtTime(0.62 * bright, tR);
      g3.gain.linearRampToValueAtTime(0.05, tM);
      g3.gain.setValueAtTime(0.05, tMRel);
      g3.gain.linearRampToValueAtTime(0.55 * bright, tEe);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gain * 0.72, t0 + 0.025);
      env.gain.linearRampToValueAtTime(gain * 1.05, tW);
      env.gain.linearRampToValueAtTime(gain * 0.9, tR);
      // Brief bilabial dip for /m/, then bloom into sung "-y" (/i/) tail
      env.gain.linearRampToValueAtTime(gain * 0.4, tM);
      env.gain.setValueAtTime(gain * 0.4, tMRel);
      env.gain.linearRampToValueAtTime(gain * 0.88, tEe);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      tilt.connect(f1);
      tilt.connect(f2);
      tilt.connect(f3);
      f1.connect(g1);
      f2.connect(g2);
      f3.connect(g3);
      g1.connect(env);
      g2.connect(env);
      g3.connect(env);

      let outNode = env;
      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(pan, -0.7, 0.7), t0);
        env.connect(panner);
        outNode = panner;
      }

      outNode.connect(this.dryBus);
      outNode.connect(this.wetBus);

      osc.start(t0);
      vibrato.start(t0);
      const stopAt = tEnd + 0.05;
      osc.stop(stopAt);
      vibrato.stop(stopAt);
    }

    playColorNote(r, g, b, { pan = 0, velocity = 0.6, isDrop = false } = {}) {
      if (!soundEnabled || !ripplesEnabled) return;
      if (!this._ensureContext()) return;

      const { index, s, l } = this._colorToScaleIndex(r, g, b);
      const nowMs = performance.now();

      if (!isDrop) {
        const minGap = index === this.lastScaleIndex ? 340 : 180;
        if (nowMs - this.lastNoteTime < minGap) return;
      }

      this.lastNoteTime = nowMs;
      this.lastScaleIndex = index;

      const now = this.ctx.currentTime;
      const rootFreq = this._midiToFreq(this.scaleMidi[index]);
      const baseGain = clamp(0.18 + velocity * 0.16, 0.16, 0.36);

      if (isDrop) {
        // Choral "wormy" chord bloom on click/tap
        this._triggerVoice(rootFreq, {
          startTime: now,
          duration: 0.84,
          gain: baseGain * 1.1,
          saturation: s,
          lightness: l,
          pan,
          isDrop: true,
        });

        const harmIdx = Math.min(this.scaleMidi.length - 1, index + 2);
        if (harmIdx !== index) {
          this._triggerVoice(this._midiToFreq(this.scaleMidi[harmIdx]), {
            startTime: now + 0.05,
            duration: 0.8,
            gain: baseGain * 0.72,
            saturation: s,
            lightness: l,
            pan: pan + 0.15,
            isDrop: false,
          });
        }

        const upperIdx = Math.min(this.scaleMidi.length - 1, index + 4);
        if (upperIdx !== harmIdx) {
          this._triggerVoice(this._midiToFreq(this.scaleMidi[upperIdx]), {
            startTime: now + 0.1,
            duration: 0.76,
            gain: baseGain * 0.52,
            saturation: s,
            lightness: Math.min(1, l + 0.15),
            pan: pan - 0.15,
            isDrop: false,
          });
        }
      } else {
        this._triggerVoice(rootFreq, {
          startTime: now,
          duration: 0.56 + l * 0.12,
          gain: baseGain,
          saturation: s,
          lightness: l,
          pan,
          isDrop: false,
        });
      }
    }
  }

  const rippleSynth = new ColorRippleSynth();

  // Unlock Web Audio on first user gesture anywhere on the page
  const unlockAudio = () => rippleSynth.unlock();
  window.addEventListener("pointerdown", unlockAudio, { capture: true, passive: true });
  window.addEventListener("keydown", unlockAudio, { capture: true, passive: true });

  function preparePieceCache(piece) {
    if (piece._cache) return piece._cache;
    const rows = piece.rows || piece.dark.length;
    const cols = piece.cols || (piece.dark[0] ? piece.dark[0].length : 0);
    const total = rows * cols;
    const darkIdx = new Uint8Array(total);
    const lightIdx = new Uint8Array(total);
    const rgb = piece.colors ? new Uint8Array(total * 3) : null;

    for (let r = 0; r < rows; r++) {
      const dLine = piece.dark[r] || "";
      const lLine = (piece.light && piece.light[r]) || "";
      const cLine = piece.colors ? piece.colors[r] || "" : "";
      const rowOffset = r * cols;

      for (let c = 0; c < cols; c++) {
        const idx = rowOffset + c;
        const dc = dLine[c] || " ";
        const lc = lLine[c] || " ";
        darkIdx[idx] = RAMP_LOOKUP[dc] !== undefined ? RAMP_LOOKUP[dc] : 0;
        lightIdx[idx] = RAMP_LOOKUP[lc] !== undefined ? RAMP_LOOKUP[lc] : 0;

        if (rgb) {
          const ci = c * 3;
          const rHex = parseInt(cLine[ci] || "0", 16);
          const gHex = parseInt(cLine[ci + 1] || "0", 16);
          const bHex = parseInt(cLine[ci + 2] || "0", 16);
          const o = idx * 3;
          rgb[o] = (isNaN(rHex) ? 0 : rHex) * 17;
          rgb[o + 1] = (isNaN(gHex) ? 0 : gHex) * 17;
          rgb[o + 2] = (isNaN(bHex) ? 0 : bHex) * 17;
        }
      }
    }

    piece._cache = { rows, cols, total, darkIdx, lightIdx, rgb };
    return piece._cache;
  }

  function getModeColors(mode) {
    const styles = getComputedStyle(document.body);
    const frameBg = styles.getPropertyValue("--frame-bg").trim() || "#070709";

    if (mode === "amber") {
      return {
        frameBg,
        baseRgb: [255, 179, 71],
        crestRgb: [255, 244, 206],
        troughScale: 0.58,
        glow: "rgba(255, 179, 71, 0.35)",
        isPaper: false,
      };
    }
    if (mode === "paper") {
      return {
        frameBg,
        baseRgb: [24, 23, 21],
        crestRgb: [148, 138, 124],
        troughScale: 0.4,
        glow: null,
        isPaper: true,
      };
    }
    return {
      frameBg,
      baseRgb: [240, 238, 232],
      crestRgb: [255, 253, 248],
      troughScale: 0.62,
      glow: null,
      isPaper: false,
    };
  }

  class AsciiRippleSurface {
    constructor(canvas, piece, mode) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.baseCanvas = document.createElement("canvas");
      this.baseCtx = this.baseCanvas.getContext("2d", { alpha: false });

      this.piece = null;
      this.cache = null;
      this.mode = mode;

      this.cols = 0;
      this.rows = 0;
      this.total = 0;
      this.prev = null;
      this.curr = null;
      this.next = null;
      this.activeCells = null;

      this.fontSize = 7;
      this.fontFamily = "monospace";
      this.fontStr = "7px monospace";
      this.cellW = 4.2;
      this.cellH = 7;
      this.aspect = 1.67;
      this.cssW = 0;
      this.cssH = 0;
      this.dpr = 1;
      this.palette = getModeColors(mode);

      this.rafId = null;
      this.lastPointer = null;
      this.destroyed = false;

      this._onPointerEnter = this._handlePointerEnter.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onPointerLeave = this._handlePointerLeave.bind(this);
      this._tick = this._tick.bind(this);

      this.canvas.addEventListener("pointerenter", this._onPointerEnter);
      this.canvas.addEventListener("pointermove", this._onPointerMove);
      this.canvas.addEventListener("pointerdown", this._onPointerDown);
      this.canvas.addEventListener("pointerleave", this._onPointerLeave);

      if (piece) {
        this.setPiece(piece, mode);
      }
    }

    setPiece(piece, mode = this.mode) {
      this.stopLoop();
      this.piece = piece;
      this.mode = mode;
      this.cache = preparePieceCache(piece);
      this.cols = this.cache.cols;
      this.rows = this.cache.rows;
      this.total = this.cache.total;

      this.prev = new Float32Array(this.total);
      this.curr = new Float32Array(this.total);
      this.next = new Float32Array(this.total);
      this.activeCells = new Int32Array(this.total);
      this.lastPointer = null;

      this.resize();
    }

    setMode(mode) {
      this.mode = mode;
      if (!this.piece) return;
      this.palette = getModeColors(mode);
      this.renderBaseCanvas();
      if (!this.rafId) {
        this.blitBase();
      }
    }

    resize() {
      if (!this.piece || this.destroyed) return;
      const computed = getComputedStyle(this.canvas);
      const fontSize = parseFloat(computed.fontSize);
      if (!fontSize || fontSize <= 0) return;

      this.fontSize = fontSize;
      this.fontFamily =
        computed.fontFamily ||
        '"SF Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      this.fontStr = `${this.fontSize}px ${this.fontFamily}`;

      this.baseCtx.font = this.fontStr;
      const measuredW = this.baseCtx.measureText("M").width || this.fontSize * 0.6;
      this.cellW = measuredW + this.fontSize * 0.02;
      this.cellH = this.fontSize * 1.0;
      this.aspect = this.cellH / this.cellW;

      this.cssW = Math.ceil(this.cols * this.cellW);
      this.cssH = Math.ceil(this.rows * this.cellH);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      const pixelW = Math.max(1, Math.round(this.cssW * this.dpr));
      const pixelH = Math.max(1, Math.round(this.cssH * this.dpr));

      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
      this.canvas.style.width = `${this.cssW}px`;
      this.canvas.style.height = `${this.cssH}px`;

      this.baseCanvas.width = pixelW;
      this.baseCanvas.height = pixelH;

      this.palette = getModeColors(this.mode);
      this.renderBaseCanvas();
      this.blitBase();
    }

    renderBaseCanvas() {
      if (!this.piece || !this.cssW || !this.cssH) return;
      const ctx = this.baseCtx;
      const { cols, rows, darkIdx, lightIdx, rgb } = this.cache;
      const { frameBg, baseRgb, glow, isPaper } = this.palette;
      const useColor = this.mode === "color" && rgb !== null;
      const charIdxArr = isPaper ? lightIdx : darkIdx;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = frameBg;
      ctx.fillRect(0, 0, this.cssW, this.cssH);

      ctx.font = this.fontStr;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";

      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 6;
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      }

      if (!useColor) {
        ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
      }

      for (let r = 0; r < rows; r++) {
        const y = r * this.cellH;
        const rowOffset = r * cols;

        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c;
          const ci = charIdxArr[idx];
          if (ci === 0) continue;

          if (useColor) {
            const o = idx * 3;
            ctx.fillStyle = `rgb(${rgb[o]},${rgb[o + 1]},${rgb[o + 2]})`;
          }
          ctx.fillText(RAMP[ci], c * this.cellW, y);
        }
      }

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
    }

    blitBase() {
      if (!this.cssW || !this.cssH) return;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.drawImage(this.baseCanvas, 0, 0, this.cssW, this.cssH);
    }

    clearWaves() {
      this.stopLoop();
      if (this.prev && this.curr && this.next) {
        this.prev.fill(0);
        this.curr.fill(0);
        this.next.fill(0);
      }
      this.lastPointer = null;
      this.blitBase();
    }

    drop(col, row, strength = 1.2, radius = 2.2) {
      if (!ripplesEnabled || !this.piece || !this.curr) return;
      const { cols, rows, aspect } = this;
      const radCols = Math.ceil(radius * 2.2);
      const radRows = Math.ceil((radius * 2.2) / aspect);
      const minC = Math.max(1, Math.floor(col - radCols));
      const maxC = Math.min(cols - 2, Math.ceil(col + radCols));
      const minR = Math.max(1, Math.floor(row - radRows));
      const maxR = Math.min(rows - 2, Math.ceil(row + radRows));
      const invTwoSigma2 = 1 / (2 * radius * radius);

      for (let r = minR; r <= maxR; r++) {
        const dy = (r - row) * aspect;
        const dy2 = dy * dy;
        const rowOffset = r * cols;
        for (let c = minC; c <= maxC; c++) {
          const dx = c - col;
          const dist2 = dx * dx + dy2;
          const falloff = Math.exp(-dist2 * invTwoSigma2);
          if (falloff > 0.02) {
            const i = rowOffset + c;
            this.curr[i] = clamp(this.curr[i] + strength * falloff, -3.0, 3.0);
          }
        }
      }

      this.startLoop();
    }

    _eventToGrid(e) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      return {
        col: clamp(nx * this.cols, 1, this.cols - 2),
        row: clamp(ny * this.rows, 1, this.rows - 2),
      };
    }

    _sampleColorAt(col, row) {
      if (!this.cache) return null;
      const c = clamp(Math.round(col), 0, this.cols - 1);
      const r = clamp(Math.round(row), 0, this.rows - 1);
      const idx = r * this.cols + c;

      if (this.cache.rgb) {
        const o = idx * 3;
        return [this.cache.rgb[o], this.cache.rgb[o + 1], this.cache.rgb[o + 2]];
      }

      // Fallback for pieces without RGB color data: derive brightness from ASCII ramp density
      const luma = Math.round((this.cache.darkIdx[idx] / RAMP_MAX) * 255);
      return [luma, luma, luma];
    }

    _playAt(col, row, velocity, isDrop) {
      if (!soundEnabled || !ripplesEnabled || !this.piece) return;
      const rgb = this._sampleColorAt(col, row);
      if (!rgb) return;
      const pan = ((col / Math.max(1, this.cols - 1)) * 2 - 1) * 0.65;
      rippleSynth.playColorNote(rgb[0], rgb[1], rgb[2], { pan, velocity, isDrop });
    }

    _handlePointerEnter(e) {
      if (!ripplesEnabled) return;
      const pt = this._eventToGrid(e);
      if (!pt) return;
      this.lastPointer = pt;
      this.drop(pt.col, pt.row, 0.72, 2.3);
      this._playAt(pt.col, pt.row, 0.55, false);
    }

    _handlePointerMove(e) {
      if (!ripplesEnabled) return;
      const pt = this._eventToGrid(e);
      if (!pt) return;

      if (!this.lastPointer) {
        this.lastPointer = pt;
        this.drop(pt.col, pt.row, 0.55, 2.0);
        this._playAt(pt.col, pt.row, 0.45, false);
        return;
      }

      const dx = pt.col - this.lastPointer.col;
      const dy = (pt.row - this.lastPointer.row) * this.aspect;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.45) return;

      const steps = Math.min(8, Math.max(1, Math.ceil(dist / 1.6)));
      const strength = clamp(0.32 + dist * 0.065, 0.36, 0.85);

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const c = this.lastPointer.col + (pt.col - this.lastPointer.col) * t;
        const r = this.lastPointer.row + (pt.row - this.lastPointer.row) * t;
        this.drop(c, r, strength / Math.sqrt(steps), 2.0);
      }

      this._playAt(pt.col, pt.row, clamp(0.3 + dist * 0.06, 0.35, 0.85), false);
      this.lastPointer = pt;
    }

    _handlePointerDown(e) {
      if (!ripplesEnabled) return;
      const pt = this._eventToGrid(e);
      if (!pt) return;
      this.lastPointer = pt;
      this.drop(pt.col, pt.row, 1.9, 2.7);
      this._playAt(pt.col, pt.row, 0.95, true);
    }

    _handlePointerLeave() {
      this.lastPointer = null;
    }

    startLoop() {
      if (this.rafId !== null || this.destroyed) return;
      this.rafId = requestAnimationFrame(this._tick);
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _stepWave() {
      const { cols, rows, prev, curr, next, aspect } = this;
      const invX2 = 1.0;
      const invY2 = 1.0 / (aspect * aspect);
      // CFL-safe wave speed squared for circular propagation in pixel space
      const c2 = 0.34 / (invX2 + invY2);
      const innerDamping = 0.968;
      const edgeDamping = 0.85;

      let maxEnergy = 0;

      for (let r = 1; r < rows - 1; r++) {
        const rowOffset = r * cols;
        const isEdgeRow = r <= 2 || r >= rows - 3;

        for (let c = 1; c < cols - 1; c++) {
          const i = rowOffset + c;
          const center = curr[i];
          const lap =
            (curr[i - 1] + curr[i + 1] - 2 * center) * invX2 +
            (curr[i - cols] + curr[i + cols] - 2 * center) * invY2;

          const damp = isEdgeRow || c <= 2 || c >= cols - 3 ? edgeDamping : innerDamping;
          const val = clamp((2 * center - prev[i] + c2 * lap) * damp, -3.0, 3.0);
          next[i] = val;

          const absVal = val < 0 ? -val : val;
          if (absVal > maxEnergy) maxEnergy = absVal;
        }
      }

      // Rotate buffers without allocating
      this.prev = curr;
      this.curr = next;
      this.next = prev;

      return maxEnergy;
    }

    _renderWaveFrame() {
      const ctx = this.ctx;
      const { cols, rows, darkIdx, lightIdx, rgb } = this.cache;
      const { curr, cellW, cellH, aspect, activeCells } = this;
      const { frameBg, baseRgb, crestRgb, troughScale, glow, isPaper } = this.palette;
      const useColor = this.mode === "color" && rgb !== null;
      const charIdxArr = isPaper ? lightIdx : darkIdx;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.drawImage(this.baseCanvas, 0, 0, this.cssW, this.cssH);

      // Pass 1: find active wave cells and clear their base glyphs cleanly
      let activeCount = 0;
      ctx.fillStyle = frameBg;
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;

      for (let r = 1; r < rows - 1; r++) {
        const rowOffset = r * cols;
        const y = r * cellH;
        for (let c = 1; c < cols - 1; c++) {
          const i = rowOffset + c;
          const h = curr[i];
          const gx = (curr[i + 1] - curr[i - 1]) * 0.5;
          const gy = (curr[i + cols] - curr[i - cols]) * 0.5;

          if (
            (h > 0.015 || h < -0.015) ||
            (gx > 0.015 || gx < -0.015) ||
            (gy > 0.015 || gy < -0.015)
          ) {
            activeCells[activeCount++] = i;
            ctx.fillRect(c * cellW - 0.5, y - 0.5, cellW + 1, cellH + 1);
          }
        }
      }

      if (activeCount === 0) return;

      // Pass 2: draw refracted, specular-shimmered, subtly displaced glyphs
      ctx.font = this.fontStr;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 4;
      }

      const refractX = 3.4;
      const refractY = 3.4 / aspect;

      for (let k = 0; k < activeCount; k++) {
        const i = activeCells[k];
        const r = (i / cols) | 0;
        const c = i - r * cols;

        const h = curr[i];
        const gx = (curr[i + 1] - curr[i - 1]) * 0.5;
        const gy = (curr[i + cols] - curr[i - cols]) * 0.5;

        // Water surface refraction: sample neighbor character along surface normal
        const srcC = clamp(Math.round(c + gx * refractX), 0, cols - 1);
        const srcR = clamp(Math.round(r + gy * refractY), 0, rows - 1);
        const srcIdx = srcR * cols + srcC;

        // Directional water crest lighting
        const light = -gx * 0.78 - gy * 0.78 + h * 0.58;
        const baseCharIdx = charIdxArr[srcIdx];
        const rampShift = isPaper ? Math.round(-light * 3.1) : Math.round(light * 3.1);
        let charIdx = clamp(baseCharIdx + rampShift, 0, RAMP_MAX);

        // Allow subtle shimmer dots on calm dark/empty regions when a bright crest passes
        if (baseCharIdx === 0 && light < 0.22) {
          charIdx = 0;
        }
        if (charIdx === 0) continue;

        let cr, cg, cb;
        if (useColor) {
          const o = srcIdx * 3;
          cr = rgb[o];
          cg = rgb[o + 1];
          cb = rgb[o + 2];
          if (light > 0) {
            const spec = clamp(light * 0.45, 0, 0.72);
            cr = Math.round(cr + (255 - cr) * spec);
            cg = Math.round(cg + (252 - cg) * spec);
            cb = Math.round(cb + (245 - cb) * spec);
          } else {
            const shade = clamp(1 + light * 0.35, 0.55, 1);
            cr = Math.round(cr * shade);
            cg = Math.round(cg * shade);
            cb = Math.round(cb * shade);
          }
        } else if (isPaper) {
          if (light > 0) {
            const lift = clamp(light * 0.55, 0, 0.75);
            cr = Math.round(baseRgb[0] + (crestRgb[0] - baseRgb[0]) * lift);
            cg = Math.round(baseRgb[1] + (crestRgb[1] - baseRgb[1]) * lift);
            cb = Math.round(baseRgb[2] + (crestRgb[2] - baseRgb[2]) * lift);
          } else {
            const deepen = clamp(1 + light * 0.45, troughScale, 1);
            cr = Math.round(baseRgb[0] * deepen);
            cg = Math.round(baseRgb[1] * deepen);
            cb = Math.round(baseRgb[2] * deepen);
          }
        } else {
          if (light > 0) {
            const spec = clamp(light * 0.55, 0, 0.85);
            cr = Math.round(baseRgb[0] + (crestRgb[0] - baseRgb[0]) * spec);
            cg = Math.round(baseRgb[1] + (crestRgb[1] - baseRgb[1]) * spec);
            cb = Math.round(baseRgb[2] + (crestRgb[2] - baseRgb[2]) * spec);
          } else {
            const shade = clamp(1 + light * 0.4, troughScale, 1);
            cr = Math.round(baseRgb[0] * shade);
            cg = Math.round(baseRgb[1] * shade);
            cb = Math.round(baseRgb[2] * shade);
          }
        }

        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        const drawX = c * cellW + gx * cellW * 0.42;
        const drawY = r * cellH + gy * cellH * 0.32;
        ctx.fillText(RAMP[charIdx], drawX, drawY);
      }

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
    }

    _tick() {
      this.rafId = null;
      if (this.destroyed || !ripplesEnabled) return;

      const energy = this._stepWave();
      if (energy < 0.008) {
        this.prev.fill(0);
        this.curr.fill(0);
        this.next.fill(0);
        this.blitBase();
        return;
      }

      this._renderWaveFrame();
      this.rafId = requestAnimationFrame(this._tick);
    }

    destroy() {
      this.destroyed = true;
      this.stopLoop();
      this.canvas.removeEventListener("pointerenter", this._onPointerEnter);
      this.canvas.removeEventListener("pointermove", this._onPointerMove);
      this.canvas.removeEventListener("pointerdown", this._onPointerDown);
      this.canvas.removeEventListener("pointerleave", this._onPointerLeave);
    }
  }

  function getPlainText(piece, mode) {
    return (mode === "paper" ? piece.light : piece.dark).join("\n");
  }

  function destroyGallerySurfaces() {
    while (gallerySurfaces.length > 0) {
      gallerySurfaces.pop().destroy();
    }
  }

  function renderGallery() {
    destroyGallerySurfaces();
    galleryGrid.innerHTML = "";

    pieces.forEach((piece, index) => {
      const article = document.createElement("article");
      article.className = `plate ${piece.orientation || "portrait"}`;
      article.tabIndex = 0;
      article.setAttribute("role", "button");
      article.setAttribute("aria-label", `Inspect ${piece.title}`);

      const frame = document.createElement("div");
      frame.className = "plate-frame";

      const canvas = document.createElement("canvas");
      canvas.className = "ascii-art ascii-canvas plate-art";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `${piece.title} ASCII artwork`);
      frame.appendChild(canvas);

      const caption = document.createElement("div");
      caption.className = "plate-caption";
      caption.innerHTML = `
        <div>
          <span class="plate-numeral">PLATE ${piece.numeral} · ${piece.location || "STUDY"}</span>
          <h2 class="plate-title">${piece.title}</h2>
          <p class="plate-subtitle">${piece.subtitle}</p>
        </div>
        <span class="plate-specs">${piece.cols}×${piece.rows}</span>
      `;

      article.appendChild(frame);
      article.appendChild(caption);

      const open = () => openLightbox(index);
      article.addEventListener("click", open);
      article.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });

      galleryGrid.appendChild(article);
      gallerySurfaces.push(new AsciiRippleSurface(canvas, piece, currentMode));
    });
  }

  function updateRippleToggleUI() {
    if (!rippleToggleBtn) return;
    rippleToggleBtn.classList.toggle("active", ripplesEnabled);
    rippleToggleBtn.setAttribute("aria-pressed", String(ripplesEnabled));
  }

  function setRipplesEnabled(enabled) {
    ripplesEnabled = enabled;
    localStorage.setItem("muse-ripples", String(enabled));
    updateRippleToggleUI();

    if (!enabled) {
      gallerySurfaces.forEach((s) => s.clearWaves());
      if (lightboxSurface) lightboxSurface.clearWaves();
      if (studioSurface) studioSurface.clearWaves();
    } else if (lightboxSurface && !lightbox.hidden) {
      lightboxSurface.drop(lightboxSurface.cols * 0.5, lightboxSurface.rows * 0.5, 1.35, 2.8);
    }
  }

  if (rippleToggleBtn) {
    rippleToggleBtn.addEventListener("click", () => setRipplesEnabled(!ripplesEnabled));
  }

  function updateSoundToggleUI() {
    if (!soundToggleBtn) return;
    soundToggleBtn.classList.toggle("active", soundEnabled);
    soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
  }

  function setSoundEnabled(enabled) {
    soundEnabled = enabled;
    localStorage.setItem("muse-sound", String(enabled));
    updateSoundToggleUI();
    if (enabled) {
      rippleSynth.unlock();
      // Play a gentle confirmation chime on enable
      rippleSynth.playColorNote(229, 184, 135, { pan: 0, velocity: 0.65, isDrop: true });
    }
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", () => setSoundEnabled(!soundEnabled));
  }

  function setMode(mode) {
    currentMode = mode;
    document.body.setAttribute("data-mode", mode);
    localStorage.setItem("muse-mode", mode);
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.modeBtn === mode);
    });

    if (gallerySurfaces.length === 0) {
      renderGallery();
    } else {
      gallerySurfaces.forEach((s) => s.setMode(currentMode));
    }

    if (activeIndex >= 0 && !lightbox.hidden && lightboxSurface) {
      lightboxSurface.setMode(currentMode);
    }
    if (studioResult && !studioModal.hidden && studioSurface) {
      studioSurface.setMode(currentMode);
    }
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.modeBtn));
  });

  // Responsive canvas crispness on window resize
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      gallerySurfaces.forEach((s) => s.resize());
      if (lightboxSurface && !lightbox.hidden) lightboxSurface.resize();
      if (studioSurface && !studioModal.hidden && studioResult) studioSurface.resize();
    }, 100);
  });

  // Lightbox
  function openLightbox(index) {
    activeIndex = (index + pieces.length) % pieces.length;
    const piece = pieces[activeIndex];
    lightboxMeta.textContent = `PLATE ${piece.numeral} · ${piece.cols}×${piece.rows} CHARS`;
    lightboxTitle.textContent = piece.title;
    lightboxSubtitle.textContent = piece.subtitle;
    lightboxArt.setAttribute("aria-label", `${piece.title} full-size ASCII artwork`);

    lightbox.hidden = false;
    document.body.style.overflow = "hidden";

    if (!lightboxSurface) {
      lightboxSurface = new AsciiRippleSurface(lightboxArt, piece, currentMode);
    } else {
      lightboxSurface.setPiece(piece, currentMode);
    }

    if (ripplesEnabled) {
      lightboxSurface.drop(piece.cols * 0.5, piece.rows * 0.5, 1.35, 2.8);
    }
  }

  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
    if (lightboxSurface) {
      lightboxSurface.clearWaves();
    }
  }

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeLightbox);
  });

  prevBtn.addEventListener("click", () => openLightbox(activeIndex - 1));
  nextBtn.addEventListener("click", () => openLightbox(activeIndex + 1));

  copyAsciiBtn.addEventListener("click", async () => {
    if (activeIndex < 0) return;
    const text = getPlainText(pieces[activeIndex], currentMode);
    try {
      await navigator.clipboard.writeText(text);
      const prev = copyAsciiBtn.textContent;
      copyAsciiBtn.textContent = "Copied!";
      setTimeout(() => (copyAsciiBtn.textContent = prev), 1500);
    } catch {
      copyAsciiBtn.textContent = "Copy failed";
    }
  });

  downloadAsciiBtn.addEventListener("click", () => {
    if (activeIndex < 0) return;
    const piece = pieces[activeIndex];
    const blob = new Blob([getPlainText(piece, currentMode)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${piece.id || "ascii-art"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (!lightbox.hidden) {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") openLightbox(activeIndex - 1);
      if (e.key === "ArrowRight") openLightbox(activeIndex + 1);
    } else if (!studioModal.hidden && e.key === "Escape") {
      closeStudio();
    }
  });

  // Local Studio Converter
  function openStudio() {
    studioModal.hidden = false;
    document.body.style.overflow = "hidden";
    if (studioResult && studioSurface) {
      studioSurface.resize();
    }
  }

  function closeStudio() {
    studioModal.hidden = true;
    document.body.style.overflow = "";
    if (studioSurface) {
      studioSurface.clearWaves();
    }
  }

  openStudioBtn.addEventListener("click", openStudio);
  document.querySelectorAll("[data-close-studio]").forEach((el) => {
    el.addEventListener("click", closeStudio);
  });

  function convertImageElement(img, cols, contrast) {
    const charAspect = 0.52;
    const rows = Math.max(12, Math.round(cols * (img.naturalHeight / img.naturalWidth) * charAspect));
    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, cols, rows);
    const { data } = ctx.getImageData(0, 0, cols, rows);

    const lumas = [];
    for (let i = 0; i < data.length; i += 4) {
      lumas.push((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255);
    }
    const sorted = [...lumas].sort((a, b) => a - b);
    const lo = sorted[Math.floor(0.02 * sorted.length)] || 0;
    const hi = sorted[Math.floor(0.98 * sorted.length)] || 1;
    const span = Math.max(0.05, hi - lo);
    const maxIdx = RAMP.length - 1;

    const dark = [];
    const light = [];
    const colors = [];

    for (let y = 0; y < rows; y++) {
      let dLine = "";
      let lLine = "";
      let cLine = "";
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        let norm = (luma - lo) / span;
        norm = Math.max(0, Math.min(1, (norm - 0.5) * contrast + 0.5));
        const di = Math.round(norm * maxIdx);
        dLine += RAMP[di];
        lLine += RAMP[maxIdx - di];
        const rh = Math.min(15, Math.floor((r * 1.06) / 17)).toString(16);
        const gh = Math.min(15, Math.floor((g * 1.06) / 17)).toString(16);
        const bh = Math.min(15, Math.floor((b * 1.06) / 17)).toString(16);
        cLine += rh + gh + bh;
      }
      dark.push(dLine);
      light.push(lLine);
      colors.push(cLine);
    }

    return {
      id: `studio-${Date.now()}`,
      numeral: String(pieces.length + 1),
      title: "Studio Study",
      subtitle: "Converted locally in browser",
      location: "Preview",
      orientation: img.naturalWidth > img.naturalHeight ? "landscape" : "portrait",
      cols,
      rows,
      dark,
      light,
      colors,
    };
  }

  function updateStudioPreview() {
    if (!studioImage) return;
    const cols = Number(studioWidth.value);
    const contrast = Number(studioContrast.value);
    studioResult = convertImageElement(studioImage, cols, contrast);

    if (studioEmpty) studioEmpty.hidden = true;
    studioPreview.hidden = false;

    if (!studioSurface) {
      studioSurface = new AsciiRippleSurface(studioPreview, studioResult, currentMode);
    } else {
      studioSurface.setPiece(studioResult, currentMode);
    }

    studioAddBtn.disabled = false;
    studioCopyBtn.disabled = false;
  }

  studioFile.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      studioImage = img;
      URL.revokeObjectURL(url);
      updateStudioPreview();
    };
    img.src = url;
  });

  studioWidth.addEventListener("input", () => {
    studioWidthVal.textContent = studioWidth.value;
    updateStudioPreview();
  });

  studioContrast.addEventListener("input", () => {
    studioContrastVal.textContent = studioContrast.value;
    updateStudioPreview();
  });

  studioAddBtn.addEventListener("click", () => {
    if (!studioResult) return;
    pieces.push(studioResult);
    renderGallery();
    closeStudio();
  });

  studioCopyBtn.addEventListener("click", async () => {
    if (!studioResult) return;
    try {
      await navigator.clipboard.writeText(getPlainText(studioResult, currentMode));
      const prev = studioCopyBtn.textContent;
      studioCopyBtn.textContent = "Copied!";
      setTimeout(() => (studioCopyBtn.textContent = prev), 1500);
    } catch {
      studioCopyBtn.textContent = "Copy failed";
    }
  });

  // Initial render
  updateRippleToggleUI();
  updateSoundToggleUI();
  setMode(currentMode);
})();
