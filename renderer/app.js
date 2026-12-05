'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const FAIRY_EYE_SVG = `
<!-- SPDX-License-Identifier: Apache-2.0 Adapted from Fairy-DSH, Copyright 2026 Chengzhibense. Source commit d639887a386b0de6fef2e61c97dc268631854591: mascot-geometry.js / mascot-eye-svg.js. Modified for Fairy Island: standalone inline SVG, offline animation anchors, reduced browser effects. -->
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-1 -1 162 162" aria-hidden="true" focusable="false">
<defs>
<linearGradient id="outer-gradient" x1=".2" y1="0" x2=".8" y2="1">
<stop stop-color="#3145d6"/><stop offset=".54" stop-color="#2233b2"/><stop offset="1" stop-color="#2b3cbc"/>
</linearGradient>
<radialGradient id="sclera-halo-gradient" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="56" color-interpolation="linearRGB">
<stop offset=".82" stop-color="#ffffff" stop-opacity="0"/><stop offset=".864" stop-color="#ffffff" stop-opacity=".22"/><stop offset=".875" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".89" stop-color="#ffffff" stop-opacity=".19"/><stop offset=".91" stop-color="#ffffff" stop-opacity=".11"/><stop offset=".94" stop-color="#ffffff" stop-opacity=".07"/><stop offset=".96" stop-color="#ffffff" stop-opacity=".035"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<radialGradient id="outer-halo-gradient" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="79" color-interpolation="linearRGB">
<stop offset=".80" stop-color="#ffffff" stop-opacity="0"/><stop offset=".84" stop-color="#ffffff" stop-opacity=".10"/><stop offset=".868" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".90" stop-color="#ffffff" stop-opacity=".18"/><stop offset=".95" stop-color="#ffffff" stop-opacity=".06"/><stop offset=".99" stop-color="#ffffff" stop-opacity=".02"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
</radialGradient>
<radialGradient id="highlight-halo-gradient" gradientUnits="userSpaceOnUse" cx="98" cy="100.5" r="18" color-interpolation="linearRGB">
<stop offset=".53" stop-color="#f5f8fd" stop-opacity="0"/><stop offset=".56" stop-color="#f5f8fd" stop-opacity=".16"/><stop offset=".611" stop-color="#f5f8fd" stop-opacity=".43"/><stop offset=".72" stop-color="#f5f8fd" stop-opacity=".19"/><stop offset=".77" stop-color="#f5f8fd" stop-opacity=".12"/><stop offset=".83" stop-color="#f5f8fd" stop-opacity=".055"/><stop offset=".89" stop-color="#f5f8fd" stop-opacity=".02"/><stop offset=".96" stop-color="#f5f8fd" stop-opacity=".004"/><stop offset="1" stop-color="#f5f8fd" stop-opacity="0"/>
</radialGradient>
<clipPath id="fz3-lid-cover-clip"><circle cx="80" cy="80" r="56"/></clipPath>
</defs>
<g id="fairy">
<circle id="outer-halo" cx="80" cy="80" r="79" fill="url(#outer-halo-gradient)"/>
<circle id="contrast-edge" cx="80" cy="80" r="68" fill="none" stroke="#dceaff" stroke-width="1.8"/>
<circle id="outer-disc" cx="80" cy="80" r="68" fill="url(#outer-gradient)" stroke="#f2fbff" stroke-width="1.2"/>
<g id="corners" transform="rotate(0 80 80)" fill="#1f2573">
<circle cx="80" cy="80" r="51.75"/><rect x="37" y="37" width="86" height="86" rx="2" transform="rotate(3 80 80)"/>
</g>
<g id="eye-anatomy">
<g id="sclera" transform="translate(80 80) scale(1) translate(-80 -80)">
<circle cx="80" cy="80" r="48" fill="#eef0f5"/><circle id="sclera-halo" cx="80" cy="80" r="56" fill="url(#sclera-halo-gradient)"/><circle cx="80" cy="80" r="48" fill="none" stroke="#ffffff" stroke-width=".8" stroke-opacity=".16"/>
</g>
<g id="iris-outer" transform="translate(80 80) scale(1) translate(-80 -80)"><circle cx="80" cy="80" r="33" fill="#9daee0"/></g>
<g id="iris-blue" transform="translate(80 80) scale(1) translate(-80 -80)"><circle cx="80" cy="80" r="24.15" fill="#eef0f5"/><circle cx="80" cy="80" r="23.5" fill="#2f74c9"/></g>
<g id="pupil" transform="translate(80 80) scale(1) translate(-80 -80)"><circle cx="80" cy="80" r="16.6" fill="none" stroke="#f5f8fd" stroke-width=".1"/><circle cx="80" cy="80" r="16" fill="#2e2f78"/></g>
<g id="highlight" transform="translate(80 80) scale(1) translate(-80 -80)"><circle id="highlight-halo" cx="98" cy="100.5" r="18" fill="url(#highlight-halo-gradient)"/><circle id="catchlight-lower-right" cx="98" cy="100.5" r="11" fill="#f5f8fd"/></g>
</g>
<g id="fz3-lid-cover" clip-path="url(#fz3-lid-cover-clip)"><path class="fz3-lid-shape" d="M20 60 Q80 90 140 60 V-40 H20 Z" fill="#1f2573"/></g>
</g>
</svg>`;

function fluentGlyph(code) {
  return `<span class="fluent-glyph" aria-hidden="true">&#x${code};</span>`;
}

const ICONS = {
  windows: fluentGlyph('E782'),
  desktop: fluentGlyph('E7F4'),
  screenshot: fluentGlyph('E722'),
  lock: fluentGlyph('E72E'),
  settings: fluentGlyph('E713'),
  sleep: fluentGlyph('E708'),
  refresh: fluentGlyph('E72C'),
  volume: fluentGlyph('E767'),
  all: '<svg viewBox="0 0 20 20"><rect x="3" y="3" width="5.5" height="5.5" rx="1.2"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2"/></svg>',
};

const QUICK_ACTIONS = [
  { action: 'taskbar.win', label: 'Win 菜单', sub: 'TASKBAR', icon: ICONS.windows, tone: '', toast: '任务栏 / 开始菜单已唤出', collapse: true },
  { action: 'desktop.show', label: '显示桌面', sub: 'SHOW DESKTOP', icon: ICONS.desktop, tone: '', toast: '已显示桌面', collapse: true },
  { action: 'system.screenshot', label: '截屏', sub: 'SCREEN CLIP', icon: ICONS.screenshot, tone: '', toast: '已打开截图工具', collapse: true },
  { action: 'system.lock', label: '锁定', sub: 'LOCK', icon: ICONS.lock, tone: '', toast: '正在锁定…', collapse: true },
  { action: 'system.settings', label: '系统设置', sub: 'SETTINGS', icon: ICONS.settings, tone: '', toast: '已打开系统设置', collapse: true },
  { action: 'system.sleep', label: '睡眠', sub: 'SLEEP', icon: ICONS.sleep, tone: '', toast: '进入睡眠…', collapse: true },
];

const state = {
  config: {},
  boot: false,
  expanded: false,
  view: 'home',
  mood: 'idle',
  taskbar: {},
  stats: null,
  quickApps: [],
  allApps: [],
  appsLoaded: false,
  appsLoading: false,
  appsQuery: '',
  fallbackIcon: '',
  windows: [],
  cpuHistory: [],
  ignoreMouse: true,
  blinking: false,
  toastTimer: null,
  moodTimer: null,
  idleTimer: null,
  statusTimer: null,
  hoverStatus: false,
  defaultStatus: 'Fairy 在线',
  systemAccent: '',
  systemDark: true,
  suppressClickUntil: 0,
  bubble: false,
  bubbleTimer: null,
  bubbleHover: false,
  bubbleDuration: 9000,
  pendingBubble: null,
  voiceAudio: null,
  voiceProfiles: [],
  voicePreviewing: false,
  profile: null,
  memos: [],
  ai: { hasKey: false, maskedKey: '', enabled: false },
  shortcut: { registered: false, accelerator: '', error: '' },
  interaction: null,
};

const eyes = {};
let island;
let toast;
let clockTimer;
let bootTimer;
let compactDrag = null;

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function eyeMarkup() {
  return `<span class="fairy-halo" aria-hidden="true"></span>
    <span class="fairy-ring" aria-hidden="true"></span>
    <div class="fairy-svg">${FAIRY_EYE_SVG}</div>
    <span class="fairy-scan" aria-hidden="true"></span>
    <span class="fairy-flash" aria-hidden="true"></span>
    <div class="eye-glitch" aria-hidden="true"></div>`;
}

