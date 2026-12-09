import { useEffect, useMemo, useState } from 'react';
import { CASES } from '../data/cases';
import { EMPTY_REPORT } from '../lib/grading';
import {
  EXAM_KEY,
  EXAM_MINUTES_PER_CASE,
  EXAM_SIZES,
  type ExamState,
  answerCurrent,
  finishExam,
  gradeExam,
  pickExamCases,
  remainingMs,
  rng,
  sanitizeExam,
  startExam,
} from '../lib/exam';
import { levelStatuses, recordAttempt } from '../lib/progress';
import { readJson, removeKey, writeJson } from '../lib/storage';
import { setProgress, useProgress } from '../state/progressStore';
import { navigate } from '../state/router';
import type { UserReport } from '../types/ecgCase';
import { EcgViewer } from '../components/viewer/EcgViewer';
import { ReportPanel } from '../components/report/ReportPanel';
import { CaseHeader } from '../components/CaseHeader';
import { PracticeScreen } from './PracticeScreen';
import { TopBar, nextBtn } from '../components/TopBar';
import { LEVEL_NAMES, btnPrimary, btnSecondary, scoreText } from '../components/ui';
import { useSignal } from '../lib/useSignal';

const load = () => sanitizeExam(readJson(EXAM_KEY, null), CASES);

