import { useEffect, useState } from 'react';
import { CASES } from '../data/cases';
import { cachedSignals, downloadSignals, swActive, swSupported } from '../pwa/register';
import { Bar, Card, SectionTitle, btnPrimary } from './ui';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

let deferredPrompt: InstallPrompt | null = null;
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPrompt;
  });

/** Uso offline: installazione dell'app e download di tutti i tracciati. */
export function OfflineCard() {
  const paths = [...new Set(CASES.map((c) => c.signal_file))];
  const [cached, setCached] = useState<number | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [canInstall, setCanInstall] = useState(!!deferredPrompt);
  const active = swActive();

  useEffect(() => {
    if (active) cachedSignals().then(setCached);
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, [active]);

  if (!swSupported())
    return (
      <Card>
        <SectionTitle>Uso offline</SectionTitle>
        <p className="text-sm text-slate-600">In questa anteprima l'uso offline non è disponibile. Lo è aprendo l'app dal suo sito e aggiungendola alla schermata Home.</p>
      </Card>
    );

  const all = cached !== null && cached >= paths.length;
  return (
    <Card>
      <SectionTitle>Uso offline</SectionTitle>
      {!active ? (
        <p className="text-sm text-slate-600">L'app si sta preparando per l'uso offline: ricarica la pagina tra qualche secondo.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            L'app funziona anche senza rete. I tracciati aperti almeno una volta restano sul telefono
            {cached !== null && ` (${Math.min(cached, paths.length)} su ${paths.length})`}; puoi scaricarli tutti ora, circa 19 MB.
          </p>
          {progress !== null && progress < paths.length ? (
            <div className="mt-3 flex items-center gap-3">
              <Bar value={progress / paths.length} label="Download dei tracciati" />
              <span className="shrink-0 text-sm tabular-nums text-slate-600">
                {progress}/{paths.length}
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={all}
              onClick={async () => {
                setProgress(0);
                await downloadSignals(paths, setProgress);
                setCached(await cachedSignals());
              }}
              className={`${btnPrimary} mt-3 w-full sm:w-auto`}
            >
              {all ? 'Tutti i casi sono disponibili offline' : 'Scarica tutti i casi'}
            </button>
          )}
        </>
      )}
      {canInstall && (
        <button
          type="button"
          onClick={async () => {
            await deferredPrompt?.prompt();
            deferredPrompt = null;
            setCanInstall(false);
          }}
          className="mt-3 block text-sm font-semibold text-brand-700 underline"
        >
          Installa l'app sul dispositivo
        </button>
      )}
      <p className="mt-3 text-xs text-slate-500">Su iPhone: tasto Condividi, poi "Aggiungi alla schermata Home".</p>
    </Card>
  );
}
