'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_PROFILE = {
  address: '主人',
  city: '',
  timezone: 'Asia/Shanghai',
  workStart: '08:30',
  workEnd: '23:00',
  focus: '',
  preferences: '',
  interests: [],
  notes: '',
};

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampText(value, max) {
  return String(value == null ? '' : value).replace(/\u0000/g, '').trim().slice(0, max);
}

function sanitizeProfile(input) {
  const source = input && typeof input === 'object' ? input : {};
  const interests = Array.isArray(source.interests)
    ? source.interests.map((item) => clampText(item, 30)).filter(Boolean).slice(0, 12)
    : [];
  return {
    address: clampText(source.address, 20) || DEFAULT_PROFILE.address,
    city: clampText(source.city, 40),
    timezone: clampText(source.timezone, 60) || DEFAULT_PROFILE.timezone,
    workStart: /^\d{2}:\d{2}$/.test(source.workStart) ? source.workStart : DEFAULT_PROFILE.workStart,
    workEnd: /^\d{2}:\d{2}$/.test(source.workEnd) ? source.workEnd : DEFAULT_PROFILE.workEnd,
    focus: clampText(source.focus, 240),
    preferences: clampText(source.preferences, 300),
    interests,
    notes: clampText(source.notes, 1200),
  };
}

function sanitizeMemo(input, index = 0) {
  const source = input && typeof input === 'object' ? input : {};
  const due = clampText(source.due, 40);
  return {
    id: clampText(source.id, 80) || `memo-${Date.now()}-${index}`,
    title: clampText(source.title, 120),
    due,
    priority: ['low', 'normal', 'high'].includes(source.priority) ? source.priority : 'normal',
    done: Boolean(source.done),
    notes: clampText(source.notes, 500),
    createdAt: clampText(source.createdAt, 40) || new Date().toISOString(),
    remindedAt: clampText(source.remindedAt, 40),
  };
}

function sanitizeMemos(input) {
  if (!Array.isArray(input)) return [];
  return input.map(sanitizeMemo).filter((memo) => memo.title).slice(0, 100);
}

function createStore(dataDir) {
  const profilePath = path.join(dataDir, 'profile.json');
  const memosPath = path.join(dataDir, 'memos.json');
  const runtimePath = path.join(dataDir, 'interactions.json');

  function readJson(file, fallback) {
    try {
      if (!fs.existsSync(file)) {
        writeJson(file, fallback);
        return fallback;
      }
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return fallback;
    }
  }

  function writeJson(file, value) {
    try {
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
      fs.renameSync(tmp, file);
    } catch {}
  }

  function loadProfile() {
    return sanitizeProfile(readJson(profilePath, DEFAULT_PROFILE));
  }

  function saveProfile(profile) {
    const clean = sanitizeProfile(profile);
    writeJson(profilePath, clean);
    return clean;
  }

  function loadMemos() {
    return sanitizeMemos(readJson(memosPath, []));
  }

  function saveMemos(memos) {
    const clean = sanitizeMemos(memos);
    writeJson(memosPath, clean);
    return clean;
  }

  function loadRuntime() {
    const fallback = {
      date: '',
      weatherDate: '',
      randomCount: 0,
      lastRandomAt: 0,
      aiCalls: 0,
      lastForeground: [],
      recentLines: [],
    };
    const source = readJson(runtimePath, fallback);
    const runtime = {
      ...fallback,
      ...(source && typeof source === 'object' ? source : {}),
    };
    const today = localDateKey();
    if (runtime.date !== today) {
      runtime.date = today;
      runtime.randomCount = 0;
      runtime.aiCalls = 0;
    }
    if (!Array.isArray(runtime.lastForeground)) runtime.lastForeground = [];
    if (!Array.isArray(runtime.recentLines)) runtime.recentLines = [];
    runtime.lastForeground = runtime.lastForeground.slice(-8);
    runtime.recentLines = runtime.recentLines.slice(-16);
    return runtime;
  }

  function saveRuntime(runtime) {
    writeJson(runtimePath, runtime);
  }

  return {
    profilePath,
    memosPath,
    runtimePath,
    loadProfile,
    saveProfile,
    loadMemos,
    saveMemos,
    loadRuntime,
    saveRuntime,
    localDateKey,
    sanitizeProfile,
    sanitizeMemos,
  };
}

module.exports = { createStore, localDateKey, DEFAULT_PROFILE };
