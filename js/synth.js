export class OccupiedSynth {
  constructor(onStateChange) {
    this.onStateChange = onStateChange || (() => {});
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.bgmDuckGain = null;
    this.waterGain = null;
    this.sfxGain = null;
    this.mediaSource = null;
    this.analyser = null;
    this.freqData = null;
    this.waterSource = null;
    this.waterStopTimer = null;
    this.waterActive = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.activeNodes = new Set();
    this.masterLevel = 0.75;
    this.bgmLevel = 0.42;
    this.waterLevel = 0.38;
  }

  ensureContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this._resetGraph();
    }
    if (!this.ctx) {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterLevel;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmLevel * 0.35;
      this.bgmDuckGain = this.ctx.createGain();
      this.bgmDuckGain.gain.value = 1;

      this.waterGain = this.ctx.createGain();
      this.waterGain.gain.value = 0;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;

      this.bgmGain.connect(this.bgmDuckGain);
      this.bgmDuckGain.connect(this.masterGain);
      this.waterGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.ctx.onstatechange = () => this.onStateChange(this.ctx ? this.ctx.state : 'closed');
    } else if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setValueAtTime(this.masterLevel, this.ctx.currentTime);
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().then(() => this.onStateChange(this.ctx?.state || 'running')).catch(() => {
        this.onStateChange('blocked');
      });
    }
    return this.ctx;
  }

  _resetGraph() {
    this.stopBgm();
    this._destroyWaterNodes();
    this.activeNodes.clear();
    this.ctx = null;
    this.mediaSource = null;
  }

  connectMediaElement(audioEl) {
    const ctx = this.ensureContext();
    if (!ctx || this.mediaSource) return Boolean(this.mediaSource);
    try {
      this.mediaSource = ctx.createMediaElementSource(audioEl);
      this.mediaSource.connect(this.masterGain);
      return true;
    } catch {
      return false;
    }
  }

  setMasterLevel(v) {
    this.masterLevel = v;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.04);
    }
  }

  setBgmLevel(v) {
    this.bgmLevel = v;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(v * 0.35, this.ctx.currentTime, 0.06);
    }
  }

  setWaterLevel(v) {
    this.waterLevel = v;
    if (this.waterGain && this.ctx && this.waterActive) {
      this.waterGain.gain.setTargetAtTime(v * 0.65, this.ctx.currentTime, 0.08);
    }
  }

  duckBgm(durationMs = 1500) {
    if (!this.bgmDuckGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.bgmDuckGain.gain.cancelScheduledValues(now);
    this.bgmDuckGain.gain.setTargetAtTime(0.18, now, 0.04);
    this.bgmDuckGain.gain.setTargetAtTime(1.0, now + durationMs / 1000, 0.18);
  }

  getBars(count = 20) {
    if (!this.analyser || !this.freqData) return new Array(count).fill(0);
    this.analyser.getByteFrequencyData(this.freqData);
    const out = [];
    const step = Math.max(1, Math.floor(this.freqData.length / count));
    for (let i = 0; i < count; i++) {
      out.push((this.freqData[Math.min(i * step, this.freqData.length - 1)] || 0) / 255);
    }
    return out;
  }

  _trackNode(node) {
    this.activeNodes.add(node);
    node.onended = () => this.activeNodes.delete(node);
    return node;
  }

  _destroyWaterNodes() {
    if (this.waterStopTimer) {
      clearTimeout(this.waterStopTimer);
      this.waterStopTimer = null;
    }
    if (this.waterSource) {
      const { src, lfo, bpLow, bpHigh, lfoGain } = this.waterSource;
      [src, lfo].forEach((n) => {
        try { n.stop(); } catch {}
        try { n.disconnect(); } catch {}
      });
      [bpLow, bpHigh, lfoGain].forEach((n) => {
        try { n.disconnect(); } catch {}
      });
      this.waterSource = null;
    }
  }

  setWaterActive(on, immediate = false) {
    this.waterActive = on;
    if (!this.ctx) {
      if (!on) return;
      this.ensureContext();
    }
    if (!this.ctx) return;
    if (this.waterStopTimer) {
      clearTimeout(this.waterStopTimer);
      this.waterStopTimer = null;
    }
    if (on) {
      if (!this.waterSource) {
        const rate = this.ctx.sampleRate;
        const len = rate * 4;
        const buf = this.ctx.createBuffer(1, len, rate);
        const ch = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.04 * w) / 1.04;
          ch[i] = last * 2.8 + w * 0.22;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const bpLow = this.ctx.createBiquadFilter();
        bpLow.type = 'bandpass';
        bpLow.frequency.value = 680;
        bpLow.Q.value = 0.7;

        const bpHigh = this.ctx.createBiquadFilter();
        bpHigh.type = 'bandpass';
        bpHigh.frequency.value = 2100;
        bpHigh.Q.value = 0.9;

        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 0.23;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 180;
        lfo.connect(lfoGain);
        lfoGain.connect(bpLow.frequency);

        src.connect(bpLow);
        src.connect(bpHigh);
        bpLow.connect(this.waterGain);
        bpHigh.connect(this.waterGain);
        src.start();
        lfo.start();
        this.waterSource = { src, lfo, bpLow, bpHigh, lfoGain };
      }
      this.waterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.waterGain.gain.setTargetAtTime(this.waterLevel * 0.65, this.ctx.currentTime, 0.14);
    } else if (immediate) {
      this.waterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.waterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this._destroyWaterNodes();
    } else {
      this.waterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.waterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      this.waterStopTimer = setTimeout(() => this._destroyWaterNodes(), 380);
    }
  }

  startBgm(styleIdx = 0) {
    this.stopBgm();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const palettes = [
      { bpm: 96, chords: [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [164.8, 196, 246.9]] },
      { bpm: 118, chords: [[261.6, 329.6, 392], [196, 246.9, 293.7], [220, 261.6, 329.6], [174.6, 220, 261.6]] },
      { bpm: 108, chords: [[196, 233.1, 293.7], [174.6, 207.7, 261.6], [155.6, 196, 233.1], [146.8, 185, 220]] },
      { bpm: 102, chords: [[246.9, 293.7, 370], [220, 277.2, 329.6], [196, 246.9, 293.7], [185, 220, 277.2]] }
    ];
    const pal = palettes[styleIdx % palettes.length];
    const stepMs = Math.round((60000 / pal.bpm) / 2);
    this.bgmStep = 0;

    const tick = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.bgmStep++;
      const chord = pal.chords[Math.floor(step / 4) % pal.chords.length];
      if (step % 4 === 0) {
        chord.forEach((freq) => this._tone(freq, now, 0.42, 'triangle', 0.14));
      } else if (step % 2 === 1) {
        this._tone(chord[step % chord.length] * 2, now, 0.14, 'sine', 0.08);
      }
      if (step % 2 === 0) {
        this._kick(now, step % 4 === 0 ? 0.18 : 0.1);
      }
    };
    tick();
    this.bgmTimer = setInterval(tick, stepMs);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  panicMute() {
    this.stopBgm();
    this.setWaterActive(false, true);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0, now);
    }
    Array.from(this.activeNodes).forEach((node) => {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    });
    this.activeNodes.clear();
  }

  _tone(freq, startTime, dur, type = 'sine', vol = 0.12) {
    const osc = this._trackNode(this.ctx.createOscillator());
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.exponentialRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  _kick(startTime, vol = 0.16) {
    const osc = this._trackNode(this.ctx.createOscillator());
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.09);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.11);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + 0.12);
  }

  playSwitchClick(isOn) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = this._trackNode(ctx.createOscillator());
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOn ? 520 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 920 : 190, now + 0.06);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playSwipeTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this._trackNode(ctx.createBufferSource());
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(900, now);
    f.frequency.exponentialRampToValueAtTime(2600, now + 0.07);
    const g = ctx.createGain();
    g.gain.value = 0.24;
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playKnock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [0, 0.19].forEach((offset) => {
      const t = ctx.currentTime + offset;
      const osc = this._trackNode(ctx.createOscillator());
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(235, t);
      osc.frequency.exponentialRampToValueAtTime(88, t + 0.08);
      g.gain.setValueAtTime(0.75, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playCough() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [0, 0.21].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const dur = idx === 0 ? 0.11 : 0.15;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      }
      const src = this._trackNode(ctx.createBufferSource());
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = idx === 0 ? 780 : 620;
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.8, t);
      g.gain.exponentialRampToValueAtTime(0.01, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
    });
  }
}
