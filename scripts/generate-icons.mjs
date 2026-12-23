#!/usr/bin/env node
/**
 * Genera los iconos de Áureo (PWA + recursos para Android) a partir de los SVG de resources/.
 * Uso: npm run icons
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'resources');
const pub = path.join(root, 'public');

const jobs = [
  { src: 'icon.svg', out: path.join(pub, 'icon-192.png'), size: 192 },
  { src: 'icon.svg', out: path.join(pub, 'icon-512.png'), size: 512 },
  { src: 'icon-maskable.svg', out: path.join(pub, 'icon-maskable-512.png'), size: 512 },
  { src: 'icon.svg', out: path.join(pub, 'apple-touch-icon.png'), size: 180, flatten: '#141b17' },
  { src: 'icon.svg', out: path.join(res, 'icon.png'), size: 1024 },
  { src: 'icon-maskable.svg', out: path.join(res, 'icon-maskable.png'), size: 1024 },
  // Recursos base para @capacitor/assets o reemplazo manual de mipmaps en android/
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-ldpi.png'), size: 81 },
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-mdpi.png'), size: 108 },
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-hdpi.png'), size: 162 },
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-xhdpi.png'), size: 216 },
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-xxhdpi.png'), size: 324 },
  { src: 'icon-maskable.svg', out: path.join(res, 'android-icon-xxxhdpi.png'), size: 432 },
  { src: 'icon-maskable.svg', out: path.join(res, 'splash-2732x2732.png'), size: 2732, flatten: '#F3EEE5' },
];

await mkdir(pub, { recursive: true });
for (const job of jobs) {
  let img = sharp(path.join(res, job.src), { density: 384 }).resize(job.size, job.size, { fit: 'cover' });
  if (job.flatten) img = img.flatten({ background: job.flatten });
  await img.png({ compressionLevel: 9 }).toFile(job.out);
  console.log(`✓ ${path.relative(root, job.out)} (${job.size}×${job.size})`);
}

// Favicon SVG público a partir del icono principal.
const { copyFile } = await import('node:fs/promises');
await copyFile(path.join(res, 'icon.svg'), path.join(pub, 'favicon.svg'));
console.log('✓ public/favicon.svg');