function renderEyes() {
  $$('[data-eye]').forEach((host) => {
    const role = host.dataset.eye;
    host.classList.add('fairy-eye');
    host.innerHTML = eyeMarkup();
    host.dataset.mood = 'idle';
    if (role === 'boot') host.dataset.lid = 'boot';
    eyes[role] = host;
  });
}

function visibleEyes() {
  return ['mini', 'bubble', 'hero'].map((role) => eyes[role]).filter(Boolean);
}

function idEyes() {
  return visibleEyes();
}

function setLid(lid) {
  for (const eye of idEyes()) {
    if (lid) eye.dataset.lid = lid;
    else delete eye.dataset.lid;
  }
}

function setMood(mood, duration = 0) {
  state.mood = mood;
  clearTimeout(state.moodTimer);
  for (const eye of idEyes()) eye.dataset.mood = mood;
  if (mood === 'thinking' || mood === 'working') {
    setLid('think');
  } else if (mood === 'done') {
    setLid('soft');
  } else if (!state.blinking) {
    setLid('');
  }
  if (duration > 0) {
    state.moodTimer = setTimeout(() => setMood('idle'), duration);
  }
}

function blink() {
  if (state.mood === 'working' || state.mood === 'thinking' || state.boot) return;
  state.blinking = true;
  for (const eye of idEyes()) {
    eye.dataset.lid = 'blink';
    eye.dataset.blink = '1';
  }
  setTimeout(() => {
    state.blinking = false;
    for (const eye of idEyes()) {
      delete eye.dataset.lid;
      delete eye.dataset.blink;
      if (state.mood === 'thinking' || state.mood === 'working') eye.dataset.lid = 'think';
      if (state.mood === 'done') eye.dataset.lid = 'soft';
    }
  }, 320);
  if (Math.random() < 0.24) {
    setTimeout(() => {
      if (state.mood !== 'idle') return;
      state.blinking = true;
      for (const eye of idEyes()) {
        eye.dataset.lid = 'blink';
        eye.dataset.blink = '1';
      }
      setTimeout(() => {
        state.blinking = false;
        for (const eye of idEyes()) {
          delete eye.dataset.lid;
          delete eye.dataset.blink;
        }
      }, 320);
    }, 350);
  }
}

function glance() {
  if (state.mood !== 'idle' || state.boot) return;
  const dir = Math.random() < 0.5 ? 'l' : 'r';
  for (const eye of idEyes()) eye.dataset.glance = dir;
  setTimeout(() => {
    for (const eye of idEyes()) delete eye.dataset.glance;
  }, 760);
}

function glitch() {
  if (state.config.reducedMotion || state.boot) return;
  const eye = state.expanded ? eyes.hero : eyes.mini;
  if (!eye) return;
  const layer = eye.querySelector('.eye-glitch');
  if (!layer) return;
  const svg = eye.querySelector('.fairy-svg').innerHTML;
  const bands = 2 + Math.floor(Math.random() * 2);
  const parts = [];
  for (let index = 0; index < bands; index += 1) {
    const top = 16 + Math.random() * 52;
    const height = 8 + Math.random() * 15;
    const bottom = Math.max(0, 100 - top - height);
    const dx = (Math.random() * 9 - 4.5).toFixed(1);
    const opacity = (0.35 + Math.random() * 0.45).toFixed(2);
    parts.push(`<div class="eye-glitch-band" style="clip-path:inset(${top.toFixed(1)}% 0 ${bottom.toFixed(1)}% 0);transform:translateX(${dx}px);opacity:${opacity}">${svg}</div>`);
  }
  layer.innerHTML = `${parts.join('')}<span class="eye-glitch-line"></span>`;
  eye.dataset.glitch = '1';
  setTimeout(() => {
    layer.innerHTML = '';
    delete eye.dataset.glitch;
  }, 230);
}

function scheduleIdle() {
  clearTimeout(state.idleTimer);
  const base = state.config.reducedMotion ? 6200 : 3400;
  const span = state.config.reducedMotion ? 7000 : 5200;
  const wait = base + Math.random() * span;
  state.idleTimer = setTimeout(() => {
    blink();
    if (Math.random() < 0.45) setTimeout(glance, 520);
    if (Math.random() < 0.25) setTimeout(glitch, 880);
    scheduleIdle();
  }, wait);
}

function currentTaskbarLabel() {
  if (!state.config.hideTaskbar) return '任务栏正常显示';
  if (!state.taskbar || !state.taskbar.guard) return '任务栏守卫未运行';
  if (state.taskbar.visible) return '任务栏已唤出 · 点击空白处收起';
  return '任务栏仅 Win 唤出';
}

function setDefaultStatus(text) {
  state.defaultStatus = text;
  updateMiniStatus();
}

function updateMiniStatus() {
  const node = $('#miniStatus');
  if (!node) return;
  if (state.config.hideTaskbar === false) {
    node.textContent = state.hoverStatus ? '点击展开 Fairy 面板' : 'Fairy 在线';
    return;
  }
  if (state.hoverStatus && !state.boot) {
    node.textContent = '点击展开 · 按住眼徽可拖动';
    return;
  }
  node.textContent = currentTaskbarLabel();
}

function flashStatus(text, duration = 2400) {
  clearTimeout(state.statusTimer);
  const node = $('#miniStatus');
  if (node) node.textContent = text;
  state.statusTimer = setTimeout(() => {
    state.statusTimer = null;
    updateMiniStatus();
  }, duration);
}

function formatClock(now, withSeconds) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  if (!withSeconds) return `${hh}:${mm}`;
  return `${hh}:${mm}:${String(now.getSeconds()).padStart(2, '0')}`;
}

function normalizeAccent(value) {
  let hex = String(value || '').replace('#', '').trim();
  if (hex.length === 8) hex = hex.slice(0, 6);
  if (hex.length === 6 && /^[0-9a-f]{6}$/i.test(hex)) return `#${hex}`;
  return '#6aa9ff';
}

function hexToRgb(hex) {
  const value = normalizeAccent(hex).slice(1);
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function mixColor(hex, target, amount) {
  const from = hexToRgb(hex);
  const to = hexToRgb(target);
  const mixed = from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function ensureVividAccent(hex) {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;
  if (max < 90 || saturation < 0.18) return mixColor(hex, '#5b9dff', 0.72);
  if (max < 140) return mixColor(hex, '#ffffff', 0.22);
  return hex;
}

function applyTheme(theme) {
  const selected = ['fairy', 'system', 'light', 'violet'].includes(theme) ? theme : 'fairy';
  state.config.theme = selected;
  const light = selected === 'light' || (selected === 'system' && !state.systemDark);
  let accent = '#6aa9ff';
  let accent2 = '#75e7ff';
  let glow = '48,92,255';
  if (selected === 'system') {
    accent = ensureVividAccent(normalizeAccent(state.systemAccent || '#6aa9ff'));
    accent2 = mixColor(accent, '#ffffff', 0.42);
    glow = hexToRgb(accent).join(',');
  } else if (selected === 'violet') {
    accent = '#b58cff';
    accent2 = '#f0b2ff';
    glow = '124, 92, 255';
  } else if (selected === 'light') {
    accent = '#2f6fd6';
    accent2 = '#178fc4';
    glow = '47, 111, 214';
  }
  const root = document.documentElement.style;
  root.setProperty('--accent', accent);
  root.setProperty('--accent-2', accent2);
  root.setProperty('--cyan', accent2);
  root.setProperty('--accent-rgb', glow);
  document.body.dataset.light = light ? 'true' : 'false';
  if (island) island.dataset.theme = selected;
  $$('.theme-choice').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.themeValue === selected ? 'true' : 'false');
  });
}

function weekdayName(day) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][day];
}

function greetingFor(now) {
  const hour = now.getHours();
  if (hour < 5) return '深夜了，主人。Fairy 保持警戒。';
  if (hour < 9) return '早上好，主人。Fairy 已就位。';
  if (hour < 12) return '上午好，主人。H.D.D 全链路在线。';
  if (hour < 14) return '中午好，主人。记得让眼睛休息一下。';
  if (hour < 18) return '下午好，主人。今天也交给 Fairy。';
  if (hour < 22) return '晚上好，主人。Fairy 已准备好。';
  return '夜深了，主人。Fairy 仍在待机。';
}

