import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.0.1';
export const BUILD_ID = '2026-12-23.1';
// Endpoint de versión para micro-actualizaciones.
// Se consulta same-origin (GitHub Pages / servidor propio) y, si falla, este remoto.
// Cámbialo al repo real cuando lo crees.
export const REMOTE_VERSION_URL =
  'https://raw.githubusercontent.com/NaickerG9/aureo-finanzas-4r3s/main/public/version.json';

export interface VersionManifest {
  app?: string;
  version: string;
  build?: string;
  releasedAt?: string;
  notes?: string;
  url?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  current: { version: string; build: string };
  latest?: VersionManifest;
  source?: string;
  error?: string;
}

function normalize(v: string): number[] {
  return String(v || '0')
    .trim()
    .replace(/^v/i, '')
    .split(/[.-]/)
    .map((n) => {
      const x = Number(n);
      return Number.isFinite(x) ? x : 0;
    });
}

export function compareVersions(a: string, b: string): number {
  const aa = normalize(a);
  const bb = normalize(b);
  const len = Math.max(aa.length, bb.length);
  for (let i = 0; i < len; i++) {
    const da = aa[i] ?? 0;
    const db = bb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function isManifest(v: unknown): v is VersionManifest {
  return typeof v === 'object' && v !== null && typeof (v as VersionManifest).version === 'string';
}

async function fetchManifest(url: string, timeoutMs = 7000): Promise<VersionManifest> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as unknown;
    if (!isManifest(json) || (json.app && json.app !== 'aureo')) {
      throw new Error('Manifest inválido');
    }
    return json;
  } finally {
    clearTimeout(t);
  }
}

function sameOriginVersionUrl(): string {
  // Funciona en dev/preview, GitHub Pages y hosting estático.
  return new URL('version.json', window.location.href).toString();
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const current = { version: APP_VERSION, build: BUILD_ID };
  const candidates = [sameOriginVersionUrl(), REMOTE_VERSION_URL].filter(
    (u, i, arr) => arr.indexOf(u) === i,
  );

  let lastError = '';
  for (const url of candidates) {
    try {
      const latest = await fetchManifest(url);
      const byVersion = compareVersions(latest.version, current.version);
      const byBuild = byVersion === 0 && latest.build ? compareVersions(latest.build, current.build) : 0;
      return {
        hasUpdate: byVersion > 0 || byBuild > 0,
        current,
        latest,
        source: url,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'No se pudo comprobar';
    }
  }
  return { hasUpdate: false, current, error: lastError || 'Sin conexión' };
}

export async function applyAppUpdate(): Promise<void> {
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    // Si hay un SW esperando, pídele que active.
    for (const reg of regs) {
      reg.waiting?.postMessage('SKIP_WAITING');
    }
  }
  // En nativo no hay SW; recarga normal.
  if (Capacitor.isNativePlatform()) {
    window.location.reload();
    return;
  }
  window.location.reload();
}

export function dismissUpdate(buildOrVersion: string): void {
  try {
    localStorage.setItem('aureo-update-dismissed', buildOrVersion);
  } catch { /* noop */ }
}

export function isUpdateDismissed(buildOrVersion: string): boolean {
  try {
    return localStorage.getItem('aureo-update-dismissed') === buildOrVersion;
  } catch {
    return false;
  }
}
