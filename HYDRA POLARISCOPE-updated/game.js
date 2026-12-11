/* ============================================================================
 * G1413: HYDRA POLARISCOPE
 * Complete 2D HTML5 Canvas Logic Puzzle Engine
 * ============================================================================ */

const GAME_STATES = {
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  INSTRUCTIONS: 'INSTRUCTIONS',
  SETTINGS: 'SETTINGS',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
};

const STORAGE_KEY = 'hydra_polariscope_save_v1';
const AUDIO_STORAGE_KEY = 'hydra_polariscope_audio_v1';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function normalizeAngle(deg) {
  let a = deg % 360;
  if (a < 0) a += 360;
  return Math.round(a);
}

function shortestAngleDiff(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  return Math.abs(diff);
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/* ----------------------------------------------------------------------------
 * CLASS: SoundManager
 * Procedural Web Audio API synthesizer for SFX & ambient aqueduct music
 * -------------------------------------------------------------------------- */
class SoundManager {
  constructor() {
    this.sfxEnabled = true;
    this.musicEnabled = true;
    this.volume = 0.65;
    this.ctx = null;
    this.musicTimer = null;
    this.lastRotateSound = 0;
    this.noteIndex = 0;
    this.loadSettings();
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.sfxEnabled === 'boolean') this.sfxEnabled = d.sfxEnabled;
        if (typeof d.musicEnabled === 'boolean') this.musicEnabled = d.musicEnabled;
        if (typeof d.volume === 'number') this.volume = clamp(d.volume, 0, 1);
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  saveSettings() {
    try {
      localStorage.setItem(
        AUDIO_STORAGE_KEY,
        JSON.stringify({
          sfxEnabled: this.sfxEnabled,
          musicEnabled: this.musicEnabled,
          volume: this.volume,
        })
      );
    } catch (e) {
      // Ignore storage errors
    }
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    if (!this.sfxEnabled || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const peak = gainVal * this.volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playRotate() {
    const now = performance.now();
    if (now - this.lastRotateSound < 65) return;
    this.lastRotateSound = now;
    this.playTone(320, 0.045, 'triangle', 0.06);
  }

  playGate() {
    this.playTone(150, 0.09, 'sawtooth', 0.08);
    this.playTone(220, 0.11, 'triangle', 0.09, 0.04);
  }

  playAlignSuccess() {
    this.playTone(523.25, 0.18, 'sine', 0.13, 0);
    this.playTone(659.25, 0.22, 'sine', 0.13, 0.07);
    this.playTone(783.99, 0.3, 'triangle', 0.12, 0.14);
  }

  playAlignFail() {
    this.playTone(190, 0.18, 'sawtooth', 0.11, 0);
    this.playTone(145, 0.24, 'sawtooth', 0.11, 0.09);
  }

  playLevelComplete() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.playTone(n, 0.28, 'triangle', 0.14, i * 0.09));
  }

  playVictory() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => this.playTone(n, 0.42, 'sine', 0.15, i * 0.11));
  }

  startMusic() {
    if (this.musicTimer || !this.musicEnabled) return;
    const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled || this.volume <= 0) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = scale[this.noteIndex % scale.length];
      this.noteIndex = (this.noteIndex + 2) % scale.length;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.032 * this.volume, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.65);
    }, 1350);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  toggleAllSound() {
    const next = !(this.sfxEnabled || this.musicEnabled);
    this.sfxEnabled = next;
    this.musicEnabled = next;
    if (!next) this.stopMusic();
    else this.startMusic();
    this.saveSettings();
    return next;
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Player
 * Tracks selection, interaction state, unlocked levels, and completion records
 * -------------------------------------------------------------------------- */
class Player {
  constructor() {
    this.selectedFilterIndex = 0;
    this.draggingFilter = null;
    this.dragOffsetAngle = 0;
    this.lives = 3;
    this.score = 0;
    this.unlockedLevel = 1;
    this.completedLevels = {};
    this.loadProgress();
  }

  loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.unlockedLevel === 'number') {
          this.unlockedLevel = clamp(data.unlockedLevel, 1, 5);
        }
        if (data.completedLevels && typeof data.completedLevels === 'object') {
          this.completedLevels = data.completedLevels;
        }
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          unlockedLevel: this.unlockedLevel,
          completedLevels: this.completedLevels,
        })
      );
    } catch (e) {
      // Ignore storage errors
    }
  }

  resetProgress() {
    this.unlockedLevel = 1;
    this.completedLevels = {};
    this.saveProgress();
  }

  markLevelComplete(levelId, timeRemaining, levelScore = 0) {
    const prev = this.completedLevels[levelId] || {};
    this.completedLevels[levelId] = {
      completed: true,
      bestTime: Math.max(timeRemaining || 0, prev.bestTime || 0),
      bestScore: Math.max(levelScore || 0, prev.bestScore || 0),
    };
    if (levelId >= this.unlockedLevel && levelId < 5) {
      this.unlockedLevel = levelId + 1;
    }
    this.saveProgress();
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Filter
 * Interactive rotating circular cross-filter (0-360 deg, optional limits)
 * -------------------------------------------------------------------------- */
class Filter {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.radius = cfg.radius || 46;
    this.angle = normalizeAngle(cfg.initialAngle ?? 0);
    this.targetAngle = normalizeAngle(cfg.targetAngle ?? 0);
    this.tolerance = cfg.tolerance ?? 8;
    this.minAngle = cfg.minAngle ?? null; // Optional restricted rotation window
    this.maxAngle = cfg.maxAngle ?? null;
    this.confirmed = false;
    this.scoredAligned = false;
    this.flashTimer = 0;
    this.flashSuccess = false;
  }

  setAngle(newDeg) {
    let a = normalizeAngle(newDeg);
    if (this.minAngle !== null && this.maxAngle !== null) {
      // Clamp within restricted arc [minAngle, maxAngle]
      if (a < this.minAngle || a > this.maxAngle) {
        const dMin = shortestAngleDiff(a, this.minAngle);
        const dMax = shortestAngleDiff(a, this.maxAngle);
        a = dMin <= dMax ? this.minAngle : this.maxAngle;
      }
    }
    this.angle = a;
    if (!this.isAligned()) {
      this.confirmed = false;
    }
  }

  rotateBy(deltaDeg) {
    this.setAngle(this.angle + deltaDeg);
  }

  isAligned() {
    return shortestAngleDiff(this.angle, this.targetAngle) <= this.tolerance;
  }

  getMatchScore() {
    const diff = shortestAngleDiff(this.angle, this.targetAngle);
    if (diff <= this.tolerance) return 1.0;
    return clamp(1 - (diff - this.tolerance) / 70, 0, 0.92);
  }

  confirm() {
    this.flashTimer = 0.6;
    if (this.isAligned()) {
      this.angle = this.targetAngle;
      this.confirmed = true;
      this.flashSuccess = true;
      return true;
    } else {
      this.confirmed = false;
      this.flashSuccess = false;
      return false;
    }
  }

  hitTest(mx, my) {
    return dist(mx, my, this.x, this.y) <= this.radius + 10;
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
  }

  draw(ctx, isSelected, time) {
    ctx.save();
    ctx.translate(this.x, this.y);

    const aligned = this.isAligned();
    const match = this.getMatchScore();

    // Restricted window arc if applicable
    if (this.minAngle !== null && this.maxAngle !== null) {
      ctx.save();
      ctx.beginPath();
      const startRad = ((this.minAngle - 90) * Math.PI) / 180;
      const endRad = ((this.maxAngle - 90) * Math.PI) / 180;
      ctx.arc(0, 0, this.radius + 11, startRad, endRad);
      ctx.strokeStyle = 'rgba(245, 200, 92, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Mechanical stone stops
      [startRad, endRad].forEach((rad) => {
        ctx.beginPath();
        ctx.arc(
          Math.cos(rad) * (this.radius + 11),
          Math.sin(rad) * (this.radius + 11),
          4.5,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
      });
      ctx.restore();
    }

    // Selection halo
    if (isSelected) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 5);
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = aligned
        ? `rgba(52, 211, 153, ${0.7 * pulse})`
        : `rgba(103, 232, 249, ${0.85 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Rotating outer mechanical gear teeth
    ctx.save();
    ctx.rotate((this.angle * Math.PI) / 180);
    const teeth = 16;
    ctx.fillStyle = aligned ? 'rgba(52, 211, 153, 0.35)' : 'rgba(245, 200, 92, 0.28)';
    for (let i = 0; i < teeth; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / teeth);
      ctx.fillRect(-3.5, -this.radius - 5, 7, 7);
      ctx.restore();
    }
    ctx.restore();

    // Outer brass/stone housing
    const outerGrad = ctx.createRadialGradient(0, 0, this.radius * 0.2, 0, 0, this.radius);
    outerGrad.addColorStop(0, 'rgba(10, 46, 74, 0.72)');
    outerGrad.addColorStop(0.75, 'rgba(6, 28, 48, 0.85)');
    outerGrad.addColorStop(1, 'rgba(14, 58, 92, 0.95)');

    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = outerGrad;
    ctx.fill();

    // Rim color based on alignment
    ctx.lineWidth = 3;
    if (this.flashTimer > 0) {
      ctx.strokeStyle = this.flashSuccess ? '#34d399' : '#f87171';
    } else if (aligned) {
      ctx.strokeStyle = '#34d399';
    } else if (match > 0.65) {
      ctx.strokeStyle = '#f5c85c';
    } else {
      ctx.strokeStyle = '#64748b';
    }
    ctx.stroke();

    // Degree tick marks
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const inner = deg % 45 === 0 ? this.radius - 9 : this.radius - 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * inner, Math.sin(rad) * inner);
      ctx.lineTo(Math.cos(rad) * (this.radius - 2), Math.sin(rad) * (this.radius - 2));
      ctx.strokeStyle = deg % 90 === 0 ? 'rgba(245, 200, 92, 0.8)' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = deg % 45 === 0 ? 1.8 : 1;
      ctx.stroke();
    }

    // Rotating cross-filter lens
    ctx.save();
    ctx.rotate((this.angle * Math.PI) / 180);

    // Polarizing grid lines
    ctx.beginPath();
    ctx.arc(0, 0, this.radius - 11, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = aligned
      ? 'rgba(103, 232, 249, 0.55)'
      : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    for (let x = -this.radius; x <= this.radius; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -this.radius);
      ctx.lineTo(x, this.radius);
      ctx.stroke();
    }

    // Primary cross-axis
    ctx.strokeStyle = aligned ? '#67e8f9' : '#f5c85c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -(this.radius - 10));
    ctx.lineTo(0, this.radius - 10);
    ctx.moveTo(-(this.radius - 10), 0);
    ctx.lineTo(this.radius - 10, 0);
    ctx.stroke();

    // Direction pointer needle (top = 0 deg)
    ctx.beginPath();
    ctx.moveTo(0, -(this.radius - 4));
    ctx.lineTo(-6, -(this.radius - 16));
    ctx.lineTo(6, -(this.radius - 16));
    ctx.closePath();
    ctx.fillStyle = aligned ? '#34d399' : '#f5c85c';
    ctx.fill();

    ctx.restore();

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#072238';
    ctx.fill();
    ctx.strokeStyle = aligned ? '#34d399' : '#94a3b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Label & angle readout
    ctx.fillStyle = '#e2f1ff';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.id, 0, 0.5);

    ctx.fillStyle = aligned ? '#6ee7b7' : '#fde68a';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillText(`${this.angle}°`, 0, this.radius + 20);

    if (this.confirmed && aligned) {
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.fillText('LOCKED', 0, -this.radius - 14);
    }

    ctx.restore();
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Polarizer
 * Manages the polariscope array of Filter nodes and computes aggregate match
 * -------------------------------------------------------------------------- */
class Polarizer {
  constructor(filterConfigs) {
    this.filters = filterConfigs.map((c) => new Filter(c));
  }

  getFilterById(id) {
    return this.filters.find((f) => f.id === id);
  }

  getOverallMatchPercent() {
    if (this.filters.length === 0) return 100;
    const sum = this.filters.reduce((acc, f) => acc + f.getMatchScore(), 0);
    return Math.round((sum / this.filters.length) * 100);
  }

  allAligned() {
    return this.filters.every((f) => f.isAligned());
  }

  update(dt) {
    this.filters.forEach((f) => f.update(dt));
  }

  draw(ctx, selectedIndex, time) {
    // Draw subtle optical beam links between adjacent filters
    if (this.filters.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      this.filters.forEach((f, idx) => {
        if (idx === 0) ctx.moveTo(f.x, f.y);
        else ctx.lineTo(f.x, f.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    this.filters.forEach((f, idx) => {
      f.draw(ctx, idx === selectedIndex, time);
    });
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Bridge
 * Transparent glass bridge containing hidden stress-line patterns
 * -------------------------------------------------------------------------- */
class Bridge {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.width = cfg.width || 160;
    this.height = cfg.height || 58;
    this.angle = cfg.angle || 0;
    this.pattern = cfg.pattern || 'diagonal'; // diagonal, crosshatch, chevron, radial, wave
    this.linkedFilterIds = cfg.linkedFilterIds || [];
    this.scoredAligned = false;
  }

  getMatchRatio(polarizer) {
    if (this.linkedFilterIds.length === 0) return 1;
    let total = 0;
    for (const id of this.linkedFilterIds) {
      const f = polarizer.getFilterById(id);
      if (f) total += f.getMatchScore();
    }
    return total / this.linkedFilterIds.length;
  }

  isAligned(polarizer) {
    return this.linkedFilterIds.every((id) => {
      const f = polarizer.getFilterById(id);
      return f && f.isAligned();
    });
  }

  draw(ctx, polarizer, time) {
    const ratio = this.getMatchRatio(polarizer);
    const aligned = this.isAligned(polarizer);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate((this.angle * Math.PI) / 180);

    const hw = this.width / 2;
    const hh = this.height / 2;

    // Glass bridge deck
    const glassGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    glassGrad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    glassGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.28)');
    glassGrad.addColorStop(1, 'rgba(20, 184, 166, 0.18)');

    ctx.fillStyle = glassGrad;
    ctx.strokeStyle = aligned
      ? '#67e8f9'
      : ratio > 0.65
      ? 'rgba(245, 200, 92, 0.7)'
      : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = aligned ? 2.6 : 1.6;

    ctx.beginPath();
    ctx.roundRect(-hw, -hh, this.width, this.height, 8);
    ctx.fill();
    ctx.stroke();

    // Stone aqueduct abutments at ends
    ctx.fillStyle = '#1e3a52';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-hw - 8, -hh - 3, 12, this.height + 6);
    ctx.strokeRect(-hw - 8, -hh - 3, 12, this.height + 6);
    ctx.fillRect(hw - 4, -hh - 3, 12, this.height + 6);
    ctx.strokeRect(hw - 4, -hh - 3, 12, this.height + 6);

    // Clip to glass interior for stress lines
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-hw + 3, -hh + 3, this.width - 6, this.height - 6, 5);
    ctx.clip();

    // Hidden stress lines reveal smoothly as ratio increases
    const visibility = clamp((ratio - 0.35) / 0.65, 0.08, 1);
    const glowAlpha = aligned ? 0.95 : visibility * 0.78;
    ctx.strokeStyle = aligned
      ? `rgba(103, 232, 249, ${glowAlpha})`
      : ratio > 0.7
      ? `rgba(245, 200, 92, ${glowAlpha})`
      : `rgba(148, 163, 184, ${0.18 + visibility * 0.25})`;
    ctx.lineWidth = aligned ? 2.4 : 1.5;

    if (aligned) {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10 + 4 * Math.sin(time * 4);
    }

    this.drawPattern(ctx, hw, hh, time, aligned);
    ctx.restore();

    // Bridge status tag
    ctx.fillStyle = aligned ? '#6ee7b7' : '#cbd5e1';
    ctx.font = 'bold 10px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${this.id} [${this.linkedFilterIds.join('+')}] ${aligned ? '✓' : Math.round(ratio * 100) + '%'}`,
      0,
      hh + 14
    );

    ctx.restore();
  }

  drawPattern(ctx, hw, hh, time, aligned) {
    const step = 18;
    ctx.beginPath();
    if (this.pattern === 'diagonal') {
      for (let x = -hw - 40; x < hw + 40; x += step) {
        ctx.moveTo(x, -hh);
        ctx.lineTo(x + 34, hh);
      }
    } else if (this.pattern === 'crosshatch') {
      for (let x = -hw - 40; x < hw + 40; x += step) {
        ctx.moveTo(x, -hh);
        ctx.lineTo(x + 28, hh);
        ctx.moveTo(x + 28, -hh);
        ctx.lineTo(x, hh);
      }
    } else if (this.pattern === 'chevron') {
      for (let x = -hw - 20; x < hw + 20; x += step) {
        ctx.moveTo(x, -hh);
        ctx.lineTo(x + 14, 0);
        ctx.lineTo(x, hh);
      }
    } else if (this.pattern === 'wave') {
      for (let row = -1; row <= 1; row++) {
        const baseY = row * 12;
        for (let x = -hw; x <= hw; x += 6) {
          const y = baseY + Math.sin(x * 0.08 + (aligned ? time * 3 : 0)) * 6;
          if (x === -hw) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
    } else if (this.pattern === 'radial') {
      for (let r = 10; r < hw; r += 14) {
        ctx.moveTo(r, 0);
        ctx.arc(0, 0, r, 0, Math.PI * 2);
      }
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, hh);
    }
    ctx.stroke();
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Floodgate
 * Mechanical floodgate lock (can be OPEN or SILTED/BLOCKED)
 * -------------------------------------------------------------------------- */
class Floodgate {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.silted = Boolean(cfg.silted);
    this.siltHitsRequired = cfg.siltHitsRequired || 2;
    this.siltHits = this.silted ? this.siltHitsRequired : 0;
    this.requiredBridgeId = cfg.requiredBridgeId || null;
    this.isTimedLock = Boolean(cfg.isTimedLock);
    this.lockDuration = cfg.lockDuration || 28;
    this.lockTimer = 0;
    this.radius = 22;
    this.isExitLock = Boolean(cfg.isExitLock);
    this.exitReady = false;
  }

  isOpen() {
    return !this.silted;
  }

  hitTest(mx, my) {
    return dist(mx, my, this.x, this.y) <= this.radius + 8;
  }

  update(dt) {
    if (this.isTimedLock && !this.silted && this.lockTimer > 0) {
      this.lockTimer -= dt;
      if (this.lockTimer <= 0) {
        this.lockTimer = 0;
        this.silted = true;
        this.siltHits = 1;
      }
    }
  }

  interact(bridges, polarizer) {
    if (this.isExitLock) {
      return this.exitReady ? 'EXIT_TRIGGERED' : 'EXIT_LOCKED';
    }
    if (this.requiredBridgeId && bridges && polarizer) {
      const b = bridges.find((br) => br.id === this.requiredBridgeId);
      if (b && !b.isAligned(polarizer)) {
        return 'BRIDGE_REQUIRED';
      }
    }
    if (this.silted) {
      this.siltHits--;
      if (this.siltHits <= 0) {
        this.silted = false;
        if (this.isTimedLock) {
          this.lockTimer = this.lockDuration;
        }
        return 'CLEARED';
      }
      return 'SCRUBBED';
    }
    return 'ALREADY_OPEN';
  }

  draw(ctx, time, bridges, polarizer) {
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.isExitLock) {
      const pulse = this.exitReady ? 0.65 + 0.35 * Math.sin(time * 6) : 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fillStyle = this.exitReady
        ? `rgba(245, 200, 92, ${0.28 * pulse})`
        : 'rgba(15, 35, 58, 0.85)';
      ctx.fill();
      ctx.strokeStyle = this.exitReady ? '#fde68a' : '#64748b';
      ctx.lineWidth = this.exitReady ? 3 : 2;
      ctx.stroke();

      ctx.fillStyle = this.exitReady ? '#fde68a' : '#94a3b8';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.exitReady ? 'EXIT LOCK' : 'LOCKED', 0, 3);
      if (this.exitReady) {
        ctx.fillStyle = '#67e8f9';
        ctx.fillText('CLICK TO HARMONIZE', 0, 42);
      }
      ctx.restore();
      return;
    }

    const reqLocked =
      this.requiredBridgeId &&
      bridges &&
      polarizer &&
      !bridges.find((b) => b.id === this.requiredBridgeId)?.isAligned(polarizer);

    // Timed lock countdown ring
    if (this.isTimedLock && !this.silted && this.lockTimer > 0) {
      const pct = clamp(this.lockTimer / this.lockDuration, 0, 1);
      ctx.beginPath();
      ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.strokeStyle = this.lockTimer < 7 ? '#f87171' : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Mechanical floodgate frame
    ctx.beginPath();
    ctx.roundRect(-20, -16, 40, 32, 6);
    ctx.fillStyle = reqLocked ? '#3b1c26' : this.silted ? '#452c1e' : '#0f3b57';
    ctx.fill();
    ctx.strokeStyle = reqLocked ? '#fb7185' : this.silted ? '#f59e0b' : '#34d399';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Gate bars
    ctx.strokeStyle = reqLocked ? '#fb7185' : this.silted ? '#d97706' : '#67e8f9';
    ctx.lineWidth = 2;
    if (this.silted) {
      for (let x = -12; x <= 12; x += 8) {
        ctx.beginPath();
        ctx.moveTo(x, -12);
        ctx.lineTo(x, 12);
        ctx.stroke();
      }
      ctx.fillStyle = reqLocked ? '#fda4af' : '#fde68a';
      ctx.font = 'bold 9.5px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        reqLocked ? `REQ ${this.requiredBridgeId}` : `SILT (${this.siltHits})`,
        0,
        -22
      );
    } else {
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.lineTo(14, -8);
      ctx.moveTo(-14, 8);
      ctx.lineTo(14, 8);
      ctx.stroke();
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 9.5px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.isTimedLock ? `OPEN ${Math.ceil(this.lockTimer)}s` : 'OPEN',
        0,
        -22
      );
    }

    ctx.restore();
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: Canal
 * Aqueduct channel segments & clickable direction gates
 * -------------------------------------------------------------------------- */
