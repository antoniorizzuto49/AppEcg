import { describe, expect, it } from 'vitest';
import { CASES } from '../data/cases';
import { EMPTY_REPORT, type GradeResult, gradeReport } from './grading';
import {
  BOX_DAYS,
  type Progress,
  UNLOCK_PASSED,
  addDays,
  dueCaseIds,
  emptyProgress,
  levelStatuses,
  nextCard,
  nextDue,
  nextSuggestedCase,
  overview,
  recordAttempt,
  sanitizeProgress,
  startOfDay,
  statsByDiagnosis,
  weakestDiagnoses,
} from './progress';
import { answerCurrent, finishExam, gradeExam, pickExamCases, remainingMs, rng, sanitizeExam, startExam } from './exam';
import { acceptedDiagnoses, comparisonTargets, typicalCase } from './typical';
import type { UserReport } from '../types/ecgCase';

const NOW = new Date(2026, 11, 9, 10, 30).getTime(); // 9 dicembre 2026, 10:30 locali
const DAY = 24 * 3600 * 1000;

/** Referto perfetto per un caso: la chiave di correzione stessa. */
const perfect = (id: string): UserReport => {
  const k = CASES.find((c) => c.case_id === id)!.answer_key;
  return { rhythm: k.rhythm, heart_rate_bpm: String(k.heart_rate_bpm), axis: k.axis, pr: k.pr, qrs: k.qrs, st_t: [...k.st_t], diagnosis: [k.diagnosis] };
};
const fake = (score: number): GradeResult => ({
  score,
  fields: [{ field: 'diagnosis', title: '', status: score >= 80 ? 'correct' : 'wrong', userAnswer: '', expected: '', explanation: '' }],
});

describe('ripasso a intervalli (Leitner)', () => {
  it('un caso sbagliato torna domani, a mezzanotte locale', () => {
    const c = nextCard(undefined, 40, NOW);
    expect(c.box).toBe(0);
    expect(c.due).toBe(addDays(NOW, 1));
    expect(new Date(c.due).getHours()).toBe(0);
  });
  it('giusto al primo colpo: torna dopo 7 giorni', () => {
    const c = nextCard(undefined, 100, NOW);
    expect(c.box).toBe(2);
    expect(c.due).toBe(addDays(NOW, BOX_DAYS[2]));
  });
  it('ogni risposta giusta allunga l\'intervallo, un errore lo azzera', () => {
    let c = nextCard(undefined, 30, NOW);
    c = nextCard(c, 90, NOW + DAY);
    expect(c.box).toBe(1);
    c = nextCard(c, 85, NOW + 4 * DAY);
    expect(c.box).toBe(2);
    c = nextCard(c, 100, NOW + 11 * DAY);
    c = nextCard(c, 100, NOW + 30 * DAY);
    c = nextCard(c, 100, NOW + 70 * DAY);
    expect(c.box).toBe(BOX_DAYS.length - 1);
    expect(c.attempts).toBe(6);
    expect(c.bestScore).toBe(100);
    c = nextCard(c, 50, NOW + 100 * DAY);
    expect(c.box).toBe(0);
    expect(c.bestScore).toBe(100);
    expect(c.lastScore).toBe(50);
  });
  it('80 è la soglia di superamento', () => {
    expect(nextCard(undefined, 79, NOW).box).toBe(0);
    expect(nextCard(undefined, 80, NOW).box).toBe(2);
  });
  it('addDays rispetta il cambio dell\'ora legale', () => {
    const before = new Date(2026, 2, 28, 12).getTime(); // 28 marzo 2026, l'ora legale UE inizia il 29
    const d = new Date(addDays(before, 2));
    expect([d.getDate(), d.getHours()]).toEqual([30, 0]);
    expect(startOfDay(before)).toBe(new Date(2026, 2, 28).getTime());
  });
});

