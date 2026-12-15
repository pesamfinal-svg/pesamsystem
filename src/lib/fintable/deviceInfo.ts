import type { DeviceOriginInfo } from './types';

const DEVICE_ID_STORAGE_KEY = 'fintable_device_id_v1';

export function getOrCreateLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_mem_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function detectBrowserAndPlatform(userAgent: string): {
  platform: string;
  browser: string;
  deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET';
} {
  const ua = userAgent || '';
  const lower = ua.toLowerCase();

  let platform = 'Nieznany OS';
  if (/iphone|ipad|ipod/.test(lower)) platform = 'iOS';
  else if (/android/.test(lower)) platform = 'Android';
  else if (/windows/.test(lower)) platform = 'Windows';
  else if (/mac os x|macintosh/.test(lower)) platform = 'macOS';
  else if (/linux/.test(lower)) platform = 'Linux';

  let browser = 'Przeglądarka';
  if (/edg\//.test(lower)) browser = 'Edge';
  else if (/opr\/|opera/.test(lower)) browser = 'Opera';
  else if (/chrome\/|crios\//.test(lower)) browser = 'Chrome';
  else if (/firefox\/|fxios\//.test(lower)) browser = 'Firefox';
  else if (/safari\//.test(lower)) browser = 'Safari';

  let deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET' = 'DESKTOP';
  if (/ipad|tablet|playbook|silk/.test(lower) || (/android/.test(lower) && !/mobile/.test(lower))) {
    deviceType = 'TABLET';
  } else if (/mobile|iphone|ipod|android/.test(lower)) {
    deviceType = 'MOBILE';
  }

  return { platform, browser, deviceType };
}

export function captureCurrentDeviceOrigin(customDeviceLabel?: string): DeviceOriginInfo {
  const deviceId = getOrCreateLocalDeviceId();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const { platform, browser, deviceType } = detectBrowserAndPlatform(ua);
  const screenResolution =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}x${window.screen.height}`
      : undefined;
  const language = typeof navigator !== 'undefined' ? navigator.language : undefined;
  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }

  const autoLabel = `${platform} · ${browser} (${
    deviceType === 'MOBILE' ? 'Telefon' : deviceType === 'TABLET' ? 'Tablet' : 'Komputer'
  })`;

  return {
    deviceId,
    deviceLabel: customDeviceLabel?.trim() ? `${customDeviceLabel.trim()} (${autoLabel})` : autoLabel,
    deviceType,
    platform,
    browser,
    ...(screenResolution ? { screenResolution } : {}),
    ...(language ? { language } : {}),
    ...(timezone ? { timezone } : {}),
    capturedAtIso: new Date().toISOString(),
  };
}
