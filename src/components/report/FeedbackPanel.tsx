import type { FieldStatus, GradeResult } from '../../lib/grading';
import type { EcgCase, GradedField } from '../../types/ecgCase';
import type { Suggestion } from '../../lib/similar';
import { REFERENCES, caseLicenseSummary, caseSourceIds } from '../../data/references';

const BADGE: Record<FieldStatus, { text: string; cls: string }> = {
  correct: { text: 'Corretto', cls: 'bg-emerald-100 text-emerald-800' },
  partial: { text: 'Parziale', cls: 'bg-amber-100 text-amber-800' },
  wrong: { text: 'Errato', cls: 'bg-red-100 text-red-800' },
  missing: { text: 'Non compilato', cls: 'bg-red-50 text-red-700' },
};

/** Esito della verifica: punteggio, voce per voce, poi la spiegazione del caso. */
interface Props {
  result: GradeResult;
  ecgCase: EcgCase;
  /** Mostra sul tracciato dove guardare per una voce (null = tutte le voci sbagliate). */
  onShowOnEcg: (field: GradedField | null) => void;
  focus: GradedField | null;
  suggestions: Suggestion[];
  onOpenCase: (caseId: string) => void;
  /** Apre il confronto con un ECG tipico (assente se non c'è un caso da confrontare). */
  onCompare?: () => void;
}