function tickClock() {
  const now = new Date();
  const withSeconds = Boolean(state.config.showSeconds);
  const clock = formatClock(now, withSeconds);
  const miniTime = $('#miniTime');
  const heroClock = $('#heroClock');
  if (miniTime) miniTime.textContent = clock;
  if (heroClock) heroClock.textContent = clock;
  const week = weekdayName(now.getDay());
  const miniWeek = $('#miniWeek');
  if (miniWeek) miniWeek.textContent = week;
  const compactDate = $('#compactDate');
  if (compactDate) compactDate.textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${week}`;
  const date = $('#heroDate');
  if (date) date.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · ${week}`;
  const greeting = $('#greeting');
  if (greeting) greeting.textContent = greetingFor(now);
}

function updateBattery(battery) {
  const level = battery && Number.isFinite(battery.percent) ? battery.percent : null;
  const mini = $('#miniBattery');
  const chip = $('#batteryChip');
  if (mini) mini.textContent = level == null ? '--' : `${level}%`;
  if (chip) {
    const glyph = chip.querySelector('.battery-glyph');
    const value = chip.querySelector('b');
    if (value) value.textContent = level == null ? '--' : `${level}%`;
    if (glyph) {
      glyph.style.setProperty('--level', `${Math.max(3, Math.min(100, level == null ? 60 : level))}%`);
      const tone = level == null ? '#55e7ab' : level <= 20 ? '#ff7d8f' : level <= 40 ? '#ffc66d' : battery && battery.charging ? '#75e7ff' : '#55e7ab';
      glyph.style.setProperty('--battery-tone', tone);
    }
  }
}

function updateNetwork(online) {
  const chip = $('#networkChip');
  if (chip) {
    const value = chip.querySelector('b');
    if (value) value.textContent = online ? '在线' : '离线';
    chip.classList.toggle('is-offline', !online);
  }
  const signal = $('#compactSignal');
  if (signal) {
    signal.classList.toggle('is-offline', !online);
    signal.title = online ? '网络在线' : '网络离线';
    signal.setAttribute('aria-label', signal.title);
  }
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `已运行 ${days}天 ${hours}小时`;
  if (hours > 0) return `已运行 ${hours}小时 ${minutes}分`;
  return `已运行 ${minutes}分`;
}

