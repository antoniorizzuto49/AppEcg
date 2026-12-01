import { useEffect, useMemo, useState } from 'react';
import { CASES } from './data/cases';
import { EcgViewer } from './components/viewer/EcgViewer';
import { ReportPanel } from './components/report/ReportPanel';
import { FeedbackPanel } from './components/report/FeedbackPanel';
import { CaseHeader } from './components/CaseHeader';
import { Footer } from './components/Footer';
import { useSignal } from './lib/useSignal';
import { EMPTY_REPORT, type GradeResult, gradeReport } from './lib/grading';
import type { GradedField, UserReport } from './types/ecgCase';

export default function App() {
  const [caseId, setCaseId] = useState(CASES[0].case_id);
  const ecgCase = CASES.find((c) => c.case_id === caseId) ?? CASES[0];
  const { signal, loading, error } = useSignal(ecgCase.signal_file);

  const [report, setReport] = useState<UserReport>(EMPTY_REPORT);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [tab, setTab] = useState<'referto' | 'correzione'>('referto');

  // Cambio caso: si riparte da un referto vuoto
  useEffect(() => {
    setReport(EMPTY_REPORT);
    setResult(null);
    setTab('referto');
  }, [caseId]);

  const resultsByField = useMemo(
    () => (result ? (Object.fromEntries(result.fields.map((f) => [f.field, f])) as Record<GradedField, GradeResult['fields'][number]>) : null),
    [result],
  );

  const verify = () => {
    setResult(gradeReport(report, ecgCase));
    setTab('correzione');
  };
  const retry = () => {
    setReport(EMPTY_REPORT);
    setResult(null);
    setTab('referto');
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-red-900/20 bg-red-800 text-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="text-lg font-bold tracking-tight">AppEcg</h1>
          <span className="hidden text-sm text-red-100 sm:inline">Allenamento alla refertazione ECG a 12 derivazioni</span>
          <label className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-red-100">Caso</span>
            <select
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              className="h-9 max-w-[60vw] rounded-lg border-0 bg-white px-2 text-slate-900"
            >
              {CASES.map((c, i) => (
                <option key={c.case_id} value={c.case_id}>
                  {i + 1}. {c.title} ({c.difficulty})
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <CaseHeader ecgCase={ecgCase} />
          <EcgViewer signal={signal} loading={loading} error={error} />
        </div>

        <aside className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]">
          <div className="flex border-b border-slate-200" role="tablist">
            <TabButton active={tab === 'referto'} onClick={() => setTab('referto')}>
              Referto
            </TabButton>
            <TabButton active={tab === 'correzione'} disabled={!result} onClick={() => setTab('correzione')}>
              Correzione {result && <span className="ml-1 tabular-nums">· {result.score}</span>}
            </TabButton>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-0 lg:pb-0">
            {tab === 'referto' || !result ? (
              <ReportPanel report={report} onChange={setReport} onVerify={verify} onReset={retry} results={resultsByField} />
            ) : (
              <div className="pb-4">
                <FeedbackPanel result={result} ecgCase={ecgCase} />
              </div>
            )}
          </div>
        </aside>
      </main>

      <Footer />
    </div>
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
      className={`flex-1 px-4 py-3 text-sm font-semibold transition-colors disabled:text-slate-300 ${
        active ? 'border-b-2 border-red-700 text-red-800' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {children}
    </button>
  );
}
