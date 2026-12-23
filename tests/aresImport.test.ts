import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseAresInput, parseClientsCsv } from '../src/lib/aresImport';
import { buildDemoData } from '../src/lib/seed';
import { mainModule } from './helpers';

const NOW = new Date(2026, 11, 22, 15, 30, 0);

const POS_PAYLOAD = {
  products: [
    { id: 1, codigo_producto: '4R3S-0001', name: 'Café 500g', category: 'Comida', price: 4.5, stock: 3, barcode: '4R3S0001' },
    { id: 2, codigo_producto: '4R3S-0002', name: 'Harina 1kg', price: 1.2, stock: 40 },
  ],
  facturas: [
    {
      id: 1042,
      fecha: '22/12/2026, 10:15',
      fecha_iso: '2026-12-22T10:15:00.000Z',
      total_usd: 12.5,
      cliente_nombre: 'María G.',
      cliente_documento: 'V-12345678',
      efc_usd: 12.5,
      items: [
        { product: { id: 1, name: 'Café 500g', price: 4.5 }, qty: 2 },
        { product: { id: 2, name: 'Harina 1kg', price: 1.2 }, qty: 1 },
      ],
    },
    { id: 1043, fecha_iso: '2026-12-22T11:00:00.000Z', total_usd: 0, items: [{ product: { name: 'Café 500g', price: 4.5 }, qty: 1 }], cliente_nombre: 'Consumidor Final' },
  ],
  clientes: [
    { tipo: 'V', documento: '12345678', nombre: 'María G.' },
    { tipo: 'V', documento: '31965678', nombre: 'Jose Caseres' },
  ],
  tasa_dolar: 948.46,
  caja: { isOpen: true, movements: [] },
};

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('parseo de archivos de 4R3S Inventory', () => {
  it('lee la base local del POS (ares_inventory_db)', () => {
    const parsed = parseAresInput(JSON.stringify(POS_PAYLOAD), 'pos-db.json', NOW);
    expect(parsed.kind).toBe('pos-db');
    expect(parsed.invoices).toHaveLength(2);
    expect(parsed.invoices[0].invoiceId).toBe('1042');
    expect(parsed.invoices[0].totalUsd).toBe(12.5);
    expect(parsed.invoices[0].clientName).toBe('María G.');
    expect(parsed.invoices[0].items[0]).toEqual({ name: 'Café 500g', qty: 2, priceUsd: 4.5 });
    // La factura sin total_usd calcula su monto con los ítems
    expect(parsed.invoices[1].totalUsd).toBe(4.5);
    expect(parsed.clients).toHaveLength(2);
    expect(parsed.products).toHaveLength(2);
    expect(parsed.products[0].precioUsd).toBe(4.5);
    expect(parsed.products[0].stock).toBe(3);
  });

  it('lee la exportación de inventario del POS', () => {
    const parsed = parseAresInput({ exportedAt: '2026-12-20T00:00:00Z', totalProducts: 1, products: POS_PAYLOAD.products }, '4R3S-inventario-export.json', NOW);
    expect(parsed.kind).toBe('inventory-export');
    expect(parsed.products).toHaveLength(2);
    expect(parsed.invoices).toHaveLength(0);
  });

  it('lee el CSV de clientes del POS', () => {
    const csv = 'tipo,documento,nombre\nV,31965678,Jose Caseres\nV,12345678,"Cliente, Prueba"\n\n';
    const parsed = parseAresInput(csv, 'clientes.csv', NOW);
    expect(parsed.kind).toBe('clients-csv');
    expect(parsed.clients).toEqual([
      { tipo: 'V', documento: '31965678', nombre: 'Jose Caseres' },
      { tipo: 'V', documento: '12345678', nombre: 'Cliente, Prueba' },
    ]);
    expect(parseClientsCsv('')).toEqual([]);
  });

  it('lee el archivo unificado del puente (aureo-ares-sync)', () => {
    const parsed = parseAresInput(
      JSON.stringify({ kind: 'aureo-ares-sync', generatedAt: '2026-12-22', facturas: POS_PAYLOAD.facturas, clientes: POS_PAYLOAD.clientes, products: POS_PAYLOAD.products }),
      'ares-sync.aureo.json',
      NOW,
    );
    expect(parsed.kind).toBe('aureo-sync');
    expect(parsed.invoices).toHaveLength(2);
    expect(parsed.clients).toHaveLength(2);
  });

  it('rechaza archivos inválidos con mensajes claros', () => {
    expect(() => parseAresInput('', '', NOW)).toThrow(/vacío/);
    expect(() => parseAresInput('hola mundo', '', NOW)).toThrow(/No se encontraron clientes/);
    expect(() => parseAresInput('{roto', '', NOW)).toThrow(/JSON no es válido/);
    expect(() => parseAresInput({ foo: 'bar' }, '', NOW)).toThrow(/No se encontraron datos/);
  });
});

