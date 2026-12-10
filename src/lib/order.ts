import type { EcgCase } from '../types/ecgCase';
import { rng } from './exam';

/**
 * Ordine dei casi senza indizi: mescolato con un seme proprio del dispositivo, così due casi
 * consecutivi non hanno di solito la stessa diagnosi e la posizione non dice nulla
 * (nei dati i casi sono raggruppati per livello e quindi per diagnosi).
 */
export function practiceOrder(cases: EcgCase[], seed: number): EcgCase[] {
  const random = rng(seed);
  const pool = [...cases].sort((a, b) => a.case_id.localeCompare(b.case_id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  // Nessuna diagnosi uguale di fila: si prende il primo caso, nell'ordine mescolato, con
  // diagnosi diversa dal precedente; se una diagnosi supera la metà dei casi rimasti va
  // messa subito, altrimenti in fondo resterebbero solo casi uguali.
  const left = new Map<string, number>();
  for (const c of pool) left.set(c.answer_key.diagnosis, (left.get(c.answer_key.diagnosis) ?? 0) + 1);
  const out: EcgCase[] = [];
  while (pool.length) {
    const prev = out.at(-1)?.answer_key.diagnosis;
    let forced: string | undefined;
    for (const [dx, n] of left) if (dx !== prev && n > pool.length / 2) forced = dx;
    let idx = pool.findIndex((c) => (forced ? c.answer_key.diagnosis === forced : c.answer_key.diagnosis !== prev));
    if (idx < 0) idx = 0; // impossibile evitarlo: restano solo casi con la stessa diagnosi
    const [c] = pool.splice(idx, 1);
    left.set(c.answer_key.diagnosis, left.get(c.answer_key.diagnosis)! - 1);
    out.push(c);
  }
  return out;
}

/** Etichetta neutra di un caso prima della risposta: solo sesso ed età. */
export const anonLabel = (c: EcgCase) => `${c.clinical_vignette.sex === 'F' ? 'Donna' : 'Uomo'}, ${c.clinical_vignette.age} anni`;
