'use strict';

const {
  app, BrowserWindow, ipcMain, screen, Tray, Menu, shell, nativeImage,
  systemPreferences, nativeTheme,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const net = require('node:net');
const { spawn, execFile } = require('node:child_process');

const APP_NAME = 'Fairy Island';
const VERSION = '1.0.0';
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

let config = loadConfig();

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
  collapsed: { width: 400, height: 110 },
  boot: { width: 680, height: 390 },
  expanded: { width: 800, height: 660 },
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function setWindowMode(mode) {
  if (!win || win.isDestroyed()) return;
  const next = WINDOW_MODES[mode] ? mode : 'collapsed';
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
        setWindowMode('collapsed');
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

function publicConfig() {
  return {
    ...config,
    autoLaunch: getAutoLaunch(),
    packaged: app.isPackaged,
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
    case 'app.restart':
      return restartApp().then(() => ({ ok: true }));
    case 'window.resetPosition':
      config.position = null;
      saveConfig();
      setWindowMode('collapsed');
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
  for (const key of ['bootAnimation', 'showSeconds', 'hoverPreview', 'reducedMotion']) {
    if (key in source) config[key] = Boolean(source[key]);
  }
  if (typeof source.theme === 'string' && ['fairy', 'system', 'light', 'violet'].includes(source.theme)) {
    config.theme = source.theme;
  }
  saveConfig();
  rebuildTrayMenu();
  send('config:changed', publicConfig());
  return { ok: true, config: publicConfig() };
});

ipcMain.on('window:ignore', (_event, ignore) => {
  if (win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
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
