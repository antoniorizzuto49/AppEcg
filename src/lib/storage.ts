/**
 * Accesso sicuro a localStorage: in alcuni contesti (navigazione privata, iframe
 * isolati, quota piena) lancia eccezioni. In quel caso i dati restano in memoria
 * per la sessione e l'app continua a funzionare.
 */
const memory = new Map<string, string>();

function ls(): Storage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    const probe = '__appecg_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

let cached: Storage | null | undefined;
const store = () => (cached === undefined ? (cached = ls()) : cached);

/** true se i dati sopravvivono alla chiusura della pagina. */
export const isPersistent = () => store() !== null;

export function readJson<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = store()?.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    raw = memory.get(key) ?? null;
  }
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try {
    store()?.setItem(key, raw);
  } catch {
    // quota piena o accesso negato: resta la copia in memoria
  }
}

export function removeKey(key: string) {
  memory.delete(key);
  try {
    store()?.removeItem(key);
  } catch {
    /* ignorato */
  }
}

/** Solo per i test: dimentica lo stato dello storage rilevato. */
export function _resetStorageForTests() {
  cached = undefined;
  memory.clear();
}
