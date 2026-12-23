import type { AresClient, AresProduct } from './types';
import { normalizeText, safeJsonParse } from './utils';

/**
 * Puente de importación con 4R3S Inventory (Ares Inventory Desktop).
 *
 * Formatos aceptados:
 *  - JSON con la base local del POS (`ares_inventory_db`): { facturas, products, clientes, ... }
 *  - Exportación de inventario del POS: { exportedAt, products, ... }
 *  - CSV de clientes del POS (`data/clientes.csv`): tipo,documento,nombre
 *  - Archivo unificado generado por `scripts/ares-bridge.mjs`: { kind: 'aureo-ares-sync', ... }
 */

export interface NormalizedInvoiceItem {
  name: string;
  qty: number;
  priceUsd: number;
}

export interface NormalizedInvoice {
  invoiceId: string;
  date: string;
  totalUsd: number;
  clientName: string;
  items: NormalizedInvoiceItem[];
}

export type AresSourceKind = 'pos-db' | 'inventory-export' | 'clients-csv' | 'aureo-sync';

export interface ParsedAres {
  kind: AresSourceKind;
  invoices: NormalizedInvoice[];
  clients: AresClient[];
  products: AresProduct[];
}

type Dict = Record<string, unknown>;

const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').trim();
const num = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const cleaned = v.replace(/\s/g, '').replace(/[^\d.,-]/g, '');
    if (!cleaned) return 0;
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    const normalized =
      lastComma > lastDot ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned.replace(/,/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

function parseDate(value: unknown, fallbackIndex = 0, now = new Date()): string {
  const raw = str(value);
  if (raw) {
    const direct = new Date(raw);
    if (!Number.isNaN(direct.getTime())) return direct.toISOString();
    // dd/mm/yyyy [hora]
    const m = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
    if (m) {
      const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      const d = new Date(year, Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 12), Number(m[5] ?? 0));
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  const d = new Date(now.getTime() - fallbackIndex * 60000);
  return d.toISOString();
}

function normalizeClient(raw: unknown): AresClient | null {
  if (!isDict(raw)) return null;
  const documento = str(raw.documento ?? raw.cedula ?? raw.documento_identidad ?? raw.document);
  const nombre = str(raw.nombre ?? raw.name ?? raw.cliente_nombre ?? raw.clienteNombre);
  if (!documento && !nombre) return null;
  const tipo = (str(raw.tipo ?? raw.tipo_documento ?? raw.tipoDocumento) || 'V').toUpperCase().slice(0, 2);
  return { tipo, documento, nombre: nombre || 'Cliente sin nombre' };
}

function normalizeProduct(raw: unknown): AresProduct | null {
  if (!isDict(raw)) return null;
  const nombre = str(raw.name ?? raw.nombre ?? raw.producto ?? raw.descripcion);
  if (!nombre) return null;
  const id = str(raw.id ?? raw.codigo_producto ?? raw.codigo ?? raw.codigo_barra ?? raw.barcode ?? nombre);
  return {
    id,
    codigo: str(raw.codigo_producto ?? raw.codigo ?? raw.barcode ?? raw.codigo_barra ?? id),
    nombre,
    precioUsd: num(raw.price ?? raw.precio ?? raw.precio_usd ?? raw.precio_unitario),
    stock: num(raw.stock ?? raw.cantidad ?? raw.existencia),
    categoria: str(raw.category ?? raw.categoria) || undefined,
  };
}

function normalizeInvoiceItems(raw: unknown): NormalizedInvoiceItem[] {
  if (!Array.isArray(raw)) return [];
  const items: NormalizedInvoiceItem[] = [];
  for (const it of raw) {
    if (!isDict(it)) continue;
    const product = isDict(it.product) ? it.product : isDict(it.producto) ? it.producto : {};
    const name = str(product.name ?? product.nombre ?? it.name ?? it.nombre ?? it.descripcion ?? it.detalle);
    if (!name) continue;
    const qty = num(it.qty ?? it.cantidad ?? it.cant ?? 1) || 1;
    const priceUsd = num(
      it.price ?? it.precio_unitario ?? it.precioUnitario ?? it.precio ?? product.price ?? product.precio ?? 0,
    );
    items.push({ name, qty, priceUsd });
  }
  return items;
}

function normalizeInvoice(raw: unknown, index: number, now: Date): NormalizedInvoice | null {
  if (!isDict(raw)) return null;
  const items = normalizeInvoiceItems(raw.items ?? raw.productos ?? raw.detalle ?? raw.detalle_factura);
  const itemsTotal = items.reduce((sum, it) => sum + it.qty * it.priceUsd, 0);
  const totalRaw = num(raw.total_usd ?? raw.totalUsd ?? raw.total ?? raw.monto_usd ?? raw.monto);
  const totalUsd = Math.abs(totalRaw || itemsTotal);
  if (!totalUsd && !items.length) return null;
  const idRaw = raw.id ?? raw.numero ?? raw.factura_id ?? raw.facturaId ?? raw.numero_factura;
  const invoiceId = idRaw !== undefined && idRaw !== null && str(idRaw) ? str(idRaw) : `sin-id-${index + 1}`;
  return {
    invoiceId,
    date: parseDate(raw.fecha_iso ?? raw.fechaIso ?? raw.fecha ?? raw.date, index, now),
    totalUsd,
    clientName: str(raw.cliente_nombre ?? raw.clienteNombre ?? raw.cliente ?? raw.customer_name) || 'Consumidor Final',
    items,
  };
}

/** Parsea el CSV de clientes del POS: `tipo,documento,nombre`. */
export function parseClientsCsv(text: string): AresClient[] {
  const clients: AresClient[] = [];
  const rows = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  for (const row of rows) {
    // Separador coma o punto y coma
    const sep = row.includes(';') && !row.includes(',') ? ';' : ',';
    const cols = row.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 3) continue;
    const [tipo, documento, ...rest] = cols;
    const nombre = rest.join(', ').trim();
    if (normalizeText(tipo) === 'tipo' && normalizeText(documento) === 'documento') continue; // cabecera
    if (!documento && !nombre) continue;
    clients.push({ tipo: (tipo || 'V').toUpperCase().slice(0, 2), documento: documento.trim(), nombre: nombre || 'Cliente sin nombre' });
  }
  return clients;
}

function extractFromObject(obj: Dict, now: Date): Omit<ParsedAres, 'kind'> & { kind?: AresSourceKind } | null {
  const direct = isDict(obj.state) ? obj.state : isDict(obj.data) ? (obj.data as Dict) : obj;
  const scope = isDict(obj.aureo) ? obj.aureo : direct;

  const facturasRaw = scope.facturas ?? direct.facturas ?? obj.facturas;
  const clientesRaw = scope.clientes ?? direct.clientes ?? obj.clientes ?? scope.clients ?? direct.clients;
  const productsRaw = scope.products ?? direct.products ?? obj.products ?? scope.productos ?? direct.productos;

  const facturas = Array.isArray(facturasRaw) ? facturasRaw : [];
  const clientes = Array.isArray(clientesRaw) ? clientesRaw : [];
  const products = Array.isArray(productsRaw) ? productsRaw : [];

  if (!facturas.length && !clientes.length && !products.length) return null;

  return {
    invoices: facturas
      .map((f, i) => normalizeInvoice(f, i, now))
      .filter((x): x is NormalizedInvoice => x !== null),
    clients: clientes.map(normalizeClient).filter((x): x is AresClient => x !== null),
    products: products.map(normalizeProduct).filter((x): x is AresProduct => x !== null),
  };
}

export function parseAresInput(input: string | unknown, fileName = '', now = new Date()): ParsedAres {
  let kind: AresSourceKind | undefined;
  const lowerName = fileName.toLowerCase();

  // ── Texto plano: JSON o CSV ──
  if (typeof input === 'string') {
    const text = input.trim();
    if (!text) throw new Error('El archivo está vacío.');
    const looksJson = text.startsWith('{') || text.startsWith('[');
    if (!looksJson) {
      const clients = parseClientsCsv(text);
      if (!clients.length) throw new Error('No se encontraron clientes en el CSV. Formato esperado: tipo,documento,nombre');
      return { kind: 'clients-csv', invoices: [], clients, products: [] };
    }
    const parsed = safeJsonParse<unknown>(text);
    if (parsed === null) throw new Error('El JSON no es válido. Revisa que el archivo esté completo.');
    return parseAresInput(parsed, fileName, now);
  }

  // ── Arreglo directo ──
  if (Array.isArray(input)) {
    const first = input.find(isDict);
    if (first && ('facturas' in first || 'total_usd' in first || 'items' in first || 'fecha_iso' in first)) {
      return {
        kind: 'pos-db',
        invoices: input.map((f, i) => normalizeInvoice(f, i, now)).filter((x): x is NormalizedInvoice => x !== null),
        clients: [],
        products: [],
      };
    }
    const clients = input.map(normalizeClient).filter((x): x is AresClient => x !== null);
    if (clients.length && lowerName.includes('client')) return { kind: 'clients-csv', invoices: [], clients, products: [] };
    const products = input.map(normalizeProduct).filter((x): x is AresProduct => x !== null);
    if (products.length) {
      return { kind: lowerName.includes('invent') ? 'inventory-export' : 'pos-db', invoices: [], clients: [], products };
    }
    if (clients.length) return { kind: 'clients-csv', invoices: [], clients, products: [] };
    throw new Error('No se reconocieron facturas, clientes ni productos en el archivo.');
  }

  // ── Objeto ──
  const obj = input as Dict;
  if (obj.kind === 'aureo-ares-sync') kind = 'aureo-sync';
  const extracted = extractFromObject(obj, now);
  if (!extracted) throw new Error('No se encontraron datos de 4R3S Inventory (facturas, productos o clientes).');
  if (kind) return { ...extracted, kind };
  if (extracted.invoices.length > 0 || (extracted.clients.length > 0 && extracted.products.length === 0)) return { ...extracted, kind: 'pos-db' };
  if (extracted.products.length > 0 && extracted.invoices.length === 0 && extracted.clients.length === 0) {
    return { ...extracted, kind: 'inventory-export' };
  }
  return { ...extracted, kind: 'pos-db' };
}
