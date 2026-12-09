import { describe, expect, it } from 'vitest';
import { CASES } from '../data/cases';
import { DIAGNOSIS_OPTIONS } from '../data/options';
import { REFERENCES, caseLicenseSummary } from '../data/references';
import { EMPTY_REPORT, gradeDiagnosis, gradeHeartRate, gradeReport, gradeStT } from './grading';

describe('gradeHeartRate', () => {
  it('accetta valori entro ±10%', () => {
    expect(gradeHeartRate('75', 72).status).toBe('correct');
    expect(gradeHeartRate('65', 72).status).toBe('correct');
  });
  it('dà parziale tra 10% e 20%', () => {
    expect(gradeHeartRate('84', 72).status).toBe('partial');
  });
  it('dà errato oltre il 20%', () => {
    expect(gradeHeartRate('120', 72).status).toBe('wrong');
  });
  it('segnala campo vuoto o non valido', () => {
    expect(gradeHeartRate('', 72).status).toBe('missing');
    expect(gradeHeartRate('abc', 72).status).toBe('missing');
  });
});

describe('casi segnalati come "giusti ma corretti come sbagliati"', () => {
  it('frequenza: contare 7 QRS in 10 s (42 bpm) su 47 bpm misurati è corretto', () => {
    expect(gradeHeartRate('42', 47).status).toBe('correct');
    expect(gradeHeartRate('54', 48).status).toBe('correct');
  });
  it('diagnosi: BAV I con bradicardia, indicarle entrambe è corretto', () => {
    expect(gradeDiagnosis(['1AVB', 'SBRAD'], '1AVB', [], '', ['SBRAD']).status).toBe('correct');
    expect(gradeDiagnosis(['SBRAD'], '1AVB', [], '', ['SBRAD']).status).toBe('partial');
    expect(gradeDiagnosis(['AFIB'], '1AVB', [], '', ['SBRAD']).status).toBe('wrong');
    expect(gradeDiagnosis(['1AVB', 'AFIB'], '1AVB', [], '', ['SBRAD']).status).toBe('partial');
  });
  it('ST-T nel blocco di branca sinistra: il solo sopraslivellamento V1-V3 è accettato', () => {
    const c = CASES.find((x) => x.answer_key.diagnosis === 'CLBBB')!;
    const r = gradeReport({ ...EMPTY_REPORT, st_t: ['sopra_st'] }, c);
    expect(r.fields.find((f) => f.field === 'st_t')!.status).toBe('correct');
  });
  it('asse: nessun caso mostra un angolo fuori da -180°..+180°', () => {
    for (const c of CASES) if (c.measurements) expect(Math.abs(c.measurements.qrs_axis_deg), c.case_id).toBeLessThanOrEqual(180);
  });
  it('ipertrofia con pattern da sovraccarico: "Normale" non è accettato, le T negative sì', () => {
    const c = CASES.find((x) => x.answer_key.diagnosis === 'LVH' && x.answer_key.st_t.includes('inversione_t'));
    if (!c) return;
    const st = (v: ReturnType<typeof gradeReport>) => v.fields.find((f) => f.field === 'st_t')!.status;
    expect(st(gradeReport({ ...EMPTY_REPORT, st_t: ['normale'] }, c))).toBe('wrong');
    expect(st(gradeReport({ ...EMPTY_REPORT, st_t: ['inversione_t'] }, c))).toBe('correct');
  });
});

describe('gradeStT', () => {
  it('corretto solo con tutte e sole le alterazioni attese', () => {
    expect(gradeStT(['sopra_st', 'sotto_st'], ['sopra_st', 'sotto_st']).status).toBe('correct');
  });
  it('parziale se manca il quadro speculare', () => {
    expect(gradeStT(['sopra_st'], ['sopra_st', 'sotto_st']).status).toBe('partial');
  });
  it('errato se nessuna voce coincide', () => {
    expect(gradeStT(['normale'], ['sopra_st']).status).toBe('wrong');
  });
});

describe('risposte alternative accettate', () => {
  it('ST-T: una combinazione alternativa vale come corretta', () => {
    expect(gradeStT(['sopra_st'], ['sopra_st', 'inversione_t'], '', [['sopra_st']]).status).toBe('correct');
  });
  it('PR: accetta la categoria adiacente quando la misura è vicina al limite', () => {
    const c = CASES.find((x) => x.answer_key.pr_accepted?.length);
    if (!c) return;
    const r = gradeReport({ ...EMPTY_REPORT, pr: c.answer_key.pr_accepted![0] }, c);
    expect(r.fields.find((f) => f.field === 'pr')!.status).toBe('correct');
  });
  it('asse: accetta le alternative previste dal caso', () => {
    const c = CASES.find((x) => x.answer_key.axis_accepted?.length)!;
    const r = gradeReport({ ...EMPTY_REPORT, axis: c.answer_key.axis_accepted![0] }, c);
    expect(r.fields.find((f) => f.field === 'axis')!.status).toBe('correct');
  });
});

describe('gradeReport sui casi inclusi', () => {
  it.each(CASES.map((c) => [c.case_id, c] as const))('%s: la chiave stessa prende 100', (_id, c) => {
    const k = c.answer_key;
    const perfect = {
      rhythm: k.rhythm,
      heart_rate_bpm: String(k.heart_rate_bpm),
      axis: k.axis,
      pr: k.pr,
      qrs: k.qrs,
      st_t: k.st_t,
      diagnosis: [k.diagnosis, ...(k.diagnosis_also ?? [])],
    };
    expect(gradeReport(perfect, c).score).toBe(100);
  });
  it('ogni diagnosi attesa è tra le opzioni della checklist', () => {
    const codes = DIAGNOSIS_OPTIONS.map((o) => o.value);
    for (const c of CASES) expect(codes, c.case_id).toContain(c.answer_key.diagnosis);
  });
  it('id dei casi unici e segnale dichiarato', () => {
    expect(new Set(CASES.map((c) => c.case_id)).size).toBe(CASES.length);
    for (const c of CASES) expect(c.signal_file).toBe(`signals/${c.case_id}.json`);
  });
  it('un referto vuoto prende 0', () => {
    expect(gradeReport(EMPTY_REPORT, CASES[0]).score).toBe(0);
  });
  it('ogni caso ha una spiegazione e almeno una fonte esistente per ogni voce', () => {
    for (const c of CASES) {
      for (const f of gradeReport(EMPTY_REPORT, c).fields) {
        expect(f.explanation.length).toBeGreaterThan(20);
        expect(f.sources?.length).toBeGreaterThan(0);
        for (const id of f.sources!) expect(REFERENCES[id], `${c.case_id}: fonte ${id}`).toBeDefined();
      }
      for (const id of c.sources) expect(REFERENCES[id]).toBeDefined();
    }
  });
});

describe('licenze delle fonti', () => {
  it('ogni fonte dichiara licenza, uso e compatibilità commerciale', () => {
    for (const r of Object.values(REFERENCES)) {
      expect(r.license, r.id).toBeTruthy();
      expect(['ok', 'no'], r.id).toContain(r.commercial_use);
    }
  });
  it('LITFL è marcato come non commerciale e i casi che lo citano lo segnalano', () => {
    expect(REFERENCES['litfl-af'].commercial_use).toBe('no');
    for (const c of CASES) {
      const usesLitfl = JSON.stringify(c.field_sources).includes('litfl') || c.sources.some((s) => s.startsWith('litfl'));
      expect(caseLicenseSummary(c).commercialReady).toBe(!usesLitfl);
    }
  });
});
