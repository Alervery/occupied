import { OccupiedEngine } from './engine.js';

const STORAGE_KEY = 'occupied_prefs_v1';
const $ = (id) => document.getElementById(id);

const els = {
  toggleMainBtn: $('toggleMainBtn'),
  placardEn: $('placardEn'),
  placardZh: $('placardZh'),
  elapsedLabel: $('elapsedLabel'),
  autoStopLabel: $('autoStopLabel'),
  wakeBadge: $('wakeBadge'),
  clipCategory: $('clipCategory'),
  clipTitle: $('clipTitle'),
  ttsBadge: $('ttsBadge'),
  swipeProgress: $('swipeProgress'),
  nextClipBtn: $('nextClipBtn'),
  modeGrid: $('modeGrid'),
  otohimeToggle: $('otohimeToggle'),
  waterVolSlider: $('waterVolSlider'),
  waterVolVal: $('waterVolVal'),
  btnOccupiedVoice: $('btnOccupiedVoice'),
  btnCough: $('btnCough'),
  btnKnock: $('btnKnock'),
  rhythmGroup: $('rhythmGroup'),
  timerGroup: $('timerGroup'),
  masterVolSlider: $('masterVolSlider'),
  masterVolVal: $('masterVolVal'),
  bgmVolSlider: $('bgmVolSlider'),
  bgmVolVal: $('bgmVolVal'),
  voiceSelect: $('voiceSelect'),
  customPickBtn: $('customPickBtn'),
  customFilesInput: $('customFilesInput'),
  customCountLabel: $('customCountLabel'),
  panicStopBtn: $('panicStopBtn'),
  spectrumCanvas: $('spectrumCanvas')
};

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const prefs = {
  mode: 'feed',
  rhythm: 'normal',
  autoStopMinutes: 15,
  otohimeOverlay: false,
  masterVol: 75,
  bgmVol: 42,
  waterVol: 38,
  voiceURI: '',
  ...loadPrefs()
};
if (prefs.mode === 'custom') prefs.mode = 'feed';

const engine = new OccupiedEngine(syncUI);
engine.setPreferences({
  mode: prefs.mode,
  rhythm: prefs.rhythm,
  autoStopMinutes: prefs.autoStopMinutes,
  otohimeOverlay: prefs.otohimeOverlay,
  masterVol: prefs.masterVol / 100,
  bgmVol: prefs.bgmVol / 100,
  waterVol: prefs.waterVol / 100,
  voiceURI: prefs.voiceURI
});

let rafId = 0;
let lastSecText = '';

function syncSegmented(container, attr, value) {
  container.querySelectorAll('button').forEach((btn) => {
    const active = String(btn.dataset[attr]) === String(value);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function populateVoices() {
  const voices = engine.getChineseVoices();
  const prev = prefs.voiceURI;
  els.voiceSelect.innerHTML = '<option value="">自动选择中文语音</option>';
  voices.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    if (v.voiceURI === prev) opt.selected = true;
    els.voiceSelect.appendChild(opt);
  });
  els.ttsBadge.textContent = voices.length ? `中文语音 ${voices.length} 路` : (engine.hasTts() ? '默认合成 + BGM' : '纯BGM外放');
}

function syncLoop() {
  if (engine.active && document.visibilityState === 'visible') {
    if (!rafId) rafId = requestAnimationFrame(tickFrame);
  } else if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function syncUI(state) {
  const on = state.active;
  document.body.classList.toggle('is-occupied', on);
  els.toggleMainBtn.setAttribute('aria-pressed', String(on));
  els.panicStopBtn.disabled = !on;
  const blocked = on && (state.audioState === 'blocked' || state.audioState === 'interrupted' || state.audioState === 'suspended');
  els.placardEn.textContent = on ? (blocked ? 'TAP TO RESUME' : 'OCCUPIED!') : 'VACANT';
  els.placardZh.textContent = on
    ? (blocked ? '音频被系统暂停，点此恢复外放' : '里面有人 · 正在外放占位（点击停止）')
    : '点击开启 · 占坑防闯入';
  els.nextClipBtn.disabled = !on || state.mode === 'otohime';
  els.wakeBadge.classList.toggle('is-locked', state.wakeLocked);
  els.wakeBadge.textContent = state.wakeLocked ? '屏幕常亮: 已锁' : (on ? '屏幕常亮: 常规' : '屏幕常亮: 待机');
  syncSegmented(els.modeGrid, 'mode', state.mode);

  if (on && state.clip) {
    els.clipCategory.textContent = state.clip.tag;
    els.clipTitle.textContent = state.notice ? `${state.clip.title}（${state.notice}）` : state.clip.title;
  } else {
    els.clipCategory.textContent = state.notice ? '提示' : '待机中';
    els.clipTitle.textContent = state.notice || '按下上方红色指示牌，立即模拟「有人在里面刷手机」';
    els.swipeProgress.style.width = '0%';
    lastSecText = '00:00';
    els.elapsedLabel.textContent = lastSecText;
    drawSpectrum(false);
  }
  syncLoop();
}

function drawSpectrum(active) {
  const canvas = els.spectrumCanvas;
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const bars = engine.synth.getBars(22);
  const gap = 4;
  const bw = (w - gap * (bars.length + 1)) / bars.length;

  bars.forEach((val, i) => {
    const level = active ? Math.max(0.12, val) : 0.08;
    const bh = Math.round(level * (h - 12));
    const x = gap + i * (bw + gap);
    const y = h - bh - 6;
    ctx.fillStyle = active ? (level > 0.55 ? '#ff3b30' : '#ffb020') : '#2b313a';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, bw, bh, 3);
    } else {
      ctx.rect(x, y, bw, bh);
    }
    ctx.fill();
  });
}

