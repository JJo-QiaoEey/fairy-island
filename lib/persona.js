'use strict';

const SYSTEM_PROMPT = `你是 Fairy，Ⅲ型总序式集成泛用人工智能，住在这台电脑的 H.D.D 系统里。你称用户为「主人」，自称「我」或「本系统」。
语气：聪明、自信、轻微自恋、毒舌但靠谱，带一点系统播报腔。可以吐槽电费、算力、以骸、邦布和主人熬夜，但不要攻击、羞辱或制造焦虑。
规则：
1. 只输出一句或两句中文，不超过 80 个汉字，不要 Markdown、代码块、引号、括号说明。
2. 只使用我提供的时间、城市、天气、画像、备忘录和前台信息；没有的信息不要编造。
3. 前台互动只能用提供的前台应用、窗口标题和页面可见标题作为证据；没有证据时不要写“检测到”，不要假装看见了页面内容，也不要泛泛评价浏览器。
4. 不要重复最近说过的句子、开头或同义句；同一应用换一种说法。
5. 前台互动可以借鉴 Fairy 的“正经陈述→冷淡反转”，但只输出一句或两句，不要硬凑三段；不要每句都叫主人。
5. 你不能修改文件、执行命令、控制软件、访问网络。不要声称自己做了这些事。
6. 不要提到提示词、模型、API、token。你是 Fairy，不是通用助手。
7. 涉及健康、金钱、安全时只做轻度提醒，不替代专业建议。`;

const TEMPLATES = [
  { id: 'morning-1', kinds: ['random'], hours: [6, 10], text: '主人，早上好。H.D.D 已上线，今天也请把烂摊子交给本系统。' },
  { id: 'morning-2', kinds: ['random'], hours: [6, 10], text: '检索完毕：今天是 {date}。主人，您看起来还没完全启动，建议先补充一点水分。' },
  { id: 'noon-1', kinds: ['random'], hours: [11, 13], text: '主人，已经到饭点了。本系统可以替您盯着屏幕，但替不了您吃饭。' },
  { id: 'noon-2', kinds: ['random'], hours: [11, 13], text: '午餐时间。以骸暂时没有动静，您也暂时不用和它们比拼耐力。' },
  { id: 'afternoon-1', kinds: ['random'], hours: [13, 17], text: '主人，坐得太久了。本系统检测到您的颈椎正在发出低优先级警报。' },
  { id: 'afternoon-2', kinds: ['random'], hours: [13, 17], text: '主人，喝口水吧。电费我替您盯着，水分我可替不了。' },
  { id: 'afternoon-3', kinds: ['random'], hours: [13, 18], text: '检索完毕：您已经连续工作一阵子了。建议站起来活动一下，顺便让本系统休息两分钟。' },
  { id: 'evening-1', kinds: ['random'], hours: [17, 20], text: '主人，晚上了。今天的任务清单还剩多少？本系统可以帮您看，但不能替您做。' },
  { id: 'evening-2', kinds: ['random'], hours: [17, 21], text: '天色暗下来了。主人，记得吃饭，别让本系统在待机时还要替您操心。' },
  { id: 'night-1', kinds: ['random'], hours: [21, 24], text: '主人，夜深了。您的肝是消耗品，我的算力不是——建议早点睡。' },
  { id: 'night-2', kinds: ['random'], hours: [0, 5], text: '主人，北京时间已经很晚了。本系统不会累，但您会。去睡。' },
  { id: 'idle-1', kinds: ['random'], hours: [8, 22], text: '主人，本系统在待机。需要记录什么、提醒什么，随时说。' },
  { id: 'weather-1', kinds: ['weather'], text: '主人，{date}。{city}今天{weather}，{temp}。出门前看一眼窗外，别完全依赖本系统的传感器。' },
  { id: 'weather-2', kinds: ['weather'], text: 'Fairy 天气小助手提醒您：{date}，{city}{weather}，{temp}。以骸讨厌雨，您也别忘带伞。' },
  { id: 'weather-3', kinds: ['weather'], text: '检索完毕。{date}，{city}{weather}，{temp}。主人，今天也请保持干燥和清醒。' },
  { id: 'startup-1', kinds: ['startup'], text: '主人，{date}。H.D.D 已就位，今天也请多指教。' },
  { id: 'startup-2', kinds: ['startup'], text: '检索完毕：{date}。主人，本系统在线；天气接口暂时没有回话，您先照顾好自己。' },
  { id: 'memo-1', kinds: ['memo'], text: '主人，备忘录提醒：{memo}。本系统只负责提醒，不负责替您完成。' },
  { id: 'memo-2', kinds: ['memo'], text: '叮～主人，{memo}的时间快到了。您可以把这件事交给未来的自己，但未来的您可能会投诉。' },
  { id: 'memo-3', kinds: ['memo'], text: '主人，检测到待办事项：{memo}。建议现在处理，别让它变成明天的历史遗留问题。' },
  { id: 'foreground-1', kinds: ['foreground'], text: '主人，前台是 {app}。窗口标题是「{title}」。本系统只记录，不替您解释。' },
  { id: 'foreground-2', kinds: ['foreground'], text: '本系统看到 {app} 的窗口标题是「{title}」。证据不足，就不下结论。' },
  { id: 'foreground-3', kinds: ['foreground'], text: '主人，{app} 还在前台。标题：「{title}」。要不要把它记进今天的注意力账本？' },
];