class Canal {
  constructor(cfg) {
    this.id = cfg.id;
    this.points = cfg.points; // [{x, y}, ...]
    this.from = cfg.from;
    this.toLeft = cfg.toLeft || null;
    this.toRight = cfg.toRight || null;
    this.visualFrom = cfg.visualFrom || null;
    this.visualSide = cfg.visualSide || null;
    this.floodgateId = cfg.floodgateId || null;
    this.flowSpeed = cfg.flowSpeed || 1.0;
    this.blocked = Boolean(cfg.blocked);
    this.flowAmount = 0; // 0..1 computed each frame
    this.gate = cfg.gate || null;
    // gate: { x, y, options: [{label, left, right}], index: 0 }
  }

  getGateSplit() {
    if (!this.gate) return { left: 1, right: 0 };
    return this.gate.options[this.gate.index];
  }

  cycleGate() {
    if (!this.gate) return false;
    this.gate.index = (this.gate.index + 1) % this.gate.options.length;
    return true;
  }

  hitTestGate(mx, my) {
    if (!this.gate) return false;
    return dist(mx, my, this.gate.x, this.gate.y) <= 26;
  }

  draw(ctx, time) {
    if (this.points.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Stone channel bed
    ctx.beginPath();
    this.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#0c2740';
    ctx.lineWidth = 22;
    ctx.stroke();

    ctx.strokeStyle = '#1e4a6e';
    ctx.lineWidth = 18;
    ctx.stroke();

    // Flowing water fill proportional to flowAmount
    if (this.blocked) {
      // Blocked ancient stone rubble obstacle
      ctx.beginPath();
      this.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(120, 65, 45, 0.75)';
      ctx.lineWidth = 10;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (this.flowAmount > 0.01) {
      ctx.beginPath();
      this.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = `rgba(20, 184, 166, ${0.35 + this.flowAmount * 0.55})`;
      ctx.lineWidth = 4 + this.flowAmount * 9;
      ctx.stroke();

      // Animated current streaks
      ctx.beginPath();
      this.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = `rgba(103, 232, 249, ${0.4 + this.flowAmount * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 14]);
      ctx.lineDashOffset = -time * (45 + this.flowAmount * 75) * this.flowSpeed;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Draw direction gate if present
    if (this.gate) {
      const opt = this.getGateSplit();
      ctx.save();
      ctx.translate(this.gate.x, this.gate.y);

      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#09253d';
      ctx.fill();
      ctx.strokeStyle = '#f5c85c';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Split indicator bar
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opt.label, 0, 0);

      ctx.fillStyle = '#93c5fd';
      ctx.font = 'bold 9px Segoe UI, sans-serif';
      ctx.fillText('GATE', 0, 29);

      ctx.restore();
    }
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: OutputChute
 * Left & Right competing output chutes with target ratio & real-time supply
 * -------------------------------------------------------------------------- */
class OutputChute {
  constructor(cfg) {
    this.side = cfg.side; // 'LEFT' or 'RIGHT'
    this.x = cfg.x;
    this.y = cfg.y;
    this.targetPercent = cfg.targetPercent;
    this.tolerance = cfg.tolerance || 5;
    this.currentPercent = 0;
  }

  isBalanced() {
    return Math.abs(this.currentPercent - this.targetPercent) <= this.tolerance;
  }

  draw(ctx, time) {
    const ok = this.isBalanced();
    ctx.save();
    ctx.translate(this.x, this.y);

    // Basin
    ctx.beginPath();
    ctx.roundRect(-64, -30, 128, 60, 10);
    ctx.fillStyle = 'rgba(7, 30, 52, 0.92)';
    ctx.fill();
    ctx.strokeStyle = ok ? '#34d399' : this.side === 'LEFT' ? '#2dd4bf' : '#f5c85c';
    ctx.lineWidth = ok ? 2.8 : 2;
    ctx.stroke();

    // Water level inside basin
    const fillW = clamp(this.currentPercent / 100, 0, 1) * 116;
    ctx.fillStyle =
      this.side === 'LEFT'
        ? 'rgba(45, 212, 191, 0.32)'
        : 'rgba(245, 200, 92, 0.32)';
    ctx.fillRect(-58, -22, fillW, 44);

    // Ripple highlight
    if (ok) {
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.4 + 0.3 * Math.sin(time * 5)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-60, -26, 120, 52);
    }

    ctx.fillStyle = '#e2f1ff';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${this.side} CHUTE`, 0, -9);

    ctx.fillStyle = ok ? '#6ee7b7' : '#fde68a';
    ctx.font = 'bold 14px Segoe UI, sans-serif';
    ctx.fillText(`${Math.round(this.currentPercent)}%`, 0, 10);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Segoe UI, sans-serif';
    ctx.fillText(`Target: ${this.targetPercent}% ±${this.tolerance}%`, 0, 24);

    ctx.restore();
  }
}

/* ----------------------------------------------------------------------------
 * CLASS: WaterFlow
 * Simulates water routing through canals, floodgates, pressure, & particles
 * -------------------------------------------------------------------------- */
class WaterFlow {
  constructor(cfg) {
    this.source = cfg.source; // { x, y }
    this.canals = cfg.canals.map((c) => new Canal(c));
    this.floodgates = (cfg.floodgates || []).map((fg) => new Floodgate(fg));
    this.leftChute = new OutputChute(cfg.leftChute);
    this.rightChute = new OutputChute(cfg.rightChute);
    this.dynamicPressure = Boolean(cfg.dynamicPressure);
    this.baseFlowRate = cfg.baseFlowRate || 120; // L/s
    this.pressureMultiplier = 1.0;
    this.totalFlowDelivered = 0;
    this.overflowHazard = 0; // 0..100
    this.particles = [];
    this.burstParticles = [];
    this.bubbles = [];
  }

  getFloodgateById(id) {
    return this.floodgates.find((fg) => fg.id === id);
  }

  getCanalById(id) {
    return this.canals.find((c) => c.id === id);
  }

  spawnBurst(x, y, color = '#67e8f9') {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 90;
      this.burstParticles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
      });
    }
  }

  simulate(dt, time, hasOverflowHazard = false) {
    // Update timed mechanical floodgates
    this.floodgates.forEach((fg) => fg.update(dt));

    // Dynamic pressure oscillation (used in Levels 4 & 5)
    if (this.dynamicPressure) {
      this.pressureMultiplier = 1.0 + 0.18 * Math.sin(time * 1.15);
    } else {
      this.pressureMultiplier = 1.0;
    }

    // Reset canal flows
    const nodeIncoming = { SOURCE: 1.0 };
    this.canals.forEach((c) => (c.flowAmount = 0));

    let leftTotal = 0;
    let rightTotal = 0;

    // Evaluate canals in topological order (as defined in level config)
    for (const canal of this.canals) {
      if (canal.blocked) {
        canal.flowAmount = 0;
        continue;
      }
      if (!canal.from) {
        if (canal.visualFrom) {
          const parent = this.getCanalById(canal.visualFrom);
          if (parent) {
            const split = parent.getGateSplit();
            const mult =
              canal.visualSide === 'left'
                ? split.left
                : canal.visualSide === 'right'
                ? split.right
                : 1;
            canal.flowAmount = clamp(parent.flowAmount * mult, 0, 1);
          }
        }
        continue;
      }
      let incoming = nodeIncoming[canal.from] || 0;

      // Check floodgate obstacle on this canal
      if (canal.floodgateId) {
        const fg = this.getFloodgateById(canal.floodgateId);
        if (fg && !fg.isOpen()) {
          incoming *= 0.15; // Silted floodgate severely throttles flow
        }
      }

      canal.flowAmount = clamp(incoming, 0, 1);

      if (canal.gate) {
        const split = canal.getGateSplit();
        const lAmt = incoming * split.left;
        const rAmt = incoming * split.right;

        if (canal.toLeft === 'LEFT_CHUTE') leftTotal += lAmt;
        else if (canal.toLeft) nodeIncoming[canal.toLeft] = (nodeIncoming[canal.toLeft] || 0) + lAmt;

        if (canal.toRight === 'RIGHT_CHUTE') rightTotal += rAmt;
        else if (canal.toRight) nodeIncoming[canal.toRight] = (nodeIncoming[canal.toRight] || 0) + rAmt;
      } else {
        if (canal.toLeft === 'LEFT_CHUTE') leftTotal += incoming;
        else if (canal.toLeft) nodeIncoming[canal.toLeft] = (nodeIncoming[canal.toLeft] || 0) + incoming;

        if (canal.toRight === 'RIGHT_CHUTE') rightTotal += incoming;
        else if (canal.toRight) nodeIncoming[canal.toRight] = (nodeIncoming[canal.toRight] || 0) + incoming;
      }
    }

    const deliveredRatio = clamp(leftTotal + rightTotal, 0, 1);
    this.totalFlowDelivered = Math.round(
      this.baseFlowRate * this.pressureMultiplier * deliveredRatio
    );

    if (deliveredRatio > 0.001) {
      this.leftChute.currentPercent = (leftTotal / deliveredRatio) * 100;
      this.rightChute.currentPercent = (rightTotal / deliveredRatio) * 100;
    } else {
      this.leftChute.currentPercent = 0;
      this.rightChute.currentPercent = 0;
    }

    // Overflow hazard builds if flow is severely blocked or chutes are far off target
    let overflowTriggered = false;
    if (hasOverflowHazard) {
      const imbalance = Math.abs(this.leftChute.currentPercent - this.leftChute.targetPercent);
      const severeBlock = deliveredRatio < 0.55;
      if (severeBlock || imbalance > 26) {
        this.overflowHazard = clamp(this.overflowHazard + 7.5 * dt, 0, 100);
        if (this.overflowHazard >= 100) {
          this.overflowHazard = 30;
          overflowTriggered = true;
          this.spawnBurst(this.source.x, this.source.y + 24, '#fb7185');
        }
      } else {
        this.overflowHazard = clamp(this.overflowHazard - 16 * dt, 0, 100);
      }
    } else {
      this.overflowHazard = 0;
    }

    this.updateParticles(dt);
    return overflowTriggered;
  }

  updateParticles(dt) {
    // Spawn flowing water particles along active canals
    if (this.particles.length < 85) {
      const active = this.canals.filter((c) => !c.blocked && c.flowAmount > 0.08);
      if (active.length > 0 && Math.random() < 0.7) {
        const c = active[Math.floor(Math.random() * active.length)];
        this.particles.push({
          canal: c,
          segIndex: 0,
          t: 0,
          speed: (0.85 + c.flowAmount * 0.85) * c.flowSpeed,
          size: 2 + Math.random() * 2.2,
        });
      }
    }

    // Spawn rising bubbles in source & output chutes
    if (this.bubbles.length < 28 && Math.random() < 0.35) {
      const spots = [
        { x: this.source.x + (Math.random() - 0.5) * 90, y: this.source.y + 12 },
        { x: this.leftChute.x + (Math.random() - 0.5) * 80, y: this.leftChute.y + 18 },
        { x: this.rightChute.x + (Math.random() - 0.5) * 80, y: this.rightChute.y + 18 },
      ];
      const s = spots[Math.floor(Math.random() * spots.length)];
      this.bubbles.push({
        x: s.x,
        y: s.y,
        vy: -18 - Math.random() * 18,
        r: 1.5 + Math.random() * 2.5,
        life: 0.7 + Math.random() * 0.6,
      });
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const bb = this.bubbles[i];
      bb.y += bb.vy * dt;
      bb.life -= dt;
      if (bb.life <= 0) this.bubbles.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt * p.speed;
      if (p.t >= 1) {
        p.t = 0;
        p.segIndex++;
        if (p.segIndex >= p.canal.points.length - 1) {
          this.particles.splice(i, 1);
        }
      }
    }

    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) this.burstParticles.splice(i, 1);
    }
  }

  allFloodgatesClear() {
    return this.floodgates.every((fg) => fg.isExitLock || fg.isOpen());
  }

  areChutesBalanced() {
    return (
      this.totalFlowDelivered > this.baseFlowRate * 0.5 &&
      this.leftChute.isBalanced() &&
      this.rightChute.isBalanced()
    );
  }

  draw(ctx, time, bridges, polarizer) {
    // Draw canals
    this.canals.forEach((c) => c.draw(ctx, time));

    // Draw source reservoir
    ctx.save();
    ctx.translate(this.source.x, this.source.y);
    ctx.beginPath();
    ctx.roundRect(-72, -24, 144, 48, 10);
    ctx.fillStyle = '#0a3354';
    ctx.fill();
    ctx.strokeStyle = this.overflowHazard > 55 ? '#fb7185' : this.dynamicPressure ? '#f5c85c' : '#67e8f9';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#e2f1ff';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AQUEDUCT SOURCE', 0, -4);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.fillText(
      this.dynamicPressure
        ? `PRESSURE: ${Math.round(this.pressureMultiplier * 100)}%`
        : 'STEADY FLOW',
      0,
      13
    );

    // Overflow hazard warning bar
    if (this.overflowHazard > 12) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-60, -36, 120, 7);
      ctx.fillStyle = this.overflowHazard > 70 ? '#ef4444' : '#f59e0b';
      ctx.fillRect(-60, -36, 1.2 * this.overflowHazard, 7);
      ctx.fillStyle = '#fda4af';
      ctx.font = 'bold 9px Segoe UI, sans-serif';
      ctx.fillText('OVERFLOW HAZARD', 0, -41);
    }
    ctx.restore();

    // Draw flowing water particles & bubbles
    ctx.save();
    for (const p of this.particles) {
      const pts = p.canal.points;
      const a = pts[p.segIndex];
      const b = pts[p.segIndex + 1];
      if (!a || !b) continue;
      const px = a.x + (b.x - a.x) * p.t;
      const py = a.y + (b.y - a.y) * p.t;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
      ctx.fill();
    }

    for (const bb of this.bubbles) {
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    for (const b of this.burstParticles) {
      ctx.globalAlpha = clamp(b.life / b.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
    }
    ctx.restore();

    // Draw floodgates & chutes
    this.floodgates.forEach((fg) => fg.draw(ctx, time, bridges, polarizer));
    this.leftChute.draw(ctx, time);
    this.rightChute.draw(ctx, time);
  }
}

