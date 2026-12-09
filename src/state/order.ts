import { useMemo } from 'react';
import { CASES } from '../data/cases';
import { practiceOrder } from '../lib/order';
import { readJson, writeJson } from '../lib/storage';

const KEY = 'appecg.order.v1';

/** Seme dell'ordine dei casi, scelto al primo avvio e poi fisso su questo dispositivo. */
function seed(): number {
  const saved = readJson<number | null>(KEY, null);
  if (typeof saved === 'number' && Number.isFinite(saved)) return saved;
  const s = Math.floor(Math.random() * 2 ** 31);
  writeJson(KEY, s);
  return s;
}

const SEED = seed();
export const ORDERED_CASES = practiceOrder(CASES, SEED);
const NUMBER = new Map(ORDERED_CASES.map((c, i) => [c.case_id, i + 1]));
/** Numero del caso nell'ordine di questo dispositivo (1…N). */
export const caseNumber = (id: string) => NUMBER.get(id) ?? 0;

export const useOrderedCases = () => useMemo(() => ORDERED_CASES, []);
