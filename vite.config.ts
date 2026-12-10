import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Genera dist/sw.js con l'elenco dei file del guscio dell'app (JS, CSS, font, icone).
 * I tracciati non sono in elenco: il service worker li salva alla prima apertura.
 */
function serviceWorker(): Plugin {
  return {
    name: 'appecg-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const extra = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
      const precache = [...new Set(['./', './index.html', ...[...files, ...extra].map((f) => `./${f}`)])];
      const version = createHash('sha256').update(precache.join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync(new URL('./pwa/sw.template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(precache, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Percorsi relativi: l'app funziona anche servita da una sottocartella
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
});
