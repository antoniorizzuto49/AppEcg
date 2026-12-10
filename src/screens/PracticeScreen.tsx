import { type ReactNode, useMemo, useRef, useState } from 'react';
import { CASES } from '../data/cases';
import { EcgViewer } from '../components/viewer/EcgViewer';
import { ReportPanel } from '../components/report/ReportPanel';
import { FeedbackPanel } from '../components/report/FeedbackPanel';
import { CaseHeader } from '../components/CaseHeader';
import { CompareView } from '../components/CompareView';
import { FeedbackDialog } from '../components/FeedbackDialog';
import { useSignal } from '../lib/useSignal';
import { EMPTY_REPORT, type GradeResult, gradeReport } from '../lib/grading';
import type { EcgCase, GradedField, UserReport } from '../types/ecgCase';
import { highlightsFor } from '../lib/highlight';
import { comparisonTargets } from '../lib/typical';
import { type AttemptMode, recordAttempt } from '../lib/progress';
import { setProgress } from '../state/progressStore';
import { caseNumber } from '../state/order';

interface Props {
  ecgCase: EcgCase;
  mode: AttemptMode;
  /** Barra sopra il caso: torna indietro, posizione, caso successivo. */
  topBar?: ReactNode;
  /** Revisione di un esame: referto e correzione già fatti, nulla da salvare. */
  review?: { report: UserReport; result: GradeResult };
  /** Apre un altro caso (dai suggerimenti dopo la correzione). */
  onOpenCase: (caseId: string) => void;
  /** Chiamato dopo la prima verifica del caso (es. per aggiornare il ripasso). */
  onGraded?: (result: GradeResult) => void;
}

/**
 * Schermata di esercizio: storia clinica, tracciato, referto e correzione.
 * Va montata con `key={case_id}`: ogni caso riparte da uno stato pulito.
 */
