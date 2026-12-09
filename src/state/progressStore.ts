import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from '../lib/storage';
import { type Progress, STORAGE_KEY, emptyProgress, sanitizeProgress } from '../lib/progress';

/** Stato dei progressi condiviso da tutte le schermate, salvato a ogni modifica. */
let state: Progress = sanitizeProgress(readJson(STORAGE_KEY, emptyProgress()));
const listeners = new Set<() => void>();

export const getProgress = () => state;

export function setProgress(update: (p: Progress) => Progress) {
  state = update(state);
  writeJson(STORAGE_KEY, state);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Un'altra scheda dello stesso browser ha salvato: si ricarica lo stato
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    state = sanitizeProgress(readJson(STORAGE_KEY, emptyProgress()));
    l();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export const useProgress = () => useSyncExternalStore(subscribe, getProgress, getProgress);
