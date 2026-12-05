'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { safeStorage, net } = require('electron');

class AiError extends Error {
  constructor(message, code = 'AI_ERROR', status = 0) {
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.status = status;
  }
}

function createAi(dataDir) {
  const keyPath = path.join(dataDir, 'api-key.bin');
  let memoryKey = '';

  function hasStoredKey() {
    return Boolean(fs.existsSync(keyPath) || memoryKey);
  }

  function readKey() {
    if (memoryKey) return memoryKey;
    try {
      if (!fs.existsSync(keyPath)) return '';
      const encrypted = fs.readFileSync(keyPath);
      if (!safeStorage.isEncryptionAvailable()) return '';
      memoryKey = safeStorage.decryptString(encrypted).trim();
      return memoryKey;
    } catch {
      return '';
    }
  }

  function saveKey(value) {
    const key = String(value || '').trim();
    if (key.length < 12) throw new AiError('API Key 过短', 'BAD_KEY');
    if (!safeStorage.isEncryptionAvailable()) {
      throw new AiError('当前系统无法使用安全存储，不能保存 API Key', 'NO_SAFE_STORAGE');
    }
    fs.writeFileSync(keyPath, safeStorage.encryptString(key), { mode: 0o600 });
    memoryKey = key;
    return true;
  }

  function clearKey() {
    memoryKey = '';
    try { fs.unlinkSync(keyPath); } catch {}
    return true;
  }

  function maskedKey() {
    const key = readKey();
    if (!key) return '';
    if (key.length <= 8) return '••••';
    return `${key.slice(0, 3)}••••${key.slice(-4)}`;
  }

  function normalizeBaseUrl(value) {
    const base = String(value || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(base)) throw new AiError('API 地址必须是 HTTPS', 'BAD_BASE_URL');
    return base;
  }

  async function request(messages, config, maxTokens = 120) {
    const key = readKey();
    if (!key) throw new AiError('尚未配置 DeepSeek API Key', 'NO_KEY');
    const baseUrl = normalizeBaseUrl(config && config.aiBaseUrl);
    const model = String((config && config.aiModel) || 'deepseek-chat').trim() || 'deepseek-chat';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let response;
    try {
      const requestFetch = net && typeof net.fetch === 'function' ? net.fetch : fetch;
      response = await requestFetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: 0.8,
          stream: false,
        }),
      });
    } catch (error) {
      if (error && error.name === 'AbortError') throw new AiError('DeepSeek 请求超时', 'TIMEOUT');
      throw new AiError(`无法连接 DeepSeek API：${error && error.message ? error.message : '网络错误'}`, 'NETWORK');
    } finally {
      clearTimeout(timer);
    }

    let data = null;
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const status = response.status;
      if (status === 401 || status === 403) throw new AiError('DeepSeek API Key 无效或没有权限', 'AUTH', status);
      if (status === 402) throw new AiError('DeepSeek 账户余额不足', 'BALANCE', status);
      if (status === 429) throw new AiError('DeepSeek 请求过于频繁', 'RATE_LIMIT', status);
      const detail = data && data.error && data.error.message ? String(data.error.message).slice(0, 120) : '';
      throw new AiError(`DeepSeek 返回 HTTP ${status}${detail ? '：' + detail : ''}`, 'HTTP', status);
    }
    const content = data
      && data.choices
      && data.choices[0]
      && data.choices[0].message
      && data.choices[0].message.content;
    if (!content) throw new AiError('DeepSeek 返回了空内容', 'EMPTY');
    return String(content);
  }

  async function generate(context, config) {
    const messages = [
      { role: 'system', content: context.system },
      { role: 'user', content: context.user },
    ];
    return request(messages, config, 120);
  }

  async function test(config) {
    const messages = [
      { role: 'system', content: '你是连接测试助手。只回复 OK。' },
      { role: 'user', content: 'ping' },
    ];
    const content = await request(messages, config, 8);
    return String(content).trim().slice(0, 80);
  }

  return {
    keyPath,
    hasStoredKey,
    readKey,
    saveKey,
    clearKey,
    maskedKey,
    generate,
    test,
  };
}

module.exports = { createAi, AiError };
