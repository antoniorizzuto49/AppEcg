import type { EcgCase, GradedField } from '../types/ecgCase';
import type { FieldStatus, GradeResult } from './grading';

/**
 * Progressi dello studente, salvati sul dispositivo.
 *
 * Ripasso a intervalli crescenti (sistema di Leitner): ogni caso svolto sta in una
 * "scatola" che decide quando ripresentarlo. Un caso sbagliato torna in scatola 0 e
 * si ripropone il giorno dopo; ogni risposta giusta lo sposta nella scatola successiva,
 * con un intervallo più lungo.
 */

export type AttemptMode = 'pratica' | 'ripasso' | 'esame';

export interface Attempt {
  caseId: string;
  /** Timestamp in ms. */
  at: number;
  score: number;
  mode: AttemptMode;
  fields: Partial<Record<GradedField, FieldStatus>>;
}

export interface CardState {
  box: number;
  /** Quando il caso torna in ripasso (ms, inizio del giorno locale). */
  due: number;
  lastAt: number;
  lastScore: number;
  bestScore: number;
  attempts: number;
}

export interface Settings {
  /** Sblocca tutti i livelli (utile per chi rivede i casi). */
  unlockAll: boolean;
}

export interface Progress {
  version: 1;
  attempts: Attempt[];
  cards: Record<string, CardState>;
  settings: Settings;
}

export const STORAGE_KEY = 'appecg.progress.v1';

/** Giorni di attesa per scatola: 0 = sbagliato, poi intervalli crescenti. */
export const BOX_DAYS = [1, 3, 7, 16, 35] as const;
/** Punteggio da cui un caso conta come superato. */
export const PASS_SCORE = 80;
/** Casi superati in un livello per sbloccare il successivo. */
export const UNLOCK_PASSED = 5;
/** Storico massimo conservato (i tentativi più vecchi vengono scartati). */
export const MAX_ATTEMPTS = 3000;

export const emptyProgress = (): Progress => ({ version: 1, attempts: [], cards: {}, settings: { unlockAll: false } });

/** Accetta solo dati con la forma attesa: un salvataggio rovinato non deve bloccare l'app. */
export function sanitizeProgress(raw: unknown): Progress {
  const p = emptyProgress();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Partial<Progress>;
  if (Array.isArray(r.attempts))
    p.attempts = r.attempts.filter(
      (a): a is Attempt => !!a && typeof a.caseId === 'string' && typeof a.at === 'number' && typeof a.score === 'number',
    );
  if (r.cards && typeof r.cards === 'object')
    for (const [id, c] of Object.entries(r.cards))
      if (c && typeof c.box === 'number' && typeof c.due === 'number') p.cards[id] = c;
  if (r.settings && typeof r.settings === 'object') p.settings.unlockAll = !!r.settings.unlockAll;
  return p;
}

