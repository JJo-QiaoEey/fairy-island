'use strict';

const fs = require('node:fs');
const path = require('node:path');

class ReminderLibrary {
  constructor({ log }) {
    this.log = typeof log === 'function' ? log : () => {};
    this.root = '';
    this.items = [];
    this.byCategory = new Map();
    this.bags = new Map();
    this.loadedAt = 0;
  }

  load(engineRoot) {
    if (engineRoot === this.root && this.loadedAt && Date.now() - this.loadedAt < 60000) return this;
    this.root = engineRoot || '';
    this.items = [];
    this.byCategory = new Map();
    this.bags = new Map();
    this.loadedAt = Date.now();
    if (!engineRoot) return this;
    const manifest = path.join(engineRoot, 'reminders', 'manifest.json');
    try {
      const parsed = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      const items = Array.isArray(parsed.items) ? parsed.items : [];
      this.items = items.filter((item) => item && item.category && item.text && item.file);
      for (const item of this.items) {
        if (!this.byCategory.has(item.category)) this.byCategory.set(item.category, []);
        this.byCategory.get(item.category).push(item);
      }
      this.log(`reminders loaded: ${this.items.length}`);
    } catch (error) {
      this.log(`reminders load failed: ${error.message}`);
    }
    return this;
  }

  counts() {
    return Object.fromEntries([...this.byCategory].map(([key, list]) => [key, list.length]));
  }

  pick(category) {
    const list = this.byCategory.get(category) || [];
    if (!list.length) return null;
    let bag = this.bags.get(category);
    if (!bag || !bag.length) {
      bag = list.slice();
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.bags.set(category, bag);
    }
    return bag.pop();
  }

  audio(item) {
    if (!item || !item.file) return null;
    const file = path.join(this.root, 'reminders', item.file);
    try {
      const buffer = fs.readFileSync(file);
      if (buffer.length < 1024) return null;
      return { audio: buffer.toString('base64'), mime: 'audio/wav' };
    } catch {
      return null;
    }
  }
}

module.exports = { ReminderLibrary };