/** Modalità esame: setup, casi a tempo senza correzione, risultati finali e revisione. */
export function ExamScreen({ onImmersive }: { onImmersive: (v: boolean) => void }) {
  const [exam, setExamState] = useState<ExamState | null>(load);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const save = (e: ExamState | null) => {
    setExamState(e);
    if (e) writeJson(EXAM_KEY, e);
    else removeKey(EXAM_KEY);
  };

  const running = !!exam && exam.finishedAt === null;
  useEffect(() => {
    onImmersive(running || reviewing !== null);
    return () => onImmersive(false);
  }, [running, reviewing, onImmersive]);

  // Alla fine dell'esame i risultati entrano nei progressi, una volta sola
  useEffect(() => {
    if (!exam || exam.finishedAt === null || exam.recorded) return;
    const { results } = gradeExam(exam, CASES);
    setProgress((p) => results.reduce((acc, r) => (r.grade ? recordAttempt(acc, r.caseId, r.grade, 'esame', exam.finishedAt!) : acc), p));
    save({ ...exam, recorded: true });
  }, [exam]);

  if (!exam) return <ExamSetup onStart={(e) => save(e)} />;
  if (running) return <ExamRunning exam={exam} onChange={save} />;

  const { results, score } = gradeExam(exam, CASES);
  if (reviewing !== null) {
    const r = results[reviewing];
    const c = CASES.find((x) => x.case_id === r.caseId)!;
    return (
      <PracticeScreen
        key={`${c.case_id}-${reviewing}`}
        ecgCase={c}
        mode="esame"
        review={{ report: r.report ?? EMPTY_REPORT, result: r.grade ?? gradeEmpty(c.case_id) }}
        onOpenCase={(id) => navigate({ name: 'caso', caseId: id })}
        topBar={
          <TopBar
            back={
              <button type="button" onClick={() => setReviewing(null)} className="inline-flex min-h-11 items-center pr-2 text-sm font-semibold text-brand-700">
                ‹ Risultati
              </button>
            }
            center={`Caso ${reviewing + 1} di ${results.length}`}
            action={
              reviewing + 1 < results.length && (
                <button type="button" onClick={() => setReviewing(reviewing + 1)} className={nextBtn}>
                  Successivo →
                </button>
              )
            }
          />
        }
      />
    );
  }

  const answered = results.filter((r) => r.grade).length;
  const minutes = Math.round(((exam.finishedAt ?? exam.deadline) - exam.startedAt) / 60_000);
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-3 sm:p-6">
      <section className="rounded-3xl bg-brand-900 p-6 text-white">
        <p className="text-sm font-medium text-brand-200">Esame concluso</p>
        <p className={`mt-1 text-6xl font-bold tabular-nums`}>{score}</p>
        <p className="text-brand-100">
          punteggio medio su {results.length} casi · {answered} risposti · {minutes} min
        </p>
      </section>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {results.map((r, i) => {
          const c = CASES.find((x) => x.case_id === r.caseId)!;
          return (
            <li key={r.caseId}>
              <button type="button" onClick={() => setReviewing(i)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-brand-50/60">
                <span className="w-6 text-sm font-semibold text-slate-400 tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{c.title}</span>
                  <span className="block text-xs text-slate-500">Livello {c.level} · {c.category}</span>
                </span>
                <span className={`font-bold tabular-nums ${r.grade ? scoreText(r.grade.score) : 'text-slate-400'}`}>{r.grade ? r.grade.score : 'non risposto'}</span>
                <span className="text-brand-700">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-slate-600">Tocca un caso per vedere la correzione. I risultati sono già nei progressi e nel ripasso.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={() => save(null)} className={btnPrimary}>
          Nuovo esame
        </button>
        <a href="#home" className={btnSecondary}>
          Torna alla home
        </a>
      </div>
    </main>
  );
}

/** Correzione di un referto vuoto (caso non risposto in tempo). */
function gradeEmpty(caseId: string) {
  return gradeExam({ caseIds: [caseId], reports: [EMPTY_REPORT], index: 0, startedAt: 0, deadline: 0, finishedAt: 0 }, CASES).results[0].grade!;
}

function ExamSetup({ onStart }: { onStart: (e: ExamState) => void }) {
  const p = useProgress();
  const open = useMemo(() => levelStatuses(p, CASES).filter((l) => l.unlocked), [p]);
  const [levels, setLevels] = useState<number[]>(() => open.map((l) => l.level));
  const [size, setSize] = useState<number>(10);
  const chosen = levels.filter((l) => open.some((o) => o.level === l));
  const pool = CASES.filter((c) => chosen.includes(c.level)).length;
  const n = Math.min(size, pool);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-3 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">Simulazione d'esame</h1>
        <p className="mt-1 text-slate-600">
          Casi misti a tempo, {EXAM_MINUTES_PER_CASE} minuti a caso. Niente correzione fino alla fine: come in un esame vero.
        </p>
      </div>

      <fieldset>
        <legend className="mb-2 font-semibold text-slate-800">Quanti casi</legend>
        <div className="grid grid-cols-3 gap-2">
          {EXAM_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={size === s}
              onClick={() => setSize(s)}
              className={`min-h-14 rounded-xl border text-lg font-bold tabular-nums ${size === s ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-800'}`}
            >
              {s}
              <span className="block text-xs font-medium opacity-80">{s * EXAM_MINUTES_PER_CASE} min</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold text-slate-800">Livelli</legend>
        <div className="flex flex-col gap-2">
          {open.map((l) => (
            <label key={l.level} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-300 bg-white px-4">
              <input
                type="checkbox"
                className="size-5 accent-brand-700"
                checked={levels.includes(l.level)}
                onChange={() => setLevels((v) => (v.includes(l.level) ? v.filter((x) => x !== l.level) : [...v, l.level]))}
              />
              <span className="flex-1 font-medium text-slate-800">
                Livello {l.level} · {LEVEL_NAMES[l.level]}
              </span>
              <span className="text-sm text-slate-500 tabular-nums">{l.total} casi</span>
            </label>
          ))}
        </div>
        {open.length < levelStatuses(p, CASES).length && <p className="mt-2 text-sm text-slate-500">Gli altri livelli entrano nell'esame quando li sblocchi.</p>}
      </fieldset>

      <button
        type="button"
        disabled={n === 0}
        onClick={() => {
          const ids = pickExamCases(CASES, chosen, n, rng(Date.now()));
          onStart({ ...startExam(ids, Date.now()), levels: chosen });
        }}
        className={`${btnPrimary} w-full`}
      >
        {n === 0 ? 'Scegli almeno un livello' : `Inizia: ${n} casi, ${n * EXAM_MINUTES_PER_CASE} minuti`}
      </button>
    </main>
  );
}

function formatTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function ExamRunning({ exam, onChange }: { exam: ExamState; onChange: (e: ExamState) => void }) {
  const [now, setNow] = useState(Date.now());
  const [drafts, setDrafts] = useState<(UserReport | null)[]>(() => exam.reports.map((r) => r));
  const [confirmEnd, setConfirmEnd] = useState(false);
  const caseId = exam.caseIds[exam.index];
  const c = CASES.find((x) => x.case_id === caseId)!;
  const { signal, loading, error } = useSignal(c.signal_file);
  const left = remainingMs(exam, now);
  const draft = drafts[exam.index] ?? EMPTY_REPORT;
  const setDraft = (r: UserReport) => setDrafts((d) => d.map((x, i) => (i === exam.index ? r : x)));

  /** Chiude l'esame tenendo come risposta anche le bozze non confermate. */
  const finishWithDrafts = () => {
    const reports = exam.reports.map((r, i) => r ?? (drafts[i] && !isEmpty(drafts[i]!) ? drafts[i] : null));
    onChange(finishExam({ ...exam, reports }, Date.now()));
  };

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) finishWithDrafts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left <= 0]);

  const lastOpen = exam.reports.filter((r) => r === null).length === 1 && exam.reports[exam.index] === null;
  const warn = left < 60_000;

  return (
    <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
        <div className="sticky top-14 z-20 -mx-3 flex items-center gap-3 border-b border-slate-200 bg-canvas/95 px-3 py-2 backdrop-blur sm:static sm:mx-0 sm:rounded-2xl sm:border sm:bg-white sm:px-4">
          <span className={`rounded-lg px-2.5 py-1 font-mono text-lg font-bold tabular-nums ${warn ? 'bg-red-600 text-white' : 'bg-brand-900 text-white'}`} role="timer" aria-label="Tempo rimasto">
            {formatTime(left)}
          </span>
          <div className="flex flex-1 items-center gap-1 overflow-x-auto" aria-label="Casi dell'esame">
            {exam.caseIds.map((id, i) => (
              <button
                key={id}
                type="button"
                onClick={() => onChange({ ...exam, index: i })}
                aria-label={`Caso ${i + 1}${exam.reports[i] ? ', risposto' : ''}`}
                aria-current={i === exam.index ? 'step' : undefined}
                className={`size-8 shrink-0 rounded-lg text-xs font-bold tabular-nums ${
                  i === exam.index ? 'bg-brand-700 text-white' : exam.reports[i] ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          {confirmEnd ? (
            <span className="flex shrink-0 items-center gap-1">
              <button type="button" onClick={finishWithDrafts} className="min-h-10 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white">
                Consegna
              </button>
              <button type="button" onClick={() => setConfirmEnd(false)} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-slate-600">
                Annulla
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmEnd(true)} className="min-h-10 shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">
              Consegna
            </button>
          )}
        </div>
        <CaseHeader ecgCase={c} />
        <EcgViewer signal={signal} loading={loading} error={error} />
      </div>
      <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)]">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-brand-800">
          Caso {exam.index + 1} di {exam.caseIds.length}
          {exam.reports[exam.index] && <span className="ml-2 font-normal text-slate-500">· risposta salvata, puoi modificarla</span>}
        </div>
        <div className="flex-1 overflow-y-auto px-4 pt-4">
          <ReportPanel
            key={caseId}
            report={draft}
            onChange={setDraft}
            onVerify={() => onChange(answerCurrent(exam, draft, Date.now()))}
            onReset={() => undefined}
            results={null}
            submitLabel={lastOpen ? "Conferma e consegna l'esame" : 'Conferma e avanti'}
          />
        </div>
      </aside>
    </main>
  );
}

const isEmpty = (r: UserReport) => !r.rhythm && !r.heart_rate_bpm && !r.axis && !r.pr && !r.qrs && !r.st_t.length && !r.diagnosis.length;
