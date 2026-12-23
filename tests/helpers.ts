import { vi } from 'vitest';
import { buildBlankData, buildDemoData } from '../src/lib/seed';

const NOW = new Date(2026, 11, 22, 15, 30, 0);

/** Prepara localStorage en memoria y carga el store real (sin jsdom). */
export async function mainModule() {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, String(value));
    },
    removeItem: (key: string) => {
      mem.delete(key);
    },
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  });
  const mod = await import('../src/store/useStore');
  // Base demo con "ahora" controlado para que los tests sean deterministas
  const demo = buildDemoData('Luis', NOW);
  mod.useStore.getState().replaceData(demo);
  return { ...mod, buildBlankData, NOW };
}
