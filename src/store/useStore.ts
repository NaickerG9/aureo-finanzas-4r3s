import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  Account,
  AccountInput,
  AiSettings,
  AppData,
  AresImportLog,
  AresSettings,
  Card,
  CardInput,
  ChatMessage,
  FeeRule,
  FeeRuleInput,
  FxState,
  Profile,
  ProfileInput,
  Settings,
  Source,
  Txn,
  TxnDraft,
} from '../lib/types';
import { STORAGE_KEY, emptyData } from '../lib/defaults';
import { buildBlankData, buildDemoData } from '../lib/seed';
import { commissionUsd, feeAmountForDestination, sourceById } from '../lib/finance';
import { convertBetween, round2 } from '../lib/money';
import { normalizeText, uid } from '../lib/utils';
import type { ParsedAres } from '../lib/aresImport';

export interface FxPatch {
  bcv?: Partial<FxState['bcv']>;
  binance?: Partial<FxState['binance']>;
  eurUsd?: number;
  valuation?: FxState['valuation'];
  updatedAt?: string;
}

export interface AresImportResult {
  imported: number;
  skipped: number;
  newClients: number;
  newProducts: number;
  totalUsd: number;
  feesUsd: number;
  accountName: string;
  createdAccount: boolean;
  logAdded: boolean;
}

export interface StoreState extends AppData {
  completeOnboarding: (opts: { userName: string; demo: boolean }) => void;
  setSettings: (patch: Partial<Pick<Settings, 'userName' | 'baseDisplay' | 'theme'>>) => void;
  setAiSettings: (patch: Partial<AiSettings>) => void;
  setAresSettings: (patch: Partial<AresSettings>) => void;
  updateFx: (patch: FxPatch) => void;
  saveTxn: (id: string | null, draft: TxnDraft) => string;
  deleteTxn: (id: string) => void;
  saveAccount: (input: AccountInput, id?: string) => string;
  saveCard: (input: CardInput, id?: string) => string;
  deleteSource: (id: string) => 'archived' | 'deleted';
  saveProfile: (input: ProfileInput, id?: string) => string;
  deleteProfile: (id: string) => { ok: boolean; reason?: string };
  saveFeeRule: (input: FeeRuleInput, id?: string) => string;
  deleteFeeRule: (id: string) => void;
  setBudget: (categoryId: string, limitUsd: number) => void;
  removeBudget: (categoryId: string) => void;
  importAresData: (parsed: ParsedAres, fileName: string) => AresImportResult;
  pushChat: (msg: ChatMessage) => void;
  clearChat: () => void;
  replaceData: (data: AppData) => void;
  resetAll: () => void;
  loadDemo: (name?: string) => void;
  startBlank: (name?: string) => void;
}

function sumMovements(txns: Txn[], sourceId: string): number {
  let total = 0;
  for (const t of txns) for (const m of t.movements) if (m.sourceId === sourceId) total += m.amount;
  return round2(total);
}

function dataSlice(s: StoreState): AppData {
  return {
    version: s.version,
    profiles: s.profiles,
    accounts: s.accounts,
    cards: s.cards,
    categories: s.categories,
    txns: s.txns,
    feeRules: s.feeRules,
    budgets: s.budgets,
    fx: s.fx,
    settings: s.settings,
    ares: s.ares,
    chat: s.chat,
  };
}

