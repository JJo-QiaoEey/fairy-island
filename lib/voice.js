'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function request(url, options = {}) {
  const target = new URL(url);
  const method = options.method || 'GET';
  const body = options.body == null ? null : Buffer.isBuffer(options.body) ? options.body : Buffer.from(String(options.body), 'utf8');
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: `${target.pathname}${target.search}`,
      method,
      headers: {
        ...(body ? { 'Content-Type': options.contentType || 'application/json; charset=utf-8', 'Content-Length': body.length } : {}),
        ...(options.headers || {}),
      },
      timeout: options.timeoutMs || 120000,
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, buffer, text: buffer.toString('utf8') });
      });
    });
    req.on('timeout', () => req.destroy(new Error('本地语音服务超时')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

class VoiceEngine {
  constructor({ dataDir, log }) {
    this.dataDir = dataDir;
    this.log = typeof log === 'function' ? log : () => {};
    this.child = null;
    this.owned = false;
    this.root = '';
    this.port = 9880;
    this.starting = null;
  }

  findRoot(appDir, configured) {
    if (configured && fs.existsSync(path.join(configured, 'run_api.py'))) return configured;
    let dir = path.resolve(appDir || process.cwd());
    for (let i = 0; i < 8; i += 1) {
      const candidate = path.join(dir, '_voice-engine');
      if (fs.existsSync(path.join(candidate, 'run_api.py')) && fs.existsSync(path.join(candidate, 'runtime', 'python.exe'))) {
        return candidate;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    return '';
  }

  catalog(root) {
    const file = path.join(root, 'voices', 'catalog.json');
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      const voices = Array.isArray(parsed.voices) ? parsed.voices : [];
      return voices.filter((item) => item && typeof item.id === 'string' && item.name);
    } catch {
      return [];
    }
  }

  resolveProfile(root, profileId) {
    const voices = this.catalog(root);
    const profile = voices.find((item) => item.id === profileId) || voices.find((item) => item.id === 'fairy') || voices[0];
    if (!profile) throw new Error('没有找到可用的本地音色目录');
    const resolve = (value) => {
      if (!value) return '';
      return path.isAbsolute(value) ? value : path.resolve(root, value);
    };
    const ckpt = resolve(profile.ckpt);
    const pth = resolve(profile.pth);
    const ref = resolve(profile.ref);
    if (!ckpt || !pth || !ref) throw new Error('音色目录缺少模型或参考音频');
    if (!fs.existsSync(ckpt) || !fs.existsSync(pth) || !fs.existsSync(ref)) throw new Error('音色文件不完整');
    let prompt = String(profile.prompt || '').trim();
    const promptFile = path.join(path.dirname(ref), 'prompt.txt');
    if (!prompt && fs.existsSync(promptFile)) prompt = fs.readFileSync(promptFile, 'utf8').trim();
    if (!prompt) throw new Error('参考音频缺少对应文字');
    return {
      id: profile.id,
      name: profile.name,
      lang: profile.lang || 'zh',
      ckpt,
      pth,
      ref,
      prompt,
    };
  }

  async health() {
    try {
      const response = await request(`http://127.0.0.1:${this.port}/docs`, { timeoutMs: 1500 });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  async ensureService(root, forceCpu) {
    if (await this.health()) {
      this.owned = false;
      return;
    }
    const runtime = path.join(root, 'runtime', 'python.exe');
    const launcher = path.join(root, 'run_api.py');
    if (!fs.existsSync(runtime)) throw new Error('本地语音运行时不存在');
    if (!fs.existsSync(launcher)) throw new Error('本地语音启动脚本不存在');
    const env = {
      ...process.env,
      FAIRY_TTS_PORT: String(this.port),
      ...(forceCpu ? { FAIRY_FORCE_CPU: '1' } : {}),
    };
    const child = spawn(runtime, [launcher], {
      cwd: root,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.child = child;
    this.owned = true;
    let stderr = '';
    child.stdout.on('data', () => {});
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-3000);
    });
    child.once('exit', (code) => {
      if (this.owned) this.log(`voice engine exited: ${code}`);
    });
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      if (await this.health()) return;
      if (child.exitCode != null) break;
      await sleep(800);
    }
    this.stop();
    throw new Error(`本地语音服务启动失败${stderr ? `：${stderr.split('\n').slice(-2).join(' ')}` : ''}`);
  }

  stop() {
    const child = this.child;
    this.child = null;
    if (!child || !this.owned) {
      this.owned = false;
      return;
    }
    this.owned = false;
    try {
      child.kill();
    } catch {}
    if (child.pid && process.platform === 'win32') {
      execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
    }
  }

  async synthesize({ root, profileId, text, timeoutMs = 180000, forceCpu = false }) {
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    if (!cleanText) throw new Error('没有可合成的文字');
    if (!root) throw new Error('没有找到本地语音引擎目录');
    const profile = this.resolveProfile(root, profileId);
    const digest = crypto.createHash('sha1').update(`${profile.id}\n${cleanText}`).digest('hex');
    const cacheDir = path.join(this.dataDir, 'voice-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const cacheFile = path.join(cacheDir, `${digest}.wav`);
    if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 1024) {
      return { audio: fs.readFileSync(cacheFile).toString('base64'), mime: 'audio/wav', cached: true, profile: profile.id };
    }

    const tempRefDir = path.join(os.tmpdir(), 'fairy-voice-engine');
    fs.mkdirSync(tempRefDir, { recursive: true });
    const ref = path.join(tempRefDir, `${profile.id}-${digest.slice(0, 10)}.wav`);
    if (!fs.existsSync(ref)) fs.copyFileSync(profile.ref, ref);

    this.root = root;
    await this.ensureService(root, forceCpu);
    try {
      const gpt = await request(`http://127.0.0.1:${this.port}/set_gpt_weights?weights_path=${encodeURIComponent(profile.ckpt)}`, { timeoutMs: 120000 });
      if (gpt.status !== 200) throw new Error(`加载 GPT 权重失败：${gpt.text.slice(0, 160)}`);
      const sovits = await request(`http://127.0.0.1:${this.port}/set_sovits_weights?weights_path=${encodeURIComponent(profile.pth)}`, { timeoutMs: 120000 });
      if (sovits.status !== 200) throw new Error(`加载 SoVITS 权重失败：${sovits.text.slice(0, 160)}`);
      const payload = JSON.stringify({
        text: cleanText,
        text_lang: profile.lang,
        ref_audio_path: ref,
        prompt_text: profile.prompt,
        prompt_lang: profile.lang,
        text_split_method: 'cut5',
        batch_size: 1,
        media_type: 'wav',
        streaming_mode: false,
      });
      const response = await request(`http://127.0.0.1:${this.port}/tts`, {
        method: 'POST',
        body: payload,
        timeoutMs,
      });
      if (response.status !== 200 || response.buffer.length < 1024) {
        throw new Error(`语音合成失败：${response.text.slice(0, 180)}`);
      }
      fs.writeFileSync(cacheFile, response.buffer);
      return { audio: response.buffer.toString('base64'), mime: 'audio/wav', cached: false, profile: profile.id };
    } finally {
      this.stop();
    }
  }
}

module.exports = { VoiceEngine };
