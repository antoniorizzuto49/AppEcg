import type { EcgCase } from '../../types/ecgCase';

/**
 * Elenco dei casi, in ordine di livello.
 *  - Casi scritti a mano: JSON in questa cartella.
 *  - Casi generati dai modelli per diagnosi: cartella generated/, prodotti da
 *    pipeline/ptbxl/generate_cases.py (non modificarli a mano: si rigenerano).
 */
const handwritten = import.meta.glob<EcgCase>('./*.json', { eager: true, import: 'default' });
const generated = import.meta.glob<EcgCase>('./generated/*.json', { eager: true, import: 'default' });

const isGenerated = (c: EcgCase) => c.case_id in GENERATED_IDS;
const GENERATED_IDS: Record<string, true> = Object.fromEntries(Object.values(generated).map((c) => [c.case_id, true]));

export const CASES: EcgCase[] = [...Object.values(handwritten), ...Object.values(generated)].sort(
  (a, b) => a.level - b.level || Number(isGenerated(a)) - Number(isGenerated(b)) || a.case_id.localeCompare(b.case_id),
);

/** Argomenti (categorie) nell'ordine in cui compaiono per livello. */
export const CATEGORIES: string[] = [...new Set(CASES.map((c) => c.category))];