const initial = emptyData();

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      ...initial,

      completeOnboarding: ({ userName, demo }) => {
        const name = userName.trim() || 'Luis';
        const data = demo ? buildDemoData(name) : buildBlankData(name);
        set({ ...data, settings: { ...data.settings, theme: get().settings.theme, baseDisplay: get().settings.baseDisplay } });
      },

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setAiSettings: (patch) => set((s) => ({ settings: { ...s.settings, ai: { ...s.settings.ai, ...patch } } })),

      setAresSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ares: { ...s.settings.ares, ...patch } } })),

      updateFx: (patch) =>
        set((s) => ({
          fx: {
            ...s.fx,
            ...(patch.valuation ? { valuation: patch.valuation } : {}),
            ...(patch.eurUsd !== undefined ? { eurUsd: patch.eurUsd } : {}),
            ...(patch.updatedAt ? { updatedAt: patch.updatedAt } : {}),
            bcv: { ...s.fx.bcv, ...(patch.bcv ?? {}) },
            binance: { ...s.fx.binance, ...(patch.binance ?? {}) },
          },
        })),

      saveTxn: (id, draft) => {
        const s = get();
        const nowIso = new Date().toISOString();
        const txnId = id ?? uid('txn');
        const old = id ? s.txns.find((t) => t.id === id) : undefined;

        const buildFee = (mainId: string): Txn | null => {
          const fee = draft.fee;
          if (!fee || fee.amountUsd <= 0 || !fee.destinationSourceId) return null;
          const dest = sourceById(s, fee.destinationSourceId);
          if (!dest) return null;
          const amount = feeAmountForDestination(s, fee.amountUsd, fee.destinationSourceId);
          if (amount <= 0) return null;
          return {
            id: uid('fee'),
            type: 'fee',
            date: draft.date,
            title: fee.label.trim() || 'Comisión cobrada',
            categoryId: 'cat-fee',
            movements: [{ sourceId: dest.id, amount }],
            linkedTxnId: mainId,
            feeRuleId: fee.ruleId,
            createdAt: nowIso,
          };
        };

        set((state) => {
          let rest = state.txns;
          if (id) rest = rest.filter((t) => t.id !== id && t.linkedTxnId !== id);
          if (old?.linkedTxnId) {
            rest = rest.map((t) => (t.id === old.linkedTxnId ? { ...t, linkedTxnId: undefined } : t));
          }
          const feeTxn = buildFee(txnId);
          const main: Txn = {
            id: txnId,
            type: draft.type,
            date: draft.date,
            title: draft.title.trim() || defaultTxnTitle(draft.type),
            categoryId: draft.categoryId,
            note: draft.note?.trim() || undefined,
            movements: draft.movements
              .map((m) => ({ sourceId: m.sourceId, amount: round2(m.amount) }))
              .filter((m) => m.amount !== 0),
            linkedTxnId: feeTxn?.id,
            feeRuleId: draft.feeRuleId ?? draft.fee?.ruleId,
            posInvoiceId: draft.posInvoiceId ?? old?.posInvoiceId,
            createdAt: old?.createdAt ?? nowIso,
          };
          let txns = [main, ...(feeTxn ? [feeTxn] : []), ...rest];
          if (old?.linkedTxnId && feeTxn) {
            txns = txns.map((t) => (t.id === old.linkedTxnId ? { ...t, linkedTxnId: feeTxn.id } : t));
          }
          return { txns };
        });
        return txnId;
      },

      deleteTxn: (id) =>
        set((s) => ({ txns: s.txns.filter((t) => t.id !== id && t.linkedTxnId !== id) })),

      saveAccount: (input, id) => {
        const s = get();
        const nowIso = new Date().toISOString();
        const accountId = id ?? uid('acc');
        // Al editar, `initialBalance` representa el saldo actual deseado: se ajusta el saldo inicial
        // para que el historial de movimientos siga siendo consistente.
        const opening = id
          ? round2(input.initialBalance - sumMovements(s.txns, accountId))
          : round2(input.initialBalance);
        const base = {
          name: input.name.trim() || 'Cuenta',
          profileId: input.profileId,
          type: input.type,
          currency: input.currency,
          initialBalance: opening,
          color: input.color,
          icon: input.icon,
          provider: input.provider?.trim() || undefined,
          note: input.note?.trim() || undefined,
        };
        set((state) => {
          if (id && state.accounts.some((a) => a.id === id)) {
            return { accounts: state.accounts.map((a) => (a.id === id ? { ...a, ...base } : a)) };
          }
          const acc: Account = { kind: 'account', id: accountId, archived: false, createdAt: nowIso, ...base };
          return { accounts: [...state.accounts, acc] };
        });
        return accountId;
      },

      saveCard: (input, id) => {
        const s = get();
        const nowIso = new Date().toISOString();
        const cardId = id ?? uid('card');
        const opening = id ? round2(input.initialBalance - sumMovements(s.txns, cardId)) : round2(input.initialBalance);
        const base = {
          name: input.name.trim() || 'Tarjeta',
          profileId: input.profileId,
          issuer: input.issuer.trim() || 'Otra',
          network: input.network,
          cardType: input.cardType,
          currency: input.currency,
          last4: input.last4.replace(/\D/g, '').slice(-4).padStart(4, '0'),
          initialBalance: opening,
          creditLimit: input.cardType === 'credit' ? input.creditLimit : undefined,
          closingDay: input.cardType === 'credit' ? input.closingDay : undefined,
          dueDay: input.cardType === 'credit' ? input.dueDay : undefined,
          theme: input.theme,
          note: input.note?.trim() || undefined,
        };
        set((state) => {
          if (id && state.cards.some((c) => c.id === id)) {
            return { cards: state.cards.map((c) => (c.id === id ? { ...c, ...base } : c)) };
          }
          const card: Card = { kind: 'card', id: cardId, archived: false, createdAt: nowIso, ...base };
          return { cards: [...state.cards, card] };
        });
        return cardId;
      },

      deleteSource: (id) => {
        const s = get();
        const used = s.txns.some((t) => t.movements.some((m) => m.sourceId === id));
        const ares = s.settings.ares;
        const patchAres: Partial<AresSettings> = {};
        if (ares.accountId === id) patchAres.accountId = undefined;
        if (ares.feeAccountId === id) patchAres.feeAccountId = undefined;
        const rules = s.feeRules.map((r) => (r.destinationSourceId === id ? { ...r, destinationSourceId: '', active: false } : r));
        if (used) {
          set((state) => ({
            accounts: state.accounts.map((a) => (a.id === id ? { ...a, archived: true } : a)),
            cards: state.cards.map((c) => (c.id === id ? { ...c, archived: true } : c)),
            settings: { ...state.settings, ares: { ...state.settings.ares, ...patchAres } },
            feeRules: rules,
          }));
          return 'archived';
        }
        set((state) => ({
          accounts: state.accounts.filter((a) => a.id !== id),
          cards: state.cards.filter((c) => c.id !== id),
          settings: { ...state.settings, ares: { ...state.settings.ares, ...patchAres } },
          feeRules: rules,
        }));
        return 'deleted';
      },

      saveProfile: (input, id) => {
        const nowIso = new Date().toISOString();
        const profileId = id ?? uid('profile');
        const base = {
          name: input.name.trim() || 'Perfil',
          color: input.color,
          emoji: input.emoji?.trim() || undefined,
          relation: input.relation?.trim() || undefined,
        };
        set((state) => {
          if (id && state.profiles.some((p) => p.id === id)) {
            return { profiles: state.profiles.map((p) => (p.id === id ? { ...p, ...base } : p)) };
          }
          const profile: Profile = { id: profileId, createdAt: nowIso, ...base };
          return { profiles: [...state.profiles, profile] };
        });
        return profileId;
      },

      deleteProfile: (id) => {
        const s = get();
        if (s.profiles.length <= 1) return { ok: false, reason: 'Debe existir al menos un perfil.' };
        const hasSources = [...s.accounts, ...s.cards].some((x) => x.profileId === id);
        if (hasSources) return { ok: false, reason: 'Este perfil tiene cuentas o tarjetas. Muévelas o elimínalas primero.' };
        set((state) => ({ profiles: state.profiles.filter((p) => p.id !== id) }));
        return { ok: true };
      },

      saveFeeRule: (input, id) => {
        const nowIso = new Date().toISOString();
        const ruleId = id ?? uid('rule');
        const base = {
          name: input.name.trim() || 'Comisión',
          percent: Math.max(0, input.percent),
          fixed: Math.max(0, input.fixed),
          fixedCurrency: input.fixedCurrency,
          trigger: input.trigger,
          destinationSourceId: input.destinationSourceId,
          active: input.active,
          note: input.note?.trim() || undefined,
        };
        set((state) => {
          if (id && state.feeRules.some((r) => r.id === id)) {
            return { feeRules: state.feeRules.map((r) => (r.id === id ? { ...r, ...base } : r)) };
          }
          const rule: FeeRule = { id: ruleId, createdAt: nowIso, ...base };
          return { feeRules: [...state.feeRules, rule] };
        });
        return ruleId;
      },

      deleteFeeRule: (id) => set((s) => ({ feeRules: s.feeRules.filter((r) => r.id !== id) })),

      setBudget: (categoryId, limitUsd) =>
        set((s) => {
          if (!(limitUsd > 0)) return { budgets: s.budgets.filter((b) => b.categoryId !== categoryId) };
          const exists = s.budgets.some((b) => b.categoryId === categoryId);
          return {
            budgets: exists
              ? s.budgets.map((b) => (b.categoryId === categoryId ? { ...b, limitUsd: round2(limitUsd) } : b))
              : [...s.budgets, { id: uid('budget'), categoryId, limitUsd: round2(limitUsd) }],
          };
        }),

      removeBudget: (categoryId) => set((s) => ({ budgets: s.budgets.filter((b) => b.categoryId !== categoryId) })),

      importAresData: (parsed, fileName) => {
        const s = get();
        const nowIso = new Date().toISOString();
        const ares = s.settings.ares;
        let accounts = s.accounts;
        let accountId = ares.accountId;
        let createdAccount = false;

        const linked = accountId ? accounts.find((a) => a.id === accountId) : undefined;
        if (!linked || linked.archived) {
          // Si ya existe una caja del POS (p. ej. en los datos demo), se reutiliza en vez de duplicarla.
          const existingCaja = linked
            ? undefined
            : accounts.find((a) => !a.archived && (a.provider === 'Ares Inventory' || /caja\s*4r3s/i.test(a.name)));
          if (existingCaja) {
            accountId = existingCaja.id;
          } else {
            const existing = linked;
            const id = existing?.id ?? uid('acc');
            if (existing) {
              accounts = accounts.map((a) => (a.id === id ? { ...a, archived: false } : a));
            } else {
              const profileId =
                s.profiles.find((p) => /4r3s|negocio/i.test(p.name))?.id ?? s.profiles[0]?.id ?? 'p-me';
              const acc: Account = {
                kind: 'account',
                id,
                name: 'Caja 4R3S POS',
                profileId,
                type: 'cash',
                currency: 'USD',
                initialBalance: 0,
                color: '#1E9E72',
                icon: 'store',
                provider: 'Ares Inventory',
                note: 'Creada automáticamente por el puente con 4R3S Inventory',
                createdAt: nowIso,
              };
              accounts = [...accounts, acc];
            }
            accountId = id;
            createdAccount = true;
          }
        }
        const posSource = accounts.find((a) => a.id === accountId) as Account;

        const existingInvoiceKeys = new Set(
          s.txns.filter((t) => t.posInvoiceId?.startsWith('ares:')).map((t) => t.posInvoiceId as string),
        );
        const newTxns: Txn[] = [];
        let imported = 0;
        let skipped = 0;
        let totalUsd = 0;
        let feesUsd = 0;

        for (const inv of parsed.invoices) {
          const key = `ares:${inv.invoiceId}`;
          if (existingInvoiceKeys.has(key)) {
            skipped += 1;
            continue;
          }
          existingInvoiceKeys.add(key);
          const mainId = uid('txn');
          let feeTxn: Txn | null = null;
          const feePct = ares.feePercent || 0;
          if (feePct > 0 && ares.feeAccountId) {
            const dest: Source | undefined =
              accounts.find((a) => a.id === ares.feeAccountId && !a.archived) ??
              s.cards.find((c) => c.id === ares.feeAccountId && !c.archived);
            const feeUsd = commissionUsd(s, { percent: feePct, fixed: 0, fixedCurrency: 'USD' }, inv.totalUsd);
            if (dest && feeUsd > 0) {
              feesUsd += feeUsd;
              feeTxn = {
                id: uid('fee'),
                type: 'fee',
                date: inv.date,
                title: `Comisión POS ${feePct}% · Factura #${inv.invoiceId}`,
                categoryId: 'cat-fee',
                movements: [{ sourceId: dest.id, amount: convertBetween(feeUsd, 'USD', dest.currency, s.fx) }],
                linkedTxnId: mainId,
                createdAt: nowIso,
              };
            }
          }
          const itemsNote = inv.items.length
            ? `${inv.items
                .slice(0, 4)
                .map((it) => `${it.qty}× ${it.name}`)
                .join(', ')}${inv.items.length > 4 ? '…' : ''}`
            : undefined;
          const main: Txn = {
            id: mainId,
            type: 'income',
            date: inv.date,
            title: `Venta POS #${inv.invoiceId}${inv.clientName && inv.clientName !== 'Consumidor Final' ? ` · ${inv.clientName}` : ''}`,
            categoryId: 'cat-sales',
            note: itemsNote,
            movements: [{ sourceId: posSource.id, amount: convertBetween(inv.totalUsd, 'USD', posSource.currency, s.fx) }],
            linkedTxnId: feeTxn?.id,
            posInvoiceId: key,
            createdAt: nowIso,
          };
          newTxns.push(main);
          if (feeTxn) newTxns.push(feeTxn);
          imported += 1;
          totalUsd += inv.totalUsd;
        }

        // Clientes (dedupe por documento o nombre)
        const clients = [...s.ares.clients];
        const clientKeys = new Set(clients.map((c) => (c.documento ? `d:${c.documento}` : `n:${normalizeText(c.nombre)}`)));
        let newClients = 0;
        for (const c of parsed.clients) {
          const key = c.documento ? `d:${c.documento}` : `n:${normalizeText(c.nombre)}`;
          if (clientKeys.has(key)) continue;
          clientKeys.add(key);
          clients.push(c);
          newClients += 1;
        }

        // Productos (dedupe por código / id)
        const products = [...s.ares.products];
        const productIndex = new Map(products.map((p, i) => [p.codigo || p.id, i]));
        let newProducts = 0;
        for (const p of parsed.products) {
          const key = p.codigo || p.id;
          const idx = productIndex.get(key);
          if (idx === undefined) {
            productIndex.set(key, products.length);
            products.push(p);
            newProducts += 1;
          } else {
            products[idx] = { ...products[idx], ...p };
          }
        }

        const logAdded = imported > 0 || newClients > 0 || newProducts > 0;
        const log: AresImportLog | null = logAdded
          ? {
              id: uid('ares'),
              at: nowIso,
              fileName: fileName || 'importación',
              invoices: imported,
              skipped,
              clients: newClients,
              products: newProducts,
              totalUsd: round2(totalUsd),
              feesUsd: round2(feesUsd),
            }
          : null;

        set((state) => ({
          accounts,
          txns: [...newTxns, ...state.txns],
          settings: {
            ...state.settings,
            ares: {
              ...state.settings.ares,
              enabled: true,
              accountId,
              lastImportAt: imported > 0 ? nowIso : state.settings.ares.lastImportAt,
            },
          },
          ares: {
            clients,
            products,
            imports: log ? [log, ...state.ares.imports].slice(0, 40) : state.ares.imports,
          },
        }));

        return {
          imported,
          skipped,
          newClients,
          newProducts,
          totalUsd: round2(totalUsd),
          feesUsd: round2(feesUsd),
          accountName: posSource.name,
          createdAccount,
          logAdded,
        };
      },

      pushChat: (msg) => set((s) => ({ chat: [...s.chat, msg].slice(-60) })),
      clearChat: () => set({ chat: [] }),

      replaceData: (data) => set({ ...data }),

      resetAll: () => {
        const theme = get().settings.theme;
        set({ ...emptyData(), settings: { ...emptyData().settings, theme } });
      },

      loadDemo: (name) => {
        const s = get();
        const data = buildDemoData(name ?? s.settings.userName ?? 'Luis');
        set({ ...data, settings: { ...data.settings, theme: s.settings.theme, baseDisplay: s.settings.baseDisplay } });
      },

      startBlank: (name) => {
        const s = get();
        const data = buildBlankData(name ?? s.settings.userName ?? '');
        set({ ...data, settings: { ...data.settings, theme: s.settings.theme, baseDisplay: s.settings.baseDisplay } });
      },
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => dataSlice(s) as unknown as StoreState,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppData>;
        const mergedAi = { ...current.settings.ai, ...(p.settings?.ai ?? {}) };
        // Migración suave: si el usuario tenía el asistente local por defecto (sin configurar),
        // activamos el asistente preconfigurado de Áureo para que funcione de inmediato.
        const wasDefaultLocal =
          mergedAi.provider === 'local' &&
          !mergedAi.apiKey &&
          (!mergedAi.model || mergedAi.model === 'aureo-local');
        const ai = wasDefaultLocal ? { ...mergedAi, ...current.settings.ai, apiKey: current.settings.ai.apiKey || mergedAi.apiKey } : mergedAi;
        // Si venía local por defecto, usar el nuevo default completo.
        const finalAi = wasDefaultLocal
          ? {
              ...mergedAi,
              provider: current.settings.ai.provider,
              model: current.settings.ai.model,
              apiKey: current.settings.ai.apiKey,
              contextMode: mergedAi.contextMode || current.settings.ai.contextMode,
              savingsMode: true,
            }
          : mergedAi;
        // Migración de nombre: "Binance Spot" -> "Binance {perfil}"
        const profilesForNames = (p.profiles ?? current.profiles) as any[];
        const accountsMigrated = ((p.accounts ?? current.accounts) as any[]).map((a: any) => {
          if (a && a.name === 'Binance Spot') {
            const owner = profilesForNames.find((pr: any) => pr.id === a.profileId);
            return { ...a, name: owner?.name ? `Binance ${owner.name.split(/\s+/)[0]}` : 'Binance' };
          }
          return a;
        });

        return {
          ...current,
          ...p,
          accounts: accountsMigrated,
          fx: {
            ...current.fx,
            ...(p.fx ?? {}),
            bcv: { ...current.fx.bcv, ...(p.fx?.bcv ?? {}) },
            binance: { ...current.fx.binance, ...(p.fx?.binance ?? {}) },
          },
          settings: {
            ...current.settings,
            ...(p.settings ?? {}),
            ai: finalAi,
            ares: { ...current.settings.ares, ...(p.settings?.ares ?? {}) },
          },
          ares: { ...current.ares, ...(p.ares ?? {}) },
        };
      },
    },
  ),
);

export function defaultTxnTitle(type: TxnDraft['type']): string {
  switch (type) {
    case 'expense':
      return 'Gasto';
    case 'income':
      return 'Ingreso';
    case 'transfer':
      return 'Transferencia';
    default:
      return 'Comisión cobrada';
  }
}

export { dataSlice };