/* ----------------------------------------------------------------------------
 * FIVE UNIQUE PLAYABLE LEVELS
 * -------------------------------------------------------------------------- */
const LEVELS = [
  // LEVEL 1 – CALM AQUEDUCT
  {
    id: 1,
    name: 'LVL 1 – CALM AQUEDUCT',
    shortDesc: 'Tutorial: 1 glass bridge, 2-node polariscope, 50/50 chute.',
    objective: 'Align F1 (45°) & F2 (135°) to reveal bridge B1, and set Gate to 50/50.',
    timeLimit: 0,
    tutorialHints: [
      'Use W/S or Click to select a filter, A/D or Drag to rotate.',
      'Press SPACE to confirm an aligned filter angle.',
      'Click the central GATE to balance Left & Right chutes to 50% / 50%.',
    ],
    filters: [
      { id: 'F1', x: 350, y: 315, initialAngle: 0, targetAngle: 45, tolerance: 8 },
      { id: 'F2', x: 930, y: 315, initialAngle: 180, targetAngle: 135, tolerance: 8 },
    ],
    bridges: [
      {
        id: 'B1',
        x: 640,
        y: 315,
        width: 240,
        height: 62,
        pattern: 'diagonal',
        linkedFilterIds: ['F1', 'F2'],
      },
    ],
    water: {
      source: { x: 640, y: 112 },
      baseFlowRate: 100,
      dynamicPressure: false,
      leftChute: { side: 'LEFT', x: 380, y: 610, targetPercent: 50, tolerance: 5 },
      rightChute: { side: 'RIGHT', x: 900, y: 610, targetPercent: 50, tolerance: 5 },
      floodgates: [],
      canals: [
        {
          id: 'C_MAIN',
          from: 'SOURCE',
          toLeft: 'J_LEFT',
          toRight: 'J_RIGHT',
          points: [
            { x: 640, y: 136 },
            { x: 640, y: 210 },
          ],
          gate: {
            x: 640,
            y: 210,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '0/100', left: 0.0, right: 1.0 },
            ],
          },
        },
        {
          id: 'C_LEFT',
          from: 'J_LEFT',
          toLeft: 'LEFT_CHUTE',
          points: [
            { x: 640, y: 210 },
            { x: 480, y: 245 },
            { x: 480, y: 460 },
            { x: 380, y: 580 },
          ],
        },
        {
          id: 'C_RIGHT',
          from: 'J_RIGHT',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 210 },
            { x: 800, y: 245 },
            { x: 800, y: 460 },
            { x: 900, y: 580 },
          ],
        },
      ],
    },
  },

  // LEVEL 2 – DUAL CHUTE CHALLENGE
  {
    id: 2,
    name: 'LVL 2 – DUAL CHUTE CHALLENGE',
    shortDesc: '2 glass bridges, 2 independent filters, 60/40 ratio, 120s timer.',
    objective: 'Align B1 (F1: 60°) & B2 (F2: 210°) and route 60% Left / 40% Right.',
    timeLimit: 120,
    filters: [
      { id: 'F1', x: 300, y: 310, initialAngle: 15, targetAngle: 60, tolerance: 7 },
      { id: 'F2', x: 980, y: 310, initialAngle: 300, targetAngle: 210, tolerance: 7 },
    ],
    bridges: [
      {
        id: 'B1',
        x: 470,
        y: 310,
        width: 175,
        height: 56,
        pattern: 'diagonal',
        linkedFilterIds: ['F1'],
      },
      {
        id: 'B2',
        x: 810,
        y: 310,
        width: 175,
        height: 56,
        pattern: 'crosshatch',
        linkedFilterIds: ['F2'],
      },
    ],
    water: {
      source: { x: 640, y: 112 },
      baseFlowRate: 120,
      dynamicPressure: false,
      leftChute: { side: 'LEFT', x: 360, y: 610, targetPercent: 60, tolerance: 5 },
      rightChute: { side: 'RIGHT', x: 920, y: 610, targetPercent: 40, tolerance: 5 },
      floodgates: [],
      canals: [
        {
          id: 'C_TOP',
          from: 'SOURCE',
          toLeft: 'J1',
          toRight: 'J2',
          points: [
            { x: 640, y: 136 },
            { x: 640, y: 205 },
          ],
          gate: {
            x: 640,
            y: 205,
            index: 0,
            options: [
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '80/20', left: 0.8, right: 0.2 },
              { label: '20/80', left: 0.2, right: 0.8 },
            ],
          },
        },
        {
          id: 'C_L_BRANCH',
          from: 'J1',
          toLeft: 'LEFT_CHUTE',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 205 },
            { x: 470, y: 235 },
            { x: 470, y: 425 },
          ],
          gate: {
            x: 470,
            y: 425,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '75/25', left: 0.75, right: 0.25 },
              { label: '50/50', left: 0.5, right: 0.5 },
            ],
          },
        },
        {
          id: 'C_L_OUT',
          from: null,
          visualFrom: 'C_L_BRANCH',
          visualSide: 'left',
          points: [
            { x: 470, y: 425 },
            { x: 360, y: 580 },
          ],
        },
        {
          id: 'C_L_CROSS',
          from: null,
          visualFrom: 'C_L_BRANCH',
          visualSide: 'right',
          points: [
            { x: 470, y: 425 },
            { x: 680, y: 500 },
            { x: 920, y: 580 },
          ],
        },
        {
          id: 'C_R_OUT',
          from: 'J2',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 205 },
            { x: 810, y: 235 },
            { x: 810, y: 440 },
            { x: 920, y: 580 },
          ],
        },
      ],
    },
  },

  // LEVEL 3 – BRAIDED CANAL NETWORK
  {
    id: 3,
    name: 'LVL 3 – BRAIDED CANAL NETWORK',
    shortDesc: '3 filters, 3 bridges, silted & bridge-linked locks, 40/60 ratio.',
    objective: 'Align F1-F3, clear FG1 & FG2 (FG2 requires B2 lit), balance 40/60.',
    timeLimit: 150,
    hasOverflowHazard: true,
    filters: [
      { id: 'F1', x: 245, y: 290, initialAngle: 120, targetAngle: 30, tolerance: 7 },
      { id: 'F2', x: 640, y: 345, initialAngle: 45, targetAngle: 150, tolerance: 7 },
      { id: 'F3', x: 1035, y: 290, initialAngle: 0, targetAngle: 270, tolerance: 7 },
    ],
    bridges: [
      {
        id: 'B1',
        x: 410,
        y: 285,
        width: 150,
        height: 52,
        pattern: 'diagonal',
        linkedFilterIds: ['F1'],
      },
      {
        id: 'B2',
        x: 640,
        y: 245,
        width: 150,
        height: 52,
        pattern: 'crosshatch',
        linkedFilterIds: ['F2'],
      },
      {
        id: 'B3',
        x: 870,
        y: 285,
        width: 150,
        height: 52,
        pattern: 'chevron',
        linkedFilterIds: ['F3'],
      },
    ],
    water: {
      source: { x: 640, y: 110 },
      baseFlowRate: 140,
      dynamicPressure: false,
      leftChute: { side: 'LEFT', x: 350, y: 615, targetPercent: 40, tolerance: 5 },
      rightChute: { side: 'RIGHT', x: 930, y: 615, targetPercent: 60, tolerance: 5 },
      floodgates: [
        { id: 'FG1', x: 450, y: 375, silted: true, siltHitsRequired: 2 },
        { id: 'FG2', x: 830, y: 375, silted: true, siltHitsRequired: 2, requiredBridgeId: 'B2' },
      ],
      canals: [
        {
          id: 'C_BLOCKED_L',
          from: null,
          blocked: true,
          points: [
            { x: 450, y: 235 },
            { x: 265, y: 235 },
            { x: 265, y: 450 },
          ],
        },
        {
          id: 'C_TOP',
          from: 'SOURCE',
          flowSpeed: 1.15,
          toLeft: 'J_L',
          toRight: 'J_R',
          points: [
            { x: 640, y: 134 },
            { x: 640, y: 185 },
          ],
          gate: {
            x: 640,
            y: 185,
            index: 0,
            options: [
              { label: '60/40', left: 0.6, right: 0.4 },
              { label: '80/20', left: 0.8, right: 0.2 },
              { label: '40/60', left: 0.4, right: 0.6 },
            ],
          },
        },
        {
          id: 'C_L_MID',
          from: 'J_L',
          floodgateId: 'FG1',
          toLeft: 'LEFT_CHUTE',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 185 },
            { x: 450, y: 235 },
            { x: 450, y: 450 },
          ],
          gate: {
            x: 450,
            y: 450,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '25/75', left: 0.25, right: 0.75 },
            ],
          },
        },
        {
          id: 'C_L_OUT',
          from: null,
          visualFrom: 'C_L_MID',
          visualSide: 'left',
          points: [
            { x: 450, y: 450 },
            { x: 350, y: 585 },
          ],
        },
        {
          id: 'C_L_BRAID',
          from: null,
          visualFrom: 'C_L_MID',
          visualSide: 'right',
          points: [
            { x: 450, y: 450 },
            { x: 680, y: 525 },
            { x: 930, y: 585 },
          ],
        },
        {
          id: 'C_R_MID',
          from: 'J_R',
          floodgateId: 'FG2',
          toLeft: 'LEFT_CHUTE',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 185 },
            { x: 830, y: 235 },
            { x: 830, y: 450 },
          ],
          gate: {
            x: 830,
            y: 450,
            index: 1,
            options: [
              { label: '0/100', left: 0.0, right: 1.0 },
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '25/75', left: 0.25, right: 0.75 },
            ],
          },
        },
        {
          id: 'C_R_OUT',
          from: null,
          visualFrom: 'C_R_MID',
          visualSide: 'right',
          points: [
            { x: 830, y: 450 },
            { x: 930, y: 585 },
          ],
        },
      ],
    },
  },

  // LEVEL 4 – FLOODGATE MAZE
  {
    id: 4,
    name: 'LVL 4 – FLOODGATE MAZE',
    shortDesc: '4 filters (restricted arcs), dynamic pressure, timed lock, 30/70.',
    objective: 'Align F1-F4, clear 3 floodgates (FG2 req B1, FG3 timed), balance 30/70.',
    timeLimit: 150,
    hasOverflowHazard: true,
    filters: [
      { id: 'F1', x: 210, y: 275, initialAngle: 200, targetAngle: 90, tolerance: 6 },
      {
        id: 'F2',
        x: 470,
        y: 390,
        initialAngle: 40,
        targetAngle: 120,
        tolerance: 6,
        minAngle: 20,
        maxAngle: 180,
      },
      {
        id: 'F3',
        x: 810,
        y: 390,
        initialAngle: 310,
        targetAngle: 240,
        tolerance: 6,
        minAngle: 160,
        maxAngle: 330,
      },
      { id: 'F4', x: 1070, y: 275, initialAngle: 90, targetAngle: 315, tolerance: 6 },
    ],
    bridges: [
      {
        id: 'B1',
        x: 375,
        y: 265,
        width: 148,
        height: 50,
        pattern: 'crosshatch',
        linkedFilterIds: ['F1', 'F2'],
      },
      {
        id: 'B2',
        x: 640,
        y: 270,
        width: 152,
        height: 50,
        pattern: 'chevron',
        linkedFilterIds: ['F2', 'F3'],
      },
      {
        id: 'B3',
        x: 905,
        y: 265,
        width: 148,
        height: 50,
        pattern: 'radial',
        linkedFilterIds: ['F3', 'F4'],
      },
    ],
    water: {
      source: { x: 640, y: 110 },
      baseFlowRate: 160,
      dynamicPressure: true,
      leftChute: { side: 'LEFT', x: 340, y: 615, targetPercent: 30, tolerance: 4 },
      rightChute: { side: 'RIGHT', x: 940, y: 615, targetPercent: 70, tolerance: 4 },
      floodgates: [
        { id: 'FG1', x: 430, y: 340, silted: true, siltHitsRequired: 2 },
        { id: 'FG2', x: 640, y: 365, silted: true, siltHitsRequired: 2, requiredBridgeId: 'B1' },
        { id: 'FG3', x: 850, y: 340, silted: true, siltHitsRequired: 2, isTimedLock: true, lockDuration: 32 },
      ],
      canals: [
        {
          id: 'C_BLOCKED_R',
          from: null,
          blocked: true,
          points: [
            { x: 850, y: 230 },
            { x: 1020, y: 230 },
            { x: 1020, y: 465 },
          ],
        },
        {
          id: 'C_TOP',
          from: 'SOURCE',
          flowSpeed: 1.35,
          toLeft: 'J_L',
          toRight: 'J_R',
          points: [
            { x: 640, y: 134 },
            { x: 640, y: 185 },
          ],
          gate: {
            x: 640,
            y: 185,
            index: 1,
            options: [
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '70/30', left: 0.7, right: 0.3 },
              { label: '30/70', left: 0.3, right: 0.7 },
            ],
          },
        },
        {
          id: 'C_L_MID',
          from: 'J_L',
          floodgateId: 'FG1',
          toLeft: 'LEFT_CHUTE',
          toRight: 'J_MID',
          points: [
            { x: 640, y: 185 },
            { x: 430, y: 230 },
            { x: 430, y: 465 },
          ],
          gate: {
            x: 430,
            y: 465,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '60/40', left: 0.6, right: 0.4 },
              { label: '20/80', left: 0.2, right: 0.8 },
            ],
          },
        },
        {
          id: 'C_L_OUT',
          from: null,
          visualFrom: 'C_L_MID',
          visualSide: 'left',
          points: [
            { x: 430, y: 465 },
            { x: 340, y: 585 },
          ],
        },
        {
          id: 'C_MID_LINK',
          from: 'J_MID',
          floodgateId: 'FG2',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 430, y: 465 },
            { x: 640, y: 465 },
            { x: 640, y: 365 },
            { x: 760, y: 515 },
            { x: 940, y: 585 },
          ],
        },
        {
          id: 'C_R_MID',
          from: 'J_R',
          floodgateId: 'FG3',
          toLeft: 'LEFT_CHUTE',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 185 },
            { x: 850, y: 230 },
            { x: 850, y: 465 },
          ],
          gate: {
            x: 850,
            y: 465,
            index: 1,
            options: [
              { label: '0/100', left: 0.0, right: 1.0 },
              { label: '40/60', left: 0.4, right: 0.6 },
              { label: '20/80', left: 0.2, right: 0.8 },
            ],
          },
        },
        {
          id: 'C_R_OUT',
          from: null,
          visualFrom: 'C_R_MID',
          visualSide: 'right',
          points: [
            { x: 850, y: 465 },
            { x: 940, y: 585 },
          ],
        },
      ],
    },
  },

  // LEVEL 5 – HYDRA MASTER CHALLENGE
  {
    id: 5,
    name: 'LVL 5 – HYDRA MASTER CHALLENGE',
    shortDesc: '5-node array, 4 bridges, timed & linked locks, 55/45 & Exit Lock.',
    objective: 'Align F1-F5, clear silt (FG3 req B2, FG2 timed), balance 55/45 & click Exit Lock.',
    timeLimit: 180,
    hasOverflowHazard: true,
    hasExitMechanism: true,
    filters: [
      { id: 'F1', x: 185, y: 280, initialAngle: 90, targetAngle: 45, tolerance: 6 },
      {
        id: 'F2',
        x: 415,
        y: 385,
        initialAngle: 10,
        targetAngle: 135,
        tolerance: 6,
        minAngle: 0,
        maxAngle: 200,
      },
      { id: 'F3', x: 640, y: 395, initialAngle: 0, targetAngle: 180, tolerance: 6 },
      {
        id: 'F4',
        x: 865,
        y: 385,
        initialAngle: 330,
        targetAngle: 225,
        tolerance: 6,
        minAngle: 150,
        maxAngle: 350,
      },
      { id: 'F5', x: 1095, y: 280, initialAngle: 180, targetAngle: 315, tolerance: 6 },
    ],
    bridges: [
      {
        id: 'B1',
        x: 315,
        y: 265,
        width: 135,
        height: 48,
        pattern: 'diagonal',
        linkedFilterIds: ['F1', 'F2'],
      },
      {
        id: 'B2',
        x: 525,
        y: 265,
        width: 135,
        height: 48,
        pattern: 'crosshatch',
        linkedFilterIds: ['F2', 'F3'],
      },
      {
        id: 'B3',
        x: 755,
        y: 265,
        width: 135,
        height: 48,
        pattern: 'wave',
        linkedFilterIds: ['F3', 'F4'],
      },
      {
        id: 'B4',
        x: 965,
        y: 265,
        width: 135,
        height: 48,
        pattern: 'radial',
        linkedFilterIds: ['F4', 'F5'],
      },
    ],
    water: {
      source: { x: 640, y: 106 },
      baseFlowRate: 180,
      dynamicPressure: true,
      leftChute: { side: 'LEFT', x: 320, y: 615, targetPercent: 55, tolerance: 3 },
      rightChute: { side: 'RIGHT', x: 960, y: 615, targetPercent: 45, tolerance: 3 },
      floodgates: [
        { id: 'FG1', x: 400, y: 325, silted: true, siltHitsRequired: 2 },
        { id: 'FG2', x: 880, y: 325, silted: true, siltHitsRequired: 2, isTimedLock: true, lockDuration: 34 },
        { id: 'FG3', x: 640, y: 495, silted: true, siltHitsRequired: 2, requiredBridgeId: 'B2' },
        { id: 'HYDRA_EXIT', x: 640, y: 615, silted: false, isExitLock: true },
      ],
      canals: [
        {
          id: 'C_BLOCKED_TOP',
          from: null,
          blocked: true,
          points: [
            { x: 400, y: 220 },
            { x: 220, y: 220 },
            { x: 220, y: 465 },
          ],
        },
        {
          id: 'C_TOP',
          from: 'SOURCE',
          flowSpeed: 1.5,
          toLeft: 'J_L',
          toRight: 'J_R',
          points: [
            { x: 640, y: 130 },
            { x: 640, y: 178 },
          ],
          gate: {
            x: 640,
            y: 178,
            index: 1,
            options: [
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '70/30', left: 0.7, right: 0.3 },
              { label: '30/70', left: 0.3, right: 0.7 },
            ],
          },
        },
        {
          id: 'C_L_MID',
          from: 'J_L',
          floodgateId: 'FG1',
          toLeft: 'LEFT_CHUTE',
          toRight: 'J_EQ',
          points: [
            { x: 640, y: 178 },
            { x: 400, y: 220 },
            { x: 400, y: 465 },
          ],
          gate: {
            x: 400,
            y: 465,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '70/30', left: 0.7, right: 0.3 },
              { label: '40/60', left: 0.4, right: 0.6 },
            ],
          },
        },
        {
          id: 'C_L_OUT',
          from: null,
          visualFrom: 'C_L_MID',
          visualSide: 'left',
          points: [
            { x: 400, y: 465 },
            { x: 320, y: 585 },
          ],
        },
        {
          id: 'C_R_MID',
          from: 'J_R',
          floodgateId: 'FG2',
          toLeft: 'J_EQ',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 640, y: 178 },
            { x: 880, y: 220 },
            { x: 880, y: 465 },
          ],
          gate: {
            x: 880,
            y: 465,
            index: 0,
            options: [
              { label: '0/100', left: 0.0, right: 1.0 },
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '25/75', left: 0.25, right: 0.75 },
            ],
          },
        },
        {
          id: 'C_R_OUT',
          from: null,
          visualFrom: 'C_R_MID',
          visualSide: 'right',
          points: [
            { x: 880, y: 465 },
            { x: 960, y: 585 },
          ],
        },
        {
          id: 'C_EQ',
          from: 'J_EQ',
          floodgateId: 'FG3',
          toLeft: 'LEFT_CHUTE',
          toRight: 'RIGHT_CHUTE',
          points: [
            { x: 400, y: 465 },
            { x: 640, y: 525 },
            { x: 880, y: 465 },
          ],
          gate: {
            x: 640,
            y: 525,
            index: 0,
            options: [
              { label: '100/0', left: 1.0, right: 0.0 },
              { label: '50/50', left: 0.5, right: 0.5 },
              { label: '0/100', left: 0.0, right: 1.0 },
            ],
          },
        },
      ],
    },
  },
];