export function PracticeScreen({ ecgCase, mode, topBar, review, onOpenCase, onGraded }: Props) {
  const { signal, loading, error } = useSignal(ecgCase.signal_file);

  const [report, setReport] = useState<UserReport>(review?.report ?? EMPTY_REPORT);
  const [result, setResult] = useState<GradeResult | null>(review?.result ?? null);
  const [tab, setTab] = useState<'referto' | 'correzione'>(review ? 'correzione' : 'referto');
  const [focus, setFocus] = useState<GradedField | null>(null);
  const [showMarks, setShowMarks] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [feedback, setFeedback] = useState(false);
  /** Solo il primo tentativo su un caso conta per i progressi: dopo la correzione si conoscono le risposte. */
  const [recorded, setRecorded] = useState(!!review);
  const panelRef = useRef<HTMLElement>(null);

  const allMarks = useMemo(() => (result ? highlightsFor(result, ecgCase) : []), [result, ecgCase]);
  const marks = useMemo(
    () => (!showMarks || tab !== 'correzione' ? [] : focus ? allMarks.filter((h) => h.field === focus) : allMarks),
    [allMarks, focus, showMarks, tab],
  );
  const compareTargets = useMemo(() => (result ? comparisonTargets(ecgCase, report.diagnosis, CASES) : []), [result, ecgCase, report.diagnosis]);

  const showOnEcg = (field: GradedField | null) => {
    setShowMarks(true);
    setFocus((f) => (f === field ? null : field));
    if (field && window.matchMedia('(max-width: 1023px)').matches)
      document.getElementById('ecg-viewer')?.scrollIntoView({ behavior: 'smooth' });
  };

  const resultsByField = useMemo(
    () => (result ? (Object.fromEntries(result.fields.map((f) => [f.field, f])) as Record<GradedField, GradeResult['fields'][number]>) : null),
    [result],
  );

  const verify = () => {
    const r = gradeReport(report, ecgCase);
    setResult(r);
    setTab('correzione');
    if (!recorded) {
      setRecorded(true);
      setProgress((p) => recordAttempt(p, ecgCase.case_id, r, mode, Date.now()));
      onGraded?.(r);
    }
    if (window.matchMedia('(max-width: 1023px)').matches) panelRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const retry = () => {
    setReport(EMPTY_REPORT);
    setResult(null);
    setTab('referto');
    setFocus(null);
  };

  return (
    <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
        {topBar}
        <CaseHeader key={result ? 'svelato' : 'anonimo'} ecgCase={ecgCase} number={caseNumber(ecgCase.case_id)} revealed={!!result} />
        <EcgViewer
          signal={signal}
          loading={loading}
          error={error}
          highlights={marks}
          highlightBar={
            result && tab === 'correzione' && allMarks.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-ecg-100 bg-ecg-50 px-3 py-2 text-xs">
                <span className="font-semibold text-ecg-700">Dove guardare:</span>
                {allMarks.map((h) => (
                  <button
                    key={h.field}
                    type="button"
                    onClick={() => showOnEcg(h.field)}
                    className={`min-h-8 rounded-full px-2.5 py-0.5 font-semibold ${
                      showMarks && (focus === h.field || !focus)
                        ? h.tone === 'partial'
                          ? 'bg-amber-600 text-white'
                          : 'bg-red-700 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-300'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setFocus(null);
                    setShowMarks((v) => !v || !!focus);
                  }}
                  className="ml-auto min-h-8 text-ecg-700 underline"
                >
                  {showMarks && !focus ? 'Nascondi' : 'Mostra tutte'}
                </button>
              </div>
            ) : null
          }
        />
      </div>

      <aside
        ref={panelRef}
        className="flex scroll-mt-16 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)]"
      >
        <div className="z-20 flex rounded-t-2xl border-b border-slate-200 bg-white max-lg:sticky max-lg:top-[calc(3.5rem+env(safe-area-inset-top))]" role="tablist">
          <TabButton active={tab === 'referto'} onClick={() => setTab('referto')}>
            Referto
          </TabButton>
          <TabButton active={tab === 'correzione'} disabled={!result} onClick={() => setTab('correzione')}>
            Correzione {result && <span className="ml-1 tabular-nums">· {result.score}</span>}
          </TabButton>
          <button
            type="button"
            onClick={() => setFeedback(true)}
            className="flex min-h-12 shrink-0 items-center gap-1.5 border-l border-slate-200 px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            title="Invia feedback su questo caso"
            data-testid="feedback-open"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-4 3v-3h0.5A2.5 2.5 0 0 1 3 11.5z" strokeLinejoin="round" />
            </svg>
            Feedback
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-0">
          {tab === 'referto' || !result ? (
            <ReportPanel report={report} onChange={setReport} onVerify={verify} onReset={retry} results={resultsByField} hideRetry={!!review} />
          ) : (
            <div className="pb-4">
              {!review && <RecordedNote mode={mode} />}
              <FeedbackPanel
                result={result}
                ecgCase={ecgCase}
                focus={focus}
                onShowOnEcg={showOnEcg}
                // Niente "ECG simili": etichetterebbero in anticipo altri casi con la loro diagnosi
                suggestions={[]}
                onOpenCase={onOpenCase}
                onCompare={compareTargets.length ? () => setComparing(true) : undefined}
              />
            </div>
          )}
        </div>
      </aside>

      {feedback && (
        <FeedbackDialog
          caseId={ecgCase.case_id}
          caseLabel={`Caso ${caseNumber(ecgCase.case_id)}`}
          score={result?.score}
          onClose={() => setFeedback(false)}
        />
      )}
      {comparing && result && (
        <CompareView current={ecgCase} currentSignal={signal} targets={compareTargets} onClose={() => setComparing(false)} />
      )}
    </main>
  );
}

function RecordedNote({ mode }: { mode: AttemptMode }) {
  return (
    <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
      {mode === 'ripasso' ? 'Ripasso registrato.' : 'Risultato salvato nei progressi.'} Conta solo il primo tentativo: se riprovi il caso, i
      progressi non cambiano.
    </p>
  );
}

function TabButton({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-12 flex-1 px-4 py-3 text-sm font-semibold transition-colors disabled:text-slate-300 ${
        active ? 'border-b-2 border-brand-700 text-brand-800' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {children}
    </button>
  );
}
