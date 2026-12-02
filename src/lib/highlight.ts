import type { EcgCase, GradedField, LeadName } from '../types/ecgCase';
import type { FieldResult, GradeResult } from './grading';

/** Zona del tracciato da evidenziare dopo la correzione di una voce. */
export interface Highlight {
  field: GradedField;
  label: string;
  tone: 'wrong' | 'partial';
  /** Derivazioni del 3×4 da evidenziare. */
  leads: LeadName[];
  /** Evidenzia anche la striscia del ritmo (DII lunga). */
  strip: boolean;
  /** Numera i QRS sulla striscia (per contare la frequenza). */
  beats?: boolean;
  /** Derivazioni con ST sopra o sotto la linea isoelettrica (frecce sul tracciato). */
  stUp?: LeadName[];
  stDown?: LeadName[];
}

const SHORT: Record<GradedField, string> = {
  rhythm: 'Ritmo',
  heart_rate: 'Frequenza',
  axis: 'Asse',
  pr: 'PR',
  qrs: 'QRS',
  st_t: 'ST-T',
  diagnosis: 'Diagnosi',
};

const ALL: LeadName[] = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

/**
 * Estrae le derivazioni da testi come "V1-V4", "II (striscia del ritmo)", "I e aVL".
 * Restituisce anche se il testo cita la striscia del ritmo.
 */
export function parseLeads(texts: string[]): { leads: LeadName[]; strip: boolean } {
  const found = new Set<LeadName>();
  let strip = false;
  for (const t of texts) {
    if (/striscia|ritmo/i.test(t)) strip = true;
    for (const m of t.matchAll(/\b(aVR|aVL|aVF|V[1-6]|III|II|I)\b(?:\s*-\s*(V[1-6]))?/g)) {
      const a = m[1] as LeadName;
      if (m[2] && a.startsWith('V')) {
        for (let n = Number(a[1]); n <= Number(m[2][1]); n++) found.add(`V${n}` as LeadName);
      } else found.add(a);
    }
  }
  return { leads: ALL.filter((l) => found.has(l)), strip };
}

/** Dove guardare per una voce del referto, indipendentemente dall'esito. */
export function highlightFor(f: Pick<FieldResult, 'field' | 'status'>, c: EcgCase): Highlight {
  const fl = c.field_leads ?? {};
  const inspect = parseLeads(c.didactic_explanation.leads_to_inspect);
  const base = { field: f.field, label: SHORT[f.field], tone: f.status === 'partial' ? 'partial' : 'wrong' } as const;
  switch (f.field) {
    case 'rhythm':
      return { ...base, leads: ['II', 'V1'], strip: true };
    case 'heart_rate':
      return { ...base, leads: [], strip: true, beats: true };
    case 'pr':
      return { ...base, leads: ['II'], strip: true };
    case 'axis':
      return { ...base, leads: fl.axis ?? ['I', 'II', 'aVF'], strip: false };
    case 'qrs':
      return { ...base, leads: fl.qrs ?? ['V1', 'V6'], strip: false };
    case 'st_t': {
      const shifted = fl.st_t?.length ? fl.st_t : null;
      return { ...base, leads: shifted ?? inspect.leads, strip: false, stUp: fl.st_up, stDown: fl.st_down };
    }
    case 'diagnosis':
      return { ...base, leads: fl.diagnosis ?? inspect.leads, strip: inspect.strip, stUp: fl.st_up, stDown: fl.st_down };
  }
}

/** Evidenziazioni per tutte le voci non corrette. */
export function highlightsFor(result: GradeResult, c: EcgCase): Highlight[] {
  return result.fields.filter((f) => f.status !== 'correct').map((f) => highlightFor(f, c));
}