export function FeedbackPanel({ result, ecgCase, onShowOnEcg, focus, suggestions, onOpenCase, onCompare }: Props) {
  const gt = ecgCase.ground_truth_report;
  const ex = ecgCase.didactic_explanation;
  const scoreCls = result.score >= 80 ? 'text-emerald-700' : result.score >= 50 ? 'text-amber-700' : 'text-red-700';
  const toReview = result.fields.filter((f) => f.status !== 'correct');
  const dxWrong = result.fields.some((f) => f.field === 'diagnosis' && f.status !== 'correct');

  return (
    <section className="flex flex-col gap-5" aria-live="polite">
      <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3">
        <span className="font-semibold text-brand-900">Punteggio</span>
        <span className={`text-3xl font-bold tabular-nums ${scoreCls}`}>{result.score}/100</span>
      </div>

      {toReview.length === 0 ? (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          Ottimo lavoro: il tuo referto coincide con quello validato in tutte le voci.
        </p>
      ) : (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-950">
          <p className="mb-1 font-semibold">Da ripassare: {toReview.map((f) => f.title).join(', ')}</p>
          <p>Sotto ogni voce trovi perché la risposta attesa è quella e dove studiare l'argomento. Sul tracciato sono evidenziate le derivazioni da guardare.</p>
        </div>
      )}

      {onCompare && (
        <button
          type="button"
          onClick={onCompare}
          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
            dxWrong ? 'border-brand-700 bg-brand-700 text-white hover:bg-brand-800' : 'border-brand-200 bg-white text-brand-900 hover:bg-brand-50'
          }`}
        >
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 7h7l1.5-3 2 7 1.5-4H21M3 17h5l1.5-2 1.5 4 2-8 1.5 6H21" />
          </svg>
          <span>
            <span className="block font-semibold">{dxWrong ? 'Confronta con l\'ECG tipico' : 'Confronta con un ECG tipico'}</span>
            <span className={`block text-sm ${dxWrong ? 'text-brand-100' : 'text-slate-600'}`}>
              Affiancato a questo tracciato, con le differenze evidenziate
            </span>
          </span>
        </button>
      )}

      <ol className="flex flex-col gap-3">
        {result.fields.map((f) => (
          <li key={f.field} className="rounded-lg border border-slate-200 p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">{f.title}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[f.status].cls}`}>{BADGE[f.status].text}</span>
            </div>
            <dl className="mb-2 grid grid-cols-[auto_1fr] gap-x-2 text-sm">
              <dt className="text-slate-500">Tua risposta</dt>
              <dd className="text-slate-800">{f.userAnswer}</dd>
              <dt className="text-slate-500">Atteso</dt>
              <dd className="font-medium text-slate-900">{f.expected}</dd>
            </dl>
            <p className="text-sm leading-relaxed text-slate-700">{f.explanation}</p>
            <SourceLinks ids={f.sources ?? []} label={f.status === 'correct' ? 'Fonti' : 'Dove ripassare'} />
            <button
              type="button"
              onClick={() => onShowOnEcg(f.field)}
              className={`mt-2 rounded-md border px-2 py-1 text-xs font-semibold ${
                focus === f.field ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {focus === f.field ? 'Evidenziato sul tracciato' : 'Mostra sul tracciato'}
            </button>
          </li>
        ))}
      </ol>

      {suggestions.length > 0 && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
          <h3 className="mb-2 font-semibold text-brand-950">Esercitati su ECG simili</h3>
          <div className="flex flex-col gap-3">
            {suggestions.map((s) => (
              <div key={s.reason}>
                <p className="mb-1 text-xs font-medium text-brand-900">{s.reason}</p>
                <ul className="flex flex-col gap-1">
                  {s.cases.map((c) => (
                    <li key={c.case_id}>
                      <button
                        type="button"
                        onClick={() => onOpenCase(c.case_id)}
                        className="min-h-11 w-full rounded-lg bg-white px-3 py-2 text-left text-sm text-slate-800 shadow-sm hover:bg-brand-100"
                      >
                        <span className="mr-1 text-xs font-semibold text-brand-700">Liv. {c.level}</span> {c.title} →
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="mb-2 font-semibold text-slate-900">Referto modello</h3>
        <dl className="grid grid-cols-1 gap-y-1 text-sm sm:grid-cols-[9rem_1fr]">
          <Row k="Ritmo" v={gt.rhythm} />
          <Row k="Frequenza" v={`${gt.heart_rate_bpm} bpm`} />
          <Row k="Asse" v={gt.axis} />
          <Row k="Onde P" v={gt.p_wave} />
          <Row k="PR" v={gt.pr_interval_ms} />
          <Row k="QRS" v={gt.qrs_complex} />
          <Row k="ST e onde T" v={gt.st_t_changes} />
          <Row k="QTc" v={gt.qtc_ms} />
          <Row k="Conclusione" v={gt.primary_diagnosis} strong />
        </dl>
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <h3 className="mb-2 font-semibold text-slate-900">Reperti chiave</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {ex.key_findings.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <h4 className="mt-3 mb-1 text-sm font-semibold text-slate-800">Dove guardare</h4>
        <div className="flex flex-wrap gap-1.5">
          {ex.leads_to_inspect.map((l) => (
            <span key={l} className="rounded-md bg-ecg-50 px-2 py-0.5 text-xs font-semibold text-ecg-700">
              {l}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
        <h3 className="mb-1 font-semibold text-amber-900">Insidie ed errori tipici</h3>
        <p className="text-sm leading-relaxed text-amber-950">{ex.common_pitfalls}</p>
      </div>

      <Bibliography ecgCase={ecgCase} />
    </section>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <>
      <dt className="text-slate-500">{k}</dt>
      <dd className={strong ? 'font-semibold text-slate-900' : 'text-slate-800'}>{v}</dd>
    </>
  );
}

/** Link brevi alle fonti di una singola spiegazione. */
function SourceLinks({ ids, label }: { ids: string[]; label: string }) {
  const refs = ids.map((id) => REFERENCES[id]).filter(Boolean);
  if (!refs.length) return null;
  return (
    <p className={`mt-2 text-xs ${label === 'Fonti' ? 'text-slate-500' : 'font-medium text-red-900'}`}>
      {label}:{' '}
      {refs.map((r, i) => (
        <span key={r.id}>
          {i > 0 && ' · '}
          <a href={r.url} target="_blank" rel="noreferrer" className="text-brand-700 underline decoration-brand-300 hover:decoration-brand-700">
            {r.short}
          </a>
        </span>
      ))}
    </p>
  );
}

/** Bibliografia completa del caso: fonti delle spiegazioni più dati e struttura didattica. */
function Bibliography({ ecgCase }: { ecgCase: EcgCase }) {
  const refs = caseSourceIds(ecgCase).map((id) => REFERENCES[id]).filter(Boolean);
  const lic = caseLicenseSummary(ecgCase);
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <h3 className="mb-2 font-semibold text-slate-900">Bibliografia</h3>
      <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
        {refs.map((r) => (
          <li key={r.id}>
            {r.citation}{' '}
            <a href={r.url} target="_blank" rel="noreferrer" className="break-all text-brand-700 underline">
              {r.url.replace('https://', '')}
            </a>
            {r.pmid && <span> · PMID {r.pmid}</span>}
            <span className="ml-1 whitespace-nowrap text-slate-500">· {r.license}</span>
            {r.commercial_use === 'no' && (
              <span className="ml-1 rounded bg-amber-100 px-1 py-px text-[10px] font-semibold text-amber-800">non commerciale</span>
            )}
          </li>
        ))}
      </ol>
      {ecgCase.content_license && (
        <p className="mt-3 text-xs text-slate-500">
          Tracciato: {ecgCase.content_license.tracciato}. Testi: {ecgCase.content_license.testi}.
          {!lic.commercialReady && ' Alcune letture consigliate hanno licenza non commerciale.'}
        </p>
      )}
      {ecgCase.review.status !== 'revisionato' && (
        <p className="mt-3 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-500">
          Testi didattici in bozza, non ancora revisionati da un cardiologo.
        </p>
      )}
    </div>
  );
}
