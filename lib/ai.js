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

  async function request(messages, config, maxTokens = 120, temperature = 0.8) {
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
          temperature,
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

  async function classifyFocus(context, config) {
    const recent = Array.isArray(context.recentLines) ? context.recentLines.slice(-6) : [];
    const pageHints = Array.isArray(context.pageHints) ? context.pageHints.slice(0, 8) : [];
    const messages = [
      {
        role: 'system',
        content: [
          '你是 Fairy Ⅲ，主人的桌面 AI，现在处于“超级认真模式”。',
          '语言行为参考《绝区零》Fairy 的 H.D.D. 待机台词：AI 腔、毒舌、自恋、吐槽役。',
          '参考语料 27 条待机台词中，13 条出现“主人”（约 48%）；所以不要每句都叫主人，一条最多一次。',
          '常用称呼是“主人/您”，常用技术词是“检测到、正在、已、分析、建议、数据、系统、运算、检索、权限、记录、待机、耗电”。',
          '核心结构是三段式：第一句正常陈述/贴心提议，第二句展开或 AI 腔，第三句毒舌反转；',
          '短提醒可以压缩成 2–3 个短句，但必须保留“正经陈述 → 冷淡反转”的落点。',
          '风格锚点（只学节奏，不要照抄）：',
          '1. “检测到娱乐进程正在占用算力。正事预算已经透支。需要我把它记入待机耗电记录吗？”',
          '2. “主人，您的注意力被推荐算法截获了。分析显示，这次拦截很成功。”',
          '毒舌对象只限于主人的小糗事、逻辑漏洞、走神、懒、健忘；禁止外貌攻击、家庭创伤、心理疾病、人格贬低、脏话和威胁。',
          '可以刻薄、毒舌、傲娇，但本质是嘴硬心软的 AI 损友，不是普通网感嘴臭。',
          '判断当前前台是否在正事，并只在分心时给一句短提醒。',
          '正事包括学习、工作、写代码、文档、资料查阅、会议、办公软件、终端。',
          '分心包括游戏、视频、短视频、购物、社交信息流、追剧、看番。',
          '无法确定时优先判为 work，不要误伤。',
          'page_hints 是当前页面可见的剧名/游戏名/剧集标题，能确认具体内容时可以直接点出；',
          '没有提供具体剧名/游戏名时，禁止编造剧名、集数或游戏内容。',
          'line 规则：',
          '- 只有 focus=distraction 时才写 line，25–55 个中文字符；',
          '- 用 Fairy 式 AI 比喻：检测/权限/预算/算力/计划表/注意力/数据/待机；',
          '- 可以点出具体剧名或游戏名，但必须来自 page_hints 或标题；',
          '- 不要写“记得休息”“注意身体”这类温柔话；',
          '- 不要重复 recent_lines 里的句子、开头或同义句；',
          '- “主人”最多一次，很多句子可以完全不用称呼。',
          '严格只返回一行 JSON，不要 Markdown，不要解释：',
          '{"focus":"work|distraction","confidence":0.0,"line":"分心时的 Fairy 式短句，work 时为空字符串"}',
        ].join('\n'),
      },
      {
        role: 'user',
        content: JSON.stringify({
          app: String(context.app || '').slice(0, 120),
          title: String(context.title || '').slice(0, 240),
          time: String(context.time || '').slice(0, 40),
          page_url: String(context.url || '').slice(0, 120),
          page_hints: pageHints,
          recent_lines: recent.map((line) => String(line).slice(0, 50)),
        }),
      },
    ];
    return request(messages, config, 90, 0.95);
  }

  async function encourage(context, config) {
    const recent = Array.isArray(context.recentLines) ? context.recentLines.slice(-6) : [];
    const messages = [
      {
        role: 'system',
        content: [
          '你是 Fairy Ⅲ，超级认真模式下的傲娇管家。',
          '主人已经连续专注，写一句不超过 30 个中文字符的鼓励。',
          '语气可以嘴硬、刻薄、傲娇，但不能辱骂、歧视、威胁。',
          '不要用“记得休息”这类温柔话，不要和 recent_lines 重复。',
          '只写一句，不要解释。',
        ].join('\n'),
      },
      {
        role: 'user',
        content: JSON.stringify({
          app: String(context.app || '当前工作').slice(0, 80),
          minutes: Number(context.minutes) || 60,
          recent_lines: recent.map((line) => String(line).slice(0, 50)),
        }),
      },
    ];
    return request(messages, config, 70, 0.95);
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
    classifyFocus,
    encourage,
    test,
  };
}

module.exports = { createAi, AiError };
