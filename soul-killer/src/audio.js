(function (Umbra) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.settings = {
        musicVolume: 0.55,
        sfxVolume: 0.78,
        muted: false
      };

      this.musicMode = 'menu'; // 'menu' | 'explore' | 'boss' | 'victory' | 'gameover'
      this.biomeIndex = 0;
      this.stepIndex = 0;
      this.musicTimer = null;
      this.unlocked = false;
    }

    init() {
      if (this.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        // Gentle compressor on master to prevent clipping during hectic clashes
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.15;

        this.musicGain.connect(comp);
        this.sfxGain.connect(comp);
        comp.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this._createNoiseBuffer();
        this._applyVolumes();
        this._startMusicScheduler();
        return true;
      } catch (e) {
        return false;
      }
    }

    unlock() {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    }

    setSettings(settings) {
      if (!settings) return;
      this.settings.musicVolume = typeof settings.musicVolume === 'number' ? settings.musicVolume : 0.55;
      this.settings.sfxVolume = typeof settings.sfxVolume === 'number' ? settings.sfxVolume : 0.78;
      this.settings.muted = !!settings.muted;
      this._applyVolumes();
    }

    _applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.settings.muted ? 0 : 1;
      this.masterGain.gain.setTargetAtTime(master, now, 0.03);
      this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.42, now, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, now, 0.03);
    }

    _createNoiseBuffer() {
      const sr = this.ctx.sampleRate;
      const len = sr * 1.5;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    setMusicState(mode, biomeIndex = 0) {
      if (this.musicMode === mode && this.biomeIndex === biomeIndex) return;
      this.musicMode = mode;
      this.biomeIndex = biomeIndex;
      this.stepIndex = 0;
    }

    _startMusicScheduler() {
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || this.settings.musicVolume <= 0.01) {
          return;
        }
        this._tickMusic();
      }, 240);
    }

    _midiToFreq(m) {
      return 440 * Math.pow(2, (m - 69) / 12);
    }

    _tickMusic() {
      const step = this.stepIndex++;
      const now = this.ctx.currentTime;

      // Scales per biome (Dorian / Minor / Phrygian / Harmonic Minor)
      const roots = [50, 52, 47, 54, 48]; // D3, E3, B2, F#3, C3
      const root = roots[this.biomeIndex % roots.length];
      const scaleExplore = [0, 3, 5, 7, 10, 12, 15, 17];
      const scaleBoss = [0, 1, 4, 5, 7, 8, 11, 12];

      if (this.musicMode === 'menu') {
        if (step % 8 === 0) {
          this._playPad(this._midiToFreq(root - 12), 1.9, 0.14);
          this._playPad(this._midiToFreq(root + 7), 1.8, 0.07);
        }
        if (step % 2 === 0) {
          const pattern = [0, 3, 7, 10, 12, 10, 7, 5];
          const note = root + 12 + pattern[(step / 2) % pattern.length];
          this._playPluck(this._midiToFreq(note), 0.7, 0.10, 'triangle');
        }
        return;
      }

      if (this.musicMode === 'explore') {
        const barStep = step % 16;
        if (barStep === 0 || barStep === 8) {
          const bassOffset = barStep === 0 ? 0 : (this.biomeIndex % 2 === 0 ? -2 : 5);
          this._playPad(this._midiToFreq(root - 12 + bassOffset), 1.8, 0.15);
        }
        // Gentle Eastern/fantasy harp arpeggio
        const arp = [0, 2, 4, 5, 3, 6, 4, 1];
        if (step % 2 === 0 || (this.biomeIndex >= 2 && step % 4 === 3)) {
          const deg = scaleExplore[arp[step % arp.length] % scaleExplore.length];
          this._playPluck(this._midiToFreq(root + 12 + deg), 0.55, 0.095, 'triangle');
        }
        // Subtle ambient drum pulse on higher realms
        if (barStep === 0 || barStep === 10) {
          this._playTaiko(now, 0.09, 64);
        }
        return;
      }

      if (this.musicMode === 'boss') {
        const barStep = step % 8;
        // Driving boss taiko & sub bass
        if (barStep === 0 || barStep === 3 || barStep === 6) {
          this._playTaiko(now, barStep === 0 ? 0.24 : 0.15, barStep === 0 ? 58 : 74);
        }
        if (barStep % 2 === 1) {
          this._playHihat(now, 0.035);
        }
        if (barStep === 0) {
          this._playPad(this._midiToFreq(root - 12), 1.4, 0.18);
        }
        const bossPattern = [0, 4, 5, 7, 6, 4, 2, 1];
        const deg = scaleBoss[bossPattern[barStep] % scaleBoss.length];
        this._playPluck(this._midiToFreq(root + 12 + deg), 0.35, 0.115, 'sawtooth', 1400);
        return;
      }

      if (this.musicMode === 'victory') {
        if (step % 8 === 0) {
          this._playPad(this._midiToFreq(root), 1.8, 0.14);
          this._playPad(this._midiToFreq(root + 4), 1.8, 0.09);
        }
        const tri = [0, 4, 7, 12];
        if (step % 2 === 0) {
          this._playPluck(this._midiToFreq(root + 12 + tri[(step / 2) % 4]), 0.75, 0.12, 'sine');
        }
      }
    }

    _playPad(freq, dur, vol) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }

    _playPluck(freq, dur, vol, type = 'triangle', cutoff = 2100) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    _playTaiko(now, vol, startFreq = 65) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq * 1.9, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.65, now + 0.22);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    _playHihat(now, vol) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6500, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.musicGain);
      src.start(now);
      src.stop(now + 0.07);
    }

    _noiseSweep(startFreq, endFreq, dur, vol, q = 2.2) {
      if (!this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(startFreq, now);
      bp.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + dur * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    _tone(type, freqStart, freqEnd, dur, vol, delay = 0) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playSfx(name, opts = {}) {
      if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;
      const pitchJitter = 1 + (Math.random() - 0.5) * 0.08;

      switch (name) {
        case 'slashLight':
          this._noiseSweep(2400 * pitchJitter, 420, 0.14, 0.36, 1.8);
          this._tone('triangle', 580 * pitchJitter, 210, 0.09, 0.12);
          break;
        case 'slashHeavy':
          this._noiseSweep(1600 * pitchJitter, 190, 0.25, 0.52, 1.4);
          this._tone('sawtooth', 260, 85, 0.2, 0.22);
          break;
        case 'slashFinisher':
          this._noiseSweep(3100, 260, 0.22, 0.48, 2.0);
          this._tone('triangle', 740, 240, 0.16, 0.2);
          break;
        case 'hitLight':
          this._noiseSweep(900 * pitchJitter, 180, 0.1, 0.38, 1.0);
          this._tone('sine', 165 * pitchJitter, 58, 0.13, 0.38);
          break;
        case 'hitHeavy':
          this._noiseSweep(1100, 120, 0.18, 0.52, 0.9);
          this._tone('sawtooth', 145, 42, 0.22, 0.36);
          this._tone('sine', 110, 38, 0.25, 0.42);
          break;
        case 'guardBlock':
          this._tone('square', 460 * pitchJitter, 280, 0.09, 0.18);
          this._tone('triangle', 840, 520, 0.12, 0.18);
          this._noiseSweep(1800, 700, 0.08, 0.2, 3.0);
          break;
        case 'parry':
          // Iconic metallic steel-ring + crystalline harmonic chime
          this._tone('sine', 1480, 1440, 0.42, 0.32);
          this._tone('triangle', 2220, 2180, 0.36, 0.26);
          this._tone('sine', 2960, 2900, 0.3, 0.18);
          this._noiseSweep(4800, 1800, 0.11, 0.3, 4.5);
          break;
        case 'dash':
          this._noiseSweep(1400, 320, 0.17, 0.34, 1.4);
          this._tone('sine', 340, 150, 0.14, 0.15);
          break;
        case 'jump':
          this._tone('sine', 220 * pitchJitter, 470, 0.13, 0.18);
          this._noiseSweep(650, 1100, 0.09, 0.12, 2.0);
          break;
        case 'doubleJump':
          this._tone('triangle', 380, 780, 0.15, 0.18);
          this._tone('sine', 620, 960, 0.14, 0.12, 0.03);
          break;
        case 'land':
          this._tone('sine', 110, 48, 0.09, 0.22);
          this._noiseSweep(340, 110, 0.07, 0.14, 1.1);
          break;
        case 'footstep':
          this._tone('sine', 95 * pitchJitter, 55, 0.045, 0.06);
          break;
        case 'shadowSurge':
          this._noiseSweep(2800, 160, 0.45, 0.55, 1.5);
          this._tone('sawtooth', 220, 62, 0.45, 0.32);
          this._tone('sine', 880, 440, 0.38, 0.22, 0.04);
          break;
        case 'heal':
          this._tone('sine', 523.25, 659.25, 0.18, 0.2);
          this._tone('sine', 659.25, 783.99, 0.2, 0.2, 0.07);
          this._tone('sine', 783.99, 1046.5, 0.32, 0.22, 0.14);
          break;
        case 'pickupShard':
          this._tone('sine', 880 * pitchJitter, 1320, 0.11, 0.16);
          this._tone('triangle', 1320, 1760, 0.12, 0.1, 0.03);
          break;
        case 'pickupXp':
          this._tone('sine', 640 * pitchJitter, 960, 0.09, 0.1);
          break;
        case 'urnBreak':
          this._noiseSweep(1600, 320, 0.14, 0.32, 1.3);
          this._tone('triangle', 420, 140, 0.11, 0.2);
          break;
        case 'chestOpen':
          this._tone('triangle', 440, 660, 0.18, 0.24);
          this._tone('sine', 660, 880, 0.22, 0.24, 0.1);
          this._tone('sine', 880, 1318, 0.38, 0.26, 0.2);
          break;
        case 'shrineActivate':
          this._tone('sine', 392, 587, 0.28, 0.22);
          this._tone('sine', 587, 784, 0.35, 0.22, 0.09);
          this._tone('triangle', 784, 1175, 0.5, 0.18, 0.18);
          break;
        case 'gateOpen':
          this._tone('sawtooth', 110, 65, 0.48, 0.26);
          this._tone('sine', 520, 780, 0.38, 0.2, 0.12);
          break;
        case 'levelUp':
          this._tone('triangle', 440, 440, 0.16, 0.22);
          this._tone('triangle', 554.37, 554.37, 0.16, 0.22, 0.1);
          this._tone('triangle', 659.25, 659.25, 0.2, 0.24, 0.2);
          this._tone('sine', 880, 880, 0.55, 0.28, 0.3);
          break;
        case 'telegraph':
          this._tone('sine', 960, 1420, 0.18, 0.18);
          break;
        case 'arcaneCast':
          this._tone('triangle', 680, 340, 0.18, 0.18);
          this._noiseSweep(2200, 900, 0.15, 0.16, 3.0);
          break;
        case 'hurt':
          this._tone('sawtooth', 190, 75, 0.2, 0.3);
          this._noiseSweep(750, 160, 0.14, 0.28, 1.1);
          break;
        case 'bossDefeat':
          this._tone('sawtooth', 160, 45, 0.7, 0.32);
          this._tone('sine', 523.25, 1046.5, 0.55, 0.25, 0.25);
          this._tone('sine', 783.99, 1567.98, 0.65, 0.24, 0.42);
          break;
        case 'uiHover':
          this._tone('sine', 720, 860, 0.045, 0.07);
          break;
        case 'uiClick':
          this._tone('triangle', 540, 810, 0.08, 0.16);
          break;
        case 'uiBack':
          this._tone('triangle', 520, 340, 0.09, 0.14);
          break;
        case 'uiUpgrade':
          this._tone('sine', 587, 880, 0.14, 0.2);
          this._tone('triangle', 880, 1174, 0.28, 0.22, 0.08);
          break;
      }
    }
  }

  Umbra.Audio = new SoundEngine();
})(window.Umbra = window.Umbra || {});
