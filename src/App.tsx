import { useEffect, useMemo, useState } from 'react';
import { CASES, CATEGORIES } from './data/cases';
import { EcgViewer } from './components/viewer/EcgViewer';
import { ReportPanel } from './components/report/ReportPanel';
import { FeedbackPanel } from './components/report/FeedbackPanel';
import { CaseHeader } from './components/CaseHeader';
import { Footer } from './components/Footer';
import { useSignal } from './lib/useSignal';
import { EMPTY_REPORT, type GradeResult, gradeReport } from './lib/grading';
import type { GradedField, UserReport } from './types/ecgCase';
import { highlightsFor } from './lib/highlight';
import { similarCases } from './lib/similar';

export default function App() {
  const [caseId, setCaseId] = useState(CASES[0].case_id);
  const [topic, setTopic] = useState('');
  const visible = useMemo(() => (topic ? CASES.filter((c) => c.category === topic) : CASES), [topic]);
  const levels = useMemo(() => [...new Set(visible.map((c) => c.level))], [visible]);
  const ecgCase = CASES.find((c) => c.case_id === caseId) ?? CASES[0];
  const { signal, loading, error } = useSignal(ecgCase.signal_file);

  const [report, setReport] = useState<UserReport>(EMPTY_REPORT);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [tab, setTab] = useState<'referto' | 'correzione'>('referto');
  const [focus, setFocus] = useState<GradedField | null>(null);
  const [showMarks, setShowMarks] = useState(true);

  // Cambio caso: si riparte da un referto vuoto
  useEffect(() => {
    setReport(EMPTY_REPORT);
    setResult(null);
    setTab('referto');
    setFocus(null);
  }, [caseId]);

  const allMarks = useMemo(() => (result ? highlightsFor(result, ecgCase) : []), [result, ecgCase]);
  const marks = useMemo(
    () => (!showMarks || tab !== 'correzione' ? [] : focus ? allMarks.filter((h) => h.field === focus) : allMarks),
    [allMarks, focus, showMarks, tab],
  );
  const suggestions = useMemo(() => (result ? similarCases(result, ecgCase, CASES, report) : []), [result, ecgCase, report]);

  const showOnEcg = (field: GradedField | null) => {
    setShowMarks(true);
    setFocus((f) => (f === field ? null : field));
    if (field && window.matchMedia('(max-width: 1023px)').matches)
      document.getElementById('ecg-viewer')?.scrollIntoView({ behavior: 'smooth' });
  };
  const openCase = (id: string) => {
    if (topic && !CASES.find((c) => c.case_id === id && c.category === topic)) setTopic('');
    setCaseId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
    setFocus(null);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-red-900/20 bg-red-800 text-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="text-lg font-bold tracking-tight">AppEcg</h1>
          <span className="hidden text-sm text-red-100 sm:inline">Allenamento alla refertazione ECG a 12 derivazioni</span>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              <span className="text-red-100">Argomento</span>
              <select
                value={topic}
                onChange={(e) => {
                  const t = e.target.value;
                  setTopic(t);
                  const first = t ? CASES.find((c) => c.category === t) : CASES[0];
                  if (first && first.category !== ecgCase.category) setCaseId(first.case_id);
                }}
                className="h-9 max-w-[40vw] rounded-lg border-0 bg-white px-2 text-slate-900"
              >
                <option value="">Tutti ({CASES.length} casi)</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-red-100">Caso</span>
              <select
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                className="h-9 max-w-[60vw] rounded-lg border-0 bg-white px-2 text-slate-900"
              >
                {levels.map((lvl) => (
                  <optgroup key={lvl} label={`Livello ${lvl}`}>
                    {visible
                      .filter((c) => c.level === lvl)
                      .map((c) => (
                        <option key={c.case_id} value={c.case_id}>
                          {CASES.indexOf(c) + 1}. {c.title}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                const i = visible.findIndex((c) => c.case_id === caseId);
                setCaseId(visible[(i + 1) % visible.length].case_id);
              }}
              className="h-9 rounded-lg bg-white/15 px-3 font-semibold text-white hover:bg-white/25"
            >
              Successivo →
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <CaseHeader ecgCase={ecgCase} />
          <EcgViewer
            signal={signal}
            loading={loading}
            error={error}
            highlights={marks}
            highlightBar={
              result && tab === 'correzione' && allMarks.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-red-100 bg-red-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-red-900">Dove guardare:</span>
                  {allMarks.map((h) => (
                    <button
                      key={h.field}
                      type="button"
                      onClick={() => showOnEcg(h.field)}
                      className={`rounded-full px-2 py-0.5 font-semibold ${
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
                    className="ml-auto text-red-900 underline"
                  >
                    {showMarks && !focus ? 'Nascondi' : 'Mostra tutte'}
                  </button>
                </div>
              ) : null
            }
          />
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
                <FeedbackPanel
                  result={result}
                  ecgCase={ecgCase}
                  focus={focus}
                  onShowOnEcg={showOnEcg}
                  suggestions={suggestions}
                  onOpenCase={openCase}
                />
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
