#!/usr/bin/env node
/**
 * Puente 4R3S Inventory (Ares Inventory Desktop / POS) → Áureo.
 *
 * Recopila la base local del POS (`ares_inventory_db`), un respaldo JSON y el
 * CSV de clientes (`data/clientes.csv`) SIN modificar nada en la carpeta del POS,
 * y genera un archivo unificado que puedes importar en Áureo → 4R3S Inventory.
 *
 * Uso:
 *   npm run bridge -- --pos ../ --out ares-sync.aureo.json
 *   npm run bridge -- --pos /ruta/al/pos --db /ruta/ares_inventory_db.json --clients-csv /ruta/data/clientes.csv
 *
 * El archivo de salida tiene la forma:
 *   { kind: 'aureo-ares-sync', version: 1, generatedAt, source: {...}, counts: {...},
 *     aureo: { facturas: [...], clientes: [...], products: [...] } }
 */
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultPos = path.resolve(root, '..');

function parseArgs(argv) {
  const args = { pos: null, db: null, clientsCsv: null, out: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') args.help = true;
    else if (a === '--pos') args.pos = argv[++i];
    else if (a.startsWith('--pos=')) args.pos = a.slice(6);
    else if (a === '--db') args.db = argv[++i];
    else if (a.startsWith('--db=')) args.db = a.slice(5);
    else if (a === '--clients-csv') args.clientsCsv = argv[++i];
    else if (a.startsWith('--clients-csv=')) args.clientsCsv = a.slice(14);
    else if (a === '--out') args.out = argv[++i];
    else if (a.startsWith('--out=')) args.out = a.slice(6);
    else if (!a.startsWith('-') && !args.pos) args.pos = a;
    else {
      console.error(`Opción no reconocida: ${a}`);
      process.exit(2);
    }
  }
  return args;
}

function usage() {
  console.log(`
Puente 4R3S Inventory → Áureo

Opciones:
  --pos <carpeta>        Carpeta del POS (por defecto: ${defaultPos})
  --db <archivo.json>    Respaldo JSON del POS (por defecto se busca automáticamente)
  --clients-csv <file>   CSV de clientes (por defecto: <pos>/data/clientes.csv)
  --out <archivo.json>   Archivo unificado de salida (por defecto: ares-sync.aureo.json)
  -h, --help             Muestra esta ayuda

El POS guarda su base en localStorage con la clave "ares_inventory_db".
Para obtenerla: en la ventana de Ares Inventory Desktop abre las herramientas
de desarrollo (F12 / Ctrl+Shift+I) → Consola y ejecuta:

  copy(localStorage.getItem('ares_inventory_db'))

Luego pega el resultado en un archivo (p. ej. ares_inventory_db.json) y pásalo con --db.
Alternativamente, Áureo puede importar directamente el JSON o el CSV sin este puente.
`.trimStart());
}

const isDict = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Busca la base del POS dentro de las distintas formas de respaldo/exportación. */
function extractDb(obj) {
  if (!isDict(obj)) return null;
  const direct = isDict(obj.state) ? obj.state : isDict(obj.data) ? obj.data : obj;
  const scope = isDict(obj.aureo) ? obj.aureo : direct;
  const pick = (...keys) => {
    for (const src of [scope, direct, obj]) {
      for (const k of keys) {
        if (Array.isArray(src?.[k])) return src[k];
      }
    }
    return [];
  };
  return {
    facturas: pick('facturas', 'invoices'),
    clientes: pick('clientes', 'clients'),
    products: pick('products', 'productos'),
  };
}

function parseClientsCsv(text) {
  const clients = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const sep = line.includes(';') && !line.includes(',') ? ';' : ',';
    const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 3) continue;
    const [tipo, documento, ...rest] = cols;
    const nombre = rest.join(', ').trim();
    if (tipo.toLowerCase() === 'tipo' && documento.toLowerCase() === 'documento') continue;
    if (!documento && !nombre) continue;
    clients.push({ tipo: (tipo || 'V').toUpperCase().slice(0, 2), documento: documento.trim(), nombre: nombre || 'Cliente sin nombre' });
  }
  return clients;
}

