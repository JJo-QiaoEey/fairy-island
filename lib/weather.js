'use strict';

const { net } = require('electron');

const WEATHER_CACHE_MS = 30 * 60 * 1000;
const WMO_LABELS = {
  0: '晴',
  1: '大致晴朗',
  2: '多云',
  3: '阴',
  45: '有雾',
  48: '雾凇',
  51: '轻微毛毛雨',
  53: '毛毛雨',
  55: '较强毛毛雨',
  56: '轻微冻雨',
  57: '冻雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '轻微冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '小阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '小阵雪',
  86: '强阵雪',
  95: '雷雨',
  96: '雷雨伴小冰雹',
  99: '雷雨伴大冰雹',
};

let weatherCache = { key: '', at: 0, data: null };
let locationCache = { at: 0, data: null };

async function fetchJson(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const requestFetch = net && typeof net.fetch === 'function' ? net.fetch : fetch;
    const response = await requestFetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'FairyIsland/1.0 (+local desktop app)' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function weatherLabel(code) {
  return WMO_LABELS[Number(code)] || '天气未知';
}

async function locateByIp() {
  const now = Date.now();
  if (locationCache.data && now - locationCache.at < 6 * 60 * 60 * 1000) {
    return locationCache.data;
  }

  // ipwho.is is a no-key service and includes coordinates. We only retain the
  // city/coordinates, never the public IP address.
  try {
    const data = await fetchJson('https://ipwho.is/', 7000);
    if (data && data.success && data.latitude != null && data.longitude != null) {
      const result = {
        city: data.city || data.region || '本机网络位置',
        region: data.region || '',
        country: data.country || '',
        lat: Number(data.latitude),
        lon: Number(data.longitude),
        timezone: data.timezone && data.timezone.id ? data.timezone.id : '',
        source: 'ipwho.is',
      };
      locationCache = { at: now, data: result };
      return result;
    }
  } catch {}

  try {
    const data = await fetchJson('https://ipinfo.io/json', 7000);
    if (data && data.loc) {
      const [lat, lon] = String(data.loc).split(',').map(Number);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const result = {
          city: data.city || data.region || '本机网络位置',
          region: data.region || '',
          country: data.country || '',
          lat,
          lon,
          timezone: data.timezone || '',
          source: 'ipinfo.io',
        };
        locationCache = { at: now, data: result };
        return result;
      }
    }
  } catch {}

  return null;
}

async function geocodeCity(name) {
  const query = String(name || '').trim();
  if (!query) return null;
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=zh&format=json`;
    const data = await fetchJson(url, 8000);
    const first = data && Array.isArray(data.results) ? data.results[0] : null;
    if (!first) return null;
    return {
      city: first.name || query,
      region: first.admin1 || '',
      country: first.country || '',
      lat: Number(first.latitude),
      lon: Number(first.longitude),
      timezone: first.timezone || '',
      source: 'geocoding',
    };
  } catch {
    return null;
  }
}

async function getWeather(lat, lon) {
  const key = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
  const now = Date.now();
  if (weatherCache.data && weatherCache.key === key && now - weatherCache.at < WEATHER_CACHE_MS) {
    return weatherCache.data;
  }
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1',
  });
  const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, 9000);
  const daily = data && data.daily ? data.daily : {};
  const current = data && data.current ? data.current : {};
  const code = daily.weather_code && daily.weather_code.length
    ? daily.weather_code[0]
    : current.weather_code;
  const result = {
    current: Number.isFinite(Number(current.temperature_2m)) ? Number(current.temperature_2m) : null,
    min: daily.temperature_2m_min && daily.temperature_2m_min.length
      ? Number(daily.temperature_2m_min[0])
      : null,
    max: daily.temperature_2m_max && daily.temperature_2m_max.length
      ? Number(daily.temperature_2m_max[0])
      : null,
    code,
    label: weatherLabel(code),
    timezone: data.timezone || '',
    at: now,
  };
  weatherCache = { key, at: now, data: result };
  return result;
}

function setLocation(location) {
  if (!location) return;
  locationCache = { at: Date.now(), data: location };
}

module.exports = {
  locateByIp,
  geocodeCity,
  getWeather,
  setLocation,
  weatherLabel,
};
