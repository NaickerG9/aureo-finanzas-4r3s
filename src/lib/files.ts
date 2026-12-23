import { Capacitor } from '@capacitor/core';

/**
 * Guarda un archivo de texto en el dispositivo.
 * - Navegador/PWA: descarga directa.
 * - Android/iOS (Capacitor): escribe en caché y abre el menú de compartir.
 */
export async function saveTextFile(
  filename: string,
  content: string,
  mime = 'application/json',
): Promise<'shared' | 'downloaded'> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const written = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: filename,
      text: 'Respaldo de Áureo · Finanzas 4R3S',
      url: written.uri,
      dialogTitle: 'Compartir archivo',
    });
    return 'shared';
  }

  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

/** Vibración corta en nativo (se ignora en web). */
export async function hapticTap(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* sin haptics */
  }
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}
