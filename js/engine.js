import { FEED_CLIPS, PODCAST_CLIPS, EMERGENCY_PHRASES } from './scripts-data.js';
import { OccupiedSynth } from './synth.js';

const RHYTHM_MS = {
  slow: [12000, 21000],
  normal: [6500, 13000],
  fast: [3200, 6800]
};

export class OccupiedEngine {
  constructor(onUpdate) {
    this.onUpdate = onUpdate || (() => {});
    this.audioState = 'idle';
    this.synth = new OccupiedSynth((state) => {
      this.audioState = state;
      this._emit();
    });
    this.active = false;
    this.mode = 'feed';
    this.rhythm = 'normal';
    this.autoStopMinutes = 15;
    this.otohimeOverlay = false;
    this.selectedVoiceURI = '';
    this.startedAt = 0;
    this.clipStartedAt = 0;
    this.clipDurationMs = 9000;
    this.sessionGen = 0;
    this.speechGen = 0;
    this.customGen = 0;
    this.clipTimer = null;
    this.autoStopTimer = null;
    this.emergencyTimer = null;
    this.speechWatchdog = null;
    this.lastClipIndex = -1;
    this.currentClip = null;
    this.currentUtterance = null;
    this.notice = '';
    this.wakeLock = null;
    this.wakeLockPending = false;
    this.customTracks = [];
    this.customIdx = -1;
    this.customFailCount = 0;
    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.mediaWired = false;
    this._setupMediaListeners();
    document.addEventListener('visibilitychange', () => this._handleVisibility());
  }

  _setupMediaListeners() {
    this.audioEl.addEventListener('playing', () => {
      if (this.active && this.mode === 'custom') {
        this.customFailCount = 0;
        this.notice = '';
        this._emit();
      }
    });
    this.audioEl.addEventListener('ended', () => {
      if (this.active && this.mode === 'custom' && !this.audioEl.loop) {
        this.nextClip(false);
      }
    });
    this.audioEl.addEventListener('error', () => {
      if (this.active && this.mode === 'custom') {
        this._handleCustomFailure(this.customGen);
      }
    });
  }

  _handleVisibility() {
    if (document.visibilityState !== 'visible' || !this.active) return;
    if (this.autoStopMinutes > 0 && Date.now() - this.startedAt >= this.autoStopMinutes * 60000) {
      this.stop({ silent: true });
      return;
    }
    this.synth.ensureContext();
    this._acquireWakeLock();
  }

  hasTts() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  getChineseVoices() {
    if (!this.hasTts()) return [];
    const rank = (lang) => {
      if (/^zh[-_]?cn/i.test(lang) || /cmn/i.test(lang)) return 0;
      if (/^zh[-_]?(tw|sg)/i.test(lang)) return 1;
      return 2;
    };
    return window.speechSynthesis
      .getVoices()
      .filter((v) => /zh|cmn|yue|chinese/i.test(v.lang))
      .sort((a, b) => rank(a.lang) - rank(b.lang));
  }

  setPreferences({ mode, rhythm, autoStopMinutes, otohimeOverlay, masterVol, bgmVol, waterVol, voiceURI }) {
    if (mode !== undefined) this.mode = mode;
    if (rhythm !== undefined) this.rhythm = rhythm;
    if (autoStopMinutes !== undefined) {
      this.autoStopMinutes = autoStopMinutes;
      if (this.active) this._scheduleAutoStop();
    }
    if (otohimeOverlay !== undefined) {
      this.otohimeOverlay = otohimeOverlay;
      if (this.active) this._syncWater();
    }
    if (masterVol !== undefined) {
      this.synth.setMasterLevel(masterVol);
      if (!this.mediaWired) this.audioEl.volume = masterVol;
    }
    if (bgmVol !== undefined) this.synth.setBgmLevel(bgmVol);
    if (waterVol !== undefined) this.synth.setWaterLevel(waterVol);
    if (voiceURI !== undefined) this.selectedVoiceURI = voiceURI;
  }

  setCustomFiles(fileList) {
    this.customTracks.forEach((t) => URL.revokeObjectURL(t.url));
    this.customTracks = Array.from(fileList || []).map((file) => ({
      name: file.name.replace(/\.[^.]+$/, ''),
      url: URL.createObjectURL(file)
    }));
    this.customIdx = -1;
    this.customFailCount = 0;
    return this.customTracks.length;
  }