function drawSparkline() {
  const values = state.cpuHistory;
  if (!values.length) return;
  const width = 180;
  const height = 54;
  const pad = 3;
  const step = values.length > 1 ? (width - pad * 2) / 27 : 0;
  const points = [];
  values.forEach((value, index) => {
    const x = pad + index * step;
    const y = height - pad - (Math.max(0, Math.min(100, value)) / 100) * (height - pad * 2);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  const line = $('#sparkLine');
  const area = $('#sparkArea');
  if (line) line.setAttribute('points', points.join(' '));
  if (area) {
    if (points.length > 1) {
      area.setAttribute('points', `${pad},${height - pad} ${points.join(' ')} ${(pad + (values.length - 1) * step).toFixed(1)},${height - pad}`);
    } else {
      area.setAttribute('points', '');
    }
  }
}

function applyStats(stats) {
  state.stats = stats;
  if (stats.battery) updateBattery(stats.battery);
  updateNetwork(stats.online);
  const cpu = Math.max(0, Math.min(100, Number(stats.cpu) || 0));
  const memory = Math.max(0, Math.min(100, Number(stats.memory) || 0));
  state.cpuHistory.push(cpu);
  if (state.cpuHistory.length > 28) state.cpuHistory.shift();
  const cpuValue = $('#cpuValue');
  const cpuMeter = $('#cpuMeter');
  const memMeter = $('#memMeter');
  const cpuBar = $('#cpuBar');
  const memBar = $('#memBar');
  const memoryDetail = $('#memoryDetail');
  const uptimeText = $('#uptimeText');
  if (cpuValue) cpuValue.textContent = String(cpu);
  if (cpuMeter) cpuMeter.textContent = `${cpu}%`;
  if (memMeter) memMeter.textContent = `${memory}%`;
  if (cpuBar) cpuBar.style.width = `${cpu}%`;
  if (memBar) memBar.style.width = `${memory}%`;
  if (memoryDetail) memoryDetail.textContent = `${stats.memoryUsedGb} / ${stats.memoryTotalGb} GB`;
  if (uptimeText) uptimeText.textContent = formatUptime(stats.uptime);
  drawSparkline();
}

function updateTaskbar(taskbar) {
  if (!taskbar) return;
  state.taskbar = taskbar;
  if (taskbar.battery) updateBattery(taskbar.battery);
  updateMiniStatus();
  const hint = $('#taskbarHint');
  if (hint) {
    hint.classList.remove('is-warn', 'is-off');
    if (!state.config.hideTaskbar) {
      hint.classList.add('is-off');
      hint.querySelector('span').textContent = '任务栏正常显示 · 可在设置中隐藏';
    } else if (!taskbar.guard) {
      hint.classList.add('is-warn');
      hint.querySelector('span').textContent = '任务栏守卫未运行 · 请检查日志';
    } else if (taskbar.visible) {
      hint.querySelector('span').textContent = '任务栏已唤出 · 点击桌面空白处收起';
    } else {
      hint.querySelector('span').textContent = '任务栏已隐藏 · 单按 Win 唤出';
    }
  }
}

function renderQuickActions() {
  const grid = $('#quickGrid');
  if (!grid) return;
  grid.innerHTML = QUICK_ACTIONS.map((item) => `
    <button class="quick-button" data-action="${escapeHtml(item.action)}" data-toast="${escapeHtml(item.toast || '')}" title="${escapeHtml(item.label)}">
      <span class="qb-icon ${item.tone}">${item.icon}</span>
      <span class="qb-copy"><b>${escapeHtml(item.label)}</b><small>${escapeHtml(item.sub)}</small></span>
    </button>
  `).join('');
}

function iconMarkup(icon, fallback, label) {
  if (icon && icon.startsWith('data:image/')) {
    return `<img src="${icon}" alt="" draggable="false">`;
  }
  if (state.fallbackIcon && state.fallbackIcon.startsWith('data:image/')) {
    return `<img class="is-native-fallback" src="${state.fallbackIcon}" alt="" draggable="false">`;
  }
  const text = (fallback || label || '?').trim().slice(0, 1).toUpperCase();
  return escapeHtml(text);
}

function hueFor(label) {
  let hash = 0;
  for (const char of String(label || '?')) {
    hash = ((hash << 5) - hash + char.codePointAt(0)) | 0;
  }
  return Math.abs(hash) % 360;
}

function iconTileStyle(label) {
  return `--tile-hue:${hueFor(label)}`;
}

function renderQuickApps() {
  const grid = $('#quickApps');
  if (!grid) return;
  grid.innerHTML = state.quickApps.map((app) => {
    const isAll = app.id === 'all';
    const icon = isAll ? ICONS.all : iconMarkup(app.icon, app.label, app.label);
    const cls = isAll ? 'app-icon is-all' : 'app-icon';
    const tileStyle = isAll ? '' : iconTileStyle(app.label);
    return `<button class="app-button" data-app-id="${escapeHtml(app.id)}" data-app-target="${escapeHtml(app.target)}" data-app-label="${escapeHtml(app.label)}" title="${escapeHtml(app.label)}">
      <span class="${cls}" style="${tileStyle}">${icon}</span><span>${escapeHtml(app.label)}</span>
    </button>`;
  }).join('');
  if (!state.quickApps.length) {
    grid.innerHTML = '<div class="empty-state">正在读取应用…</div>';
  }
}

function renderAllApps() {
  const list = $('#appsList');
  if (!list) return;
  if (state.appsLoading) {
    list.innerHTML = '<div class="loading-state"><i></i>正在扫描开始菜单…</div>';
    return;
  }
  const query = state.appsQuery.trim().toLocaleLowerCase('zh-CN');
  const apps = state.allApps.filter((app) => !query || app.name.toLocaleLowerCase('zh-CN').includes(query));
  const count = $('#appsCount');
  if (count) count.textContent = `${apps.length} / ${state.allApps.length} 个应用`;
  if (!apps.length) {
    list.innerHTML = `<div class="empty-state">${state.allApps.length ? '没有匹配的应用' : '没有读到开始菜单快捷方式'}</div>`;
    return;
  }
  list.innerHTML = apps.map((app) => `
    <button class="app-button" data-app-target="${escapeHtml(app.path)}" data-app-label="${escapeHtml(app.name)}" title="${escapeHtml(app.name)}">
      <span class="app-icon" style="${iconTileStyle(app.name)}">${iconMarkup(app.icon, app.name, app.name)}</span>
      <span>${escapeHtml(app.name)}</span>
    </button>
  `).join('');
}

function renderWindows() {
  const list = $('#windowList');
  if (!list) return;
  if (!state.windows.length) {
    list.innerHTML = '<div class="empty-state">没有读取到可切换的窗口。点击刷新再试一次。</div>';
    return;
  }
  list.innerHTML = state.windows.slice(0, 4).map((item) => `
    <button class="window-item" data-hwnd="${escapeHtml(item.hwnd)}" title="${escapeHtml(item.title)}">
      <i class="window-dot"></i>
      <span class="window-title">${escapeHtml(item.title)}</span>
      <span class="window-proc">${escapeHtml(item.process || '')}</span>
    </button>
  `).join('');
}

function showToast(message, isError = false) {
  if (!toast) return;
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.toggle('is-error', Boolean(isError));
  toast.classList.add('is-show');
  state.toastTimer = setTimeout(() => {
    toast.classList.remove('is-show');
  }, isError ? 3200 : 2200);
}

function bubbleKicker(kind) {
  if (kind === 'weather' || kind === 'startup') return 'FAIRY Ⅲ · WEATHER LINK';
  if (kind === 'memo') return 'FAIRY Ⅲ · MEMO ALERT';
  if (kind === 'foreground') return 'FAIRY Ⅲ · DESKTOP WATCH';
  if (kind === 'reminder') return 'FAIRY Ⅲ · LIFE REMINDER';
  if (kind === 'serious') return 'FAIRY Ⅲ · SERIOUS MODE';
  return 'FAIRY Ⅲ · INTERACTION';
}

function scheduleBubbleHide(duration = state.bubbleDuration || 9000) {
  state.bubbleDuration = duration;
  clearTimeout(state.bubbleTimer);
  state.bubbleTimer = setTimeout(() => {
    if (!state.bubbleHover) hideBubble(true);
  }, duration);
}

function stopVoice() {
  const audio = state.voiceAudio;
  state.voiceAudio = null;
  if (!audio) return;
  try {
    audio.pause();
    audio.src = '';
  } catch {}
}

function playVoice(voice) {
  stopVoice();
  if (!voice || !voice.audio) return null;
  try {
    const audio = new Audio(`data:${voice.mime || 'audio/wav'};base64,${voice.audio}`);
    state.voiceAudio = audio;
    const updateDuration = () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const duration = Math.max(9000, Math.ceil((audio.duration + 1.4) * 1000));
      if (state.bubble && !state.bubbleHover) scheduleBubbleHide(duration);
    };
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('ended', () => {
      if (state.bubble && !state.bubbleHover) scheduleBubbleHide(3200);
    });
    audio.play().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

function showBubble(text, kind = 'random', voice = null) {
  if (!text) return;
  if (state.boot) {
    state.pendingBubble = { text, kind, voice };
    return;
  }
  if (state.expanded) {
    const greeting = $('#greeting');
    if (greeting) greeting.textContent = text;
    playVoice(voice);
    setMood('done', 1200);
    return;
  }
  state.bubble = true;
  state.pendingBubble = null;
  island.dataset.bubble = 'true';
  island.dataset.expanded = 'false';
  island.dataset.hoverPreview = 'false';
  const textNode = $('#bubbleText');
  if (textNode) textNode.textContent = text;
  const kicker = $('.bubble-kicker');
  if (kicker) kicker.textContent = bubbleKicker(kind);
  window.fairy.setMode('bubble');
  window.fairy.showWindow();
  setMood('done', 1100);
  playVoice(voice);
  scheduleBubbleHide();
}

function hideBubble(returnToCompact = true) {
  clearTimeout(state.bubbleTimer);
  state.bubbleTimer = null;
  state.bubble = false;
  state.bubbleHover = false;
  state.bubbleDuration = 9000;
  stopVoice();
  if (island) island.dataset.bubble = 'false';
  if (returnToCompact && !state.expanded && !state.boot) {
    setTimeout(() => {
      if (!state.expanded && !state.boot && !state.bubble) window.fairy.setMode('collapsed');
    }, 430);
  }
}

function setExpanded(expanded) {
  state.expanded = Boolean(expanded);
  if (state.expanded) hideBubble(false);
  if (state.expanded && !state.boot) window.fairy.setMode('expanded');
  island.dataset.expanded = state.expanded ? 'true' : 'false';
  if (state.expanded) {
    state.boot = false;
    island.dataset.boot = 'false';
    island.dataset.hoverPreview = 'false';
    window.fairy.focusWindow();
    setMood('thinking', 520);
    setView('home');
    loadWindows();
  } else {
    island.dataset.hoverPreview = state.config.hoverPreview ? 'true' : 'false';
    state.hoverStatus = false;
    updateMiniStatus();
    window.fairy.setIgnoreMouse(false);
    if (!state.boot && !state.bubble) {
      setTimeout(() => {
        if (!state.expanded && !state.boot && !state.bubble) window.fairy.setMode('collapsed');
      }, 470);
    }
  }
}

function setView(view) {
  state.view = view;
  island.dataset.view = view;
  $('#homeView').hidden = view !== 'home';
  $('#appsView').hidden = view !== 'apps';
  $('#settingsView').hidden = view !== 'settings';
  $('#aiView').hidden = view !== 'ai';
  $('#profileView').hidden = view !== 'profile';
  $('#memosView').hidden = view !== 'memos';
  if (view === 'apps' && !state.appsLoaded) loadAllApps();
  if (view === 'settings') syncSettings();
  if (view === 'ai') loadAiView();
  if (view === 'profile') loadProfileView();
  if (view === 'memos') loadMemosView();
}

function syncSettings() {
  $$('.switch[data-config]').forEach((button) => {
    const key = button.dataset.config;
    let value = Boolean(state.config[key]);
    if (key === 'autoLaunch') value = Boolean(state.config.autoLaunch);
    button.setAttribute('aria-checked', value ? 'true' : 'false');
  });
  const foregroundMode = $('#foregroundMode');
  if (foregroundMode) foregroundMode.value = state.config.foregroundMode || 'off';
  const seriousStart = $('#seriousStart');
  if (seriousStart) seriousStart.textContent = state.config.foregroundMode === 'serious' ? '立即判断' : '开启并判断';
  $$('.theme-choice').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.themeValue === (state.config.theme || 'fairy') ? 'true' : 'false');
  });
  const version = $('#versionLabel');
  if (version) version.textContent = `v${state.version || '1.0.0'}`;
}

function applyConfig(config) {
  if (!config) return;
  state.config = { ...state.config, ...config };
  if (config.voice && Array.isArray(config.voice.profiles)) state.voiceProfiles = config.voice.profiles;
  document.body.dataset.reduced = state.config.reducedMotion ? 'true' : 'false';
  island.dataset.hoverPreview = state.config.hoverPreview ? 'true' : 'false';
  applyTheme(state.config.theme);
  syncSettings();
  renderVoiceProfiles();
  updateMiniStatus();
  if (state.view === 'ai') fillAiFields();
  const dataPath = $('#dataPath');
  if (dataPath && state.userData) dataPath.textContent = state.userData;
}

async function loadQuickApps() {
  try {
    const result = await window.fairy.action('apps.quick');
    if (result.ok) {
      state.quickApps = result.apps;
      if (result.fallbackIcon) state.fallbackIcon = result.fallbackIcon;
      renderQuickApps();
    }
  } catch (error) {
    showToast(`应用读取失败：${error.message}`, true);
  }
}

async function loadAllApps(force = false) {
  if (state.appsLoading) return;
  state.appsLoading = true;
  renderAllApps();
  try {
    const result = await window.fairy.action('apps.all', { force });
    if (!result.ok) throw new Error(result.error || '读取失败');
    state.allApps = result.apps;
    if (result.fallbackIcon) state.fallbackIcon = result.fallbackIcon;
    state.appsLoaded = true;
  } catch (error) {
    state.allApps = [];
    state.appsLoaded = true;
    showToast(`开始菜单读取失败：${error.message}`, true);
  } finally {
    state.appsLoading = false;
    renderAllApps();
  }
}