describe('progressi', () => {
  const [a, b, c] = CASES.map((x) => x.case_id);
  const run = (p: Progress, id: string, score: number, t = NOW) => recordAttempt(p, id, fake(score), 'pratica', t);

  it('i casi sbagliati compaiono nel ripasso dal giorno dopo', () => {
    let p = run(emptyProgress(), a, 40);
    p = run(p, b, 100);
    expect(dueCaseIds(p, NOW)).toEqual([]);
    expect(dueCaseIds(p, addDays(NOW, 1))).toEqual([a]);
    expect(dueCaseIds(p, addDays(NOW, 7))).toEqual([a, b]);
    expect(nextDue(p, NOW)).toBe(addDays(NOW, 1));
  });
  it('ripasso: ignora casi non più presenti', () => {
    const p = run(emptyProgress(), 'caso-rimosso', 10);
    expect(dueCaseIds(p, addDays(NOW, 2), new Set(CASES.map((x) => x.case_id)))).toEqual([]);
  });
  it('salva l\'esito di ogni voce', () => {
    const r = gradeReport(perfect(a), CASES[0]);
    const p = recordAttempt(emptyProgress(), a, r, 'pratica', NOW);
    expect(r.score).toBe(100);
    expect(p.attempts[0].fields).toMatchObject({ rhythm: 'correct', diagnosis: 'correct' });
  });
  it('statistiche per diagnosi', () => {
    let p = recordAttempt(emptyProgress(), a, gradeReport(perfect(a), CASES[0]), 'pratica', NOW);
    p = recordAttempt(p, a, gradeReport(EMPTY_REPORT, CASES[0]), 'pratica', NOW);
    const s = statsByDiagnosis(p, CASES).find((x) => x.code === CASES[0].answer_key.diagnosis)!;
    expect(s).toMatchObject({ attempts: 2, correct: 1, seen: 1, avgScore: 50 });
    expect(s.total).toBe(CASES.filter((x) => x.answer_key.diagnosis === s.code).length);
    expect(statsByDiagnosis(emptyProgress(), CASES).every((x) => x.avgScore === null)).toBe(true);
    expect(weakestDiagnoses(statsByDiagnosis(p, CASES)).map((x) => x.code)).toEqual([s.code]);
  });
  it('panoramica: casi svolti, superati, giorni consecutivi', () => {
    let p = run(emptyProgress(), a, 100, NOW - 2 * DAY);
    p = run(p, b, 50, NOW - DAY);
    p = run(p, c, 90, NOW);
    const o = overview(p, CASES, NOW);
    expect(o).toMatchObject({ attempts: 3, casesDone: 3, passed: 2, streak: 3, recentAvg: 80 });
    expect(overview(p, CASES, NOW + DAY).streak).toBe(3); // oggi non ancora esercitato: conta fino a ieri
    expect(overview(p, CASES, NOW + 2 * DAY).streak).toBe(0);
  });
  it('dati salvati rovinati non bloccano l\'app', () => {
    expect(sanitizeProgress(null)).toEqual(emptyProgress());
    expect(sanitizeProgress('x')).toEqual(emptyProgress());
    const p = sanitizeProgress({ attempts: [{ caseId: 1 }, { caseId: a, at: 1, score: 50, fields: {} }], cards: { x: { box: 'a' } }, settings: { unlockAll: 1 } });
    expect(p.attempts).toHaveLength(1);
    expect(p.cards).toEqual({});
    expect(p.settings.unlockAll).toBe(true);
  });
});

describe('percorso a livelli', () => {
  const levels = [...new Set(CASES.map((c) => c.level))].sort();
  it('all\'inizio è aperto solo il primo livello', () => {
    const s = levelStatuses(emptyProgress(), CASES);
    expect(s.map((l) => l.unlocked)).toEqual(levels.map((_, i) => i === 0));
    expect(s[0].toUnlockNext).toBe(UNLOCK_PASSED);
  });
  it(`${UNLOCK_PASSED} casi superati sbloccano il livello successivo, non oltre`, () => {
    const first = CASES.filter((c) => c.level === levels[0]);
    let p = emptyProgress();
    first.slice(0, UNLOCK_PASSED - 1).forEach((c) => (p = recordAttempt(p, c.case_id, fake(100), 'pratica', NOW)));
    p = recordAttempt(p, first[UNLOCK_PASSED].case_id, fake(60), 'pratica', NOW); // non superato
    expect(levelStatuses(p, CASES)[1].unlocked).toBe(false);
    p = recordAttempt(p, first[UNLOCK_PASSED - 1].case_id, fake(80), 'pratica', NOW);
    const s = levelStatuses(p, CASES);
    expect(s[0]).toMatchObject({ passed: UNLOCK_PASSED, done: UNLOCK_PASSED + 1, toUnlockNext: 0 });
    expect(s[1].unlocked).toBe(true);
    expect(s[2].unlocked).toBe(false);
  });
  it('"sblocca tutti" apre ogni livello', () => {
    const p = { ...emptyProgress(), settings: { unlockAll: true } };
    expect(levelStatuses(p, CASES).every((l) => l.unlocked)).toBe(true);
  });
  it('il caso consigliato: prima i ripassi, poi un caso nuovo di un livello aperto', () => {
    expect(nextSuggestedCase(emptyProgress(), CASES, NOW)).toEqual({ caseId: CASES[0].case_id, reason: 'nuovo' });
    const p = recordAttempt(emptyProgress(), CASES[3].case_id, fake(20), 'pratica', NOW);
    expect(nextSuggestedCase(p, CASES, NOW)?.caseId).toBe(CASES[0].case_id);
    expect(nextSuggestedCase(p, CASES, addDays(NOW, 1))).toEqual({ caseId: CASES[3].case_id, reason: 'ripasso' });
    // Il caso suggerito è sempre di un livello aperto
    for (let k = 0; k < 40; k++) {
      const s = nextSuggestedCase(p, CASES, NOW)!;
      expect(levelStatuses(p, CASES).find((l) => l.level === CASES.find((c) => c.case_id === s.caseId)!.level)!.unlocked).toBe(true);
    }
  });
});

