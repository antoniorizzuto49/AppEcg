import type { EcgCase } from '../types/ecgCase';

/**
 * ECG "tipico" di una diagnosi, da affiancare al caso dopo un errore.
 * Si preferisce il quadro più pulito:
 *  1. casi revisionati da un cardiologo;
 *  2. nessuna altra diagnosi vera nello stesso tracciato (`diagnosis_also` vuoto);
 *  3. etichetta PTB-XL più sicura (likelihood del codice);
 *  4. livello più basso (il quadro da manuale), poi id per avere sempre lo stesso.
 */
export function typicalCase(code: string, cases: EcgCase[], excludeId?: string): EcgCase | null {
  const pool = cases.filter((c) => c.answer_key.diagnosis === code && c.case_id !== excludeId);
  if (!pool.length) return null;
  const score = (c: EcgCase) => [
    c.review.status === 'revisionato' ? 0 : 1,
    c.answer_key.diagnosis_also?.length ? 1 : 0,
    -(c.ptbxl.scp_codes[code] ?? 0),
    c.level,
  ];
  return [...pool].sort((a, b) => {
    const sa = score(a);
    const sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] - sb[i];
    return a.case_id.localeCompare(b.case_id);
  })[0];
}

/** Codici di diagnosi accettati come risposta giusta per un caso. */
export const acceptedDiagnoses = (c: EcgCase) =>
  new Set([c.answer_key.diagnosis, ...(c.answer_key.diagnosis_accepted ?? []), ...(c.answer_key.diagnosis_also ?? [])]);

/**
 * Confronti utili dopo la correzione: la diagnosi giusta, se l'utente ha sbagliato,
 * e le diagnosi sbagliate scelte dall'utente (per vedere la differenza).
 */
export function comparisonTargets(c: EcgCase, picked: string[], cases: EcgCase[]) {
  const ok = acceptedDiagnoses(c);
  const out: { code: string; kind: 'giusta' | 'tua'; typical: EcgCase }[] = [];
  const right = typicalCase(c.answer_key.diagnosis, cases, c.case_id);
  if (right) out.push({ code: c.answer_key.diagnosis, kind: 'giusta', typical: right });
  for (const code of picked.filter((d) => !ok.has(d))) {
    const t = typicalCase(code, cases, c.case_id);
    if (t) out.push({ code, kind: 'tua', typical: t });
  }
  return out;
}
