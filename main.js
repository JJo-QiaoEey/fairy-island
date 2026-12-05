'use strict';

const {
  app, BrowserWindow, ipcMain, screen, Tray, Menu, shell, nativeImage,
  systemPreferences, nativeTheme, globalShortcut, powerMonitor,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const net = require('node:net');
const { spawn, execFile } = require('node:child_process');
const { createStore } = require('./lib/store');
const weather = require('./lib/weather');
const persona = require('./lib/persona');
const { createAi, AiError } = require('./lib/ai');
const { VoiceEngine } = require('./lib/voice');
const { ReminderLibrary } = require('./lib/reminders');

const APP_NAME = 'Fairy Island';
const VERSION = '1.3.2';
const ROOT = __dirname;
const HELPER = path.join(ROOT, 'bin', 'FairyIsland.Shell.exe');
const IS_DEV = !app.isPackaged;

if (app.isPackaged) {
  app.setPath('userData', path.join(path.dirname(process.execPath), 'data'));
}
const DATA_DIR = app.getPath('userData');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const MARKER_FILE = path.join(DATA_DIR, 'taskbar-guard.json');
const LOG_FILE = path.join(DATA_DIR, 'fairy-island.log');

fs.mkdirSync(DATA_DIR, { recursive: true });

const DEFAULTS = {
  hideTaskbar: true,
  autoLaunch: false,
  bootAnimation: true,
  showSeconds: false,
  hoverPreview: true,
  reducedMotion: false,
  theme: 'fairy',
  position: null,
  aiEnabled: false,
  aiModel: 'deepseek-chat',
  aiBaseUrl: 'https://api.deepseek.com',
  interactionEnabled: true,
  startupWeather: true,
  frequency: 'standard',
  customPerDay: 2,
  customMinGapMin: 90,
  quietStart: '22:30',
  quietEnd: '08:00',
  maxAiCallsPerDay: 5,
  autoLocate: true,
  observeForeground: false,
  includeProfile: true,
  includeMemos: true,
  location: null,
  voiceEnabled: false,
  voiceProfileId: 'fairy',
  voiceEngineRoot: '',
  voiceTimeoutSec: 120,
  voiceForceCpu: false,
  remindersEnabled: true,
  reminderWater: true,
  reminderSedentary: true,
  reminderSleep: true,
  reminderBreakfast: true,
  reminderLunch: true,
  reminderDinner: true,
  reminderFishOil: true,
  reminderMagnesium: true,
  reminderFitness: true,
  reminderWaterMin: 60,
  reminderSedentaryMin: 55,
  reminderSleepTime: '23:00',
  reminderFishOilTime: '12:30',
  reminderMagnesiumTime: '21:00',
  foregroundMode: 'off',
  foregroundInteract: true,
  seriousIntervalMin: 5,
  seriousIdleSec: 180,
};

const CLI = new Set(process.argv.slice(1));
const SAFE_MODE = CLI.has('--no-hide-taskbar') || CLI.has('--safe');

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 1024 * 1024) {
      fs.renameSync(LOG_FILE, `${LOG_FILE}.old`);
    }
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch {}
  if (IS_DEV) console.log(line.trim());
}

function loadConfig() {
  let config = { ...DEFAULTS };
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      for (const key of Object.keys(DEFAULTS)) {
        if (key in parsed) config[key] = parsed[key];
      }
      if (parsed.position && Number.isFinite(parsed.position.cx) && Number.isFinite(parsed.position.y)) {
        config.position = { cx: parsed.position.cx, y: parsed.position.y };
      } else {
        config.position = null;
      }
      if (parsed.location && Number.isFinite(parsed.location.lat) && Number.isFinite(parsed.location.lon)) {
        config.location = {
          city: String(parsed.location.city || '').slice(0, 40),
          region: String(parsed.location.region || '').slice(0, 60),
          country: String(parsed.location.country || '').slice(0, 60),
          lat: Number(parsed.location.lat),
          lon: Number(parsed.location.lon),
          timezone: String(parsed.location.timezone || '').slice(0, 60),
          source: String(parsed.location.source || '').slice(0, 30),
          at: Number(parsed.location.at) || Date.now(),
        };
      } else {
        config.location = null;
      }
    }
  } catch (error) {
    log(`config load failed: ${error.message}`);
  }
  if (SAFE_MODE) config.hideTaskbar = false;
  return config;
}