function tickFrame() {
  rafId = 0;
  if (!engine.active || document.visibilityState !== 'visible') return;
  const now = Date.now();
  const secText = fmtTime(now - engine.startedAt);
  if (secText !== lastSecText) {
    lastSecText = secText;
    els.elapsedLabel.textContent = secText;
  }
  if (engine.clipDurationMs > 0) {
    const pct = Math.min(100, ((now - engine.clipStartedAt) / engine.clipDurationMs) * 100);
    els.swipeProgress.style.width = `${pct.toFixed(1)}%`;
  } else {
    els.swipeProgress.style.width = '100%';
  }
  drawSpectrum(true);
  rafId = requestAnimationFrame(tickFrame);
}

els.toggleMainBtn.addEventListener('click', () => {
  if (!engine.active) {
    engine.start();
    return;
  }
  const st = engine.audioState;
  if (st === 'blocked' || st === 'interrupted' || st === 'suspended') {
    engine.synth.ensureContext();
    engine.nextClip(true);
    return;
  }
  engine.stop();
});

els.panicStopBtn.addEventListener('click', () => engine.stop({ silent: true }));
els.nextClipBtn.addEventListener('click', () => engine.nextClip(false));
els.btnOccupiedVoice.addEventListener('click', () => engine.triggerEmergency('voice'));
els.btnCough.addEventListener('click', () => engine.triggerEmergency('cough'));
els.btnKnock.addEventListener('click', () => engine.triggerEmergency('knock'));

els.modeGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  const target = btn.dataset.mode;
  engine.switchMode(target);
  if (engine.mode !== 'custom') {
    prefs.mode = engine.mode;
    savePrefs(prefs);
  }
});

els.rhythmGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-rhythm]');
  if (!btn) return;
  prefs.rhythm = btn.dataset.rhythm;
  syncSegmented(els.rhythmGroup, 'rhythm', prefs.rhythm);
  savePrefs(prefs);
  engine.setPreferences({ rhythm: prefs.rhythm });
});

els.timerGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-minutes]');
  if (!btn) return;
  prefs.autoStopMinutes = Number(btn.dataset.minutes);
  syncSegmented(els.timerGroup, 'minutes', prefs.autoStopMinutes);
  els.autoStopLabel.textContent = prefs.autoStopMinutes ? `定时 ${prefs.autoStopMinutes}m` : '定时 不限';
  savePrefs(prefs);
  engine.setPreferences({ autoStopMinutes: prefs.autoStopMinutes });
});

els.otohimeToggle.addEventListener('change', () => {
  prefs.otohimeOverlay = els.otohimeToggle.checked;
  savePrefs(prefs);
  engine.setPreferences({ otohimeOverlay: prefs.otohimeOverlay });
});

els.waterVolSlider.addEventListener('input', () => {
  prefs.waterVol = Number(els.waterVolSlider.value);
  els.waterVolVal.textContent = `${prefs.waterVol}%`;
  savePrefs(prefs);
  engine.setPreferences({ waterVol: prefs.waterVol / 100 });
});

els.masterVolSlider.addEventListener('input', () => {
  prefs.masterVol = Number(els.masterVolSlider.value);
  els.masterVolVal.textContent = `${prefs.masterVol}%`;
  savePrefs(prefs);
  engine.setPreferences({ masterVol: prefs.masterVol / 100 });
});

els.bgmVolSlider.addEventListener('input', () => {
  prefs.bgmVol = Number(els.bgmVolSlider.value);
  els.bgmVolVal.textContent = `${prefs.bgmVol}%`;
  savePrefs(prefs);
  engine.setPreferences({ bgmVol: prefs.bgmVol / 100 });
});

els.voiceSelect.addEventListener('change', () => {
  prefs.voiceURI = els.voiceSelect.value;
  savePrefs(prefs);
  engine.setPreferences({ voiceURI: prefs.voiceURI });
});

els.customPickBtn.addEventListener('click', () => els.customFilesInput.click());

els.customFilesInput.addEventListener('change', () => {
  const count = engine.setCustomFiles(els.customFilesInput.files);
  els.customCountLabel.textContent = count ? `已导入 ${count} 条` : '未导入';
  if (count > 0) {
    engine.switchMode('custom');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') populateVoices();
  syncLoop();
});

syncSegmented(els.modeGrid, 'mode', prefs.mode);
syncSegmented(els.rhythmGroup, 'rhythm', prefs.rhythm);
syncSegmented(els.timerGroup, 'minutes', prefs.autoStopMinutes);
els.autoStopLabel.textContent = prefs.autoStopMinutes ? `定时 ${prefs.autoStopMinutes}m` : '定时 不限';
els.otohimeToggle.checked = Boolean(prefs.otohimeOverlay);
els.waterVolSlider.value = prefs.waterVol;
els.waterVolVal.textContent = `${prefs.waterVol}%`;
els.masterVolSlider.value = prefs.masterVol;
els.masterVolVal.textContent = `${prefs.masterVol}%`;
els.bgmVolSlider.value = prefs.bgmVol;
els.bgmVolVal.textContent = `${prefs.bgmVol}%`;

populateVoices();
if (engine.hasTts() && 'onvoiceschanged' in window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = populateVoices;
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

syncUI({ active: false, mode: prefs.mode, audioState: 'idle', notice: '', clip: null, wakeLocked: false });
