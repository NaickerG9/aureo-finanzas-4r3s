# Áureo · Finanzas 4R3S

**Áureo** es una app móvil (PWA + Android) de finanzas personales premium, hecha para Venezuela y para el ecosistema **4R3S / Ares Inventory Desktop**.

> Tu dinero, con claridad dorada.

## Qué hace

- **Contabilidad en USD** como base interna (todos los saldos se calculan en USD).
- **Vista de montos** con selector `USD | Bs BCV | Bs Binance` (convierte toda la UI).
- **Tasa BCV** (oficial) + **tasa Binance USDT/VES** (P2P) con actualización, fuente visible y edición manual.
- **Perfiles** (personas/negocios) con saldo consolidado.
- **Cuentas** (banco, efectivo, billetera, cripto, inversión) y **tarjetas** (débito/crédito/prepago/virtual).
- **Movimientos**: gasto, ingreso, transferencia y comisión; filtros, búsqueda, detalle y edición.
- **Comisiones**: reglas (% + fijo), simulador y cobro vinculado a cuenta destino.
- **Presupuestos** mensuales por categoría.
- **Asistente en español**:
  - **Local (0 tokens)**: responde saldos, gastos, presupuestos, comisiones y tarjetas sin internet.
  - **IA opcional**: Gemini, Groq, OpenRouter u Ollama (configurable en Ajustes).
- **Puente 4R3S Inventory / Ares POS**: importa facturas/clientes/productos desde JSON/CSV o archivo puente.
- **Respaldo** JSON, exportación CSV, restauración, modo demo y modo en blanco.
- **PWA offline** (service worker) y proyecto **Android (Capacitor)**.

## Stack

- React 19 + TypeScript + Vite
- Zustand (persistencia local)
- Framer Motion
- React Router (HashRouter)
- Lucide icons
- Capacitor 9 (Android)
- Vitest

## Ejecutar (PWA)

```bash
cd 4R3S
npm install
npm run dev
```

Abrir la URL que muestre Vite (por defecto `http://localhost:5173`).

## Build y preview

```bash
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

## Pruebas

```bash
npm test
```

## Iconos PWA

```bash
npm run icons
```

## Tasas BCV / Binance

- **BCV**: se obtiene desde la web oficial del BCV (misma lógica portada del proyecto POS). En desarrollo Vite usa proxy `/api/bcv`; en web usa fallback/proxy público y, si falla, mantiene la última tasa guardada.
- **Binance**: usa referencia P2P USDT/VES (CriptoYa/Binance/DolarAPI como fallback).
- Puedes **editar tasas manualmente** en Ajustes o en la hoja de tasas.
- Puedes elegir la **valoración** de cuentas en bolívares: BCV o Binance.

## Asistente IA (privacidad)

- El modo **Local** no envía datos a internet y no consume tokens.
- Para IA externa configura proveedor/modelo/API key en **Ajustes → Asistente IA**.
- La API key se guarda **solo en este dispositivo** y **no se incluye** en respaldos JSON.
- Nunca se envían números completos de tarjeta ni CVV.

> Nota: no incluyas API keys en el código ni en el repositorio.

## Puente con 4R3S Inventory (Ares POS)

Áureo puede importar:
- JSON de base POS (`ares_inventory_db` / respaldo con `state` o `data`)
- Exportación de inventario (`products`)
- CSV de clientes (`tipo,documento,nombre`)
- Archivo puente unificado (`kind: "aureo-ares-sync"`)

### Generar archivo puente

```bash
npm run bridge -- --pos .. --out ares-sync.aureo.json
# o explícito:
node scripts/ares-bridge.mjs --pos /ruta/al/POS --db /ruta/ares_inventory_db.json --clients-csv /ruta/data/clientes.csv --out ares-sync.aureo.json
```

El script **no modifica** la carpeta del POS.

### Obtener la base del POS (localStorage)

En Ares Inventory Desktop abre DevTools (F12) → Consola y ejecuta:

```js
copy(localStorage.getItem('ares_inventory_db'))
```

Guarda el contenido como JSON e impórtalo en Áureo (o pásalo al bridge con `--db`).

## Respaldo y datos

- Los datos se guardan localmente en `localStorage` (`aureo-db-v1`).
- **Exportar respaldo**: JSON completo (sin API key del asistente).
- **Exportar CSV**: movimientos.
- **Restaurar respaldo**: reemplaza datos actuales (con vista previa).
- También puedes cargar **datos demo** o **empezar en blanco**.

## PWA / Offline

- Service worker en `public/sw.js` (cache de shell + assets).
- Manifest en `public/manifest.webmanifest`.
- Funciona offline; al volver la conexión puede actualizar tasas.

## Android (Capacitor)

Requisitos (ya usados en este entorno): Java 21 y Android SDK.

```bash
npm run build
npx cap sync android
```

APK debug:
```bash
cd android
JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/opt/android-sdk ANDROID_SDK_ROOT=/opt/android-sdk ./gradlew assembleDebug
```

APK generado (debug): `release/aureo-1.0.0-debug.apk`.

## Micro-actualizaciones (GitHub)

La app incluye un verificador de actualizaciones:
- Consulta `version.json` (misma origen / GitHub raw) y compara con la versión local.
- Si hay una versión nueva, muestra un aviso para actualizar.
- En **Ajustes → Actualizaciones** puedes buscar manualmente.

### Publicar una actualización

1. Sube los cambios a `main`.
2. Actualiza `public/version.json` (sube `version` o `build` y la nota).
3. El workflow de GitHub Pages despliega `dist/` y `version.json`.
4. La app instalada/PWA detecta la nueva versión y ofrece actualizar.

> Configura el repositorio real en `src/lib/updates.ts` (`REMOTE_VERSION_URL`) y en `public/version.json`.

## GitHub Pages (deploy automático)

El workflow `.github/workflows/deploy.yml` compila y publica en GitHub Pages al hacer push a `main`.

Pasos:
1. Crea el repo en GitHub (ej. `aureo-finanzas-4r3s`).
2. Sube este proyecto.
3. En GitHub: **Settings → Pages → Source: GitHub Actions**.
4. Cada push a `main` desplegará la app.

## Estructura

```text
4R3S/
  public/           # manifest, sw, icons, version.json
  src/
    components/     # UI, formularios, sheets
    screens/        # Dashboard, Cuentas, Tarjetas, Movimientos, Comisiones, Ares, Asistente, Ajustes
    lib/            # finanzas, tasas, importación, backup, asistente, updates
    store/          # Zustand
    styles/         # CSS
  scripts/          # generación de iconos, bridge Ares
  android/          # proyecto Capacitor Android
  tests/            # Vitest
  release/          # APK debug
```

## Limitaciones

- APK incluido es **debug** (no firmado para tienda).
- No se validó en dispositivo físico Android en este entorno (sí build + PWA móvil).
- Tasas externas dependen de disponibilidad de BCV/Binance/proxies.
- Datos locales por dispositivo (no hay sync en la nube).
- El asistente IA externo requiere API key propia y conexión.

## Licencia

Uso interno/proyecto 4R3S (define la licencia que prefieras antes de publicar).
