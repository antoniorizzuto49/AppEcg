import {
  AXIS_OPTIONS,
  DIAGNOSIS_OPTIONS,
  PR_OPTIONS,
  QRS_OPTIONS,
  RHYTHM_OPTIONS,
  ST_T_OPTIONS,
  labelOf,
} from '../data/options';
import type { EcgCase, GradedField, UserReport } from '../types/ecgCase';

export type FieldStatus = 'correct' | 'partial' | 'wrong' | 'missing';

export interface FieldResult {
  field: GradedField;
  title: string;
  status: FieldStatus;
  userAnswer: string;
  expected: string;
  explanation: string;
  /** Id delle fonti bibliografiche (src/data/references.ts). */
  sources?: string[];
}

export interface GradeResult {
  fields: FieldResult[];
  /** Punteggio 0-100: corretto = 1, parziale = 0,5, errato o vuoto = 0. */
  score: number;
}

export const EMPTY_REPORT: UserReport = {
  rhythm: '',
  heart_rate_bpm: '',
  axis: '',
  pr: '',
  qrs: '',
  st_t: [],
  diagnosis: '',
};

const TITLES: Record<GradedField, string> = {
  rhythm: 'Ritmo',
  heart_rate: 'Frequenza cardiaca',
  axis: 'Asse elettrico',
  pr: 'Intervallo PR',
  qrs: 'Complesso QRS',
  st_t: 'Ripolarizzazione / ST-T',
  diagnosis: 'Conclusione diagnostica',
};

const DEFAULT_HR_TOLERANCE_PCT = 10;

/** Confronta il referto dello studente con la chiave del caso, voce per voce. */
export function gradeReport(report: UserReport, ecgCase: EcgCase): GradeResult {
  const key = ecgCase.answer_key;
  const fb = ecgCase.field_feedback;

  const single = (
    field: GradedField,
    user: string,
    expected: string,
    options: { value: string; label: string }[],
    accepted: string[] = [],
  ): FieldResult => ({
    field,
    title: TITLES[field],
    status: !user ? 'missing' : user === expected || accepted.includes(user) ? 'correct' : 'wrong',
    userAnswer: user ? labelOf(options, user) : '—',
    expected: [expected, ...accepted].map((v) => labelOf(options, v)).join(' oppure '),
    explanation: fb[field],
  });

  const fields: FieldResult[] = [
    single('rhythm', report.rhythm, key.rhythm, RHYTHM_OPTIONS),
    gradeHeartRate(report.heart_rate_bpm, key.heart_rate_bpm, key.heart_rate_tolerance_pct, fb.heart_rate),
    single('axis', report.axis, key.axis, AXIS_OPTIONS, key.axis_accepted),
    single('pr', report.pr, key.pr, PR_OPTIONS, key.pr_accepted),
    single('qrs', report.qrs, key.qrs, QRS_OPTIONS),
    gradeStT(report.st_t, key.st_t, fb.st_t, key.st_t_accepted),
    gradeDiagnosis(report.diagnosis, key.diagnosis, key.diagnosis_accepted ?? [], fb.diagnosis),
  ].map((f) => ({ ...f, sources: ecgCase.field_sources?.[f.field] ?? [] }));

  const points = fields.reduce((acc, f) => acc + (f.status === 'correct' ? 1 : f.status === 'partial' ? 0.5 : 0), 0);
  return { fields, score: Math.round((points / fields.length) * 100) };
}

/**
 * Frequenza: corretta entro la tolleranza (default ±10%), "parziale" fino al
 * doppio della tolleranza. Le stime a occhio (regola dei 300, conteggio dei
 * complessi in 10 s) ricadono di solito nella fascia corretta.
 */
export function gradeHeartRate(
  raw: string,
  expected: number,
  tolerancePct = DEFAULT_HR_TOLERANCE_PCT,
  explanation = '',
): FieldResult {
  const value = Number(raw);
  const base = { field: 'heart_rate' as const, title: TITLES.heart_rate, expected: `${expected} bpm`, explanation };
  if (raw.trim() === '' || !Number.isFinite(value) || value <= 0) {
    return { ...base, status: 'missing', userAnswer: '—' };
  }
  const errPct = (Math.abs(value - expected) / expected) * 100;
  const status: FieldStatus = errPct <= tolerancePct ? 'correct' : errPct <= tolerancePct * 2 ? 'partial' : 'wrong';
  return { ...base, status, userAnswer: `${value} bpm` };
}

/**
 * ST-T è una scelta multipla: tutte le alterazioni giuste = corretto,
 * almeno una giusta e nessuna inventata (o viceversa) = parziale.
 */
export function gradeStT(user: string[], expected: string[], explanation = '', accepted: string[][] = []): FieldResult {
  const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const u = new Set(user);
  const e = new Set(expected);
  const hits = [...u].filter((x) => e.has(x)).length;
  const extra = u.size - hits;
  let status: FieldStatus;
  if (u.size === 0) status = 'missing';
  else if ((hits === e.size && extra === 0) || accepted.some((alt) => sameSet(user, alt))) status = 'correct';
  else if (hits > 0) status = 'partial';
  else status = 'wrong';
  const fmt = (arr: string[]) => (arr.length ? arr.map((v) => labelOf(ST_T_OPTIONS, v)).join(', ') : '—');
  return {
    field: 'st_t',
    title: TITLES.st_t,
    status,
    userAnswer: fmt(user),
    expected: fmt(expected),
    explanation,
  };
}

export function gradeDiagnosis(user: string, expected: string, accepted: string[], explanation = ''): FieldResult {
  const ok = user === expected || accepted.includes(user);
  return {
    field: 'diagnosis',
    title: TITLES.diagnosis,
    status: !user ? 'missing' : ok ? 'correct' : 'wrong',
    userAnswer: user ? labelOf(DIAGNOSIS_OPTIONS, user) : '—',
    expected: labelOf(DIAGNOSIS_OPTIONS, expected),
    explanation,
  };
}