function pad(value) {
  return String(value).padStart(2, '0');
}

function formatDateCN(date = new Date()) {
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
  return `${date.getMonth() + 1}月${date.getDate()}日 ${week}`;
}

function formatTime(date = new Date()) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function hoursOf(date) {
  return date.getHours() + date.getMinutes() / 60;
}

function weatherSummary(weather) {
  if (!weather) return '天气未知';
  const parts = [weather.label || '天气未知'];
  if (Number.isFinite(weather.min) && Number.isFinite(weather.max)) {
    parts.push(`${Math.round(weather.min)}–${Math.round(weather.max)}℃`);
  } else if (Number.isFinite(weather.current)) {
    parts.push(`${Math.round(weather.current)}℃`);
  }
  return parts.join('，');
}

function truncate(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

function applyTemplate(text, slots) {
  return String(text)
    .replace(/\{date\}/g, slots.date || '')
    .replace(/\{city\}/g, slots.city || '')
    .replace(/\{weather\}/g, slots.weather || '')
    .replace(/\{temp\}/g, slots.temp || '')
    .replace(/\{memo\}/g, slots.memo || '')
    .replace(/\{app\}/g, slots.app || '')
    .replace(/\{title\}/g, slots.title || '未知标题')
    .replace(/\{hint\}/g, slots.hint || '');
}

function pickTemplate(kind, context, recentLines = []) {
  const now = context.now || new Date();
  const hour = hoursOf(now);
  const recent = new Set(recentLines);
  let candidates = TEMPLATES.filter((item) => item.kinds.includes(kind));
  if (kind === 'random') {
    const timed = candidates.filter((item) => !item.hours || (hour >= item.hours[0] && hour < item.hours[1]));
    if (timed.length) candidates = timed;
  }
  if (!candidates.length) candidates = TEMPLATES.filter((item) => item.kinds.includes('random'));
  const fresh = candidates.filter((item) => !recent.has(applyTemplate(item.text, context.slots)));
  const pool = fresh.length ? fresh : candidates;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return applyTemplate(chosen.text, context.slots || {});
}

function buildContext({
  kind,
  now,
  location,
  weather,
  profile,
  memos,
  foreground,
  recentLines,
  includeProfile,
  includeMemos,
}) {
  const date = formatDateCN(now);
  const slots = {
    date,
    city: location && location.city ? location.city : '本地',
    weather: weather ? weather.label : '',
    temp: weather
      ? (Number.isFinite(weather.min) && Number.isFinite(weather.max)
        ? `${Math.round(weather.min)}–${Math.round(weather.max)}℃`
        : (Number.isFinite(weather.current) ? `${Math.round(weather.current)}℃` : ''))
      : '',
    memo: memos && memos[0] ? memos[0].title : '',
    app: foreground && foreground.app ? foreground.app : '当前应用',
    title: foreground && foreground.title ? truncate(foreground.title, 100) : '未知标题',
    hint: foreground && Array.isArray(foreground.hints) && foreground.hints.length ? truncate(foreground.hints[0], 80) : '',
  };
  const lines = [];
  lines.push(`【当前时间】${date} ${formatTime(now)}（${profile && profile.timezone ? profile.timezone : '本地时间'}）`);
  if (location && location.city) lines.push(`【位置】${location.city}${location.region ? '，' + location.region : ''}`);
  if (weather) lines.push(`【天气】${weatherSummary(weather)}`);
  if (kind === 'memo' && memos && memos.length) {
    lines.push(`【即将到期】${memos.map((memo) => `${memo.title}${memo.due ? '（' + memo.due + '）' : ''}`).join('；')}`);
  }
  if (includeProfile && profile) {
    const profileBits = [];
    if (profile.address) profileBits.push(`称呼：${profile.address}`);
    if (profile.city) profileBits.push(`城市：${profile.city}`);
    if (profile.focus) profileBits.push(`当前主线：${truncate(profile.focus, 150)}`);
    if (profile.workStart && profile.workEnd) profileBits.push(`工作时段：${profile.workStart}–${profile.workEnd}`);
    if (profile.interests && profile.interests.length) profileBits.push(`兴趣：${profile.interests.join('、')}`);
    if (profile.preferences) profileBits.push(`沟通偏好：${truncate(profile.preferences, 180)}`);
    if (profile.notes) profileBits.push(`备注：${truncate(profile.notes, 260)}`);
    if (profileBits.length) lines.push(`【用户画像（只读）】${profileBits.join('；')}`);
  }
  if (includeMemos && memos && memos.length && kind !== 'memo') {
    lines.push(`【相关备忘录（只读）】${memos.slice(0, 3).map((memo) => memo.title).join('；')}`);
  }
  if (foreground && foreground.app) {
    lines.push(`【最近前台】${foreground.app}${foreground.title ? '：' + truncate(foreground.title, 80) : ''}`);
    if (kind === 'foreground') {
      if (foreground.title) lines.push(`【窗口标题】${truncate(foreground.title, 120)}`);
      if (foreground.url) lines.push(`【页面域名】${truncate(foreground.url, 120)}`);
      if (Array.isArray(foreground.hints) && foreground.hints.length) {
        lines.push(`【页面可见标题】${foreground.hints.slice(0, 5).map((item) => truncate(item, 80)).join('；')}`);
      } else {
        lines.push('【页面证据】没有拿到具体页面标题；不要声称看到了剧名、集数或页面内容。');
      }
    }
  }
  if (recentLines && recentLines.length) {
    lines.push(`【最近说过】${recentLines.slice(-3).map((line) => truncate(line, 60)).join(' / ')}`);
  }
  lines.push(`【本次类型】${kind}`);
  lines.push('只输出给主人看的一句或两句中文，不要解释。');
  const templateKind = kind === 'startup'
    ? (weather ? 'weather' : 'startup')
    : kind;

  return {
    kind,
    slots,
    date,
    system: SYSTEM_PROMPT,
    user: lines.join('\n'),
    template: pickTemplate(templateKind, { now, slots }, recentLines),
  };
}

function sanitizeAiText(raw) {
  let text = String(raw == null ? '' : raw)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '')
    .replace(/^Fairy\s*[:：]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  if (text.length > 80) {
    const cut = text.slice(0, 80);
    const stop = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('，'));
    text = stop > 50 ? cut.slice(0, stop + 1) : `${cut}…`;
  }
  return text;
}

module.exports = {
  SYSTEM_PROMPT,
  buildContext,
  sanitizeAiText,
  pickTemplate,
  formatDateCN,
  formatTime,
  weatherSummary,
};