  start() {
    this.synth.ensureContext();
    if (!this.mediaWired) {
      this.mediaWired = this.synth.connectMediaElement(this.audioEl);
      this.audioEl.volume = this.mediaWired ? 1 : this.synth.masterLevel;
    }
    this.synth.playSwitchClick(true);
    this.sessionGen++;
    this.active = true;
    this.notice = '';
    this.startedAt = Date.now();
    this._syncWater();
    this._scheduleAutoStop();
    this._acquireWakeLock();
    this.nextClip(true);
    this._emit();
  }

  stop({ silent = false } = {}) {
    this.active = false;
    this.sessionGen++;
    this.customGen++;
    this.speechGen++;
    if (silent) {
      this.synth.panicMute();
    } else {
      this.synth.stopBgm();
      this.synth.setWaterActive(false);
      this.synth.playSwitchClick(false);
    }
    this._clearTimers();
    this._cancelSpeech();
    this.audioEl.pause();
    this.audioEl.loop = false;
    this._releaseWakeLock();
    this.currentClip = null;
    this.notice = '';
    this._emit();
  }

  switchMode(mode) {
    if (mode === 'custom' && this.customTracks.length === 0) {
      this.mode = 'feed';
      this.notice = '尚未导入本地音频，已切回刷短视频模式';
      this._emit();
      return;
    }
    this.mode = mode;
    this.notice = '';
    if (!this.active) {
      this._emit();
      return;
    }
    this._clearClipTimer();
    this._cancelSpeech();
    this.audioEl.pause();
    this.audioEl.loop = false;
    this._syncWater();
    this.nextClip(true);
  }

  nextClip(isInitial = false) {
    if (!this.active) return;
    this._clearClipTimer();
    this._cancelSpeech();
    this.audioEl.pause();
    this.audioEl.loop = false;
    if (!isInitial) this.synth.playSwipeTick();

    if (this.mode === 'otohime') {
      this.synth.stopBgm();
      this.currentClip = { tag: '🚿 电子音姬', title: '连续水流遮羞模式运行中…' };
      this.clipStartedAt = Date.now();
      this.clipDurationMs = 0;
      this._emit();
      return;
    }

    if (this.mode === 'custom') {
      if (this.customTracks.length > 0) {
        this._playCustomTrack();
        return;
      }
      this.mode = 'feed';
      this.notice = '未选择本地音频，已切回刷短视频模式';
    }

    const pool = this.mode === 'podcast' ? PODCAST_CLIPS : FEED_CLIPS;
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === this.lastClipIndex) {
      idx = (idx + 1) % pool.length;
    }
    this.lastClipIndex = idx;
    const clip = pool[idx];
    this.currentClip = clip;

    const [minMs, maxMs] = RHYTHM_MS[this.rhythm] || RHYTHM_MS.normal;
    const baseMs = this.mode === 'podcast' ? Math.max(minMs, 14000) : minMs;
    const capMs = this.mode === 'podcast' ? Math.max(maxMs, 24000) : maxMs;
    this.clipDurationMs = Math.round(baseMs + Math.random() * (capMs - baseMs));
    this.clipStartedAt = Date.now();

