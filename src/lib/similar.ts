import { DIAGNOSIS_OPTIONS, labelOf } from '../data/options';
import type { EcgCase, GradedField } from '../types/ecgCase';
import type { GradeResult } from './grading';

export interface Suggestion {
  /** Perché viene proposto, in una riga. */
  reason: string;
  cases: EcgCase[];
}

const byCloseness = (c: EcgCase) => (a: EcgCase, b: EcgCase) =>
  Math.abs(a.level - c.level) - Math.abs(b.level - c.level) || a.case_id.localeCompare(b.case_id);

/**
 * ECG su cui esercitarsi dopo la correzione:
 *  1. altri casi con la stessa diagnosi (per fissare il quadro);
 *  2. se la diagnosi era sbagliata, casi veri della diagnosi scelta (per confrontarle);
 *  3. per ogni altra voce sbagliata, casi con la stessa risposta attesa su quella voce.
 */
export function similarCases(result: GradeResult, current: EcgCase, all: EcgCase[], report: { diagnosis: string[] }): Suggestion[] {
  const others = all.filter((c) => c.case_id !== current.case_id);
  const seen = new Set<string>();
  const take = (list: EcgCase[], n: number) => {
    const out = list.filter((c) => !seen.has(c.case_id)).slice(0, n);
    out.forEach((c) => seen.add(c.case_id));
    return out;
  };
  const out: Suggestion[] = [];
  const dx = current.answer_key.diagnosis;
  const dxLabel = labelOf(DIAGNOSIS_OPTIONS, dx);

  const same = take(others.filter((c) => c.answer_key.diagnosis === dx).sort(byCloseness(current)), 3);
  if (same.length) out.push({ reason: `Stessa diagnosi: ${dxLabel}`, cases: same });

  const dxField = result.fields.find((f) => f.field === 'diagnosis');
  const allowed = new Set([dx, ...(current.answer_key.diagnosis_accepted ?? []), ...(current.answer_key.diagnosis_also ?? [])]);
  if (dxField && dxField.status !== 'correct') {
    for (const wrong of report.diagnosis.filter((d) => !allowed.has(d))) {
      const picked = take(others.filter((c) => c.answer_key.diagnosis === wrong).sort(byCloseness(current)), 2);
      if (picked.length)
        out.push({
          reason: `Hai risposto "${labelOf(DIAGNOSIS_OPTIONS, wrong)}": confrontala con un caso vero`,
          cases: picked,
        });
    }
  }

  const SAME_ANSWER: Partial<Record<GradedField, (c: EcgCase) => string>> = {
    axis: (c) => c.answer_key.axis,
    pr: (c) => c.answer_key.pr,
    qrs: (c) => c.answer_key.qrs,
    rhythm: (c) => c.answer_key.rhythm,
    st_t: (c) => [...c.answer_key.st_t].sort().join('+'),
  };
  for (const f of result.fields) {
    const key = SAME_ANSWER[f.field];
    if (f.status === 'correct' || !key) continue;
    const want = key(current);
    // Solo se la risposta attesa è "particolare": un asse normale si allena con qualsiasi caso
    if (['normale', 'stretto', 'sinusale'].includes(want)) continue;
    const picked = take(others.filter((c) => key(c) === want && c.answer_key.diagnosis !== dx).sort(byCloseness(current)), 2);
    if (picked.length) out.push({ reason: `Stesso reperto (${f.title}: ${f.expected}), diagnosi diversa`, cases: picked });
  }
  return out;
}