function dedupeClients(list) {
  const seen = new Set();
  const out = [];
  for (const c of list) {
    const key = `${String(c.tipo ?? '').toUpperCase()}|${String(c.documento ?? '').trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

async function readJson(file) {
  const text = await readFile(file, 'utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`El archivo ${file} no contiene JSON válido.`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const posDir = path.resolve(args.pos ?? defaultPos);
  const dbCandidates = args.db
    ? [path.resolve(args.db)]
    : [
        path.join(posDir, 'data', 'ares_inventory_db.json'),
        path.join(posDir, 'data', 'ares-inventory-db.json'),
        path.join(posDir, 'ares_inventory_db.json'),
        path.join(posDir, 'ares-backup.json'),
        path.join(posDir, 'data', 'ares-backup.json'),
        path.join(posDir, 'backup.json'),
        path.join(posDir, 'data', 'backup.json'),
      ];
  const dbFile = dbCandidates.find((f) => existsSync(f)) ?? null;

  if (args.db && !dbFile) {
    console.error(`✗ No se encontró el archivo --db: ${path.resolve(args.db)}`);
    process.exit(1);
  }

  const csvFile = args.clientsCsv
    ? path.resolve(args.clientsCsv)
    : path.join(posDir, 'data', 'clientes.csv');
  const hasCsv = existsSync(csvFile);
  if (args.clientsCsv && !hasCsv) {
    console.error(`✗ No se encontró el archivo --clients-csv: ${path.resolve(args.clientsCsv)}`);
    process.exit(1);
  }

  let facturas = [];
  let products = [];
  let clientes = [];
  if (dbFile) {
    const raw = await readJson(dbFile);
    const extracted = extractDb(raw);
    if (!extracted) throw new Error('El respaldo del POS no tiene una estructura reconocible.');
    facturas = extracted.facturas;
    products = extracted.products;
    clientes = extracted.clientes;
  }
  if (hasCsv) {
    const csv = parseClientsCsv(await readFile(csvFile, 'utf8'));
    // Los clientes del CSV completan a los que ya vengan en la base local.
    clientes = dedupeClients([...clientes, ...csv]);
  }

  if (!dbFile && !hasCsv) {
    console.error('✗ No se encontraron datos del POS.');
    console.error(`  Busqué la base en: ${dbCandidates.map((f) => path.relative(process.cwd(), f) || '.').join(', ')}`);
    console.error(`  Y el CSV en: ${csvFile}`);
    console.error('  Usa --db <archivo.json> y/o --clients-csv <archivo.csv>. Consulta --help.');
    process.exit(1);
  }
  if (!facturas.length && !products.length && !clientes.length) {
    console.error('✗ Los archivos encontrados no contienen facturas, productos ni clientes.');
    process.exit(1);
  }

  const outFile = path.resolve(args.out ?? path.join(root, 'ares-sync.aureo.json'));
  const payload = {
    kind: 'aureo-ares-sync',
    version: 1,
    generatedAt: new Date().toISOString(),
    generator: 'aureo-ares-bridge/1.0.0',
    source: {
      posDir,
      dbFile: dbFile ? path.relative(posDir, dbFile) || path.basename(dbFile) : null,
      clientsCsv: hasCsv ? path.relative(posDir, csvFile) || path.basename(csvFile) : null,
    },
    counts: {
      facturas: facturas.length,
      clientes: clientes.length,
      products: products.length,
    },
    aureo: { facturas, clientes, products },
  };

  await writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const fmt = (n) => new Intl.NumberFormat('es-VE').format(n);
  console.log('✓ Puente 4R3S Inventory → Áureo listo');
  console.log(`  Base del POS : ${dbFile ? path.relative(process.cwd(), dbFile) : '(no encontrada; solo CSV)'}`);
  console.log(`  Clientes CSV : ${hasCsv ? path.relative(process.cwd(), csvFile) : '(no encontrado)'}`);
  console.log(`  Facturas     : ${fmt(facturas.length)}`);
  console.log(`  Productos    : ${fmt(products.length)}`);
  console.log(`  Clientes     : ${fmt(clientes.length)}`);
  console.log(`  Salida       : ${outFile}`);
  console.log('\nImporta ese archivo en Áureo → 4R3S Inventory → Importar.');
  console.log('Las facturas ya importadas se omiten (sin duplicados).');
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
