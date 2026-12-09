/**
 * Falsi errori: risposte corrette, date in modo diverso dalla chiave, che la correzione
 * non deve penalizzare. Le alternative sono ricavate dal tracciato da
 * pipeline/ptbxl/alternative_answers.py senza guardare la chiave.
 */
import { describe, expect, it } from 'vitest';
import { CASES } from '../data/cases';
import type { UserReport } from '../types/ecgCase';
import alternatives from './__fixtures__/alternative-answers.json';
import { gradeReport } from './grading';

type Alt = { field: keyof UserReport; value: string | string[]; why: string };
const ALT = alternatives as Record<string, Alt[]>;
const FIELD = { rhythm: 'rhythm', heart_rate_bpm: 'heart_rate', axis: 'axis', pr: 'pr', qrs: 'qrs', st_t: 'st_t', diagnosis: 'diagnosis' } as const;

describe.each(CASES.map((c) => [c.case_id, c] as const))('%s', (id, c) => {
  const k = c.answer_key;
  const key: UserReport = {
    rhythm: k.rhythm,
    heart_rate_bpm: String(k.heart_rate_bpm),
    axis: k.axis,
    pr: k.pr,
    qrs: k.qrs,
    st_t: k.st_t,
    diagnosis: [k.diagnosis],
  };
  it('ha risposte alternative da provare', () => expect(ALT[id]?.length).toBeGreaterThan(0));
  for (const a of ALT[id] ?? []) {
    it(`${a.field} = ${JSON.stringify(a.value)} (${a.why}) non è un errore`, () => {
      const r = gradeReport({ ...key, [a.field]: a.value }, c);
      const f = r.fields.find((x) => x.field === FIELD[a.field as keyof typeof FIELD])!;
      expect(f.status).toBe('correct');
    });
  }
});