function saveConfig() {
  try {
    const tmp = `${CONFIG_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(tmp, CONFIG_FILE);
  } catch (error) {
    log(`config save failed: ${error.message}`);
  }
}

function sanitizeConfig() {
  if (!['fairy', 'system', 'light', 'violet'].includes(config.theme)) config.theme = 'fairy';
  if (!['off', 'low', 'standard', 'medium', 'high'].includes(config.frequency)) {
    config.frequency = config.frequency === 'custom' ? 'standard' : 'standard';
  }
  if (!/^\d{2}:\d{2}$/.test(config.quietStart)) config.quietStart = '22:30';
  if (!/^\d{2}:\d{2}$/.test(config.quietEnd)) config.quietEnd = '08:00';
  config.customPerDay = Math.max(1, Math.min(5, Number(config.customPerDay) || 2));
  config.customMinGapMin = Math.max(30, Math.min(240, Number(config.customMinGapMin) || 90));
  config.maxAiCallsPerDay = Math.max(1, Math.min(20, Number(config.maxAiCallsPerDay) || 5));
  config.aiModel = String(config.aiModel || 'deepseek-chat').slice(0, 80);
  config.aiBaseUrl = String(config.aiBaseUrl || 'https://api.deepseek.com').slice(0, 300);
  config.voiceProfileId = String(config.voiceProfileId || 'fairy').slice(0, 80);
  config.voiceEngineRoot = String(config.voiceEngineRoot || '').slice(0, 500);
  config.voiceTimeoutSec = Math.max(30, Math.min(300, Number(config.voiceTimeoutSec) || 120));
  if (!['off', 'observe', 'serious'].includes(config.foregroundMode)) {
    config.foregroundMode = config.observeForeground ? 'observe' : 'off';
  }
  config.observeForeground = config.foregroundMode !== 'off';
  config.reminderWaterMin = Math.max(30, Math.min(180, Number(config.reminderWaterMin) || 60));
  config.reminderSedentaryMin = Math.max(30, Math.min(120, Number(config.reminderSedentaryMin) || 55));
  config.seriousIntervalMin = Math.max(1, Math.min(30, Number(config.seriousIntervalMin) || 5));
  config.seriousIdleSec = Math.max(60, Math.min(900, Number(config.seriousIdleSec) || 180));
  if (!/^\d{2}:\d{2}$/.test(config.reminderSleepTime)) config.reminderSleepTime = '23:00';
  if (!/^\d{2}:\d{2}$/.test(config.reminderFishOilTime)) config.reminderFishOilTime = '12:30';
  if (!/^\d{2}:\d{2}$/.test(config.reminderMagnesiumTime)) config.reminderMagnesiumTime = '21:00';
  for (const key of ['aiEnabled', 'interactionEnabled', 'startupWeather', 'autoLocate', 'observeForeground', 'includeProfile', 'includeMemos', 'voiceEnabled', 'voiceForceCpu', 'remindersEnabled', 'reminderWater', 'reminderSedentary', 'reminderSleep', 'reminderBreakfast', 'reminderLunch', 'reminderDinner', 'reminderFishOil', 'reminderMagnesium', 'reminderFitness', 'foregroundInteract']) {
    config[key] = Boolean(config[key]);
  }
}

let config = loadConfig();
sanitizeConfig();

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win = null;
let tray = null;
let quitting = false;
let cleanupStarted = false;
let cleanupDone = false;
let guardProcess = null;
let guardStarting = false;
let guardStopping = false;
let helperInfo = {
  ok: true, autoHide: false, visible: true, guard: false, battery: null,
};
let helperError = '';
let quickApps = null;
let allAppsCache = { at: 0, apps: [] };
let iconCache = new Map();
let lastCpu = cpuSnapshot();
let trayMenu = null;
let windowMode = 'collapsed';

const WINDOW_MODES = {
  collapsed: { width: 230, height: 92 },
  bubble: { width: 480, height: 190 },
  boot: { width: 680, height: 390 },
  expanded: { width: 800, height: 660 },
};

const store = createStore(DATA_DIR);
const ai = createAi(DATA_DIR);
const voiceEngine = new VoiceEngine({ dataDir: DATA_DIR, log });
const reminderLibrary = new ReminderLibrary({ log });
let profile = store.loadProfile();
let memos = store.loadMemos();
let runtime = store.loadRuntime();
let shortcutStatus = { registered: false, accelerator: '', error: '' };
let interactionTimer = null;
let startupWeatherTimer = null;
let startupWeatherDueAt = 0;
let foregroundTimer = null;
let foregroundContext = null;
let nextRandomAt = 0;
let lastBubbleAt = 0;
let lastForegroundSignature = '';
let foregroundStartedAt = 0;
let engineBusy = false;
let reminderTimer = null;
let reminderState = { date: '', fired: {}, lastWater: 0, lastSedentary: 0, fitnessAt: 0 };
let seriousTimer = null;
let seriousBusy = false;
let seriousFocusSince = 0;
let seriousNextEncourageAt = 0;
let seriousLastState = 'off';
let seriousLastForeground = null;
let seriousStartedAt = 0;
let seriousSelfRetry = 0;
let seriousRecentLines = [];
let recentForegroundLines = [];
let seriousFallbackIndex = 0;
const SERIOUS_FALLBACKS = [
  '又摸鱼？你是想让我盯着你到几点？',
  '这页挺好看，可惜跟正事一点关系都没有。',
  '主人，别装忙了，屏幕都替你心虚。',
  '再看下去，今天的计划又要变成明天的笑话了。',
  '你是来工作的，还是来给推荐算法冲业绩的？',
  '这专注力，风一吹就散了。',
];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const REMINDER_STATE_FILE = path.join(DATA_DIR, 'reminders.json');

function loadReminderState() {
  let state = { date: '', fired: {}, lastWater: 0, lastSedentary: 0, fitnessAt: 0 };
  try {
    if (fs.existsSync(REMINDER_STATE_FILE)) state = { ...state, ...JSON.parse(fs.readFileSync(REMINDER_STATE_FILE, 'utf8')) };
  } catch {}
  const today = todayKey();
  if (state.date !== today) {
    state = { date: today, fired: {}, lastWater: 0, lastSedentary: 0, fitnessAt: 0 };
    saveReminderState(state);
  }
  return state;
}

function saveReminderState(state = reminderState) {
  try {
    fs.writeFileSync(REMINDER_STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (error) {
    log(`reminder state save failed: ${error.message}`);
  }
}

reminderState = loadReminderState();

function clockMinutes(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function nowMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
}

function inWindow(date, start, end) {
  const value = nowMinutes(date);
  if (value >= start && value < end) return true;
  return start > end && (value >= start || value < end);
}

function reminderIdleSeconds() {
  try { return powerMonitor.getSystemIdleTime(); } catch { return 0; }
}

function reminderCategoryEnabled(category) {
  const map = {
    water: 'reminderWater', sedentary: 'reminderSedentary', sleep: 'reminderSleep',
    breakfast: 'reminderBreakfast', lunch: 'reminderLunch', dinner: 'reminderDinner',
    fishoil: 'reminderFishOil', magnesium: 'reminderMagnesium', fitness: 'reminderFitness',
  };
  return Boolean(config.remindersEnabled && config[map[category]]);
}

function reminderOnce(category) {
  return Boolean(reminderState.fired && reminderState.fired[category]);
}

function markReminderFired(category) {
  reminderState.fired[category] = true;
  saveReminderState();
}

async function deliverReminder(category, item) {
  if (!item) return false;
  if (engineBusy) return false;
  if (Date.now() - lastBubbleAt < 60000) return false;
  const voice = reminderLibrary.audio(item);
  showInteraction(item.text, 'reminder', voice);
  markReminderFired(category);
  send('interaction:state', getInteractionState());
  return true;
}

async function tickReminders() {
  if (!config.remindersEnabled || !win || win.isDestroyed()) return;
  const now = new Date();
  const today = todayKey();
  if (reminderState.date !== today) {
    reminderState = { date: today, fired: {}, lastWater: 0, lastSedentary: 0, fitnessAt: 0 };
    saveReminderState();
  }
  const idle = reminderIdleSeconds();
  if (idle > 600) return;
  reminderLibrary.load(voiceRoot());
  if (!reminderLibrary.items.length) return;

  const quiet = inQuietHours(now);
  const water = Math.round(config.reminderWaterMin * 60000);
  const sedentary = Math.round(config.reminderSedentaryMin * 60000);

  if (!quiet && reminderCategoryEnabled('water') && inWindow(now, 510, 1290)) {
    if (!reminderState.lastWater) reminderState.lastWater = Date.now();
    if (Date.now() - Number(reminderState.lastWater || 0) >= water) {
      const item = reminderLibrary.pick('water');
      if (await deliverReminder('water', item)) {
        reminderState.lastWater = Date.now();
        saveReminderState();
        return;
      }
    }
  }

  if (!quiet && reminderCategoryEnabled('sedentary') && inWindow(now, 540, 1290)) {
    if (!reminderState.lastSedentary) reminderState.lastSedentary = Date.now();
    if (Date.now() - Number(reminderState.lastSedentary || 0) >= sedentary) {
      const item = reminderLibrary.pick('sedentary');
      if (await deliverReminder('sedentary', item)) {
        reminderState.lastSedentary = Date.now();
        saveReminderState();
        return;
      }
    }
  }

  const meals = [
    ['breakfast', 450, 540],
    ['lunch', 690, 780],
    ['dinner', 1050, 1170],
  ];
  if (!quiet) {
    for (const [category, start, end] of meals) {
      if (reminderCategoryEnabled(category) && !reminderOnce(category) && inWindow(now, start, end)) {
        const item = reminderLibrary.pick(category);
        if (await deliverReminder(category, item)) return;
      }
    }
  }

  if (reminderCategoryEnabled('sleep') && !reminderOnce('sleep')) {
    const target = clockMinutes(config.reminderSleepTime);
    if (target != null && nowMinutes(now) >= target && nowMinutes(now) <= target + 20) {
      const item = reminderLibrary.pick('sleep');
      if (await deliverReminder('sleep', item)) return;
    }
  }

  const supplements = [
    ['fishoil', 'reminderFishOilTime'],
    ['magnesium', 'reminderMagnesiumTime'],
  ];
  for (const [category, key] of supplements) {
    if (reminderCategoryEnabled(category) && !reminderOnce(category)) {
      const target = clockMinutes(config[key]);
      if (target != null && nowMinutes(now) >= target && nowMinutes(now) <= target + 10) {
        const item = reminderLibrary.pick(category);
        if (await deliverReminder(category, item)) return;
      }
    }
  }

  if (!quiet && reminderCategoryEnabled('fitness') && !reminderOnce('fitness')) {
    if (!reminderState.fitnessAt) {
      reminderState.fitnessAt = Date.now() + (600 + Math.floor(Math.random() * 660)) * 60000;
      saveReminderState();
    }
    if (Date.now() >= Number(reminderState.fitnessAt || 0)) {
      if (nowMinutes(now) >= 600 && nowMinutes(now) <= 1260) {
        const item = reminderLibrary.pick('fitness');
        if (await deliverReminder('fitness', item)) return;
      } else if (nowMinutes(now) > 1260) {
        markReminderFired('fitness');
      }
    }
  }
}

function cpuSnapshot() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }
  return { idle, total };
}

function cpuPercent() {
  const now = cpuSnapshot();
  const idle = now.idle - lastCpu.idle;
  const total = now.total - lastCpu.total;
  lastCpu = now;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idle / total) * 100)));
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

function runHelper(args, timeout = 4000) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(HELPER)) {
      reject(new Error('Win32 帮手不存在'));
      return;
    }
    execFile(HELPER, args, {
      windowsHide: true,
      timeout,
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error((stderr || stdout || error.message).trim()));
        return;
      }
      const text = String(stdout || '').trim();
      try {
        resolve(JSON.parse(text));
      } catch (parseError) {
        reject(new Error(`帮手返回无法解析: ${text.slice(0, 160)}`));
      }
    });
  });
}

async function refreshHelper(silent = true) {
  try {
    const state = await runHelper(['state'], 3000);
    if (state && state.ok) {
      helperInfo = state;
      helperError = '';
      send('taskbar:state', helperInfo);
    }
  } catch (error) {
    helperError = error.message;
    if (!silent) log(`helper state failed: ${error.message}`);
  }
}

function readMarker() {
  try {
    if (!fs.existsSync(MARKER_FILE)) return null;
    return JSON.parse(fs.readFileSync(MARKER_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function deleteMarker() {
  try { fs.unlinkSync(MARKER_FILE); } catch {}
}

async function recoverCrashedGuard() {
  const marker = readMarker();
  if (!marker) return;
  log(`recovering stale taskbar guard, autoHide=${marker.autoHide}`);
  try {
    await runHelper([marker.autoHide ? 'autohide' : 'restore'], 3000);
  } catch (error) {
    log(`stale guard recover failed: ${error.message}`);
  }
  deleteMarker();
}

function todayKey() {
  return store.localDateKey();
}

function minutesOfDay(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function inQuietHours(now = new Date()) {
  const start = minutesOfDay(config.quietStart);
  const end = minutesOfDay(config.quietEnd);
  if (start == null || end == null) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

function perDayLimit() {
  return Number.POSITIVE_INFINITY;
}

function minGapMs() {
  if (config.frequency === 'low') return 180 * 60 * 1000;
  if (config.frequency === 'medium') return 60 * 60 * 1000;
  if (config.frequency === 'high') return 15 * 60 * 1000;
  return 120 * 60 * 1000;
}

function resetRuntimeIfNewDay() {
  const today = todayKey();
  if (runtime.date !== today) {
    runtime.date = today;
    runtime.randomCount = 0;
    runtime.aiCalls = 0;
    runtime.lastRandomAt = 0;
    runtime.lastForeground = [];
    store.saveRuntime(runtime);
  }
}

function saveRuntime() {
  store.saveRuntime(runtime);
}

function syncProfileCity(city) {
  if (!city) return;
  if (profile.city) return;
  profile = store.saveProfile({ ...profile, city });
}

async function localizeLocation(location) {
  if (!location || !/^[A-Za-z]/.test(location.city) || !/china|cn/i.test(location.country || '')) {
    return location;
  }
  const localized = await weather.geocodeCity(location.city);
  if (!localized) return location;
  return {
    ...location,
    ...localized,
    source: location.source || 'ip',
    at: Date.now(),
  };
}

async function resolveLocation(force = false) {
  const cached = config.location;
  const cacheAge = cached && cached.at ? Date.now() - cached.at : Number.MAX_SAFE_INTEGER;
  if (!force && cached && Number.isFinite(cached.lat) && Number.isFinite(cached.lon) && cacheAge < 24 * 60 * 60 * 1000) {
    const localized = await localizeLocation(cached);
    if (localized !== cached) {
      config.location = localized;
      saveConfig();
    }
    weather.setLocation(localized);
    return localized;
  }
  if (!config.autoLocate) {
    if (cached) { weather.setLocation(cached); return cached; }
    if (profile.city) return setLocationFromCity(profile.city);
    return null;
  }
  const located = await weather.locateByIp();
  if (located) {
    let resolved = located;
    if (/^[A-Za-z]/.test(located.city) && /china|cn/i.test(located.country || '')) {
      const localized = await weather.geocodeCity(located.city);
      if (localized) resolved = { ...located, ...localized, source: located.source };
    }
    config.location = { ...resolved, at: Date.now() };
    syncProfileCity(resolved.city);
    weather.setLocation(config.location);
    saveConfig();
    send('interaction:state', getInteractionState());
    return config.location;
  }
  if (profile.city) {
    const fromCity = await setLocationFromCity(profile.city);
    if (fromCity) return fromCity;
  }
  if (cached) {
    weather.setLocation(cached);
    return cached;
  }
  return null;
}

async function setLocationFromCity(city) {
  const found = await weather.geocodeCity(city);
  if (!found) return null;
  config.location = { ...found, at: Date.now() };
  profile = store.saveProfile({ ...profile, city: found.city });
  weather.setLocation(config.location);
  saveConfig();
  send('interaction:state', getInteractionState());
  return config.location;
}

async function weatherForContext(location, allowNetwork = true) {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lon)) return null;
  if (!allowNetwork) return null;
  try {
    return await weather.getWeather(location.lat, location.lon);
  } catch (error) {
    log(`weather failed: ${error.message}`);
    return null;
  }
}

function memoTime(memo) {
  const value = Date.parse(memo && memo.due);
  return Number.isFinite(value) ? value : null;
}

function relevantMemos(kind, now = new Date(), limit = 3) {
  const nowMs = now.getTime();
  const dueSoon = [];
  const upcoming = [];
  for (const memo of memos) {
    if (!memo || memo.done || !memo.title) continue;
    const when = memoTime(memo);
    if (when == null) continue;
    if (when <= nowMs + 24 * 60 * 60 * 1000) {
      const score = memo.priority === 'high' ? 0 : memo.priority === 'low' ? 2 : 1;
      (when <= nowMs + 15 * 60 * 1000 ? dueSoon : upcoming).push({ memo, when, score });
    }
  }
  const pool = kind === 'memo' ? [...dueSoon, ...upcoming] : [...dueSoon, ...upcoming];
  pool.sort((a, b) => a.score - b.score || a.when - b.when);
  return pool.slice(0, limit).map((item) => item.memo);
}

function dueMemo(now = new Date()) {
  const nowMs = now.getTime();
  for (const memo of memos) {
    if (!memo || memo.done || !memo.title) continue;
    const when = memoTime(memo);
    if (when == null) continue;
    if (when > nowMs + 15 * 60 * 1000) continue;
    const reminded = Date.parse(memo.remindedAt || '');
    if (Number.isFinite(reminded) && nowMs - reminded < 6 * 60 * 60 * 1000) continue;
    return memo;
  }
  return null;
}

function friendlyForeground(processName, title) {
  const map = {
    msedge: '浏览器',
    chrome: '浏览器',
    firefox: '浏览器',
    code: 'VS Code',
    winword: 'Word',
    excel: 'Excel',
    powerpnt: 'PowerPoint',
    notepad: '记事本',
    explorer: '文件资源管理器',
    steam: 'Steam',
    qq: 'QQ',
    wechat: '微信',
    weixin: '微信',
    doubao: '豆包',
    hyp: '米哈游启动器',
  };
  const key = String(processName || '').toLowerCase().replace(/\.exe$/, '');
  const app = map[key] || String(processName || '').replace(/\.exe$/i, '') || '当前应用';
  let cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
  cleanTitle = cleanTitle
    .replace(/\s*[-–—]\s*(Microsoft\s*)?Edge\s*$/i, '')
    .replace(/\s*[-–—]\s*Google Chrome\s*$/i, '')
    .replace(/\s*[-–—]\s*Visual Studio Code\s*$/i, '')
    .trim()
    .slice(0, 80);
  return { app, title: cleanTitle };
}

function isSensitiveTitle(title) {
  return /银行|支付|密码|登录|验证码|身份证|工资|私密|隐私|网银|转账/i.test(String(title || ''));
}

function getInteractionState() {
  return {
    randomCount: runtime.randomCount,
    perDay: perDayLimit(),
    minGapMin: Math.round(minGapMs() / 60000),
    lastRandomAt: runtime.lastRandomAt || 0,
    lastBubbleAt,
    aiCalls: runtime.aiCalls,
    maxAiCalls: config.maxAiCallsPerDay,
    shortcut: shortcutStatus,
    ai: {
      hasKey: ai.hasStoredKey(),
      maskedKey: ai.maskedKey(),
      enabled: config.aiEnabled,
    },
    foregroundMode: config.foregroundMode,
    seriousState: seriousLastState,
    seriousFocusMin: seriousFocusSince ? Math.round((Date.now() - seriousFocusSince) / 60000) : 0,
    seriousForeground: seriousLastForeground,
    remindersEnabled: config.remindersEnabled,
    reminderCounts: reminderLibrary.counts(),
    lastForeground: runtime.lastForeground.slice(-3),
  };
}

async function generateInteractionText(kind, context) {
  const built = persona.buildContext({
    kind,
    now: context.now,
    location: context.location,
    weather: context.weather,
    profile,
    memos: context.memos,
    foreground: context.foreground,
    recentLines: kind === 'foreground' ? recentForegroundLines : runtime.recentLines,
    includeProfile: config.includeProfile,
    includeMemos: config.includeMemos,
  });
  let text = built.template;
  let source = 'template';
  if (config.aiEnabled && ai.hasStoredKey()) {
    try {
      const raw = await ai.generate({ system: built.system, user: built.user }, config);
      const clean = persona.sanitizeAiText(raw);
      if (clean.length >= 4) {
        text = clean;
        source = 'ai';
        runtime.aiCalls += 1;
        saveRuntime();
      }
    } catch (error) {
      log(`ai interaction failed: ${error.code || error.message}`);
    }
  }
  return { text, source, built };
}

function showInteraction(text, kind, voice = null) {
  if (!win || win.isDestroyed() || !text) return;
  lastBubbleAt = Date.now();
  runtime.lastBubbleAt = lastBubbleAt;
  runtime.recentLines.push(text);
  runtime.recentLines = runtime.recentLines.slice(-16);
  if (kind === 'foreground') {
    recentForegroundLines.push(text);
    recentForegroundLines = recentForegroundLines.slice(-6);
  }
  saveRuntime();
  win.showInactive();
  send('interaction:show', { text, kind, at: lastBubbleAt, voice });
}

async function triggerInteraction(kind, options = {}) {
  if (engineBusy) return { ok: false, error: '互动正在生成中' };
  engineBusy = true;
  try {
    resetRuntimeIfNewDay();
    const now = options.now || new Date();
    let location = options.location || null;
    if (!location && (kind === 'startup' || kind === 'random' || kind === 'weather')) {
      location = await resolveLocation(false);
    }
    let currentWeather = options.weather || null;
    if (!currentWeather && (kind === 'startup' || kind === 'random' || kind === 'weather')) {
      currentWeather = await weatherForContext(location, true);
    }
    let selectedMemos = options.memos;
    if (!selectedMemos) {
      selectedMemos = kind === 'memo'
        ? (options.memo ? [options.memo] : relevantMemos('memo', now, 1))
        : relevantMemos('random', now, 2);
    }
    const foreground = options.foreground || (config.observeForeground ? foregroundContext : null);
    let enrichedForeground = foreground;
    if (kind === 'foreground' && foreground && foreground.hwnd) {
      const page = await pageContextFor({ process: foreground.process, hwnd: foreground.hwnd });
      if (page) enrichedForeground = { ...foreground, ...page };
    }
    const generated = await generateInteractionText(kind, {
      now,
      location,
      weather: currentWeather,
      memos: selectedMemos,
      foreground: enrichedForeground,
    });
    let voice = null;
    if (config.voiceEnabled) {
      try {
        const root = voiceRoot();
        voice = await voiceEngine.synthesize({
          root,
          profileId: config.voiceProfileId,
          text: generated.text,
          timeoutMs: config.voiceTimeoutSec * 1000,
          forceCpu: config.voiceForceCpu,
        });
      } catch (error) {
        log(`voice synthesis failed: ${error.message}`);
      }
    }
    showInteraction(generated.text, kind, voice);
    return {
      ok: true,
      text: generated.text,
      source: generated.source,
      kind,
      weather: currentWeather,
      location,
      voice: voice ? { cached: voice.cached, profile: voice.profile } : null,
      state: getInteractionState(),
    };
  } catch (error) {
    log(`interaction failed: ${error.message}`);
    return { ok: false, error: error.message };
  } finally {
    engineBusy = false;
  }
}

async function deliverStartupWeather() {
  if (!config.startupWeather) return;
  const today = todayKey();
  if (runtime.weatherDate === today) return;
  runtime.weatherDate = today;
  saveRuntime();
  const location = await resolveLocation(false);
  const currentWeather = await weatherForContext(location, true);
  await triggerInteraction('startup', { location, weather: currentWeather, now: new Date() });
}

function scheduleStartupWeather() {
  if (!config.startupWeather) {
    clearTimeout(startupWeatherTimer);
    startupWeatherTimer = null;
    startupWeatherDueAt = 0;
    return;
  }
  if (runtime.weatherDate === todayKey()) return;
  // Do not push the five-minute target every time an unrelated setting changes.
  if (startupWeatherTimer && startupWeatherDueAt > Date.now()) return;
  clearTimeout(startupWeatherTimer);
  const uptime = os.uptime();
  const delay = uptime < 900
    ? Math.max(1200, (300 - uptime) * 1000)
    : 5 * 60 * 1000;
  startupWeatherDueAt = Date.now() + delay;
  startupWeatherTimer = setTimeout(() => {
    startupWeatherTimer = null;
    startupWeatherDueAt = 0;
    deliverStartupWeather().catch((error) => log(`startup weather failed: ${error.message}`));
  }, delay);
}

function scheduleNextRandom() {
  const gap = minGapMs();
  const jitter = gap * (0.03 + Math.random() * 0.07);
  nextRandomAt = Date.now() + gap + jitter;
}

async function tickInteractions() {
  resetRuntimeIfNewDay();
  if (!config.interactionEnabled) return;
  if (config.observeForeground && !foregroundTimer) startForegroundWatcher();
  if (!config.observeForeground && foregroundTimer) stopForegroundWatcher();

  const now = new Date();
  if (inQuietHours(now)) return;

  const memo = dueMemo(now);
  if (memo && Date.now() - lastBubbleAt > 8 * 60 * 1000) {
    const result = await triggerInteraction('memo', { memo, now });
    if (result.ok) {
      memo.remindedAt = new Date().toISOString();
      memos = store.saveMemos(memos);
    }
    return;
  }

  if (config.frequency === 'off') return;
  if (Date.now() - runtime.lastRandomAt < minGapMs()) return;
  if (Date.now() < nextRandomAt) return;
  if (Date.now() - lastBubbleAt < 8 * 60 * 1000) return;

  const result = await triggerInteraction('random', { now });
  if (result.ok) {
    runtime.randomCount += 1;
    runtime.lastRandomAt = Date.now();
    saveRuntime();
    scheduleNextRandom();
    send('interaction:state', getInteractionState());
  } else {
    nextRandomAt = Date.now() + 15 * 60 * 1000;
  }
}

function stopForegroundWatcher() {
  clearInterval(foregroundTimer);
  foregroundTimer = null;
  foregroundContext = null;
  lastForegroundSignature = '';
  foregroundStartedAt = 0;
}

async function pollForeground() {
  if (!config.observeForeground || !win || win.isDestroyed()) return;
  try {
    const info = await runHelper(['foreground'], 2500);
    if (!info || !info.ok) return;
    if (String(info.process || '').toLowerCase().startsWith('fairyisland')) return;
    if (String(info.title || '') === 'Fairy Island') return;
    if (isSensitiveTitle(info.title)) return;
    const friendly = friendlyForeground(info.process, info.title);
    const signature = `${info.process}|${info.title}`;
    if (signature === lastForegroundSignature) return;
    lastForegroundSignature = signature;
    foregroundContext = { ...friendly, process: info.process, hwnd: info.hwnd, at: Date.now() };
    runtime.lastForeground.push({ ...foregroundContext });
    runtime.lastForeground = runtime.lastForeground.slice(-8);
    saveRuntime();
    send('interaction:state', getInteractionState());
    if (config.foregroundMode === 'serious' && !seriousBusy) {
      setTimeout(() => seriousTick(false).catch(() => {}), 600);
    }

    const now = Date.now();
    if (
      config.foregroundMode === 'observe'
      && config.foregroundInteract
      && config.frequency !== 'off'
      && config.interactionEnabled
      && !inQuietHours(new Date())
      && now - foregroundStartedAt > 10 * 60 * 1000
      && now - lastBubbleAt > 30 * 60 * 1000
      && now - runtime.lastRandomAt > 10 * 60 * 1000
    ) {
      const result = await triggerInteraction('foreground', { foreground: foregroundContext });
      if (result.ok) {
        runtime.randomCount += 1;
        runtime.lastRandomAt = now;
        saveRuntime();
        scheduleNextRandom();
        send('interaction:state', getInteractionState());
      }
    }
  } catch (error) {
    log(`foreground poll failed: ${error.message}`);
  }
}

function startForegroundWatcher() {
  if (!config.observeForeground) {
    stopForegroundWatcher();
    return;
  }
  if (foregroundTimer) return;
  foregroundStartedAt = Date.now();
  foregroundTimer = setInterval(() => pollForeground().catch(() => {}), 5000);
  pollForeground().catch(() => {});
}

function refreshInteractionEngine() {
  reminderLibrary.load(voiceRoot());
  startForegroundWatcher();
  startReminderEngine();
  startSeriousEngine();
  scheduleNextRandom();
}

function startReminderEngine() {
  clearInterval(reminderTimer);
  reminderTimer = setInterval(() => tickReminders().catch((error) => log(`reminder tick: ${error.message}`)), 15 * 1000);
}

function stopReminderEngine() {
  clearInterval(reminderTimer);
  reminderTimer = null;
}

function startInteractionEngine() {
  clearInterval(interactionTimer);
  interactionTimer = setInterval(() => tickInteractions().catch((error) => log(`interaction tick: ${error.message}`)), 60 * 1000);
  setTimeout(() => tickInteractions().catch(() => {}), 3000);
  startReminderEngine();
  setTimeout(() => tickReminders().catch(() => {}), 5000);
  scheduleStartupWeather();
  refreshInteractionEngine();
}

function stopInteractionEngine() {
  clearInterval(interactionTimer);
  clearTimeout(startupWeatherTimer);
  stopForegroundWatcher();
  stopReminderEngine();
  stopSeriousEngine();
  interactionTimer = null;
  startupWeatherTimer = null;
  startupWeatherDueAt = 0;
}

function registerFairyShortcut() {
  const candidates = ['Control+Alt+num0', 'Control+Alt+0', 'Control+Alt+Insert', 'Control+Shift+Alt+F'];
  const registered = [];
  for (const accelerator of candidates) {
    try {
      const ok = globalShortcut.register(accelerator, () => {
        if (!win) return;
        win.show();
        win.focus();
        send('island:toggle');
      });
      if (ok) {
        registered.push(accelerator);
        log(`shortcut registered: ${accelerator}`);
      }
    } catch (error) {
      log(`shortcut failed: ${accelerator} ${error.message}`);
    }
  }
  if (registered.length) {
    shortcutStatus = {
      registered: true,
      accelerator: registered.join(' / '),
      display: 'Ctrl+Alt+0（主键盘/小键盘）',
      accelerators: registered,
      error: '',
    };
    send('interaction:state', getInteractionState());
    return true;
  }
  shortcutStatus = {
    registered: false,
    accelerator: '',
    display: 'Ctrl+Alt+0',
    accelerators: [],
    error: '快捷键被占用，请在设置中查看',
  };
  send('interaction:state', getInteractionState());
  return false;
}

async function startTaskbarGuard() {
  if (guardStarting) return { ok: false, error: '正在启动任务栏守卫' };
  if (!config.hideTaskbar) return { ok: false, error: '任务栏隐藏未开启' };
  guardStarting = true;
  try {
    guardStopping = true;
    await runHelper(['stop-guard'], 3000).catch(() => null);
    guardStopping = false;
    const before = await runHelper(['state'], 3000).catch(() => ({ autoHide: false }));
    fs.writeFileSync(MARKER_FILE, JSON.stringify({
      autoHide: Boolean(before.autoHide),
      startedAt: Date.now(),
    }), 'utf8');

    guardProcess = spawn(HELPER, ['guard', String(process.pid), MARKER_FILE], {
      windowsHide: true,
      detached: true,
      stdio: 'ignore',
    });
    guardProcess.on('error', (error) => {
      log(`guard spawn error: ${error.message}`);
      helperError = error.message;
      send('taskbar:error', { message: error.message });
    });
    guardProcess.on('exit', (code) => {
      log(`guard exited: ${code}`);
      guardProcess = null;
      refreshHelper();
      if (!quitting && !guardStopping && config.hideTaskbar) {
        send('taskbar:error', { message: '任务栏守卫已退出；可在设置中重新开关“隐藏任务栏”恢复' });
      }
    });
    guardProcess.unref();

    let state = null;
    for (let i = 0; i < 8; i += 1) {
      await delay(180);
      state = await runHelper(['state'], 3000).catch(() => null);
      if (state && state.guard) break;
    }
    if (!state || !state.guard) {
      deleteMarker();
      throw new Error('任务栏守卫未能在预期时间内启动');
    }
    helperInfo = state;
    helperError = '';
    send('taskbar:state', state);
    log('taskbar guard started');
    return { ok: true, state };
  } catch (error) {
    helperError = error.message;
    log(`start guard failed: ${error.message}`);
    return { ok: false, error: error.message };
  } finally {
    guardStarting = false;
  }
}

async function stopTaskbarGuard(restoreTaskbar = true) {
  const marker = readMarker();
  guardStopping = true;
  try {
    await runHelper(['stop-guard'], 3500);
  } catch (error) {
    log(`stop guard failed: ${error.message}`);
  }
  guardStopping = false;
  if (restoreTaskbar) {
    try {
      if (marker && marker.autoHide) {
        await runHelper(['autohide'], 3000);
        await runHelper(['reveal'], 2000).catch(() => null);
      } else {
        await runHelper(['restore'], 3000);
      }
    } catch (error) {
      log(`restore taskbar failed: ${error.message}`);
    }
  }
  deleteMarker();
  guardProcess = null;
  await refreshHelper();
}

async function applyHideTaskbar(enabled) {
  config.hideTaskbar = Boolean(enabled);
  saveConfig();
  if (config.hideTaskbar) {
    const result = await startTaskbarGuard();
    if (!result.ok) {
      config.hideTaskbar = false;
      saveConfig();
      return result;
    }
  } else {
    await stopTaskbarGuard(true);
    try { await runHelper(['restore'], 3000); } catch {}
  }
  await refreshHelper();
  return { ok: true, state: helperInfo };
}

function getAutoLaunch() {
  if (!app.isPackaged) return false;
  try {
    return app.getLoginItemSettings({ path: process.execPath }).openAtLogin;
  } catch {
    return false;
  }
}

function setAutoLaunch(enabled) {
  if (!app.isPackaged) {
    return { ok: false, error: '开发模式不写入开机启动，打包版可用' };
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: [],
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function boundsFor(mode) {
  const display = screen.getPrimaryDisplay();
  const bounds = display.bounds;
  const size = WINDOW_MODES[mode] || WINDOW_MODES.collapsed;
  const width = Math.min(size.width, bounds.width);
  const height = Math.min(size.height, bounds.height);
  const preferredCx = config.position && Number.isFinite(config.position.cx)
    ? config.position.cx
    : bounds.x + bounds.width / 2;
  const preferredY = config.position && Number.isFinite(config.position.y)
    ? config.position.y
    : bounds.y;
  const x = Math.round(Math.min(
    Math.max(preferredCx - width / 2, bounds.x),
    bounds.x + bounds.width - width,
  ));
  const y = Math.round(Math.min(
    Math.max(preferredY, bounds.y),
    bounds.y + bounds.height - height,
  ));
  return { x, y, width, height };
}

let boundsGuardUntil = 0;
let positionSaveTimer = null;
let dragOrigin = null;

function setWindowMode(mode, preserveAnchor = true) {
  if (!win || win.isDestroyed()) return;
  const next = WINDOW_MODES[mode] ? mode : 'collapsed';
  // Morph around the window's current center instead of a stale saved anchor.
  if (preserveAnchor) {
    try {
      const current = win.getBounds();
      if (current.width > 0 && current.height > 0) {
        config.position = {
          cx: Math.round(current.x + current.width / 2),
          y: Math.round(current.y),
        };
      }
    } catch {}
  }
  windowMode = next;
  boundsGuardUntil = Date.now() + 420;
  win.setBounds(boundsFor(next));
}

function layoutWindow() {
  if (!win) return;
  boundsGuardUntil = Date.now() + 420;
  win.setBounds(boundsFor(windowMode));
}

function createWindow() {
  const initial = boundsFor('collapsed');

  win = new BrowserWindow({
    width: initial.width,
    height: initial.height,
    x: initial.x,
    y: initial.y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: true,
    show: false,
    title: 'Fairy Island',
    icon: path.join(ROOT, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.setSkipTaskbar(true);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(false);
  win.loadFile(path.join(ROOT, 'renderer', 'index.html'));

  win.once('ready-to-show', () => {
    win.showInactive();
    win.setIgnoreMouseEvents(false);
    try {
      const handle = win.getNativeWindowHandle();
      const hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0).toString() : String(handle.readUInt32LE(0));
      runHelper(['toolwindow', hwnd], 2500).catch(() => null);
    } catch {}
    log('window shown');
  });

  win.on('blur', () => {
    send('island:blur');
  });

  win.on('moved', () => {
    if (!win || Date.now() < boundsGuardUntil) return;
    const bounds = win.getBounds();
    config.position = {
      cx: Math.round(bounds.x + bounds.width / 2),
      y: Math.round(bounds.y),
    };
    clearTimeout(positionSaveTimer);
    positionSaveTimer = setTimeout(saveConfig, 260);
  });

  win.on('closed', () => {
    win = null;
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    log(`renderer gone: ${JSON.stringify(details)}`);
    if (!quitting) {
      try { win.reload(); } catch {}
    }
  });

  win.webContents.on('did-finish-load', () => {
    send('taskbar:state', helperInfo);
  });
}

function createTray() {
  try {
    let image = nativeImage.createFromPath(path.join(ROOT, 'assets', 'tray.png'));
    if (image.isEmpty()) image = nativeImage.createFromPath(path.join(ROOT, 'assets', 'icon.png'));
    tray = new Tray(image.resize({ width: 32, height: 32 }));
    tray.setToolTip('Fairy Ⅲ 灵动岛');
    rebuildTrayMenu();
    tray.on('click', () => {
      if (win) {
        setWindowMode('expanded');
        win.showInactive();
        win.setIgnoreMouseEvents(false);
        send('island:expand');
      }
    });
    tray.on('double-click', () => {
      if (win) {
        setWindowMode('expanded');
        win.show();
        win.focus();
        send('island:expand');
      }
    });
  } catch (error) {
    log(`tray failed: ${error.message}`);
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: '展开 Fairy 灵动岛',
      click: () => {
        if (win) {
          setWindowMode('expanded');
          win.show();
          win.focus();
          win.setIgnoreMouseEvents(false);
          send('island:expand');
        }
      },
    },
    { type: 'separator' },
    {
      label: config.hideTaskbar ? '任务栏：隐藏中（Win 键唤出）' : '任务栏：正常显示',
      enabled: false,
    },
    {
      label: '隐藏任务栏，仅 Win 键唤出',
      type: 'checkbox',
      checked: config.hideTaskbar,
      click: async (item) => {
        const result = await applyHideTaskbar(item.checked);
        if (!result.ok) log(`tray toggle taskbar failed: ${result.error}`);
        rebuildTrayMenu();
        send('config:changed', publicConfig());
      },
    },
    { type: 'separator' },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: getAutoLaunch(),
      click: (item) => {
        const result = setAutoLaunch(item.checked);
        if (result.ok) {
          config.autoLaunch = item.checked;
          saveConfig();
          send('config:changed', publicConfig());
        } else {
          log(`auto launch failed: ${result.error}`);
        }
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: '设置',
      click: () => {
        if (win) {
          setWindowMode('expanded');
          win.show();
          win.focus();
          win.setIgnoreMouseEvents(false);
          send('island:expand');
          send('island:view', 'settings');
        }
      },
    },
    {
      label: '一键显示任务栏',
      click: async () => {
        try { await runHelper(['win'], 3000); } catch (error) { log(error.message); }
      },
    },
    {
      label: '复位灵动岛位置',
      click: () => {
        config.position = null;
        saveConfig();
        setWindowMode('collapsed', false);
        if (win) {
          win.showInactive();
          send('island:blur');
          send('config:changed', publicConfig());
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出并恢复任务栏',
      click: () => { app.quit(); },
    },
  ]);
  trayMenu = menu;
  tray.setContextMenu(menu);
}

function voiceRoot() {
  const found = voiceEngine.findRoot(ROOT, config.voiceEngineRoot);
  if (found && found !== config.voiceEngineRoot) {
    config.voiceEngineRoot = found;
    saveConfig();
  }
  return found;
}

function parseFocusResult(raw) {
  const text = String(raw || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    const focus = parsed.focus === 'distraction' ? 'distraction' : 'work';
    return {
      focus,
      line: String(parsed.line || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    };
  } catch {
    return null;
  }
}

async function synthesizeSeriousVoice(line) {
  if (!config.voiceEnabled || !line) return null;
  try {
    return await voiceEngine.synthesize({
      root: voiceRoot(),
      profileId: config.voiceProfileId,
      text: line,
      timeoutMs: config.voiceTimeoutSec * 1000,
      forceCpu: config.voiceForceCpu,
    });
  } catch (error) {
    log(`serious voice failed: ${error.message}`);
    return null;
  }
}

async function currentForegroundInfo() {
  const info = await runHelper(['foreground'], 2500);
  if (!info || !info.ok) return null;
  return info;
}

async function underlayForegroundInfo() {
  try {
    const info = await runHelper(['underlay'], 2500);
    return info && info.ok ? info : null;
  } catch {
    return null;
  }
}

async function fullscreenWindowInfo() {
  try {
    const windows = await runHelper(['windows'], 3000);
    if (!Array.isArray(windows)) return null;
    const match = windows.find((item) => item && item.fullscreen && item.process
      && !/fairyisland/i.test(String(item.process)));
    return match ? {
      ok: true,
      hwnd: match.hwnd,
      title: String(match.title || ''),
      process: String(match.process || ''),
      source: 'fullscreen',
    } : null;
  } catch {
    return null;
  }
}

function weakForeground(info) {
  if (!info) return true;
  const process = String(info.process || '');
  const title = String(info.title || '');
  return /fairyisland|explorer|notepad|applicationframehost|textinput/i.test(process)
    || /手写|记事本|Ink|Program Manager|Windows Input Experience/i.test(title);
}

async function pageContextFor(info) {
  if (!info || !info.hwnd) return null;
  if (!/msedge|chrome|brave|firefox/i.test(String(info.process || ''))) return null;
  try {
    const context = await runHelper(['context', String(info.hwnd)], 5000);
    if (!context || !context.ok) return null;
    return {
      url: String(context.url || '').slice(0, 160),
      hints: Array.isArray(context.hints) ? context.hints.slice(0, 8).map((item) => String(item).slice(0, 80)) : [],
    };
  } catch {
    return null;
  }
}

function recentForegroundFallback() {
  const candidates = [seriousLastForeground, foregroundContext, ...runtime.lastForeground.slice().reverse()];
  for (const item of candidates) {
    if (!item || !item.app || Date.now() - Number(item.at || 0) > 30 * 60 * 1000) continue;
    if (isSensitiveTitle(item.title)) continue;
    return { app: item.app, title: item.title || '', at: Number(item.at) || Date.now() };
  }
  return null;
}

async function classifySeriousForeground(friendly, page = null) {
  if (page && Array.isArray(page.hints) && page.hints.length) {
    friendly = { ...friendly, hint: page.hints[0] };
    if (seriousLastForeground && seriousLastForeground.app === friendly.app) {
      seriousLastForeground = { ...seriousLastForeground, hint: page.hints[0] };
    }
  }
  const raw = await ai.classifyFocus({
    app: friendly.app,
    title: friendly.title,
    time: new Date().toLocaleString('zh-CN', { hour12: false }),
    url: page && page.url,
    pageHints: page && page.hints,
    recentLines: seriousRecentLines,
  }, config);
  const result = parseFocusResult(raw);
  if (!result) {
    seriousLastState = 'unknown';
    send('interaction:state', getInteractionState());
    return;
  }
  if (result.focus === 'distraction') {
    seriousFocusSince = 0;
    let line = result.line || '';
    if (!line || seriousRecentLines.includes(line) || /记得休息|注意休息|早点休息|追剧时间到/.test(line)) {
      line = SERIOUS_FALLBACKS[seriousFallbackIndex % SERIOUS_FALLBACKS.length];
      seriousFallbackIndex += 1;
    }
    seriousRecentLines.push(line);
    seriousRecentLines = seriousRecentLines.slice(-6);
    const voice = await synthesizeSeriousVoice(line);
    showInteraction(line, 'serious', voice);
    seriousLastState = 'distraction';
    send('interaction:state', getInteractionState());
    return;
  }
  if (!seriousFocusSince) seriousFocusSince = Date.now();
  seriousLastState = 'work';
  send('interaction:state', getInteractionState());
  if (Date.now() - seriousFocusSince >= 60 * 60 * 1000) {
    let line = '';
    try {
      line = String(await ai.encourage({
        app: friendly.app,
        minutes: Math.round((Date.now() - seriousFocusSince) / 60000),
        recentLines: seriousRecentLines,
      }, config)).replace(/\s+/g, ' ').trim().slice(0, 80);
    } catch (error) {
      log(`serious encourage failed: ${error.message}`);
    }
    if (line) {
      seriousRecentLines.push(line);
      seriousRecentLines = seriousRecentLines.slice(-6);
      const voice = await synthesizeSeriousVoice(line);
      showInteraction(line, 'serious', voice);
      seriousFocusSince = Date.now();
      send('interaction:state', getInteractionState());
    }
  }
}

async function readForegroundFresh() {
  if (!win || win.isDestroyed()) return currentForegroundInfo();
  try { win.hide(); } catch {}
  await delay(420);
  try {
    let info = await currentForegroundInfo();
    if (!info
      || /fairyisland/i.test(String(info.process || ''))
      || /^(explorer|desktop|program manager|searchhost|startmenuexperiencehost)$/i.test(String(info.process || ''))) {
      info = await underlayForegroundInfo();
    }
    if (weakForeground(info)) {
      const fullscreen = await fullscreenWindowInfo();
      if (fullscreen) info = fullscreen;
    }
    return info;
  } finally {
    try { win.showInactive(); } catch {}
  }
}

async function seriousTick(manual = false) {
  if (config.foregroundMode !== 'serious' || seriousBusy) return;
  seriousBusy = true;
  try {
    if (manual) seriousRecentLines = [];
    const now = new Date();
    const idle = reminderIdleSeconds();
    if (idle >= config.seriousIdleSec) {
      seriousLastState = 'away';
      seriousLastForeground = null;
      seriousFocusSince = 0;
      send('interaction:state', getInteractionState());
      return;
    }
    let info = manual ? await readForegroundFresh() : await currentForegroundInfo();
    if (weakForeground(info)) {
      const fullscreen = await fullscreenWindowInfo();
      if (fullscreen) info = fullscreen;
    }
    if (!info) {
      seriousLastState = 'away';
      seriousLastForeground = null;
      seriousFocusSince = 0;
      send('interaction:state', getInteractionState());
      return;
    }
    const process = String(info.process || '');
    const title = String(info.title || '');
    if (/fairyisland/i.test(process) || title === 'Fairy Island') {
      seriousLastState = 'self';
      seriousFocusSince = 0;
      if (Date.now() - seriousStartedAt < 30000 && seriousSelfRetry < 5) {
        seriousSelfRetry += 1;
        setTimeout(() => seriousTick(manual).catch(() => {}), 5000);
      }
      send('interaction:state', getInteractionState());
      return;
    }
    if (isSensitiveTitle(title)) {
      seriousLastState = 'privacy';
      seriousLastForeground = { app: '隐私窗口', title: '', at: Date.now() };
      seriousFocusSince = 0;
      send('interaction:state', getInteractionState());
      return;
    }
    if (/^(explorer|desktop|program manager|searchhost|startmenuexperiencehost)$/i.test(process)) {
      seriousLastState = 'away';
      seriousLastForeground = null;
      seriousFocusSince = 0;
      send('interaction:state', getInteractionState());
      return;
    }
    const friendly = friendlyForeground(process, title);
    seriousLastForeground = { app: friendly.app, title: friendly.title, at: Date.now() };
    send('interaction:state', getInteractionState());
    seriousLastState = 'checking';
    await classifySeriousForeground(seriousLastForeground, await pageContextFor(info));
  } catch (error) {
    log(`serious tick failed: ${error.message}`);
  } finally {
    seriousBusy = false;
  }
}

function startSeriousEngine() {
  clearInterval(seriousTimer);
  seriousTimer = null;
  seriousFocusSince = 0;
  seriousLastForeground = null;
  seriousStartedAt = Date.now();
  seriousSelfRetry = 0;
  seriousRecentLines = [];
  seriousFallbackIndex = 0;
  if (config.foregroundMode !== 'serious') return;
  seriousTimer = setInterval(() => seriousTick(false).catch(() => {}), Math.max(1, config.seriousIntervalMin) * 60 * 1000);
  setTimeout(() => seriousTick(false).catch(() => {}), 4000);
}

function stopSeriousEngine() {
  clearInterval(seriousTimer);
  seriousTimer = null;
  seriousBusy = false;
  seriousFocusSince = 0;
  seriousLastForeground = null;
  seriousLastState = 'off';
}

function publicConfig() {
  const root = voiceRoot();
  return {
    ...config,
    autoLaunch: getAutoLaunch(),
    packaged: app.isPackaged,
    voice: {
      enabled: Boolean(config.voiceEnabled),
      profileId: config.voiceProfileId,
      engineFound: Boolean(root),
      profiles: root ? voiceEngine.catalog(root) : [],
    },
  };
}

function refreshTray() {
  rebuildTrayMenu();
}

async function readIcon(target) {
  if (!target) return '';
  if (iconCache.has(target)) return iconCache.get(target);
  try {
    const image = await app.getFileIcon(target, { size: 'normal' });
    if (!image || image.isEmpty()) {
      iconCache.set(target, '');
      return '';
    }
    const dataUrl = image.resize({ width: 32, height: 32 }).toDataURL();
    iconCache.set(target, dataUrl);
    return dataUrl;
  } catch {
    iconCache.set(target, '');
    return '';
  }
}

function expandEnvPath(value) {
  if (!value) return '';
  return String(value).replace(/%([^%]+)%/g, (_match, name) => process.env[name] || _match);
}

function readShortcutDetails(shortcutPath) {
  try {
    return shell.readShortcutLink(shortcutPath);
  } catch {
    return null;
  }
}

function cleanShortcutTarget(value) {
  return expandEnvPath(value).trim().replace(/^"(.*)"$/, '$1');
}

function shortcutIsAlive(details) {
  if (!details) return false;
  const target = cleanShortcutTarget(details.target);
  if (!target) return Boolean(details.icon || details.appUserModelId || details.args);
  if (/^(https?:|ms-|shell:|explorer\.exe$)/i.test(target)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) && !/^[a-z]:[\\/]/i.test(target)) return true;
  if (exists(target)) return true;
  return false;
}

async function iconForShortcut(shortcutPath, knownDetails) {
  const details = knownDetails || readShortcutDetails(shortcutPath);
  try {
    if (details) {
      const candidates = [
        expandEnvPath(details.icon),
        expandEnvPath(details.target),
      ].filter(Boolean);
      for (const candidate of candidates) {
        if (candidate.includes(',')) {
          const filePart = candidate.split(',')[0].trim();
          if (exists(filePart)) {
            const icon = await readIcon(filePart);
            if (icon) return icon;
          }
        } else if (exists(candidate)) {
          const icon = await readIcon(candidate);
          if (icon) return icon;
        }
      }
      if (details.appUserModelId) {
        const uwpIcon = await readIcon(`shell:AppsFolder\\${details.appUserModelId}`);
        if (uwpIcon) return uwpIcon;
      }
    }
  } catch {}
  return readIcon(shortcutPath);
}

async function mapLimit(items, limit, worker) {
  const output = new Array(items.length);
  let cursor = 0;
  async function runner() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return output;
}

let fallbackAppIcon;
async function getFallbackAppIcon() {
  if (fallbackAppIcon !== undefined) return fallbackAppIcon;
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  fallbackAppIcon = await readIcon(path.join(systemRoot, 'System32', 'ApplicationFrameHost.exe'));
  return fallbackAppIcon;
}

function exists(target) {
  try { return fs.existsSync(target); } catch { return false; }
}

function edgePath() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find(exists) || '';
}

function terminalPath() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'wt.exe'),
    'C:\\Windows\\System32\\wt.exe',
    'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
  ];
  return candidates.find(exists) || 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
}

function systemSettingsPath() {
  const target = 'C:\\Windows\\ImmersiveControlPanel\\SystemSettings.exe';
  return exists(target) ? target : '';
}

async function buildQuickApps() {
  if (quickApps) return quickApps;
  const settings = systemSettingsPath();
  const definitions = [
    { id: 'explorer', label: '资源管理器', sub: 'EXPLORER', target: 'C:\\Windows\\explorer.exe', args: [] },
    { id: 'edge', label: 'Edge 浏览器', sub: 'BROWSER', target: edgePath(), args: ['about:blank'] },
    { id: 'terminal', label: '终端', sub: 'TERMINAL', target: terminalPath(), args: [] },
    { id: 'notepad', label: '记事本', sub: 'NOTEPAD', target: 'C:\\Windows\\System32\\notepad.exe', args: [] },
    { id: 'calc', label: '计算器', sub: 'CALCULATOR', target: 'C:\\Windows\\System32\\calc.exe', args: [] },
    { id: 'taskmgr', label: '任务管理器', sub: 'TASK MANAGER', target: 'C:\\Windows\\System32\\Taskmgr.exe', args: [] },
    { id: 'settings', label: '系统设置', sub: 'SETTINGS', target: settings || 'ms-settings:', args: [] },
    { id: 'all', label: '所有应用', sub: 'START MENU', target: '__all_apps__', args: [] },
  ];
  const result = await Promise.all(definitions.map(async (item) => ({
    ...item,
    icon: item.id === 'all' ? '' : await readIcon(item.target),
  })));
  quickApps = result;
  return result;
}

function startMenuDirs() {
  const dirs = [];
  if (process.env.ProgramData) {
    dirs.push(path.join(process.env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  }
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  }
  return dirs.filter(exists);
}

async function walkShortcuts(dir, depth = 0, output = []) {
  if (depth > 4 || output.length > 500) return output;
  let entries = [];
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return output;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/^(startup|启动)$/i.test(entry.name)) continue;
      await walkShortcuts(full, depth + 1, output);
    } else if (entry.isFile() && /\.lnk$/i.test(entry.name)) {
      output.push({ name: entry.name.replace(/\.lnk$/i, ''), path: full });
    }
  }
  return output;
}

function cleanAppName(name) {
  return name
    .replace(/\s*[-–—]\s*快捷方式$/i, '')
    .replace(/\s*快捷方式$/i, '')
    .replace(/^Microsoft\s+/i, '')
    .trim();
}

async function getAllApps(force = false) {
  const now = Date.now();
  if (!force && allAppsCache.apps.length && now - allAppsCache.at < 5 * 60 * 1000) {
    return allAppsCache.apps;
  }
  const files = [];
  for (const dir of startMenuDirs()) {
    await walkShortcuts(dir, 0, files);
  }
  const unique = [];
  const seen2 = new Set();
  for (const file of files) {
    const name = cleanAppName(file.name);
    if (!name || seen2.has(name.toLocaleLowerCase('zh-CN'))) continue;
    if (/卸载|uninstall|readme|read me|帮助|help|website|官网|documentation|文档|license|许可|移植|检查器|参照管理器|数字签名|重置为默认|批处理|附着|配置工具|^(输出|输入).*设置$/i.test(name)) continue;
    if (/^(windows 管理工具|administrative tools|system tools|系统工具)$/i.test(name)) continue;
    const details = readShortcutDetails(file.path);
    if (!shortcutIsAlive(details)) continue;
    seen2.add(name.toLocaleLowerCase('zh-CN'));
    unique.push({ name, path: file.path, details });
  }
  unique.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  const limited = unique.slice(0, 120);
  const withIcons = await mapLimit(limited, 8, async (appInfo) => {
    const { details, ...rest } = appInfo;
    return { ...rest, icon: await iconForShortcut(appInfo.path, details) };
  });
  const iconCounts = new Map();
  for (const appInfo of withIcons) {
    if (!appInfo.icon) continue;
    iconCounts.set(appInfo.icon, (iconCounts.get(appInfo.icon) || 0) + 1);
  }
  const sanitized = withIcons.map((appInfo) => {
    const icon = appInfo.icon || '';
    const count = iconCounts.get(icon) || 0;
    const isGeneric = icon.length < 500 || (icon.length <= 800 && count >= 3);
    return { ...appInfo, icon: isGeneric ? '' : icon };
  });
  allAppsCache = { at: now, apps: sanitized };
  return sanitized;
}

function stats() {
  const total = os.totalmem();
  const free = os.freemem();
  return {
    cpu: cpuPercent(),
    memory: Math.round(((total - free) / total) * 100),
    memoryUsedGb: ((total - free) / 1024 / 1024 / 1024).toFixed(1),
    memoryTotalGb: (total / 1024 / 1024 / 1024).toFixed(1),
    uptime: os.uptime(),
    online: typeof net.isOnline === 'function' ? net.isOnline() : true,
    battery: helperInfo.battery || null,
    taskbar: helperInfo,
    time: Date.now(),
  };
}

async function openTarget(target, args = []) {
  if (!target) throw new Error('目标为空');
  if (target === '__all_apps__') return { ok: true };
  if (target.startsWith('ms-') || target.startsWith('shell:')) {
    await shell.openExternal(target);
    return { ok: true };
  }
  if (/^https?:\/\//i.test(target)) {
    await shell.openExternal(target);
    return { ok: true };
  }
  if (/\.lnk$/i.test(target)) {
    const error = await shell.openPath(target);
    if (error) throw new Error(error);
    return { ok: true };
  }
  if (/\.(exe|com|bat|cmd)$/i.test(target)) {
    const child = spawn(target, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return { ok: true };
  }
  const error = await shell.openPath(target);
  if (error) throw new Error(error);
  return { ok: true };
}

function handleAction(name, payload) {
  switch (name) {
    case 'apps.quick':
      return buildQuickApps().then(async (apps) => ({ ok: true, apps, fallbackIcon: await getFallbackAppIcon() }));
    case 'apps.all':
      return getAllApps(Boolean(payload && payload.force)).then(async (apps) => ({ ok: true, apps, fallbackIcon: await getFallbackAppIcon() }));
    case 'app.open':
      return openTarget(payload && payload.target, (payload && payload.args) || []).then(() => ({ ok: true }));
    case 'windows.list':
      return runHelper(['windows'], 4000).then((windows) => ({ ok: true, windows }));
    case 'windows.focus':
      return runHelper(['focus', String(payload.hwnd)], 3000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'windows.minimize':
      return runHelper(['minimize', String(payload.hwnd)], 3000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'taskbar.win':
      return runHelper(['win'], 3000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'taskbar.reveal':
      return runHelper(['reveal'], 3000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'taskbar.state':
      return refreshHelper(false).then(() => ({ ok: true, state: helperInfo }));
    case 'desktop.show':
      return runHelper(['showdesktop'], 3000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'volume.up':
      return runHelper(['volume-up'], 2000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'volume.down':
      return runHelper(['volume-down'], 2000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'volume.mute':
      return runHelper(['mute'], 2000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'system.lock':
      return runHelper(['lock'], 2000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'system.sleep':
      return runHelper(['sleep'], 2000).then((result) => ({ ok: Boolean(result.ok) }));
    case 'system.screenshot':
      return shell.openExternal('ms-screenclip:').then(() => ({ ok: true }));
    case 'system.settings':
      return shell.openExternal('ms-settings:').then(() => ({ ok: true }));
    case 'system.wifi':
      return shell.openExternal('ms-availablenetworks:').then(() => ({ ok: true }));
    case 'system.bluetooth':
      return shell.openExternal('ms-settings:bluetooth').then(() => ({ ok: true }));
    case 'system.nightlight':
      return shell.openExternal('ms-settings:nightlight').then(() => ({ ok: true }));
    case 'system.focus':
      return shell.openExternal('ms-settings:quiethours').then(() => ({ ok: true }));
    case 'system.sound':
      return shell.openExternal('ms-settings:apps-volume').then(() => ({ ok: true }));
    case 'config.refresh':
      return Promise.resolve({ ok: true, config: publicConfig(), state: helperInfo });
    case 'ai.status':
      return Promise.resolve({
        ok: true,
        hasKey: ai.hasStoredKey(),
        maskedKey: ai.maskedKey(),
        enabled: config.aiEnabled,
        model: config.aiModel,
      });
    case 'ai.saveKey':
      ai.saveKey(payload && payload.key);
      config.aiEnabled = true;
      saveConfig();
      send('config:changed', publicConfig());
      send('interaction:state', getInteractionState());
      return Promise.resolve({ ok: true, hasKey: true, maskedKey: ai.maskedKey() });
    case 'ai.clearKey':
      ai.clearKey();
      config.aiEnabled = false;
      saveConfig();
      send('config:changed', publicConfig());
      send('interaction:state', getInteractionState());
      return Promise.resolve({ ok: true, hasKey: false });
    case 'ai.testKey':
      return ai.test(config).then((text) => ({ ok: true, text })).catch((error) => ({
        ok: false,
        error: error.message,
        code: error.code || 'AI_ERROR',
      }));
    case 'voice.profiles': {
      const root = voiceRoot();
      return Promise.resolve({
        ok: Boolean(root),
        engineRoot: root,
        profiles: root ? voiceEngine.catalog(root) : [],
      });
    }
    case 'voice.status': {
      const root = voiceRoot();
      return Promise.resolve({
        ok: Boolean(root),
        engineRoot: root,
        enabled: Boolean(config.voiceEnabled),
        profileId: config.voiceProfileId,
        profiles: root ? voiceEngine.catalog(root) : [],
      });
    }
    case 'voice.test': {
      const root = voiceRoot();
      const text = String((payload && payload.text) || '你好，我是Fairy。').slice(0, 120);
      return voiceEngine.synthesize({
        root,
        profileId: config.voiceProfileId,
        text,
        timeoutMs: config.voiceTimeoutSec * 1000,
        forceCpu: config.voiceForceCpu,
      }).then((voice) => ({ ok: true, voice })).catch((error) => ({ ok: false, error: error.message }));
    }
    case 'reminders.test': {
      reminderLibrary.load(voiceRoot());
      const category = String((payload && payload.category) || 'water');
      const item = reminderLibrary.pick(category);
      if (!item) return Promise.resolve({ ok: false, error: '没有可用的提醒语音' });
      const voice = reminderLibrary.audio(item);
      showInteraction(item.text, 'reminder', voice);
      return Promise.resolve({ ok: true, text: item.text, voice });
    }
    case 'serious.tick': {
      if (config.foregroundMode !== 'serious') {
        return Promise.resolve({ ok: false, error: '请先开启超级认真模式' });
      }
      return seriousTick(true).then(() => ({ ok: true, state: getInteractionState() }));
    }
    case 'serious.preview': {
      return (async () => {
        const app = String((payload && payload.app) || '').slice(0, 120);
        const title = String((payload && payload.title) || '').slice(0, 240);
        if (!app || !title) return { ok: false, error: '缺少应用名或标题' };
        const raw = await ai.classifyFocus({
          app,
          title,
          time: new Date().toLocaleString('zh-CN', { hour12: false }),
          recentLines: seriousRecentLines,
        }, config);
        const parsed = parseFocusResult(raw);
        if (parsed && parsed.focus === 'distraction') {
          let line = parsed.line || '';
          if (!line || seriousRecentLines.includes(line) || /记得休息|注意休息|早点休息|追剧时间到/.test(line)) {
            line = SERIOUS_FALLBACKS[seriousFallbackIndex % SERIOUS_FALLBACKS.length];
            seriousFallbackIndex += 1;
          }
          seriousRecentLines.push(line);
          seriousRecentLines = seriousRecentLines.slice(-6);
          return { ok: true, raw, parsed, line };
        }
        return { ok: true, raw, parsed };
      })();
    }
    case 'profile.get':
      return Promise.resolve({ ok: true, profile });
    case 'profile.save':
      profile = store.saveProfile(payload && payload.profile);
      if (profile.city) {
        // A manual city is only used when there is no explicit location yet.
        if (!config.location) {
          setLocationFromCity(profile.city).catch(() => {});
        }
      }
      send('interaction:state', getInteractionState());
      return Promise.resolve({ ok: true, profile });
    case 'memos.list':
      return Promise.resolve({ ok: true, memos });
    case 'memos.save':
      memos = store.saveMemos(payload && payload.memos);
      send('interaction:state', getInteractionState());
      return Promise.resolve({ ok: true, memos });
    case 'memos.add': {
      const memo = payload && payload.memo ? payload.memo : {};
      const created = store.sanitizeMemos([{ ...memo, id: `memo-${Date.now()}` }])[0];
      if (!created) return Promise.reject(new Error('备忘录标题为空'));
      memos = store.saveMemos([...memos, created]);
      return Promise.resolve({ ok: true, memos, created });
    }
    case 'memos.toggle': {
      const id = String(payload && payload.id || '');
      memos = store.saveMemos(memos.map((memo) => (memo.id === id ? { ...memo, done: !memo.done } : memo)));
      return Promise.resolve({ ok: true, memos });
    }
    case 'memos.delete': {
      const id = String(payload && payload.id || '');
      memos = store.saveMemos(memos.filter((memo) => memo.id !== id));
      return Promise.resolve({ ok: true, memos });
    }
    case 'location.locate':
      return (async () => {
        const city = payload && payload.city ? String(payload.city).trim() : '';
        const location = city ? await setLocationFromCity(city) : await resolveLocation(true);
        if (!location) return { ok: false, error: '定位失败；请手动填写城市' };
        return { ok: true, location, profile, state: getInteractionState() };
      })();
    case 'interaction.state':
      return Promise.resolve({ ok: true, state: getInteractionState() });
    case 'interaction.trigger':
      return triggerInteraction(payload && payload.kind ? String(payload.kind) : 'random', {
        now: new Date(),
        manual: true,
      }).then((result) => ({ ...result, state: getInteractionState() }));
    case 'foreground.test': {
      return (async () => {
        const info = await readForegroundFresh();
        let friendly = null;
        if (info) {
          const process = String(info.process || '');
          const title = String(info.title || '');
          if (!isSensitiveTitle(title) && !/fairyisland/i.test(process) && !/^(explorer|desktop|program manager|searchhost|startmenuexperiencehost)$/i.test(process)) {
            friendly = friendlyForeground(process, title);
          }
        }
        if (!friendly) return { ok: false, error: '没有读到有效前台窗口，请先切到目标应用再试' };
        recentForegroundLines = [];
        const result = await triggerInteraction('foreground', {
          now: new Date(),
          foreground: { process: info.process, hwnd: info.hwnd, ...friendly, at: Date.now() },
          manual: true,
        });
        return { ...result, state: getInteractionState() };
      })();
    }
    case 'app.restart':
      return restartApp().then(() => ({ ok: true }));
    case 'window.resetPosition':
      config.position = null;
      saveConfig();
      setWindowMode('collapsed', false);
      return Promise.resolve({ ok: true, config: publicConfig() });
    case 'app.quit':
      setTimeout(() => app.quit(), 120);
      return Promise.resolve({ ok: true });
    default:
      return Promise.reject(new Error(`未知操作: ${name}`));
  }
}

async function restartApp() {
  log('restart requested');
  await stopTaskbarGuard(true);
  cleanupDone = true;
  app.relaunch();
  app.exit(0);
}

ipcMain.handle('bootstrap', async () => {
  await refreshHelper();
  let accent = '';
  try { accent = systemPreferences.getAccentColor(); } catch {}
  return {
    config: publicConfig(),
    version: VERSION,
    taskbar: helperInfo,
    helperError,
    userData: DATA_DIR,
    systemAccent: accent,
    systemDark: nativeTheme.shouldUseDarkColors,
    profile,
    memos,
    shortcut: shortcutStatus,
    ai: {
      hasKey: ai.hasStoredKey(),
      maskedKey: ai.maskedKey(),
      enabled: config.aiEnabled,
    },
    interaction: getInteractionState(),
  };
});

ipcMain.handle('action', async (_event, request) => {
  const { name, payload } = request || {};
  try {
    return await handleAction(name, payload || {});
  } catch (error) {
    log(`action ${name} failed: ${error.message}`);
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('config:update', async (_event, patch) => {
  const source = patch || {};
  if ('hideTaskbar' in source) {
    const result = await applyHideTaskbar(Boolean(source.hideTaskbar));
    if (!result.ok) return { ok: false, error: result.error, config: publicConfig() };
    rebuildTrayMenu();
    send('config:changed', publicConfig());
    return { ok: true, config: publicConfig(), state: result.state };
  }
  if ('autoLaunch' in source) {
    const result = setAutoLaunch(Boolean(source.autoLaunch));
    if (!result.ok) return { ok: false, error: result.error, config: publicConfig() };
    config.autoLaunch = Boolean(source.autoLaunch);
    saveConfig();
    rebuildTrayMenu();
    send('config:changed', publicConfig());
    return { ok: true, config: publicConfig() };
  }
  for (const key of [
    'bootAnimation', 'showSeconds', 'hoverPreview', 'reducedMotion',
    'aiEnabled', 'interactionEnabled', 'startupWeather', 'autoLocate',
    'observeForeground', 'includeProfile', 'includeMemos',
    'voiceEnabled', 'voiceForceCpu', 'remindersEnabled',
    'reminderWater', 'reminderSedentary', 'reminderSleep',
    'reminderBreakfast', 'reminderLunch', 'reminderDinner',
    'reminderFishOil', 'reminderMagnesium', 'reminderFitness',
    'foregroundInteract',
  ]) {
    if (key in source) config[key] = Boolean(source[key]);
  }
  if (typeof source.foregroundMode === 'string' && ['off', 'observe', 'serious'].includes(source.foregroundMode)) {
    config.foregroundMode = source.foregroundMode;
    config.observeForeground = source.foregroundMode !== 'off';
  }
  if ('reminderWaterMin' in source) config.reminderWaterMin = Math.max(30, Math.min(180, Number(source.reminderWaterMin) || 60));
  if ('reminderSedentaryMin' in source) config.reminderSedentaryMin = Math.max(30, Math.min(120, Number(source.reminderSedentaryMin) || 55));
  for (const key of ['reminderSleepTime', 'reminderFishOilTime', 'reminderMagnesiumTime']) {
    if (typeof source[key] === 'string' && /^\d{2}:\d{2}$/.test(source[key])) config[key] = source[key];
  }
  if (typeof source.voiceProfileId === 'string' && source.voiceProfileId.trim()) {
    config.voiceProfileId = source.voiceProfileId.trim().slice(0, 80);
  }
  if (typeof source.voiceEngineRoot === 'string') {
    config.voiceEngineRoot = source.voiceEngineRoot.trim().slice(0, 500);
  }
  if ('voiceTimeoutSec' in source) {
    config.voiceTimeoutSec = Math.max(30, Math.min(300, Number(source.voiceTimeoutSec) || 120));
  }
  if (typeof source.theme === 'string' && ['fairy', 'system', 'light', 'violet'].includes(source.theme)) {
    config.theme = source.theme;
  }
  if (typeof source.frequency === 'string' && ['off', 'low', 'standard', 'medium', 'high'].includes(source.frequency)) {
    config.frequency = source.frequency;
    nextRandomAt = 0;
  }
  if ('customPerDay' in source) config.customPerDay = Math.max(1, Math.min(5, Number(source.customPerDay) || 2));
  if ('customMinGapMin' in source) config.customMinGapMin = Math.max(30, Math.min(240, Number(source.customMinGapMin) || 90));
  if ('maxAiCallsPerDay' in source) config.maxAiCallsPerDay = Math.max(1, Math.min(20, Number(source.maxAiCallsPerDay) || 5));
  if (typeof source.quietStart === 'string' && /^\d{2}:\d{2}$/.test(source.quietStart)) config.quietStart = source.quietStart;
  if (typeof source.quietEnd === 'string' && /^\d{2}:\d{2}$/.test(source.quietEnd)) config.quietEnd = source.quietEnd;
  if (typeof source.aiModel === 'string' && source.aiModel.trim()) config.aiModel = source.aiModel.trim().slice(0, 80);
  if (typeof source.aiBaseUrl === 'string' && source.aiBaseUrl.trim()) config.aiBaseUrl = source.aiBaseUrl.trim().slice(0, 300);
  if ('observeForeground' in source && !source.observeForeground) {
    runtime.lastForeground = [];
    saveRuntime();
  }
  sanitizeConfig();
  saveConfig();
  refreshInteractionEngine();
  scheduleStartupWeather();
  rebuildTrayMenu();
  send('config:changed', publicConfig());
  send('interaction:state', getInteractionState());
  return { ok: true, config: publicConfig(), state: getInteractionState() };
});

ipcMain.on('window:ignore', (_event, ignore) => {
  if (win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
  }
});

ipcMain.on('window:drag-start', () => {
  if (!win || win.isDestroyed()) return;
  dragOrigin = win.getPosition();
});

ipcMain.on('window:drag-move', (_event, payload) => {
  if (!win || win.isDestroyed() || !dragOrigin) return;
  const dx = Number(payload && payload.dx) || 0;
  const dy = Number(payload && payload.dy) || 0;
  win.setPosition(Math.round(dragOrigin[0] + dx), Math.round(dragOrigin[1] + dy));
  try {
    const bounds = win.getBounds();
    config.position = {
      cx: Math.round(bounds.x + bounds.width / 2),
      y: Math.round(bounds.y),
    };
  } catch {}
});

ipcMain.on('window:drag-end', () => {
  dragOrigin = null;
  if (win && !win.isDestroyed()) {
    try {
      const bounds = win.getBounds();
      config.position = {
        cx: Math.round(bounds.x + bounds.width / 2),
        y: Math.round(bounds.y),
      };
      clearTimeout(positionSaveTimer);
      saveConfig();
    } catch {}
  }
});

ipcMain.on('window:mode', (_event, mode) => {
  setWindowMode(mode);
});

ipcMain.on('window:show', () => {
  if (win && !win.isDestroyed()) {
    win.showInactive();
    win.setIgnoreMouseEvents(false);
  }
});

ipcMain.on('window:focus', () => {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
    win.setIgnoreMouseEvents(false);
  }
});

app.on('second-instance', () => {
  if (win) {
    setWindowMode('expanded');
    win.show();
    win.focus();
    win.setIgnoreMouseEvents(false);
    send('island:expand');
  }
});

app.whenReady().then(async () => {
  log(`starting version=${VERSION} packaged=${app.isPackaged} safe=${SAFE_MODE}`);
  screen.on('display-metrics-changed', layoutWindow);
  screen.on('display-added', layoutWindow);
  screen.on('display-removed', layoutWindow);
  try {
    systemPreferences.on('accent-color-changed', (_event, color) => {
      send('system:accent', { accent: color });
    });
  } catch {}
  try {
    nativeTheme.on('updated', () => {
      send('system:dark', { dark: nativeTheme.shouldUseDarkColors });
    });
  } catch {}
  await recoverCrashedGuard();
  createWindow();
  createTray();
  registerFairyShortcut();
  startInteractionEngine();

  if (config.autoLaunch && app.isPackaged && !getAutoLaunch()) {
    setAutoLaunch(true);
  }

  setInterval(() => send('system:tick', stats()), 1500);
  setInterval(() => refreshHelper(), 3000);
  setTimeout(() => refreshHelper(), 1200);

  if (config.hideTaskbar) {
    setTimeout(async () => {
      const result = await startTaskbarGuard();
      if (!result.ok) {
        log(`initial guard failed: ${result.error}`);
        send('taskbar:error', { message: result.error });
      }
      rebuildTrayMenu();
      send('config:changed', publicConfig());
    }, 700);
  }
});

app.on('before-quit', (event) => {
  if (cleanupDone) return;
  event.preventDefault();
  if (cleanupStarted) return;
  cleanupStarted = true;
  quitting = true;
  (async () => {
    try {
      stopInteractionEngine();
      voiceEngine.stop();
      globalShortcut.unregisterAll();
      await stopTaskbarGuard(true);
    } catch (error) {
      log(`quit cleanup failed: ${error.message}`);
    }
    cleanupDone = true;
    if (tray) {
      try { tray.destroy(); } catch {}
      tray = null;
    }
    app.quit();
  })();
});

app.on('window-all-closed', () => {
  // Keep running in the tray / island.
});

process.on('uncaughtException', (error) => {
  log(`uncaughtException: ${error.stack || error.message}`);
});

process.on('unhandledRejection', (error) => {
  log(`unhandledRejection: ${error && (error.stack || error.message) || error}`);
});