async function loadWindows() {
  try {
    const result = await window.fairy.action('windows.list');
    if (result.ok) {
      state.windows = result.windows || [];
      renderWindows();
    }
  } catch {
    state.windows = [];
    renderWindows();
  }
}

function frequencyLabel(value = state.config.frequency) {
  return {
    off: '关闭',
    low: '低频 · 3 小时',
    standard: '标准 · 2 小时',
    medium: '中频 · 1 小时',
    high: '高频 · 15 分钟',
  }[value] || '标准 · 2 小时';
}

function updateInteractionStatus() {
  const node = $('#interactionState');
  if (node) {
    node.textContent = state.config.frequency === 'off' ? '关闭' : `${frequencyLabel()} · 无每日上限`;
  }
  const serious = $('#seriousState');
  if (serious) {
    const info = state.interaction || {};
    const mode = state.config.foregroundMode || 'off';
    if (mode === 'off') serious.textContent = '超级认真：关闭';
    else if (mode === 'observe') serious.textContent = '前台轻观察：仅记录，不每分钟判断';
    else {
      const fg = info.seriousForeground;
      const fgText = fg && fg.app ? ` · 前台：${fg.app}${fg.hint ? ' / ' + String(fg.hint).slice(0, 36) : fg.title ? ' / ' + String(fg.title).slice(0, 28) : ''}` : '';
      serious.textContent = `超级认真：每 ${state.config.seriousIntervalMin || 5} 分钟 · ${info.seriousState || '等待'}${info.seriousFocusMin ? ` · 连续 ${info.seriousFocusMin} 分钟` : ''}${fgText}`;
    }
  }
  const shortcut = $('#shortcutState');
  if (shortcut) {
    const info = state.shortcut || {};
    if (info.registered) shortcut.textContent = `快捷键：${info.display || info.accelerator}`;
    else shortcut.textContent = info.error ? `快捷键：${info.error}` : '快捷键：未注册';
  }
}

function updateAiKeyState() {
  const node = $('#aiKeyState');
  if (!node) return;
  if (state.ai && state.ai.hasKey) {
    node.textContent = `已保存 ${state.ai.maskedKey || ''}`;
  } else {
    node.textContent = '未配置 Key';
  }
  const location = state.config.location;
  const locNode = $('#locationState');
  if (locNode) {
    locNode.textContent = location && location.city
      ? `${location.city}${location.region ? ' · ' + location.region : ''}`
      : '未定位';
  }
}

function fillAiFields() {
  const set = (id, value) => {
    const node = $(`#${id}`);
    if (node && document.activeElement !== node) node.value = value == null ? '' : value;
  };
  set('cityInput', (state.config.location && state.config.location.city) || (state.profile && state.profile.city) || '');
  set('quietStart', state.config.quietStart || '22:30');
  set('quietEnd', state.config.quietEnd || '08:00');
  set('reminderWaterMin', state.config.reminderWaterMin || 60);
  set('reminderSedentaryMin', state.config.reminderSedentaryMin || 55);
  set('reminderSleepTime', state.config.reminderSleepTime || '23:00');
  set('reminderFishOilTime', state.config.reminderFishOilTime || '12:30');
  set('reminderMagnesiumTime', state.config.reminderMagnesiumTime || '21:00');
  const foregroundMode = $('#foregroundMode');
  if (foregroundMode) foregroundMode.value = state.config.foregroundMode || 'off';
  const seriousStart = $('#seriousStart');
  if (seriousStart) seriousStart.textContent = state.config.foregroundMode === 'serious' ? '立即判断' : '开启并判断';
  const reminderState = $('#reminderState');
  if (reminderState) {
    const counts = (state.interaction && state.interaction.reminderCounts) || {};
    const total = Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0);
    reminderState.textContent = total ? `${total} 条本地语音` : '等待生成本地语音';
  }
  $$('.freq-choice').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.frequency === (state.config.frequency || 'standard') ? 'true' : 'false');
  });
  updateAiKeyState();
  updateInteractionStatus();
  renderVoiceProfiles();
}

function renderVoiceProfiles() {
  const select = $('#voiceProfile');
  if (!select) return;
  const profiles = Array.isArray(state.voiceProfiles) ? state.voiceProfiles : [];
  const current = state.config.voiceProfileId || 'fairy';
  select.innerHTML = profiles.length
    ? profiles.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('')
    : '<option value="">未找到本地音色</option>';
  if (profiles.some((item) => item.id === current)) select.value = current;
  const stateNode = $('#voiceState');
  if (stateNode) {
    stateNode.textContent = profiles.length
      ? `本地 GPT-SoVITS v2 · ${profiles.length} 个音色可选 · 模型只在本机`
      : '本地语音引擎未找到，请检查 _voice-engine';
  }
}

function fillProfileFields() {
  const profile = state.profile || {};
  const set = (id, value) => {
    const node = $(`#${id}`);
    if (node && document.activeElement !== node) node.value = value == null ? '' : value;
  };
  set('profileAddress', profile.address || '主人');
  set('profileCity', profile.city || '');
  set('workStart', profile.workStart || '08:30');
  set('workEnd', profile.workEnd || '23:00');
  set('profileFocus', profile.focus || '');
  set('profileInterests', Array.isArray(profile.interests) ? profile.interests.join('、') : '');
  set('profilePreferences', profile.preferences || '');
  set('profileNotes', profile.notes || '');
  const summary = $('#profileNavSummary');
  if (summary) {
    summary.textContent = profile.focus || profile.notes
      ? String(profile.focus || profile.notes).slice(0, 34)
      : '城市、主线、偏好与备注';
  }
}

function updateMemoSummary() {
  const open = state.memos.filter((memo) => !memo.done).length;
  const count = $('#memoCount');
  if (count) count.textContent = `${open} 条未完成`;
  const nav = $('#memoNavSummary');
  if (nav) nav.textContent = `${open} 条未完成${state.memos.length ? ' · 到期前提醒' : ''}`;
}

function renderMemos() {
  const list = $('#memoList');
  updateMemoSummary();
  if (!list) return;
  if (!state.memos.length) {
    list.innerHTML = '<div class="empty-state">还没有备忘录。添加一条，Fairy 会在到期前提醒。</div>';
    return;
  }
  list.innerHTML = state.memos.map((memo) => `
    <div class="memo-item ${memo.done ? 'is-done' : ''}" data-memo-id="${escapeHtml(memo.id)}">
      <button class="memo-check" data-memo-toggle="${escapeHtml(memo.id)}" aria-label="${memo.done ? '标为未完成' : '标为完成'}">${memo.done ? '✓' : '○'}</button>
      <div class="memo-copy">
        <b>${escapeHtml(memo.title)}</b>
        <span>${memo.due ? escapeHtml(memo.due.replace('T', ' ')) : '无到期时间'}${memo.priority === 'high' ? ' · 重要' : memo.priority === 'low' ? ' · 低' : ''}</span>
      </div>
      <button class="memo-delete" data-memo-delete="${escapeHtml(memo.id)}" aria-label="删除备忘录">×</button>
    </div>
  `).join('');
}

async function loadAiView() {
  syncSettings();
  fillAiFields();
  try {
    const [profileResult, memoResult, aiResult, stateResult, voiceResult] = await Promise.all([
      window.fairy.action('profile.get'),
      window.fairy.action('memos.list'),
      window.fairy.action('ai.status'),
      window.fairy.action('interaction.state'),
      window.fairy.action('voice.profiles'),
    ]);
    if (profileResult.ok) state.profile = profileResult.profile;
    if (memoResult.ok) state.memos = memoResult.memos;
    if (aiResult.ok) state.ai = { ...state.ai, ...aiResult };
    if (stateResult.ok) state.interaction = stateResult.state;
    if (voiceResult && Array.isArray(voiceResult.profiles)) state.voiceProfiles = voiceResult.profiles;
    fillAiFields();
    fillProfileFields();
    updateMemoSummary();
  } catch (error) {
    showToast(`互动设置读取失败：${error.message}`, true);
  }
}

async function loadProfileView() {
  fillProfileFields();
  try {
    const result = await window.fairy.action('profile.get');
    if (result.ok) state.profile = result.profile;
    fillProfileFields();
  } catch (error) {
    showToast(`用户画像读取失败：${error.message}`, true);
  }
}

