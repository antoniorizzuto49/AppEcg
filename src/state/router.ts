import { useEffect, useState } from 'react';

/**
 * Navigazione sull'ancora dell'URL (#home, #casi, #caso-ptbxl-00178, #ripasso, #esame,
 * #progressi): funziona anche dentro iframe e offline, e il tasto Indietro del telefono
 * torna alla schermata precedente. Solo lettere, cifre e trattini.
 */
export type Route =
  | { name: 'home' }
  | { name: 'casi' }
  | { name: 'caso'; caseId: string }
  | { name: 'ripasso' }
  | { name: 'esame' }
  | { name: 'progressi' };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h.startsWith('caso-') && h.length > 5) return { name: 'caso', caseId: h.slice(5) };
  if (h === 'casi' || h === 'ripasso' || h === 'esame' || h === 'progressi') return { name: h };
  return { name: 'home' };
}

export function hrefOf(r: Route): string {
  return r.name === 'caso' ? `#caso-${r.caseId}` : `#${r.name}`;
}

export function navigate(r: Route) {
  const target = hrefOf(r);
  if (location.hash !== target) location.hash = target;
  window.scrollTo({ top: 0 });
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
