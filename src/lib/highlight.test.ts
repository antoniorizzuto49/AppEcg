import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CASES } from '../data/cases';
import { detectBeats } from './beats';
import { EMPTY_REPORT, gradeReport } from './grading';
import { highlightsFor, parseLeads } from './highlight';
import { similarCases } from './similar';

describe('parseLeads', () => {
  it('riconosce derivazioni singole, intervalli e striscia del ritmo', () => {
    expect(parseLeads(['II (striscia del ritmo)', 'V1-V3', 'aVL', 'III'])).toEqual({
      leads: ['II', 'III', 'aVL', 'V1', 'V2', 'V3'],
      strip: true,
    });
  });
});

describe('evidenziazione degli errori', () => {
  it('un referto vuoto evidenzia almeno una zona per ogni voce', () => {
    for (const c of CASES) {
      const hl = highlightsFor(gradeReport(EMPTY_REPORT, c), c);
      expect(hl).toHaveLength(7);
      for (const h of hl) expect(h.leads.length > 0 || h.strip, `${c.case_id} ${h.field}`).toBe(true);
    }
  });
  it('STEMI anteriore: ST-T indica le precordiali con ST sopraslivellato', () => {
    const c = CASES.find((x) => x.case_id === 'ptbxl-19067')!;
    const st = highlightsFor(gradeReport(EMPTY_REPORT, c), c).find((h) => h.field === 'st_t')!;
    expect(st.leads).toEqual(expect.arrayContaining(['V2', 'V3']));
    expect(st.stUp).toEqual(expect.arrayContaining(['V2', 'V3']));
  });
});

describe('conteggio dei QRS', () => {
  it('su ogni tracciato il numero di battiti è coerente con la frequenza attesa', () => {
    for (const c of CASES) {
      const s = JSON.parse(readFileSync(`public/${c.signal_file}`, 'utf8'));
      const n = detectBeats(s.signals.II, s.sampling_rate).length;
      const expected = (c.answer_key.heart_rate_bpm * s.duration_s) / 60;
      expect(Math.abs(n - expected), `${c.case_id}: ${n} battiti, attesi ~${expected.toFixed(1)}`).toBeLessThanOrEqual(2);
    }
  });
});

describe('ECG simili', () => {
  it('propone casi con la stessa diagnosi, senza il caso corrente', () => {
    const c = CASES.find((x) => x.answer_key.diagnosis === 'AFIB')!;
    const sug = similarCases(gradeReport(EMPTY_REPORT, c), c, CASES, EMPTY_REPORT);
    expect(sug[0].cases.length).toBeGreaterThan(0);
    for (const s of sug) for (const x of s.cases) expect(x.case_id).not.toBe(c.case_id);
    expect(sug[0].cases.every((x) => x.answer_key.diagnosis === 'AFIB')).toBe(true);
  });
  it('se la diagnosi è sbagliata propone casi della diagnosi scelta', () => {
    const c = CASES.find((x) => x.answer_key.diagnosis === 'AFLT')!;
    const report = { ...EMPTY_REPORT, diagnosis: ['AFIB'] };
    const sug = similarCases(gradeReport(report, c), c, CASES, report);
    expect(sug.some((s) => s.cases.some((x) => x.answer_key.diagnosis === 'AFIB'))).toBe(true);
  });
});