    this.synth.startBgm(idx);
    this._speak(clip.text, this.mode === 'podcast' ? 1.04 : 1.2 + Math.random() * 0.12);
    const sGen = this.sessionGen;
    this.clipTimer = setTimeout(() => {
      if (this.active && this.sessionGen === sGen) this.nextClip(false);
    }, this.clipDurationMs);
    this._emit();
  }

  _playCustomTrack() {
    this.synth.stopBgm();
    this.customGen++;
    const cGen = this.customGen;
    this.customIdx = (this.customIdx + 1) % this.customTracks.length;
    const track = this.customTracks[this.customIdx];
    this.audioEl.src = track.url;
    this.audioEl.loop = this.customTracks.length === 1;
    this.audioEl.volume = this.mediaWired ? 1 : this.synth.masterLevel;
    this.currentClip = { tag: '📂 本地音频', title: track.name };
    this.clipStartedAt = Date.now();
    this.clipDurationMs = 0;
    this._emit();

    const p = this.audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        if (!this.active || this.customGen !== cGen || err?.name === 'AbortError') return;
        this._handleCustomFailure(cGen);
      });
    }
  }

  _handleCustomFailure(cGen) {
    if (!this.active || this.customGen !== cGen) return;
    this.customFailCount++;
    if (this.customFailCount < this.customTracks.length) {
      this.notice = '部分音频无法解码，已自动跳过';
      this._playCustomTrack();
    } else {
      this.notice = '本地音频均无法播放，已切回刷短视频模式';
      this.mode = 'feed';
      this.customFailCount = 0;
      this.nextClip(true);
    }
  }

  triggerEmergency(kind) {
    this.synth.ensureContext();
    this.synth.duckBgm(1800);
    if (kind === 'knock') {
      this.synth.playKnock();
      return;
    }
    if (kind === 'cough') {
      this.synth.playCough();
      return;
    }
    if (kind === 'voice') {
      this._clearClipTimer();
      this._clearEmergencyTimer();
      const phrase = EMERGENCY_PHRASES[Math.floor(Math.random() * EMERGENCY_PHRASES.length)];
      const sGen = this.sessionGen;
      this._cancelSpeech();
      this._speak(phrase, 1.08, () => {
        if (this.active && this.sessionGen === sGen && (this.mode === 'feed' || this.mode === 'podcast')) {
          this.emergencyTimer = setTimeout(() => {
            if (this.active && this.sessionGen === sGen) this.nextClip(true);
          }, 450);
        }
      });
    }
  }

  _syncWater() {
    const needWater = this.active && (this.mode === 'otohime' || this.otohimeOverlay);
    this.synth.setWaterActive(needWater);
  }

  _speak(text, rate = 1.18, onDone) {
    if (!this.hasTts()) {
      if (onDone) onDone();
      return;
    }
    const myGen = ++this.speechGen;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (this.speechWatchdog) {
        clearTimeout(this.speechWatchdog);
        this.speechWatchdog = null;
      }
      this.currentUtterance = null;
      if (onDone && myGen === this.speechGen) onDone();
    };
    try {
      const u = new SpeechSynthesisUtterance(text);
      this.currentUtterance = u;
      const voices = this.getChineseVoices();
      const picked = voices.find((v) => v.voiceURI === this.selectedVoiceURI) || voices[0];
      if (picked) u.voice = picked;
      u.lang = picked?.lang || 'zh-CN';
      u.rate = rate;
      u.pitch = 1.0;
      u.volume = this.synth.masterLevel;
      u.onend = finish;
      u.onerror = finish;
      if (onDone) this.speechWatchdog = setTimeout(finish, 4000);
      window.speechSynthesis.speak(u);
    } catch {
      finish();
    }
  }

  _cancelSpeech() {
    this.speechGen++;
    if (this.speechWatchdog) {
      clearTimeout(this.speechWatchdog);
      this.speechWatchdog = null;
    }
    this.currentUtterance = null;
    if (this.hasTts()) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  _clearClipTimer() {
    if (this.clipTimer) { clearTimeout(this.clipTimer); this.clipTimer = null; }
  }

  _clearEmergencyTimer() {
    if (this.emergencyTimer) { clearTimeout(this.emergencyTimer); this.emergencyTimer = null; }
  }

  _clearTimers() {
    this._clearClipTimer();
    this._clearEmergencyTimer();
    if (this.autoStopTimer) { clearTimeout(this.autoStopTimer); this.autoStopTimer = null; }
  }

  _scheduleAutoStop() {
    if (this.autoStopTimer) { clearTimeout(this.autoStopTimer); this.autoStopTimer = null; }
    if (this.autoStopMinutes > 0) {
      const sGen = this.sessionGen;
      const remaining = this.autoStopMinutes * 60000 - (Date.now() - this.startedAt);
      if (remaining <= 0) {
        this.stop({ silent: true });
        return;
      }
      this.autoStopTimer = setTimeout(() => {
        if (this.active && this.sessionGen === sGen) this.stop({ silent: true });
      }, remaining);
    }
  }

  async _acquireWakeLock() {
    if (!('wakeLock' in navigator) || this.wakeLock || this.wakeLockPending) return;
    if (document.visibilityState !== 'visible' || !this.active) return;
    const sGen = this.sessionGen;
    this.wakeLockPending = true;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (!this.active || this.sessionGen !== sGen) {
        sentinel.release().catch(() => {});
        return;
      }
      this.wakeLock = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.wakeLock === sentinel) {
          this.wakeLock = null;
          this._emit();
        }
      });
      this._emit();
    } catch {} finally {
      this.wakeLockPending = false;
    }
  }

  _releaseWakeLock() {
    const cur = this.wakeLock;
    this.wakeLock = null;
    if (cur) cur.release().catch(() => {});
  }

  _emit() {
    this.onUpdate({
      active: this.active,
      mode: this.mode,
      audioState: this.audioState,
      notice: this.notice,
      clip: this.currentClip,
      wakeLocked: Boolean(this.wakeLock),
      startedAt: this.startedAt,
      clipStartedAt: this.clipStartedAt,
      clipDurationMs: this.clipDurationMs
    });
  }
}