describe('importación al estado de la app', () => {
  it('crea la caja 4R3S, importa facturas con comisión, clientes y productos; y evita duplicados', async () => {
    const { useStore } = await mainModule();
    const parsed = parseAresInput(JSON.stringify(POS_PAYLOAD), 'pos-db.json', NOW);

    // Activa el puente con 5% de comisión hacia Binance Spot (cuenta demo existente)
    let res = useStore.getState().importAresData(parsed, 'pos-db.json');
    // En los datos demo ya existe "Caja 4R3S POS": se reutiliza en vez de duplicarla
    expect(res.createdAccount).toBe(false);
    expect(res.accountName).toBe('Caja 4R3S POS');
    expect(res.imported).toBe(2);
    expect(res.skipped).toBe(0);
    expect(res.newClients).toBe(2);
    expect(res.newProducts).toBe(2);
    expect(res.totalUsd).toBe(17);
    expect(res.feesUsd).toBe(0);
    expect(res.logAdded).toBe(true);

    let state = useStore.getState();
    const imported = state.txns.filter((t) => t.posInvoiceId?.startsWith('ares:'));
    expect(imported).toHaveLength(2);
    expect(imported.every((t) => t.type === 'income' && t.categoryId === 'cat-sales')).toBe(true);
    const caja = state.accounts.find((a) => a.name === 'Caja 4R3S POS')!;
    expect(caja.currency).toBe('USD');
    expect(state.settings.ares.enabled).toBe(true);
    expect(state.settings.ares.accountId).toBe(caja.id);
    expect(state.ares.clients).toHaveLength(2);
    expect(state.ares.products).toHaveLength(2);
    expect(state.ares.imports).toHaveLength(1);

    // Segunda importación del mismo archivo: no duplica
    res = useStore.getState().importAresData(parsed, 'pos-db.json');
    expect(res.imported).toBe(0);
    expect(res.skipped).toBe(2);
    expect(res.logAdded).toBe(false);
    expect(useStore.getState().txns.filter((t) => t.posInvoiceId?.startsWith('ares:'))).toHaveLength(2);

    // Activa comisión 5% del POS hacia Binance Spot e importa nuevas facturas
    state = useStore.getState();
    const binance = state.accounts.find((a) => a.id === 'a-binance')!;
    state.importAresData(parseAresInput(JSON.stringify({ facturas: [{ id: 2001, fecha_iso: '2026-12-22T12:00:00Z', total_usd: 100, cliente_nombre: 'Cliente POS' }] }), 'nuevas.json', NOW), 'nuevas.json');
    // (sin comisión aún)
    expect(useStore.getState().txns.filter((t) => t.posInvoiceId === 'ares:2001')).toHaveLength(1);

    useStore.getState().setAresSettings({ feePercent: 5, feeAccountId: binance.id });
    const res3 = useStore.getState().importAresData(
      parseAresInput(JSON.stringify({ facturas: [{ id: 2002, fecha_iso: '2026-12-22T12:30:00Z', total_usd: 100, cliente_nombre: 'Cliente POS' }] }), 'nuevas2.json', NOW),
      'nuevas2.json',
    );
    expect(res3.imported).toBe(1);
    expect(res3.feesUsd).toBe(5);
    const finalState = useStore.getState();
    const sale = finalState.txns.find((t) => t.posInvoiceId === 'ares:2002')!;
    expect(sale.linkedTxnId).toBeTruthy();
    const fee = finalState.txns.find((t) => t.id === sale.linkedTxnId)!;
    expect(fee.type).toBe('fee');
    expect(fee.movements[0]).toEqual({ sourceId: binance.id, amount: 5 });
    expect(fee.title).toContain('Comisión POS 5%');
  });

  it('funciona sobre una base vacía (primer uso)', async () => {
    const { useStore, buildBlankData } = await mainModule();
    useStore.getState().replaceData(buildBlankData('Luis', NOW));
    const res = useStore.getState().importAresData(
      parseAresInput(JSON.stringify({ facturas: [{ id: 1, fecha_iso: '2026-12-20T12:00:00Z', total_usd: 30, cliente_nombre: 'Ana' }] }), 'f.json', NOW),
      'f.json',
    );
    expect(res.imported).toBe(1);
    expect(res.createdAccount).toBe(true);
    const s = useStore.getState();
    const caja = s.accounts.find((a) => a.name === 'Caja 4R3S POS');
    expect(caja).toBeTruthy();
    expect(caja).toMatchObject({ kind: 'account', currency: 'USD', provider: 'Ares Inventory' });
    expect(s.profiles).toHaveLength(1);
    // La demo no debe haberse tocado en otras pruebas
    expect(buildDemoData('Luis', NOW).profiles).toHaveLength(3);
  });
});