describe('modalità esame', () => {
  it('sceglie casi diversi, dei livelli indicati, alternando le diagnosi', () => {
    const ids = pickExamCases(CASES, [1, 2], 10, rng(42));
    expect(new Set(ids).size).toBe(10);
    const picked = ids.map((id) => CASES.find((c) => c.case_id === id)!);
    expect(picked.every((c) => c.level <= 2)).toBe(true);
    const dx = picked.map((c) => c.answer_key.diagnosis);
    const nDx = new Set(CASES.filter((c) => c.level <= 2).map((c) => c.answer_key.diagnosis)).size;
    // Nessuna diagnosi ripetuta prima di averle usate tutte
    expect(new Set(dx.slice(0, nDx)).size).toBe(Math.min(nDx, 10));
    expect(pickExamCases(CASES, [1, 2], 10, rng(42))).toEqual(ids);
    expect(pickExamCases(CASES, [1], 1000, rng(1))).toHaveLength(CASES.filter((c) => c.level === 1).length);
  });
  it('risposte, tempo e punteggio finale', () => {
    const ids = CASES.slice(0, 3).map((c) => c.case_id);
    let e = startExam(ids, NOW, 3);
    expect(remainingMs(e, NOW)).toBe(9 * 60_000);
    e = answerCurrent(e, perfect(ids[0]), NOW + 1000);
    expect(e.index).toBe(1);
    expect(e.finishedAt).toBeNull();
    e = answerCurrent(e, EMPTY_REPORT, NOW + 2000);
    e = answerCurrent(e, perfect(ids[2]), NOW + 3000);
    expect(e.finishedAt).toBe(NOW + 3000);
    const g = gradeExam(e, CASES);
    expect(g.results.map((r) => r.grade?.score)).toEqual([100, 0, 100]);
    expect(g.score).toBe(67);
    // Dopo la fine le risposte non cambiano più
    expect(answerCurrent(e, EMPTY_REPORT, NOW + 4000)).toBe(e);
  });
  it('a tempo scaduto i casi senza risposta valgono 0', () => {
    const ids = CASES.slice(0, 2).map((c) => c.case_id);
    let e = startExam(ids, NOW, 1);
    e = answerCurrent(e, perfect(ids[0]), NOW + 1000);
    e = finishExam(e, e.deadline);
    expect(remainingMs(e, e.deadline + 5000)).toBe(0);
    expect(gradeExam(e, CASES).results.map((r) => r.grade?.score ?? null)).toEqual([100, null]);
    expect(gradeExam(e, CASES).score).toBe(50);
  });
  it('risposta data dopo la scadenza: l\'esame si chiude', () => {
    const ids = CASES.slice(0, 2).map((c) => c.case_id);
    const e = answerCurrent(startExam(ids, NOW, 1), perfect(ids[0]), NOW + 10 * 60_000);
    expect(e.finishedAt).not.toBeNull();
  });
  it('un esame salvato rovinato viene scartato', () => {
    const e = startExam([CASES[0].case_id], NOW);
    expect(sanitizeExam(e, CASES)).toEqual(e);
    expect(sanitizeExam({ ...e, caseIds: ['nessuno'] }, CASES)).toBeNull();
    expect(sanitizeExam({ ...e, index: 5 }, CASES)).toBeNull();
    expect(sanitizeExam(null, CASES)).toBeNull();
  });
});

describe('confronto con ECG tipico', () => {
  it('ogni diagnosi presente nei casi ha un ECG tipico diverso dal caso stesso', () => {
    for (const c of CASES) {
      const t = typicalCase(c.answer_key.diagnosis, CASES, c.case_id);
      expect(t, c.case_id).not.toBeNull();
      expect(t!.case_id).not.toBe(c.case_id);
      expect(t!.answer_key.diagnosis).toBe(c.answer_key.diagnosis);
    }
  });
  it('preferisce un quadro pulito (senza altre diagnosi nello stesso tracciato)', () => {
    for (const code of new Set(CASES.map((c) => c.answer_key.diagnosis))) {
      const t = typicalCase(code, CASES)!;
      const clean = CASES.some((c) => c.answer_key.diagnosis === code && !c.answer_key.diagnosis_also?.length);
      if (clean) expect(t.answer_key.diagnosis_also ?? []).toEqual([]);
    }
  });
  it('mostra la diagnosi giusta e quella sbagliata scelta, non quelle accettate', () => {
    const c = CASES.find((x) => x.answer_key.diagnosis !== 'NORM')!;
    const t = comparisonTargets(c, ['NORM', c.answer_key.diagnosis], CASES);
    expect(t.map((x) => [x.kind, x.code])).toEqual([
      ['giusta', c.answer_key.diagnosis],
      ['tua', 'NORM'],
    ]);
    expect(t.every((x) => x.typical.case_id !== c.case_id)).toBe(true);
    const ok = [...acceptedDiagnoses(c)];
    expect(comparisonTargets(c, ok, CASES).filter((x) => x.kind === 'tua')).toEqual([]);
  });
});