/** Mezzanotte locale del giorno di `t`. */
export function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Mezzanotte locale `days` giorni dopo `t` (corretto anche col cambio dell'ora legale). */
export function addDays(t: number, days: number) {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export const isPassed = (score: number) => score >= PASS_SCORE;

/** Nuovo stato di un caso dopo un tentativo. */
export function nextCard(prev: CardState | undefined, score: number, now: number): CardState {
  let box: number;
  if (!isPassed(score)) box = 0;
  // Un caso giusto al primo colpo non serve rivederlo presto
  else if (!prev) box = 2;
  else box = Math.min(prev.box + 1, BOX_DAYS.length - 1);
  return {
    box,
    due: addDays(now, BOX_DAYS[box]),
    lastAt: now,
    lastScore: score,
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    attempts: (prev?.attempts ?? 0) + 1,
  };
}

export function recordAttempt(p: Progress, caseId: string, result: GradeResult, mode: AttemptMode, now: number): Progress {
  const attempt: Attempt = {
    caseId,
    at: now,
    score: result.score,
    mode,
    fields: Object.fromEntries(result.fields.map((f) => [f.field, f.status])),
  };
  const attempts = [...p.attempts, attempt].slice(-MAX_ATTEMPTS);
  return { ...p, attempts, cards: { ...p.cards, [caseId]: nextCard(p.cards[caseId], result.score, now) } };
}

/** Casi da ripassare oggi (o in arretrato), i più urgenti per primi. */
export function dueCaseIds(p: Progress, now: number, existing?: Set<string>): string[] {
  return Object.entries(p.cards)
    .filter(([id, c]) => c.due <= now && (!existing || existing.has(id)))
    .sort(([a, ca], [b, cb]) => ca.due - cb.due || ca.box - cb.box || a.localeCompare(b))
    .map(([id]) => id);
}

/** Prossimo giorno con casi da ripassare, se non ce ne sono oggi. */
export function nextDue(p: Progress, now: number): number | null {
  const future = Object.values(p.cards)
    .map((c) => c.due)
    .filter((d) => d > now);
  return future.length ? Math.min(...future) : null;
}

export interface DiagnosisStat {
  code: string;
  /** Tentativi sui casi con questa diagnosi principale. */
  attempts: number;
  /** Quante volte la diagnosi è stata giudicata corretta. */
  correct: number;
  /** Casi diversi svolti / casi disponibili. */
  seen: number;
  total: number;
  /** Punteggio medio dei tentativi (0-100), null se mai provata. */
  avgScore: number | null;
}

/** Statistiche per diagnosi principale del caso. */
export function statsByDiagnosis(p: Progress, cases: EcgCase[]): DiagnosisStat[] {
  const dxOf = new Map(cases.map((c) => [c.case_id, c.answer_key.diagnosis]));
  const out = new Map<string, DiagnosisStat & { sum: number; seenIds: Set<string> }>();
  for (const c of cases) {
    const code = c.answer_key.diagnosis;
    const s = out.get(code) ?? { code, attempts: 0, correct: 0, seen: 0, total: 0, avgScore: null, sum: 0, seenIds: new Set<string>() };
    s.total++;
    out.set(code, s);
  }
  for (const a of p.attempts) {
    const code = dxOf.get(a.caseId);
    const s = code ? out.get(code) : undefined;
    if (!s) continue;
    s.attempts++;
    s.sum += a.score;
    if (a.fields.diagnosis === 'correct') s.correct++;
    s.seenIds.add(a.caseId);
  }
  return [...out.values()].map(({ sum, seenIds, ...s }) => ({
    ...s,
    seen: seenIds.size,
    avgScore: s.attempts ? Math.round(sum / s.attempts) : null,
  }));
}

/** Diagnosi su cui si sbaglia di più (almeno 2 tentativi), le peggiori per prime. */
export function weakestDiagnoses(stats: DiagnosisStat[], n = 3): DiagnosisStat[] {
  return stats
    .filter((s) => s.attempts >= 2 && s.correct / s.attempts < 0.8)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts)
    .slice(0, n);
}

export interface LevelStatus {
  level: number;
  total: number;
  /** Casi diversi svolti almeno una volta. */
  done: number;
  /** Casi con miglior punteggio ≥ PASS_SCORE. */
  passed: number;
  unlocked: boolean;
  /** Casi superati che mancano per sbloccare il livello successivo (0 = già fatto). */
  toUnlockNext: number;
}

/** Percorso a livelli: il primo è aperto, gli altri si sbloccano superando casi del precedente. */
export function levelStatuses(p: Progress, cases: EcgCase[]): LevelStatus[] {
  const levels = [...new Set(cases.map((c) => c.level))].sort((a, b) => a - b);
  const out: LevelStatus[] = [];
  levels.forEach((level, i) => {
    const inLevel = cases.filter((c) => c.level === level);
    const done = inLevel.filter((c) => p.cards[c.case_id]).length;
    const passed = inLevel.filter((c) => isPassed(p.cards[c.case_id]?.bestScore ?? 0)).length;
    const need = Math.min(UNLOCK_PASSED, inLevel.length);
    const prev = out[i - 1];
    const unlocked = i === 0 || p.settings.unlockAll || (!!prev && prev.unlocked && prev.toUnlockNext === 0);
    out.push({ level, total: inLevel.length, done, passed, unlocked, toUnlockNext: Math.max(0, need - passed) });
  });
  return out;
}

export function isCaseUnlocked(p: Progress, cases: EcgCase[], c: EcgCase): boolean {
  return levelStatuses(p, cases).find((l) => l.level === c.level)?.unlocked ?? false;
}

/** Riepilogo generale per la home. */
export function overview(p: Progress, cases: EcgCase[], now: number) {
  const ids = new Set(cases.map((c) => c.case_id));
  const mine = p.attempts.filter((a) => ids.has(a.caseId));
  const doneIds = new Set(mine.map((a) => a.caseId));
  const recent = mine.slice(-20);
  const days = new Set(mine.map((a) => startOfDay(a.at)));
  // Giorni consecutivi di esercizio fino a oggi (o fino a ieri, se oggi non si è ancora fatto nulla)
  let streak = 0;
  let day = startOfDay(now);
  if (!days.has(day)) day = addDays(day, -1);
  while (days.has(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return {
    attempts: mine.length,
    casesDone: doneIds.size,
    casesTotal: cases.length,
    passed: cases.filter((c) => isPassed(p.cards[c.case_id]?.bestScore ?? 0)).length,
    recentAvg: recent.length ? Math.round(recent.reduce((s, a) => s + a.score, 0) / recent.length) : null,
    streak,
    due: dueCaseIds(p, now, ids).length,
  };
}

/** Il prossimo caso consigliato: prima i ripassi, poi il primo caso nuovo del livello più alto aperto. */
export function nextSuggestedCase(p: Progress, cases: EcgCase[], now: number): { caseId: string; reason: 'ripasso' | 'nuovo' | 'migliora' } | null {
  const ids = new Set(cases.map((c) => c.case_id));
  const due = dueCaseIds(p, now, ids);
  if (due.length) return { caseId: due[0], reason: 'ripasso' };
  const open = levelStatuses(p, cases).filter((l) => l.unlocked);
  const fresh = (levels: number[]) => cases.find((c) => levels.includes(c.level) && !p.cards[c.case_id]);
  // Prima i livelli ancora da completare per sbloccare il successivo, poi qualunque livello aperto
  const pick = fresh(open.filter((l) => l.toUnlockNext > 0).map((l) => l.level)) ?? fresh(open.map((l) => l.level));
  if (pick) return { caseId: pick.case_id, reason: 'nuovo' };
  const worst = cases
    .filter((c) => p.cards[c.case_id] && !isPassed(p.cards[c.case_id].bestScore))
    .sort((a, b) => p.cards[a.case_id].bestScore - p.cards[b.case_id].bestScore)[0];
  return worst ? { caseId: worst.case_id, reason: 'migliora' } : null;
}