async function loadMemosView() {
  renderMemos();
  try {
    const result = await window.fairy.action('memos.list');
    if (result.ok) state.memos = result.memos;
    renderMemos();
  } catch (error) {
    showToast(`备忘录读取失败：${error.message}`, true);
  }
}

async function saveConfigPatch(patch, toastText = '') {
  try {
    const result = await window.fairy.updateConfig(patch);
    if (!result.ok) throw new Error(result.error || '设置保存失败');
    applyConfig(result.config);
    if (toastText) showToast(toastText);
    return result;
  } catch (error) {
    showToast(error.message, true);
    return null;
  }
}

async function executeAction(name, payload = {}, options = {}) {
  const { toast: toastText = '', collapse = true, mood = 'working' } = options;
  setMood(mood);
  try {
    const result = await window.fairy.action(name, payload);
    if (!result || !result.ok) throw new Error((result && result.error) || '操作失败');
    setMood('done', 1100);
    if (toastText) showToast(toastText);
    if (collapse && state.expanded) {
      setTimeout(() => {
        if (state.expanded) setExpanded(false);
      }, 480);
    }
    return result;
  } catch (error) {
    setMood('idle');
    showToast(error.message || '操作失败', true);
    return null;
  }
}

async function openApp(target, label, args = []) {
  if (target === '__all_apps__') {
    setView('apps');
    if (!state.appsLoaded) loadAllApps();
    return;
  }
  await executeAction('app.open', { target, args }, {
    toast: `已打开 ${label}`,
    collapse: true,
  });
}

function openAllApps() {
  setView('apps');
  if (!state.appsLoaded && !state.appsLoading) loadAllApps();
  setTimeout(() => {
    const input = $('#appsSearch');
    if (input) input.focus();
  }, 180);
}

function startBoot() {
  state.boot = true;
  state.expanded = false;
  hideBubble(false);
  window.fairy.setMode('boot');
  window.fairy.setIgnoreMouse(false);
  island.dataset.expanded = 'false';
  island.dataset.bubble = 'false';
  island.dataset.boot = 'true';
  const bootEye = eyes.boot;
  if (bootEye) {
    bootEye.dataset.lid = '';
    void bootEye.offsetWidth;
    bootEye.dataset.lid = 'boot';
  }
  clearTimeout(bootTimer);
  bootTimer = setTimeout(finishBoot, 2900);
}

function finishBoot() {
  if (!state.boot) return;
  clearTimeout(bootTimer);
  state.boot = false;
  island.dataset.boot = 'false';
  const bootEye = eyes.boot;
  if (bootEye) delete bootEye.dataset.lid;
  setMood('done', 900);
  showToast('Fairy Ⅲ 已就位');
  window.fairy.setIgnoreMouse(false);
  setTimeout(() => {
    if (!state.expanded && !state.boot && !state.bubble) window.fairy.setMode('collapsed');
    if (!state.expanded) {
      state.hoverStatus = false;
      updateMiniStatus();
    }
    if (state.pendingBubble) {
      const pending = state.pendingBubble;
      state.pendingBubble = null;
      setTimeout(() => showBubble(pending.text, pending.kind, pending.voice), 650);
    }
  }, 520);
}

function openCompactIsland() {
  if (Date.now() < state.suppressClickUntil) return;
  if (state.boot) {
    finishBoot();
    return;
  }
  if (!state.expanded) setExpanded(true);
}

function finishCompactDrag() {
  if (!compactDrag) return;
  const moved = compactDrag.dragging;
  compactDrag = null;
  window.fairy.dragEnd();
  if (moved) state.suppressClickUntil = Date.now() + 260;
  if (island) island.dataset.dragging = 'false';
}

