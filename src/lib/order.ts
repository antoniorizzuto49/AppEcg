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
  // Evita, dove si può, due diagnosi uguali di fila: scambia con il primo caso diverso più avanti
  for (let i = 1; i < pool.length; i++) {
    if (pool[i].answer_key.diagnosis !== pool[i - 1].answer_key.diagnosis) continue;
    const k = pool.findIndex((c, idx) => idx > i && c.answer_key.diagnosis !== pool[i - 1].answer_key.diagnosis);
    if (k > 0) [pool[i], pool[k]] = [pool[k], pool[i]];
  }
  return pool;
}

/** Etichetta neutra di un caso prima della risposta: solo sesso ed età. */
export const anonLabel = (c: EcgCase) => `${c.clinical_vignette.sex === 'F' ? 'Donna' : 'Uomo'}, ${c.clinical_vignette.age} anni`;
