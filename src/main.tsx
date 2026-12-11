import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const isAndroidNativeShell =
  typeof window !== 'undefined' && Boolean((window as { SalatNative?: unknown }).SalatNative);

if (typeof window !== 'undefined' && !isAndroidNativeShell && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('pwa-offline-ready'));
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>
);
