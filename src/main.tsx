import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/fraunces';
import './styles/index.css';
import App from './App';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA: service worker solo en web de producción (no dentro de la app nativa).
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* la app funciona igual sin caché offline */
    });
  });
}

// La app nativa usa su propia barra de estado (safe area CSS).
if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('is-native');
  // Barra de estado del mismo tono que la app (no negra).
  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#F6F4EF' }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
}
