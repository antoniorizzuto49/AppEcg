/**
 * Controlli di coerenza su ogni caso: chiave di correzione, misure, segnale e testi.
 * Se uno di questi fallisce, una risposta giusta potrebbe essere corretta come sbagliata.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CASES } from '.';
import { AXIS_OPTIONS, DIAGNOSIS_OPTIONS, PR_OPTIONS, QRS_OPTIONS, RHYTHM_OPTIONS, ST_T_OPTIONS } from '../options';
import { EMPTY_REPORT, gradeReport } from '../../lib/grading';
import { detectBeats } from '../../lib/beats';
import { LEADS, type EcgCase, type EcgSignal, type UserReport } from '../../types/ecgCase';

const values = (o: { value: string }[]) => o.map((x) => x.value);
const axisCat = (deg: number) =>
  deg >= -30 && deg <= 90 ? 'normale' : deg < -30 && deg >= -90 ? 'sinistra' : deg > 90 && deg <= 180 ? 'destra' : 'indeterminato';
const prCat = (ms: number) => (ms > 200 ? 'allungato_bav1' : ms < 120 ? 'corto' : 'normale');
const ok = (c: EcgCase, field: 'axis' | 'pr', v: string) =>
  c.answer_key[field] === v || (c.answer_key[`${field}_accepted`] as string[] | undefined)?.includes(v);
const perfect = (c: EcgCase, extra: Partial<UserReport> = {}): UserReport => ({
  rhythm: c.answer_key.rhythm,
  heart_rate_bpm: String(c.answer_key.heart_rate_bpm),
  axis: c.answer_key.axis,
  pr: c.answer_key.pr,
  qrs: c.answer_key.qrs,
  st_t: c.answer_key.st_t,
  diagnosis: [c.answer_key.diagnosis],
  ...extra,
});
const SINUS_DX = ['NORM', 'STACH', 'SBRAD', '1AVB', 'CRBBB', 'CLBBB', 'LAFB', 'LVH', 'AMI', 'IMI'];
const SCP_FOR: Record<string, string[]> = {
  AMI: ['AMI', 'ASMI', 'ALMI'],
  IMI: ['IMI', 'ILMI'],
  LMI: ['LMI', 'ALMI', 'ILMI'],
};

describe.each(CASES.map((c) => [c.case_id, c] as const))('%s', (_id, c) => {
  const k = c.answer_key;
  const m = c.measurements;

  it('ogni valore della chiave esiste tra le opzioni della checklist', () => {
    expect(values(RHYTHM_OPTIONS)).toContain(k.rhythm);
    expect(values(AXIS_OPTIONS)).toEqual(expect.arrayContaining([k.axis, ...(k.axis_accepted ?? [])]));
    expect(values(PR_OPTIONS)).toEqual(expect.arrayContaining([k.pr, ...(k.pr_accepted ?? [])]));
    expect(values(QRS_OPTIONS)).toContain(k.qrs);
    for (const set of [k.st_t, ...(k.st_t_accepted ?? [])]) {
      expect(set.length).toBeGreaterThan(0);
      expect(values(ST_T_OPTIONS)).toEqual(expect.arrayContaining(set));
      // "Normale" esclude le alterazioni: una combinazione così non si può nemmeno selezionare
      if (set.includes('normale')) expect(set).toEqual(['normale']);
    }
    const dx = [k.diagnosis, ...(k.diagnosis_accepted ?? []), ...(k.diagnosis_also ?? [])];
    expect(values(DIAGNOSIS_OPTIONS)).toEqual(expect.arrayContaining(dx));
    expect(k.diagnosis_also ?? []).not.toContain(k.diagnosis);
    expect(k.diagnosis_also ?? []).not.toContain('NORM');
  });

  it('la risposta giusta prende 100, anche con le diagnosi associate e le alternative', () => {
    expect(gradeReport(perfect(c), c).score).toBe(100);
    expect(gradeReport(perfect(c, { diagnosis: [k.diagnosis, ...(k.diagnosis_also ?? [])] }), c).score).toBe(100);
    for (const a of k.axis_accepted ?? []) expect(gradeReport(perfect(c, { axis: a }), c).score).toBe(100);
    for (const p of k.pr_accepted ?? []) expect(gradeReport(perfect(c, { pr: p }), c).score).toBe(100);
    for (const s of k.st_t_accepted ?? []) expect(gradeReport(perfect(c, { st_t: s }), c).score).toBe(100);
    // L'ordine in cui si spuntano le voci non conta
    expect(gradeReport(perfect(c, { st_t: [...k.st_t].reverse() }), c).score).toBe(100);
  });

  it('frequenza: il conteggio dei QRS in 10 s (±1 complesso) è accettato', () => {
    const n = Math.round(k.heart_rate_bpm / 6);
    for (const est of [n * 6, (n - 1) * 6, (n + 1) * 6].filter((v) => Math.abs(v - k.heart_rate_bpm) <= 6))
      expect(gradeReport(perfect(c, { heart_rate_bpm: String(est) }), c).fields[1].status, `${est} bpm`).toBe('correct');
  });

  it('chiave coerente con le misure del tracciato', () => {
    if (!m) return;
    expect(k.heart_rate_bpm).toBe(m.hr_bpm);
    expect(Math.abs(m.qrs_axis_deg)).toBeLessThanOrEqual(180);
    expect(ok(c, 'axis', axisCat(m.qrs_axis_deg)), `asse ${m.qrs_axis_deg}°`).toBe(true);
    if (k.rhythm === 'fa' || k.rhythm === 'flutter') expect(k.pr).toBe('non_valutabile');
    else if (m.pr_ms != null) expect(ok(c, 'pr', prCat(m.pr_ms)), `PR ${m.pr_ms} ms`).toBe(true);
    expect(k.qrs === 'stretto', `QRS ${m.qrs_ms} ms`).toBe(m.qrs_ms < 120);
  });

  it('diagnosi coerente con le misure e con l\'etichetta PTB-XL', () => {
    const scp = Object.keys(c.ptbxl.scp_codes);
    expect(scp.some((s) => (SCP_FOR[k.diagnosis] ?? [k.diagnosis]).includes(s)), `etichetta ${scp}`).toBe(true);
    if (SINUS_DX.includes(k.diagnosis)) expect(k.rhythm).toBe('sinusale');
    if (k.diagnosis === 'AFIB') expect(k.rhythm).toBe('fa');
    if (k.diagnosis === 'AFLT') expect(k.rhythm).toBe('flutter');
    if (!m) return;
    if (k.diagnosis === 'STACH') expect(m.hr_bpm).toBeGreaterThan(100);
    if (k.diagnosis === 'SBRAD') expect(m.hr_bpm).toBeLessThan(60);
    if (k.diagnosis === '1AVB') expect(m.pr_ms).toBeGreaterThan(200);
    if (k.diagnosis === 'CRBBB') expect(k.qrs).toBe('largo_bbd');
    if (k.diagnosis === 'CLBBB') expect(k.qrs).toBe('largo_bbs');
    if (k.diagnosis === 'LAFB') expect(m.qrs_axis_deg).toBeLessThanOrEqual(-45);
    if (k.diagnosis === 'NORM') expect(k.st_t).toEqual(['normale']);
    if (k.diagnosis === 'AMI' || k.diagnosis === 'IMI') expect(k.st_t).toContain('sopra_st');
    // Altre diagnosi vere nel tracciato: chi le indica non deve essere penalizzato
    const accepted = [k.diagnosis, ...(k.diagnosis_also ?? []), ...(k.diagnosis_accepted ?? [])];
    if (k.rhythm === 'sinusale' && m.hr_bpm < 60) expect(accepted).toContain('SBRAD');
    if (k.rhythm === 'sinusale' && m.hr_bpm > 100) expect(accepted).toContain('STACH');
    if (k.rhythm === 'sinusale' && (m.pr_ms ?? 0) > 200) expect(accepted).toContain('1AVB');
  });

  it('testi completi, senza segnaposto o valori mancanti', () => {
    const texts = [
      c.title,
      c.clinical_vignette.presentation,
      ...Object.values(c.ground_truth_report).map(String),
      ...c.didactic_explanation.key_findings,
      c.didactic_explanation.common_pitfalls,
      ...Object.values(c.field_feedback),
    ];
    for (const t of texts) {
      expect(t.trim().length, t).toBeGreaterThan(0);
      expect(t).not.toMatch(/\{[a-z_]+\}|\bNaN\b|\bNone\b|\bundefined\b|\bnull\b/);
    }
    expect(c.review.status).toBe('bozza');
  });

  it('derivazioni da evidenziare valide', () => {
    for (const leads of Object.values(c.field_leads ?? {})) for (const l of leads ?? []) expect(LEADS).toContain(l);
  });

  it('segnale presente, 12 derivazioni complete e valori numerici', () => {
    const path = `public/${c.signal_file}`;
    expect(existsSync(path)).toBe(true);
    const s = JSON.parse(readFileSync(path, 'utf8')) as EcgSignal;
    expect(s.sampling_rate).toBe(c.ptbxl.sampling_rate);
    const n = Math.round(s.sampling_rate * s.duration_s);
    for (const lead of LEADS) {
      const x = s.signals[lead];
      expect(x?.length, lead).toBe(n);
      expect(x.every((v) => Number.isFinite(v)), lead).toBe(true);
      // Un tracciato piatto o saturo non è leggibile
      expect(Math.max(...x) - Math.min(...x), lead).toBeGreaterThan(100);
    }
  });

  it('i battiti numerati sul tracciato corrispondono alla frequenza attesa', () => {
    const s = JSON.parse(readFileSync(`public/${c.signal_file}`, 'utf8')) as EcgSignal;
    const beats = detectBeats(s.signals.II, s.sampling_rate);
    const rr = beats.slice(1).map((v, i) => ((v - beats[i]) * 1000) / s.sampling_rate);
    const hr = 60000 / (rr.reduce((a, b) => a + b, 0) / rr.length);
    expect(Math.abs(hr - k.heart_rate_bpm), `FC dai battiti ${Math.round(hr)}`).toBeLessThanOrEqual(6);
    expect(Math.abs(beats.length - k.heart_rate_bpm / 6), `${beats.length} battiti`).toBeLessThanOrEqual(1.5);
  });
});

describe('insieme dei casi', () => {
  it('ogni segnale in public/signals appartiene a un caso', () => {
    const used = new Set(CASES.map((c) => c.signal_file.replace('signals/', '')));
    const files = readdirSync('public/signals');
    expect(files.filter((f) => !used.has(f))).toEqual([]);
  });
  it('un referto vuoto non dà mai punti', () => {
    for (const c of CASES) expect(gradeReport(EMPTY_REPORT, c).score).toBe(0);
  });
});