/* ----------------------------------------------------------------------------
 * CLASS: GameEngine
 * Main controller, renderer, input handler, and state machine
 * -------------------------------------------------------------------------- */
class GameEngine {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');

    this.state = GAME_STATES.MENU;
    this.player = new Player();
    this.sound = new SoundManager();
    this.currentLevelIndex = 0;
    this.currentLevelData = null;

    this.polarizer = null;
    this.bridges = [];
    this.waterFlow = null;
    this.chutesScored = false;
    this.toasts = [];

    this.time = 0;
    this.levelTimer = 0;
    this.solveHoldTimer = 0;
    this.lastFrameTime = performance.now();
    this.keys = {};
    this.ambientParticles = Array.from({ length: 42 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 760,
      r: 1 + Math.random() * 2.2,
      vy: -8 - Math.random() * 16,
      alpha: 0.18 + Math.random() * 0.4,
    }));

    this.cacheDOM();
    this.bindUIEvents();
    this.bindInputEvents();
    this.setState(GAME_STATES.MENU);

    requestAnimationFrame((ts) => this.loop(ts));
  }

  cacheDOM() {
    this.screens = {
      MENU: document.getElementById('screen-menu'),
      LEVEL_SELECT: document.getElementById('screen-level-select'),
      INSTRUCTIONS: document.getElementById('screen-instructions'),
      SETTINGS: document.getElementById('screen-settings'),
      PAUSED: document.getElementById('screen-paused'),
      LEVEL_COMPLETE: document.getElementById('screen-level-complete'),
      GAME_OVER: document.getElementById('screen-game-over'),
      VICTORY: document.getElementById('screen-victory'),
    };
    this.hud = document.getElementById('hud');
    this.hudLevelName = document.getElementById('hud-level-name');
    this.hudObjective = document.getElementById('hud-objective-text');
    this.hudScore = document.getElementById('hud-score-value');
    this.hudLives = document.getElementById('hud-lives-value');
    this.hudTimer = document.getElementById('hud-timer-value');
    this.btnMenuSound = document.getElementById('btn-menu-sound');
    this.btnHudSound = document.getElementById('btn-hud-sound');
    this.hudFilterName = document.getElementById('hud-filter-name');
    this.hudFilterAngle = document.getElementById('hud-filter-angle');
    this.hudFilterStatus = document.getElementById('hud-filter-status');
    this.hudStressFill = document.getElementById('hud-stress-fill');
    this.hudStressPct = document.getElementById('hud-stress-pct');
    this.hudLeftFill = document.getElementById('hud-left-fill');
    this.hudLeftPct = document.getElementById('hud-left-pct');
    this.hudRightFill = document.getElementById('hud-right-fill');
    this.hudRightPct = document.getElementById('hud-right-pct');
    this.hudFlowFill = document.getElementById('hud-flow-fill');
    this.hudFlowVal = document.getElementById('hud-flow-val');
    this.levelGrid = document.getElementById('level-grid');
  }

  bindUIEvents() {
    document.getElementById('btn-play').addEventListener('click', () => {
      this.startLevel(this.player.unlockedLevel - 1);
    });
    document.getElementById('btn-level-select').addEventListener('click', () => {
      this.renderLevelSelect();
      this.setState(GAME_STATES.LEVEL_SELECT);
    });
    document.getElementById('btn-instructions').addEventListener('click', () => {
      this.setState(GAME_STATES.INSTRUCTIONS);
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
      this.syncSettingsUI();
      this.setState(GAME_STATES.SETTINGS);
    });
    document.getElementById('btn-menu-sound').addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.toggleAllSound();
      this.syncSettingsUI();
    });
    document.getElementById('btn-hud-sound').addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.toggleAllSound();
      this.syncSettingsUI();
    });
    document.getElementById('chk-sfx').addEventListener('change', (e) => {
      this.sound.sfxEnabled = e.target.checked;
      this.sound.saveSettings();
      this.syncSettingsUI();
    });
    document.getElementById('chk-music').addEventListener('change', (e) => {
      this.sound.musicEnabled = e.target.checked;
      if (this.sound.musicEnabled) this.sound.startMusic();
      else this.sound.stopMusic();
      this.sound.saveSettings();
      this.syncSettingsUI();
    });
    document.getElementById('rng-volume').addEventListener('input', (e) => {
      this.sound.volume = Number(e.target.value) / 100;
      this.sound.saveSettings();
    });
    document.getElementById('btn-settings-reset').addEventListener('click', () => {
      this.player.resetProgress();
      this.renderLevelSelect();
    });
    document.getElementById('btn-back-menu-from-settings').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });
    this.syncSettingsUI();
    document.getElementById('btn-back-menu-from-levels').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });
    document.getElementById('btn-reset-progress').addEventListener('click', () => {
      this.player.resetProgress();
      this.renderLevelSelect();
    });
    document.getElementById('btn-back-menu-from-inst').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      if (this.state === GAME_STATES.PLAYING) this.setState(GAME_STATES.PAUSED);
    });
    document.getElementById('btn-reset-level').addEventListener('click', () => {
      this.startLevel(this.currentLevelIndex);
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      this.setState(GAME_STATES.PLAYING);
    });
    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      this.startLevel(this.currentLevelIndex);
    });
    document.getElementById('btn-pause-levels').addEventListener('click', () => {
      this.renderLevelSelect();
      this.setState(GAME_STATES.LEVEL_SELECT);
    });
    document.getElementById('btn-pause-menu').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });

    document.getElementById('btn-next-level').addEventListener('click', () => {
      if (this.currentLevelIndex + 1 < LEVELS.length) {
        this.startLevel(this.currentLevelIndex + 1);
      } else {
        this.setState(GAME_STATES.VICTORY);
      }
    });
    document.getElementById('btn-complete-levels').addEventListener('click', () => {
      this.renderLevelSelect();
      this.setState(GAME_STATES.LEVEL_SELECT);
    });

    document.getElementById('btn-retry').addEventListener('click', () => {
      this.startLevel(this.currentLevelIndex);
    });
    document.getElementById('btn-gameover-levels').addEventListener('click', () => {
      this.renderLevelSelect();
      this.setState(GAME_STATES.LEVEL_SELECT);
    });
    document.getElementById('btn-gameover-menu').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });

    document.getElementById('btn-victory-levels').addEventListener('click', () => {
      this.renderLevelSelect();
      this.setState(GAME_STATES.LEVEL_SELECT);
    });
    document.getElementById('btn-victory-menu').addEventListener('click', () => {
      this.setState(GAME_STATES.MENU);
    });
  }

  bindInputEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === GAME_STATES.PLAYING) {
          this.setState(GAME_STATES.PAUSED);
          return;
        } else if (this.state === GAME_STATES.PAUSED) {
          this.setState(GAME_STATES.PLAYING);
          return;
        }
      }

      if (this.state !== GAME_STATES.PLAYING || !this.polarizer) return;

      const filters = this.polarizer.filters;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault();
        this.player.selectedFilterIndex =
          (this.player.selectedFilterIndex - 1 + filters.length) % filters.length;
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault();
        this.player.selectedFilterIndex =
          (this.player.selectedFilterIndex + 1) % filters.length;
      } else if (e.code === 'Space') {
        e.preventDefault();
        const sel = filters[this.player.selectedFilterIndex];
        if (sel) {
          const ok = sel.confirm();
          if (ok) {
            this.sound.playAlignSuccess();
            if (!sel.scoredAligned) {
              sel.scoredAligned = true;
              this.player.score += 150;
              this.addToast('+150 ALIGNED', sel.x, sel.y - 30, '#34d399');
            }
          } else {
            this.sound.playAlignFail();
            this.applyPenalty('MISALIGNED! -50 PTS | -1 ♥', sel.x, sel.y - 30, 50, 1);
          }
        }
      } else if (e.code === 'KeyR') {
        this.startLevel(this.currentLevelIndex);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    const getCanvasPos = (evt) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((evt.clientX - rect.left) / rect.width) * this.canvas.width,
        y: ((evt.clientY - rect.top) / rect.height) * this.canvas.height,
      };
    };

    this.canvas.addEventListener('mousedown', (e) => {
      this.sound.ensureContext();
      if (this.sound.musicEnabled) this.sound.startMusic();
      if (this.state !== GAME_STATES.PLAYING) return;
      const pos = getCanvasPos(e);

      // 1. Check filter click/drag
      for (let i = 0; i < this.polarizer.filters.length; i++) {
        const f = this.polarizer.filters[i];
        if (f.hitTest(pos.x, pos.y)) {
          this.player.selectedFilterIndex = i;
          this.player.draggingFilter = f;
          const pointerAngle = (Math.atan2(pos.y - f.y, pos.x - f.x) * 180) / Math.PI;
          this.player.dragOffsetAngle = f.angle - pointerAngle;
          return;
        }
      }

      // 2. Check canal gates
      for (const c of this.waterFlow.canals) {
        if (c.hitTestGate(pos.x, pos.y)) {
          c.cycleGate();
          this.sound.playGate();
          this.waterFlow.spawnBurst(c.gate.x, c.gate.y, '#f5c85c');
          return;
        }
      }

      // 3. Check floodgates
      for (const fg of this.waterFlow.floodgates) {
        if (fg.hitTest(pos.x, pos.y)) {
          const res = fg.interact(this.bridges, this.polarizer);
          if (res === 'SCRUBBED' || res === 'CLEARED') {
            this.sound.playGate();
            this.waterFlow.spawnBurst(fg.x, fg.y, res === 'CLEARED' ? '#34d399' : '#f59e0b');
            if (res === 'CLEARED') {
              this.player.score += 100;
              this.addToast('+100 LOCK CLEARED', fg.x, fg.y - 24, '#34d399');
            }
          } else if (res === 'BRIDGE_REQUIRED') {
            this.sound.playAlignFail();
            this.addToast(`ALIGN ${fg.requiredBridgeId} FIRST!`, fg.x, fg.y - 28, '#fb7185');
          } else if (res === 'EXIT_TRIGGERED') {
            this.completeCurrentLevel();
          }
          return;
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.state !== GAME_STATES.PLAYING || !this.player.draggingFilter) return;
      const pos = getCanvasPos(e);
      const f = this.player.draggingFilter;
      const pointerAngle = (Math.atan2(pos.y - f.y, pos.x - f.x) * 180) / Math.PI;
      f.setAngle(pointerAngle + this.player.dragOffsetAngle);
      this.sound.playRotate();
    });

    window.addEventListener('mouseup', () => {
      this.player.draggingFilter = null;
    });
  }

  setState(newState) {
    this.state = newState;
    Object.values(this.screens).forEach((el) => el.classList.add('hidden'));
    this.hud.classList.add('hidden');

    if (newState === GAME_STATES.PLAYING) {
      this.hud.classList.remove('hidden');
    } else if (this.screens[newState]) {
      this.screens[newState].classList.remove('hidden');
    }
  }

  syncSettingsUI() {
    const anyOn = this.sound.sfxEnabled || this.sound.musicEnabled;
    if (this.btnMenuSound) {
      this.btnMenuSound.textContent = anyOn ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    }
    if (this.btnHudSound) {
      this.btnHudSound.textContent = anyOn ? '🔊' : '🔇';
    }
    const chkSfx = document.getElementById('chk-sfx');
    const chkMusic = document.getElementById('chk-music');
    const rngVol = document.getElementById('rng-volume');
    if (chkSfx) chkSfx.checked = this.sound.sfxEnabled;
    if (chkMusic) chkMusic.checked = this.sound.musicEnabled;
    if (rngVol) rngVol.value = Math.round(this.sound.volume * 100);
  }

  addToast(text, x, y, color = '#67e8f9') {
    this.toasts.push({ text, x, y, color, life: 1.4, maxLife: 1.4 });
  }

  applyPenalty(reason, x, y, pointsDeduct, livesDeduct) {
    this.player.score = Math.max(0, this.player.score - pointsDeduct);
    this.player.lives = Math.max(0, this.player.lives - livesDeduct);
    this.addToast(reason, x, y, '#fb7185');
    if (this.player.lives <= 0) {
      document.getElementById('gameover-reason').textContent =
        'All aqueduct integrity lives lost due to misalignment or overflow.';
      this.setState(GAME_STATES.GAME_OVER);
    }
  }

  renderLevelSelect() {
    this.levelGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const unlocked = lvl.id <= this.player.unlockedLevel;
      const rec = this.player.completedLevels[lvl.id];
      const done = Boolean(rec?.completed);
      const bestScore = rec?.bestScore ? ` • Best: ${rec.bestScore}` : '';
      const card = document.createElement('button');
      card.className = `level-card${unlocked ? '' : ' locked'}`;
      card.disabled = !unlocked;
      card.innerHTML = `
        <div>
          <div class="lvl-num">SECTOR 0${lvl.id}</div>
          <div class="lvl-name">${lvl.name.replace(/^LVL \d+ – /, '')}</div>
        </div>
        <div class="lvl-desc">${lvl.shortDesc}</div>
        <div class="lvl-status">${
          done ? `✓ STABILIZED${bestScore}` : unlocked ? '▶ PLAYABLE' : '🔒 LOCKED'
        }</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => this.startLevel(idx));
      }
      this.levelGrid.appendChild(card);
    });
  }

  startLevel(index) {
    this.sound.ensureContext();
    if (this.sound.musicEnabled) this.sound.startMusic();
    this.currentLevelIndex = clamp(index, 0, LEVELS.length - 1);
    const lvl = LEVELS[this.currentLevelIndex];
    this.currentLevelData = lvl;

    // Deep clone mutable config pieces
    this.polarizer = new Polarizer(lvl.filters.map((f) => ({ ...f })));
    this.bridges = lvl.bridges.map((b) => new Bridge({ ...b }));
    this.waterFlow = new WaterFlow({
      ...lvl.water,
      floodgates: (lvl.water.floodgates || []).map((fg) => ({ ...fg })),
      canals: lvl.water.canals.map((c) => ({
        ...c,
        gate: c.gate
          ? { ...c.gate, options: c.gate.options.map((o) => ({ ...o })) }
          : null,
      })),
    });

    this.player.selectedFilterIndex = 0;
    this.player.draggingFilter = null;
    this.player.lives = 3;
    this.player.score = 0;
    this.chutesScored = false;
    this.toasts = [];
    this.levelTimer = lvl.timeLimit;
    this.solveHoldTimer = 0;

    this.hudLevelName.textContent = lvl.name;
    this.hudObjective.textContent = lvl.objective;

    this.setState(GAME_STATES.PLAYING);
  }

  completeCurrentLevel() {
    const lvl = this.currentLevelData;
    const timeBonus = lvl.timeLimit > 0 ? Math.ceil(this.levelTimer) * 5 : 150;
    const totalScore = this.player.score + timeBonus;
    this.player.score = totalScore;
    this.player.markLevelComplete(lvl.id, Math.ceil(this.levelTimer), totalScore);
    const best = this.player.completedLevels[lvl.id]?.bestScore || totalScore;

    document.getElementById('complete-title').textContent = `${lvl.name} COMPLETE`;
    document.getElementById('complete-stress').textContent = `${this.polarizer.getOverallMatchPercent()}%`;
    document.getElementById('complete-ratio').textContent = `${Math.round(
      this.waterFlow.leftChute.currentPercent
    )}% / ${Math.round(this.waterFlow.rightChute.currentPercent)}%`;
    document.getElementById('complete-score').textContent = `${totalScore}`;
    document.getElementById('complete-best').textContent = `${best}`;
    document.getElementById('complete-time').textContent =
      lvl.timeLimit > 0 ? `${Math.ceil(this.levelTimer)}s` : '∞';

    if (lvl.id === LEVELS.length) {
      this.sound.playVictory();
      this.setState(GAME_STATES.VICTORY);
    } else {
      this.sound.playLevelComplete();
      this.setState(GAME_STATES.LEVEL_COMPLETE);
    }
  }

  update(dt) {
    this.time += dt;

    // Ambient floating water particles
    for (const p of this.ambientParticles) {
      p.y += p.vy * dt;
      if (p.y < -10) {
        p.y = 770;
        p.x = Math.random() * 1280;
      }
    }

    if (this.state !== GAME_STATES.PLAYING) return;

    // Continuous keyboard rotation for selected filter
    const selFilter = this.polarizer.filters[this.player.selectedFilterIndex];
    if (selFilter) {
      const rotSpeed = 95; // deg/sec
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
        selFilter.rotateBy(-rotSpeed * dt);
        this.sound.playRotate();
      }
      if (this.keys['KeyD'] || this.keys['ArrowRight']) {
        selFilter.rotateBy(rotSpeed * dt);
        this.sound.playRotate();
      }
    }

    this.polarizer.update(dt);
    const overflowTriggered = this.waterFlow.simulate(
      dt,
      this.time,
      Boolean(this.currentLevelData.hasOverflowHazard)
    );

    if (overflowTriggered) {
      this.sound.playAlignFail();
      this.applyPenalty(
        'OVERFLOW HAZARD! -100 PTS | -1 ♥',
        this.waterFlow.source.x,
        this.waterFlow.source.y + 45,
        100,
        1
      );
      if (this.state !== GAME_STATES.PLAYING) return;
    }

    // Score rewards for bridge stress lines & chute balancing
    for (const b of this.bridges) {
      if (!b.scoredAligned && b.isAligned(this.polarizer)) {
        b.scoredAligned = true;
        this.player.score += 200;
        this.sound.playAlignSuccess();
        this.addToast(`+200 ${b.id} STRESS LIT`, b.x, b.y - 34, '#67e8f9');
      }
    }

    const chutesOkNow = this.waterFlow.areChutesBalanced();
    if (chutesOkNow && !this.chutesScored) {
      this.chutesScored = true;
      this.player.score += 250;
      this.sound.playAlignSuccess();
      this.addToast('+250 CHUTES BALANCED', 640, 560, '#f5c85c');
    }

    // Update floating toasts
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.y -= 26 * dt;
      t.life -= dt;
      if (t.life <= 0) this.toasts.splice(i, 1);
    }

    // Timer check
    if (this.currentLevelData.timeLimit > 0) {
      this.levelTimer -= dt;
      if (this.levelTimer <= 0) {
        this.levelTimer = 0;
        this.sound.playAlignFail();
        document.getElementById('gameover-reason').textContent =
          'Aqueduct pressure timer expired before the canals stabilized.';
        this.setState(GAME_STATES.GAME_OVER);
        return;
      }
    }

    // Check puzzle solution
    const bridgesOk = this.bridges.every((b) => b.isAligned(this.polarizer));
    const chutesOk = this.waterFlow.areChutesBalanced();
    const gatesOk = this.waterFlow.allFloodgatesClear();
    const puzzleHarmonized = bridgesOk && chutesOk && gatesOk;

    if (this.currentLevelData.hasExitMechanism) {
      const exitLock = this.waterFlow.getFloodgateById('HYDRA_EXIT');
      if (exitLock) exitLock.exitReady = puzzleHarmonized;
      if (puzzleHarmonized) {
        this.hudObjective.textContent =
          'All systems harmonized! Click the glowing HYDRA EXIT LOCK at bottom center!';
      } else {
        this.hudObjective.textContent = this.currentLevelData.objective;
      }
    } else if (puzzleHarmonized) {
      this.solveHoldTimer += dt;
      if (this.solveHoldTimer >= 0.65) {
        this.completeCurrentLevel();
      }
    } else {
      this.solveHoldTimer = 0;
    }

    this.updateHUD();
  }

  updateHUD() {
    const sel = this.polarizer.filters[this.player.selectedFilterIndex];
    if (sel) {
      this.hudFilterName.textContent = sel.id;
      this.hudFilterAngle.textContent = `${sel.angle}°`;
      const aligned = sel.isAligned();
      this.hudFilterStatus.textContent = aligned ? 'ALIGNED' : 'UNALIGNED';
      this.hudFilterStatus.className = `status-pill ${aligned ? 'aligned' : 'pending'}`;
    }

    const stressPct = this.polarizer.getOverallMatchPercent();
    this.hudStressFill.style.width = `${stressPct}%`;
    this.hudStressPct.textContent = `${stressPct}%`;

    const leftPct = Math.round(this.waterFlow.leftChute.currentPercent);
    const rightPct = Math.round(this.waterFlow.rightChute.currentPercent);
    this.hudLeftFill.style.width = `${leftPct}%`;
    this.hudLeftPct.textContent = `${leftPct}%`;
    this.hudRightFill.style.width = `${rightPct}%`;
    this.hudRightPct.textContent = `${rightPct}%`;

    const maxFlow = this.waterFlow.baseFlowRate * 1.25;
    const flowPct = clamp((this.waterFlow.totalFlowDelivered / maxFlow) * 100, 0, 100);
    this.hudFlowFill.style.width = `${flowPct}%`;
    this.hudFlowVal.textContent = `${this.waterFlow.totalFlowDelivered} L/s`;

    if (this.hudScore) this.hudScore.textContent = `${this.player.score}`;
    if (this.hudLives) {
      this.hudLives.textContent =
        '♥'.repeat(this.player.lives) + '♡'.repeat(Math.max(0, 3 - this.player.lives));
    }

    if (this.currentLevelData.timeLimit > 0) {
      const t = Math.ceil(this.levelTimer);
      this.hudTimer.textContent = `${t}s`;
      this.hudTimer.style.color = t <= 20 ? '#f87171' : '#67e8f9';
    } else {
      this.hudTimer.textContent = '∞';
      this.hudTimer.style.color = '#67e8f9';
    }
  }

  drawBackground(ctx) {
    // Deep twilight delta gradient
    const bg = ctx.createLinearGradient(0, 0, 0, 760);
    bg.addColorStop(0, '#041222');
    bg.addColorStop(0.5, '#07223b');
    bg.addColorStop(1, '#041426');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1280, 760);

    // Distant ancient aqueduct silhouette arches
    ctx.save();
    ctx.fillStyle = 'rgba(8, 32, 54, 0.72)';
    ctx.fillRect(0, 160, 1280, 14);
    for (let x = 40; x < 1280; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 174);
      ctx.lineTo(x + 22, 174);
      ctx.lineTo(x + 22, 310);
      ctx.lineTo(x, 310);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x + 60, 214, 38, Math.PI, 0, false);
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(12, 46, 74, 0.55)';
      ctx.stroke();
    }

    // Subtle geometric grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1280; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 760);
      ctx.stroke();
    }
    for (let y = 0; y < 760; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1280, y);
      ctx.stroke();
    }

    // Floating ambient water particles
    for (const p of this.ambientParticles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(103, 232, 249, ${p.alpha})`;
      ctx.fill();
    }
    ctx.restore();
  }

  drawTutorialHints(ctx) {
    const hints = this.currentLevelData?.tutorialHints;
    if (!hints || hints.length === 0) return;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 22, 38, 0.78)';
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(24, 535, 300, 95, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f5c85c';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.fillText('TUTORIAL HINTS', 38, 556);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px Segoe UI, sans-serif';
    hints.forEach((line, idx) => {
      ctx.fillText(`• ${line}`, 38, 576 + idx * 17, 274);
    });
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    this.drawBackground(ctx);

    if (
      this.state === GAME_STATES.PLAYING ||
      this.state === GAME_STATES.PAUSED ||
      this.state === GAME_STATES.LEVEL_COMPLETE ||
      this.state === GAME_STATES.GAME_OVER
    ) {
      if (this.waterFlow) this.waterFlow.draw(ctx, this.time, this.bridges, this.polarizer);
      if (this.bridges) {
        this.bridges.forEach((b) => b.draw(ctx, this.polarizer, this.time));
      }
      if (this.polarizer) {
        this.polarizer.draw(ctx, this.player.selectedFilterIndex, this.time);
      }
      if (this.state === GAME_STATES.PLAYING) {
        this.drawTutorialHints(ctx);
        // Draw floating score/warning toasts
        ctx.save();
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        for (const t of this.toasts) {
          ctx.globalAlpha = clamp(t.life / t.maxLife, 0, 1);
          ctx.fillStyle = t.color;
          ctx.fillText(t.text, t.x, t.y);
        }
        ctx.restore();
      }
    }
  }

  loop(timestamp) {
    const dt = Math.min((timestamp - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = timestamp;

    this.update(dt);
    this.render();

    requestAnimationFrame((ts) => this.loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.hydraGame = new GameEngine();
});
