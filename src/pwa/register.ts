/**
 * Service worker per l'uso offline. Si registra solo nella build di produzione e
 * dove il browser lo consente (in un iframe isolato, ad esempio, non è disponibile:
 * l'app funziona comunque, solo senza offline).
 */
export const SIGNAL_CACHE = 'appecg-signals-v1';

export function swSupported(): boolean {
  try {
    return 'serviceWorker' in navigator && window.isSecureContext;
  } catch {
    return false;
  }
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !swSupported()) return;
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
    } catch {
      /* non disponibile in questo contesto */
    }
  });
}

/** true se un service worker controlla già la pagina (offline attivo). */
export function swActive(): boolean {
  try {
    return swSupported() && !!navigator.serviceWorker.controller;
  } catch {
    return false;
  }
}

/** Quanti tracciati sono già salvati per l'uso offline. */
export async function cachedSignals(): Promise<number> {
  try {
    const cache = await caches.open(SIGNAL_CACHE);
    return (await cache.keys()).length;
  } catch {
    return 0;
  }
}

/** Scarica tutti i tracciati (il service worker li conserva), con avanzamento. */
export async function downloadSignals(paths: string[], onProgress: (done: number) => void) {
  let done = 0;
  const queue = [...paths];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}${p}`);
        if (r.ok) await r.arrayBuffer();
      } catch {
        /* riprova la prossima volta */
      }
      onProgress(++done);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}
