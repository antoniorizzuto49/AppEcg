import { useEffect, useState } from 'react';
import type { EcgSignal } from '../types/ecgCase';

/** Carica il JSON del segnale da public/, annullando la richiesta se il caso cambia. */
export function useSignal(path: string) {
  const [state, setState] = useState<{ signal: EcgSignal | null; loading: boolean; error: string | null }>({
    signal: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ signal: null, loading: true, error: null });
    fetch(`${import.meta.env.BASE_URL}${path}`, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<EcgSignal>;
      })
      .then((signal) => setState({ signal, loading: false, error: null }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ signal: null, loading: false, error: `Impossibile caricare il tracciato (${String(e)})` });
      });
    return () => ctrl.abort();
  }, [path]);

  return state;
}
