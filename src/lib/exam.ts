import type { EcgCase, UserReport } from '../types/ecgCase';
import { type GradeResult, gradeReport } from './grading';

/** Modalità esame: N casi a tempo, la correzione arriva solo alla fine. */
export interface ExamState {
  caseIds: string[];
  /** Risposte date (null = non ancora risposto). */
  reports: (UserReport | null)[];
  index: number;
  startedAt: number;
  /** Fine del tempo (ms). */
  deadline: number;
  finishedAt: number | null;
  /** true quando i risultati sono già stati salvati nei progressi (una volta sola). */
  recorded?: boolean;
  /** Livelli da cui sono stati presi i casi (per il riepilogo). */
  levels?: number[];
}

export const EXAM_KEY = 'appecg.exam.v1';
export const EXAM_SIZES = [5, 10, 15] as const;
/** Minuti per caso. */
export const EXAM_MINUTES_PER_CASE = 3;

/** Generatore pseudo-casuale riproducibile (mulberry32), per test e mescolamenti. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sceglie i casi dell'esame tra i livelli indicati, alternando le diagnosi:
 * prima un caso per diagnosi (a caso), poi si ricomincia, così un esame
 * da 10 non contiene 4 fibrillazioni atriali.
 */
export function pickExamCases(cases: EcgCase[], levels: number[], n: number, random: () => number): string[] {
  const pool = cases.filter((c) => levels.includes(c.level));
  const shuffle = <T,>(arr: T[]) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const byDx = new Map<string, EcgCase[]>();
  for (const c of shuffle(pool)) byDx.set(c.answer_key.diagnosis, [...(byDx.get(c.answer_key.diagnosis) ?? []), c]);
  const groups = shuffle([...byDx.values()]);
  const out: string[] = [];
  for (let round = 0; out.length < Math.min(n, pool.length); round++)
    for (const g of groups) if (g[round] && out.length < n) out.push(g[round].case_id);
  return out;
}

export function startExam(caseIds: string[], now: number, minutesPerCase = EXAM_MINUTES_PER_CASE): ExamState {
  return {
    caseIds,
    reports: caseIds.map(() => null),
    index: 0,
    startedAt: now,
    deadline: now + caseIds.length * minutesPerCase * 60_000,
    finishedAt: null,
  };
}

export const remainingMs = (e: ExamState, now: number) => Math.max(0, e.deadline - now);

/** Salva la risposta del caso corrente e passa al successivo non ancora risposto. */
export function answerCurrent(e: ExamState, report: UserReport, now: number): ExamState {
  if (e.finishedAt !== null) return e;
  const reports = e.reports.map((r, i) => (i === e.index ? report : r));
  const next = reports.findIndex((r, i) => r === null && i > e.index);
  const firstOpen = reports.findIndex((r) => r === null);
  const index = next >= 0 ? next : firstOpen;
  return { ...e, reports, index: index >= 0 ? index : e.index, finishedAt: index >= 0 && now < e.deadline ? null : now };
}

/** Chiude l'esame (tempo scaduto o consegna anticipata). */
export const finishExam = (e: ExamState, now: number): ExamState => (e.finishedAt !== null ? e : { ...e, finishedAt: now });

export interface ExamResult {
  caseId: string;
  report: UserReport | null;
  grade: GradeResult | null;
}

/** Correzione finale. I casi non risposti valgono 0. */
export function gradeExam(e: ExamState, cases: EcgCase[]): { results: ExamResult[]; score: number } {
  const results = e.caseIds.map((id, i) => {
    const c = cases.find((x) => x.case_id === id);
    const report = e.reports[i];
    return { caseId: id, report, grade: c && report ? gradeReport(report, c) : null };
  });
  const score = results.length ? Math.round(results.reduce((s, r) => s + (r.grade?.score ?? 0), 0) / results.length) : 0;
  return { results, score };
}

export function sanitizeExam(raw: unknown, cases: EcgCase[]): ExamState | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as ExamState;
  const ids = new Set(cases.map((c) => c.case_id));
  if (!Array.isArray(e.caseIds) || !e.caseIds.length || !e.caseIds.every((id) => ids.has(id))) return null;
  if (!Array.isArray(e.reports) || e.reports.length !== e.caseIds.length) return null;
  if (typeof e.deadline !== 'number' || typeof e.index !== 'number' || e.index < 0 || e.index >= e.caseIds.length) return null;
  return e;
}
