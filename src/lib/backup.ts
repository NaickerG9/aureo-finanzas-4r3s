import type { AppData } from './types';
import { DEFAULT_CATEGORIES, defaultFx, defaultSettings } from './defaults';
import { categoryName, txnUsd } from './finance';
import { fmt } from './money';

export interface BackupFile {
  app: 'aureo';
  kind: 'backup';
  version: number;
  exportedAt: string;
  data: AppData;
}

/** Genera el respaldo JSON. Excluye la API key y el historial de chat por seguridad. */
export function exportBackup(db: AppData): string {
  const safe: AppData = {
    ...db,
    settings: {
      ...db.settings,
      ai: { ...db.settings.ai, apiKey: '' },
    },
    chat: [],
  };
  const file: BackupFile = {
    app: 'aureo',
    kind: 'backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: safe,
  };
  return JSON.stringify(file, null, 2);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Importa un respaldo de Áureo (valida y completa valores por defecto). */
export function importBackup(raw: string): { data: AppData; warnings: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  const warnings: string[] = [];
  const candidate = isRecord(parsed) && isRecord(parsed.data) ? parsed.data : parsed;
  if (!isRecord(candidate)) throw new Error('El archivo no tiene el formato de respaldo de Áureo.');
  if (!Array.isArray(candidate.accounts) || !Array.isArray(candidate.cards) || !Array.isArray(candidate.txns)) {
    throw new Error('El respaldo no contiene cuentas, tarjetas y movimientos de Áureo.');
  }
  if (!Array.isArray(candidate.profiles) || !candidate.profiles.length) {
    throw new Error('El respaldo no contiene perfiles.');
  }

  const base = defaultSettings();
  const fxBase = defaultFx();
  const settingsIn = isRecord(candidate.settings) ? candidate.settings : {};
  const aiIn = isRecord(settingsIn.ai) ? settingsIn.ai : {};
  const aresIn = isRecord(settingsIn.ares) ? settingsIn.ares : {};
  const fxIn = isRecord(candidate.fx) ? candidate.fx : {};
  const aresData = isRecord(candidate.ares) ? candidate.ares : {};

  const data: AppData = {
    version: 1,
    profiles: candidate.profiles as AppData['profiles'],
    accounts: (candidate.accounts as AppData['accounts']).map((a) => ({ ...a, kind: 'account' as const })),
    cards: (candidate.cards as AppData['cards']).map((c) => ({ ...c, kind: 'card' as const })),
    categories:
      Array.isArray(candidate.categories) && candidate.categories.length
        ? (candidate.categories as AppData['categories'])
        : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    txns: candidate.txns as AppData['txns'],
    feeRules: Array.isArray(candidate.feeRules) ? (candidate.feeRules as AppData['feeRules']) : [],
    budgets: Array.isArray(candidate.budgets) ? (candidate.budgets as AppData['budgets']) : [],
    fx: {
      ...fxBase,
      ...(fxIn as Partial<AppData['fx']>),
      bcv: { ...fxBase.bcv, ...(isRecord(fxIn.bcv) ? fxIn.bcv : {}) } as AppData['fx']['bcv'],
      binance: { ...fxBase.binance, ...(isRecord(fxIn.binance) ? fxIn.binance : {}) } as AppData['fx']['binance'],
    },
    settings: {
      ...base,
      ...(settingsIn as Partial<AppData['settings']>),
      ai: { ...base.ai, ...(aiIn as Partial<AppData['settings']['ai']>), apiKey: '' },
      ares: { ...base.ares, ...(aresIn as Partial<AppData['settings']['ares']>) },
      onboarded: true,
    },
    ares: {
      clients: Array.isArray(aresData.clients) ? (aresData.clients as AppData['ares']['clients']) : [],
      products: Array.isArray(aresData.products) ? (aresData.products as AppData['ares']['products']) : [],
      imports: Array.isArray(aresData.imports) ? (aresData.imports as AppData['ares']['imports']) : [],
    },
    chat: [],
  };
  if (
    isRecord(candidate.settings) &&
    isRecord(candidate.settings.ai) &&
    typeof candidate.settings.ai.apiKey === 'string' &&
    candidate.settings.ai.apiKey
  ) {
    warnings.push(
      'Por seguridad, la API key no se incluye en los respaldos: vuelve a escribirla en Ajustes → Asistente IA.',
    );
  }
  const ids = new Set<string>([...data.accounts.map((a) => a.id), ...data.cards.map((c) => c.id)]);
  const orphan = data.txns.filter((t) => !Array.isArray(t.movements) || t.movements.some((m) => !ids.has(m.sourceId))).length;
  if (orphan > 0) warnings.push(`${orphan} movimiento(s) apuntan a cuentas que no están en el respaldo.`);
  return { data, warnings };
}

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Exporta todo el historial de movimientos a CSV (UTF-8 con BOM, compatible con Excel). */
export function txnsToCsv(db: AppData): string {
  const rows: string[] = ['Fecha,Tipo,Concepto,Categoria,Movimientos,Monto USD,Nota'];
  const sorted = [...db.txns].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  for (const t of sorted) {
    const date = new Date(t.date);
    const fecha = `${date.toISOString().slice(0, 10)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    const movs = t.movements
      .map((m) => {
        const src = db.accounts.find((a) => a.id === m.sourceId) ?? db.cards.find((c) => c.id === m.sourceId);
        return `${src?.name ?? m.sourceId}: ${fmt(m.amount, src?.currency ?? 'USD')}`;
      })
      .join(' | ');
    rows.push(
      [fecha, t.type, t.title, categoryName(db, t.categoryId), movs, txnUsd(db, t).toFixed(2), t.note ?? '']
        .map(csvCell)
        .join(','),
    );
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}