function bindEvents() {
  island.addEventListener('click', (event) => {
    if (Date.now() < state.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (state.boot) {
      event.preventDefault();
      finishBoot();
      return;
    }
    if (!state.expanded) {
      event.preventDefault();
      setExpanded(true);
    }
  });

  island.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || state.boot) return;
    const compactDragArea = !state.expanded && !state.bubble;
    const expandedDragArea = state.expanded && event.target.closest && event.target.closest('.hero-eye');
    if (!compactDragArea && !expandedDragArea) return;
    compactDrag = { x: event.screenX, y: event.screenY, dragging: false };
    window.fairy.dragStart();
  });

  const compactTime = $('#compactTime');
  if (compactTime) {
    compactTime.addEventListener('click', (event) => {
      event.stopPropagation();
      openCompactIsland();
    });
  }

  window.addEventListener('mousemove', (event) => {
    if (!compactDrag) return;
    const dx = event.screenX - compactDrag.x;
    const dy = event.screenY - compactDrag.y;
    if (!compactDrag.dragging) {
      if (Math.hypot(dx, dy) < 4) return;
      compactDrag.dragging = true;
      island.dataset.dragging = 'true';
    }
    window.fairy.dragMove(dx, dy);
  });

  window.addEventListener('mouseup', finishCompactDrag);
  window.addEventListener('blur', finishCompactDrag);

  document.addEventListener('click', (event) => {
    if (!state.expanded) return;
    if (event.target.closest && event.target.closest('#island')) return;
    setExpanded(false);
  });

  island.addEventListener('mouseenter', () => {
    if (state.boot || state.expanded) return;
    state.hoverStatus = true;
    updateMiniStatus();
  });

  island.addEventListener('mouseleave', () => {
    state.hoverStatus = false;
    updateMiniStatus();
  });

  $('#collapseButton').addEventListener('click', (event) => {
    event.stopPropagation();
    setExpanded(false);
  });

  $('#homeView').addEventListener('click', (event) => {
    const quick = event.target.closest('[data-action]');
    if (quick) {
      event.stopPropagation();
      const action = quick.dataset.action;
      executeAction(action, {}, {
        toast: quick.dataset.toast || '已执行',
        collapse: true,
      });
      return;
    }

    const app = event.target.closest('[data-app-target]');
    if (app) {
      event.stopPropagation();
      openApp(app.dataset.appTarget, app.dataset.appLabel || '应用');
      return;
    }

    const vol = event.target.closest('[data-volume]');
    if (vol) {
      event.stopPropagation();
      const mode = vol.dataset.volume;
      if (mode === 'settings') {
        executeAction('system.sound', {}, { toast: '已打开音量混音器', collapse: true });
      } else {
        executeAction(`volume.${mode}`, {}, { toast: mode === 'mute' ? '已切换静音' : mode === 'up' ? '音量 +' : '音量 −', collapse: false, mood: 'idle' });
      }
    }
  });

  $('#refreshWindows').addEventListener('click', (event) => {
    event.stopPropagation();
    loadWindows();
  });

  $('#windowList').addEventListener('click', (event) => {
    const item = event.target.closest('[data-hwnd]');
    if (!item) return;
    event.stopPropagation();
    executeAction('windows.focus', { hwnd: item.dataset.hwnd }, {
      toast: '已切换到窗口',
      collapse: true,
      mood: 'idle',
    });
  });

  $('[data-view-target="apps"]').addEventListener('click', (event) => {
    event.stopPropagation();
    openAllApps();
  });

  $('[data-view-target="settings"]').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('settings');
  });

  $('#appsBack').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('home');
  });

  $('#settingsBack').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('home');
  });

  $('#openAIView').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('ai');
  });

  $('#aiBack').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('settings');
  });

  $('#openProfileView').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('profile');
  });

  $('#openMemosView').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('memos');
  });

  $('#profileBack').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('ai');
  });

  $('#memosBack').addEventListener('click', (event) => {
    event.stopPropagation();
    setView('ai');
  });

  $('#refreshMemos').addEventListener('click', (event) => {
    event.stopPropagation();
    loadMemosView();
  });

  $('#bubbleClose').addEventListener('click', (event) => {
    event.stopPropagation();
    hideBubble(true);
  });

  $('#bubblePanel').addEventListener('click', (event) => {
    if (event.target.closest('#bubbleClose')) return;
    event.stopPropagation();
    setExpanded(true);
  });

  $('#bubblePanel').addEventListener('mouseenter', () => {
    state.bubbleHover = true;
    clearTimeout(state.bubbleTimer);
  });

  $('#bubblePanel').addEventListener('mouseleave', () => {
    state.bubbleHover = false;
    if (state.bubble) scheduleBubbleHide();
  });

  $$('.freq-choice').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      const frequency = button.dataset.frequency;
      button.setAttribute('aria-pressed', 'true');
      await saveConfigPatch({ frequency }, `互动频率：${frequencyLabel(frequency)}`);
      fillAiFields();
    });
  });

  const reminderInputs = {
    quietStart: 'quietStart',
    quietEnd: 'quietEnd',
    reminderWaterMin: 'reminderWaterMin',
    reminderSedentaryMin: 'reminderSedentaryMin',
    reminderSleepTime: 'reminderSleepTime',
    reminderFishOilTime: 'reminderFishOilTime',
    reminderMagnesiumTime: 'reminderMagnesiumTime',
  };
  for (const [id, key] of Object.entries(reminderInputs)) {
    const node = $(`#${id}`);
    if (!node) continue;
    node.addEventListener('change', async () => {
      await saveConfigPatch({ [key]: node.value });
      fillAiFields();
    });
  }

  const foregroundMode = $('#foregroundMode');
  if (foregroundMode) {
    foregroundMode.addEventListener('change', async () => {
      await saveConfigPatch({ foregroundMode: foregroundMode.value });
      fillAiFields();
    });
  }

  const seriousStart = $('#seriousStart');
  if (seriousStart) {
    seriousStart.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (!state.ai || !state.ai.hasKey) {
        showToast('请先保存 DeepSeek Key', true);
        return;
      }
      const switching = state.config.foregroundMode !== 'serious';
      if (switching) {
        await saveConfigPatch({ foregroundMode: 'serious' });
      }
      // Let the panel leave the foreground, otherwise we judge Fairy itself.
      setExpanded(false);
      await new Promise((resolve) => setTimeout(resolve, 750));
      try {
        const result = await window.fairy.action('serious.tick');
        if (!result.ok) throw new Error(result.error || '判断失败');
        if (result.state) state.interaction = result.state;
        const info = result.state || {};
        const fg = info.seriousForeground;
        const fgText = fg && fg.app ? ` · ${fg.app}${fg.hint ? ' / ' + String(fg.hint).slice(0, 28) : ''}` : '';
        if (info.seriousState === 'work') {
          showBubble(`判断结果：正事${fgText}`, 'serious');
        } else if (info.seriousState !== 'distraction') {
          showBubble(`判断结果：${info.seriousState || 'unknown'}${fgText}`, 'serious');
        }
        updateInteractionStatus();
      } catch (error) {
        setExpanded(true);
        setView('ai');
        showToast(error.message, true);
      }
    });
  }

  $('#voiceProfile').addEventListener('change', async (event) => {
    event.stopPropagation();
    const value = event.currentTarget.value;
    if (!value) return;
    await saveConfigPatch({ voiceProfileId: value });
    showToast(`音色：${event.currentTarget.selectedOptions[0]?.textContent || value}`);
  });

  $('#voiceTest').addEventListener('click', async (event) => {
    event.stopPropagation();
    const button = event.currentTarget;
    const stateNode = $('#voiceState');
    const oldLabel = button.textContent;
    button.disabled = true;
    button.textContent = '生成中';
    if (stateNode) stateNode.textContent = '正在启动本地 GPT-SoVITS，请稍候…';
    try {
      const result = await window.fairy.action('voice.test', { text: '你好，我是Fairy。今天也要打起精神来。' });
      if (!result.ok) throw new Error(result.error || '语音生成失败');
      playVoice(result.voice);
      if (stateNode) stateNode.textContent = result.voice && result.voice.cached
        ? '已使用本地缓存音频'
        : '语音已生成；正式互动会等语音完成后再同时出气泡';
      showToast('本地语音试听已开始');
    } catch (error) {
      if (stateNode) stateNode.textContent = `语音失败：${error.message}`;
      showToast(error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = oldLabel;
    }
  });

  $('#testReminder').addEventListener('click', async (event) => {
    event.stopPropagation();
    try {
      const result = await window.fairy.action('reminders.test', { category: 'water' });
      if (!result.ok) throw new Error(result.error || '提醒语音不可用');
      showToast('生活提醒试听已开始');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#aiSaveKey').addEventListener('click', async (event) => {
    event.stopPropagation();
    const input = $('#aiKey');
    const key = input ? input.value.trim() : '';
    if (!key) { showToast('请先填写 DeepSeek API Key', true); return; }
    try {
      const result = await window.fairy.action('ai.saveKey', { key });
      if (!result.ok) throw new Error(result.error || '保存失败');
      state.ai = { ...state.ai, hasKey: true, maskedKey: result.maskedKey };
      if (input) input.value = '';
      updateAiKeyState();
      showToast('DeepSeek Key 已加密保存');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#aiTestKey').addEventListener('click', async (event) => {
    event.stopPropagation();
    const input = $('#aiKey');
    const key = input ? input.value.trim() : '';
    try {
      if (key) {
        const saved = await window.fairy.action('ai.saveKey', { key });
        if (!saved.ok) throw new Error(saved.error || '保存失败');
        state.ai = { ...state.ai, hasKey: true, maskedKey: saved.maskedKey };
        if (input) input.value = '';
        updateAiKeyState();
      }
      const result = await window.fairy.action('ai.testKey');
      if (!result.ok) throw new Error(result.error || '连接失败');
      showToast(`DeepSeek 连接成功：${String(result.text || 'OK').slice(0, 30)}`);
    } catch (error) {
      showToast(`DeepSeek 连接失败：${error.message}`, true);
    }
  });

  $('#aiClearKey').addEventListener('click', async (event) => {
    event.stopPropagation();
    try {
      await window.fairy.action('ai.clearKey');
      state.ai = { ...state.ai, hasKey: false, maskedKey: '' };
      updateAiKeyState();
      showToast('已清除 DeepSeek Key');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#locateCity').addEventListener('click', async (event) => {
    event.stopPropagation();
    const node = $('#cityInput');
    const city = node ? node.value.trim() : '';
    if (!city) { showToast('请先填写城市', true); return; }
    try {
      const result = await window.fairy.action('location.locate', { city });
      if (!result.ok) throw new Error(result.error || '定位失败');
      state.config.location = result.location;
      state.profile = result.profile || state.profile;
      updateAiKeyState();
      fillAiFields();
      showToast(`位置：${result.location.city}`);
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#autoLocate').addEventListener('click', async (event) => {
    event.stopPropagation();
    try {
      const result = await window.fairy.action('location.locate', {});
      if (!result.ok) throw new Error(result.error || '定位失败');
      state.config.location = result.location;
      state.profile = result.profile || state.profile;
      updateAiKeyState();
      fillAiFields();
      showToast(`自动定位：${result.location.city}`);
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#saveProfile').addEventListener('click', async (event) => {
    event.stopPropagation();
    const interestText = $('#profileInterests') ? $('#profileInterests').value : '';
    const interests = interestText
      .split(/[、,，;；\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    const profile = {
      ...(state.profile || {}),
      address: $('#profileAddress') ? $('#profileAddress').value.trim() : '主人',
      city: $('#profileCity') ? $('#profileCity').value.trim() : '',
      workStart: $('#workStart') ? $('#workStart').value : '08:30',
      workEnd: $('#workEnd') ? $('#workEnd').value : '23:00',
      focus: $('#profileFocus') ? $('#profileFocus').value.trim() : '',
      preferences: $('#profilePreferences') ? $('#profilePreferences').value.trim() : '',
      interests,
      notes: $('#profileNotes') ? $('#profileNotes').value.trim() : '',
    };
    try {
      const result = await window.fairy.action('profile.save', { profile });
      if (!result.ok) throw new Error(result.error || '保存失败');
      state.profile = result.profile;
      fillProfileFields();
      showToast('用户画像已保存（仅本机）');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#addMemo').addEventListener('click', async (event) => {
    event.stopPropagation();
    const title = $('#memoTitle') ? $('#memoTitle').value.trim() : '';
    if (!title) { showToast('请填写备忘录标题', true); return; }
    const memo = {
      title,
      due: $('#memoDue') ? $('#memoDue').value : '',
      priority: $('#memoPriority') ? $('#memoPriority').value : 'normal',
    };
    try {
      const result = await window.fairy.action('memos.add', { memo });
      if (!result.ok) throw new Error(result.error || '添加失败');
      state.memos = result.memos;
      if ($('#memoTitle')) $('#memoTitle').value = '';
      if ($('#memoDue')) $('#memoDue').value = '';
      renderMemos();
      showToast('备忘录已添加');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#memoList').addEventListener('click', async (event) => {
    const toggle = event.target.closest('[data-memo-toggle]');
    const remove = event.target.closest('[data-memo-delete]');
    if (!toggle && !remove) return;
    event.stopPropagation();
    try {
      const result = toggle
        ? await window.fairy.action('memos.toggle', { id: toggle.dataset.memoToggle })
        : await window.fairy.action('memos.delete', { id: remove.dataset.memoDelete });
      if (!result.ok) throw new Error(result.error || '操作失败');
      state.memos = result.memos;
      renderMemos();
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#testInteraction').addEventListener('click', async (event) => {
    event.stopPropagation();
    try {
      const result = await window.fairy.action('interaction.trigger', { kind: 'random' });
      if (!result.ok) throw new Error(result.error || '生成失败');
      if (result.state) state.interaction = result.state;
      updateInteractionStatus();
      showToast(result.source === 'ai' ? '普通互动：DeepSeek 气泡已生成' : '普通互动：本地模板气泡已生成');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  $('#foregroundTest').addEventListener('click', async (event) => {
    event.stopPropagation();
    setExpanded(false);
    await new Promise((resolve) => setTimeout(resolve, 750));
    try {
      const result = await window.fairy.action('foreground.test');
      if (!result.ok) throw new Error(result.error || '前台互动失败');
      if (result.state) state.interaction = result.state;
      updateInteractionStatus();
    } catch (error) {
      setExpanded(true);
      setView('ai');
      showToast(error.message, true);
    }
  });

  $('#appsSearch').addEventListener('input', (event) => {
    state.appsQuery = event.target.value;
    renderAllApps();
  });

  $('#appsList').addEventListener('click', (event) => {
    const app = event.target.closest('[data-app-target]');
    if (!app) return;
    event.stopPropagation();
    openApp(app.dataset.appTarget, app.dataset.appLabel || '应用');
  });

  $$('.switch[data-config]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (button.classList.contains('is-busy')) return;
      const key = button.dataset.config;
      const next = button.getAttribute('aria-checked') !== 'true';
      button.setAttribute('aria-checked', next ? 'true' : 'false');
      button.classList.add('is-busy');
      try {
        const result = await window.fairy.updateConfig({ [key]: next });
        if (!result.ok) {
          button.setAttribute('aria-checked', next ? 'false' : 'true');
          showToast(result.error || '设置失败', true);
        } else {
          applyConfig(result.config);
          if (key === 'hideTaskbar') {
            setMood('done', 900);
            showToast(next ? '任务栏已隐藏，单按 Win 唤出' : '任务栏已恢复显示');
          } else if (key === 'autoLaunch') {
            showToast(next ? '已开启开机自启' : '已关闭开机自启');
          }
        }
      } catch (error) {
        button.setAttribute('aria-checked', next ? 'false' : 'true');
        showToast(error.message, true);
      } finally {
        button.classList.remove('is-busy');
      }
    });
  });

  $$('.theme-choice').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      const theme = button.dataset.themeValue;
      button.setAttribute('aria-pressed', 'true');
      applyTheme(theme);
      try {
        const result = await window.fairy.updateConfig({ theme });
        if (!result.ok) {
          showToast(result.error || '配色保存失败', true);
          applyTheme(state.config.theme);
        } else {
          applyConfig(result.config);
          showToast(theme === 'system'
            ? `已跟随系统（${state.systemDark ? '深色' : '浅色'}）`
            : theme === 'violet'
              ? '已切换到紫夜配色'
              : theme === 'light'
                ? '已切换到白昼配色'
                : '已切换到 Fairy 配色');
        }
      } catch (error) {
        showToast(error.message, true);
        applyTheme(state.config.theme);
      }
    });
  });

  $('#restartApp').addEventListener('click', (event) => {
    event.stopPropagation();
    setMood('working');
    showToast('正在重新启动 Fairy…');
    window.fairy.action('app.restart').catch(() => {});
  });

  $('#resetPosition').addEventListener('click', async (event) => {
    event.stopPropagation();
    const result = await window.fairy.action('window.resetPosition');
    setExpanded(false);
    showToast(result && result.ok ? '灵动岛已复位到顶部中央' : '位置复位失败', !(result && result.ok));
  });

  $('#quitApp').addEventListener('click', (event) => {
    event.stopPropagation();
    setMood('working');
    showToast('正在退出并恢复任务栏…');
    setTimeout(() => window.fairy.action('app.quit'), 220);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (state.boot) finishBoot();
      else if (state.expanded && state.view !== 'home') setView('home');
      else if (state.expanded) setExpanded(false);
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && state.expanded) {
      event.preventDefault();
      openAllApps();
    }
  });

  window.fairy.on('system:tick', applyStats);
  window.fairy.on('taskbar:state', updateTaskbar);
  window.fairy.on('taskbar:error', (payload) => {
    showToast(`任务栏守卫异常：${payload && payload.message ? payload.message : '未知错误'}`, true);
    const hint = $('#taskbarHint');
    if (hint) hint.classList.add('is-warn');
  });
  window.fairy.on('island:blur', () => {
    if (state.expanded) {
      setTimeout(() => {
        if (state.expanded) setExpanded(false);
      }, 80);
    }
  });
  window.fairy.on('island:expand', () => {
    if (!state.expanded) setExpanded(true);
  });
  window.fairy.on('island:toggle', () => {
    if (state.boot) {
      finishBoot();
      return;
    }
    if (state.expanded) setExpanded(false);
    else setExpanded(true);
  });
  window.fairy.on('island:view', (view) => {
    if (!state.expanded) setExpanded(true);
    setView(view);
  });
  window.fairy.on('interaction:show', (payload) => {
    if (!payload || !payload.text) return;
    showBubble(payload.text, payload.kind || 'random', payload.voice || null);
  });
  window.fairy.on('interaction:state', (payload) => {
    if (!payload) return;
    state.interaction = payload;
    if (payload.shortcut) state.shortcut = payload.shortcut;
    if (payload.ai) state.ai = { ...state.ai, ...payload.ai };
    updateInteractionStatus();
    updateAiKeyState();
  });
  window.fairy.on('config:changed', (config) => {
    applyConfig(config);
    if (!config.hideTaskbar) updateMiniStatus();
  });
  window.fairy.on('system:accent', (payload) => {
    state.systemAccent = payload && payload.accent ? payload.accent : '';
    if (state.config.theme === 'system') applyTheme('system');
  });
  window.fairy.on('system:dark', (payload) => {
    state.systemDark = Boolean(payload && payload.dark);
    if (state.config.theme === 'system') applyTheme('system');
  });
}

async function init() {
  island = $('#island');
  toast = $('#toast');
  if (!window.fairy) {
    document.body.innerHTML = '<div style="padding:40px;color:#fff">Preload 未加载。</div>';
    return;
  }
  renderEyes();
  renderQuickActions();
  bindEvents();
  tickClock();
  clockTimer = setInterval(tickClock, 1000);

  try {
    const boot = await window.fairy.bootstrap();
    state.version = boot.version || '1.0.0';
    state.userData = boot.userData || '';
    state.systemAccent = boot.systemAccent || '';
    state.systemDark = boot.systemDark !== false;
    state.profile = boot.profile || null;
    state.memos = boot.memos || [];
    state.ai = boot.ai || state.ai;
    state.shortcut = boot.shortcut || state.shortcut;
    state.interaction = boot.interaction || null;
    applyConfig(boot.config || {});
    fillAiFields();
    fillProfileFields();
    updateMemoSummary();
    updateInteractionStatus();
    updateAiKeyState();
    state.taskbar = boot.taskbar || {};
    updateTaskbar(state.taskbar);
    updateBattery(state.taskbar.battery);
    const dataPath = $('#dataPath');
    if (dataPath && state.userData) dataPath.textContent = state.userData;
    if (boot.config && boot.config.bootAnimation) {
      startBoot();
    } else {
      setMood('done', 900);
      showToast('Fairy Ⅲ 已就位');
    }
  } catch (error) {
    showToast(`初始化失败：${error.message}`, true);
    setMood('idle');
  }

  loadQuickApps();
  scheduleIdle();
  setTimeout(() => {
    if (!state.expanded && !state.boot && !state.bubble) window.fairy.setMode('collapsed');
  }, 2600);
}

window.addEventListener('DOMContentLoaded', init);
