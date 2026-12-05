'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = new Set([
  'system:tick',
  'taskbar:state',
  'taskbar:error',
  'island:blur',
  'island:expand',
  'island:toggle',
  'island:view',
  'config:changed',
  'system:accent',
  'system:dark',
  'interaction:show',
  'interaction:state',
]);

contextBridge.exposeInMainWorld('fairy', {
  bootstrap: () => ipcRenderer.invoke('bootstrap'),
  action: (name, payload = {}) => ipcRenderer.invoke('action', { name, payload }),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  setIgnoreMouse: (ignore) => ipcRenderer.send('window:ignore', Boolean(ignore)),
  setMode: (mode) => ipcRenderer.send('window:mode', String(mode)),
  showWindow: () => ipcRenderer.send('window:show'),
  focusWindow: () => ipcRenderer.send('window:focus'),
  on(channel, callback) {
    if (!EVENTS.has(channel) || typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
