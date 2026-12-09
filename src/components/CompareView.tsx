import { useEffect, useMemo, useRef, useState } from 'react';
import type { EcgCase, EcgSignal } from '../types/ecgCase';
import { EcgViewer } from './viewer/EcgViewer';
import { useSignal } from '../lib/useSignal';
import { highlightFor } from '../lib/highlight';
import { AXIS_OPTIONS, DIAGNOSIS_OPTIONS, PR_OPTIONS, QRS_OPTIONS, RHYTHM_OPTIONS, ST_T_OPTIONS, labelOf } from '../data/options';

interface Target {
  code: string;
  kind: 'giusta' | 'tua';
  typical: EcgCase;
}

interface Props {
  current: EcgCase;
  currentSignal: EcgSignal | null;
  targets: Target[];
  onClose: () => void;
}

/** Le voci della chiave di correzione, in parole, per confrontare due casi riga per riga. */
function keyRows(c: EcgCase) {
  const k = c.answer_key;
  return [
    { label: 'Ritmo', value: labelOf(RHYTHM_OPTIONS, k.rhythm) },
    { label: 'Frequenza', value: `${k.heart_rate_bpm} bpm`, numeric: k.heart_rate_bpm },
    { label: 'Asse', value: labelOf(AXIS_OPTIONS, k.axis) },
    { label: 'PR', value: labelOf(PR_OPTIONS, k.pr) },
    { label: 'QRS', value: labelOf(QRS_OPTIONS, k.qrs) },
    { label: 'ST-T', value: k.st_t.map((v) => labelOf(ST_T_OPTIONS, v)).join(', ') },
    { label: 'Diagnosi', value: labelOf(DIAGNOSIS_OPTIONS, k.diagnosis) },
  ];
}

/**
 * Confronto guidato: il caso appena refertato accanto a un ECG tipico della diagnosi
 * giusta (o di quella scelta per errore), con le derivazioni chiave evidenziate su
 * entrambi e una tabella che mette in risalto le voci che cambiano.
 */
export function CompareView({ current, currentSignal, targets, onClose }: Props) {
  const [sel, setSel] = useState(0);
  const target = targets[Math.min(sel, targets.length - 1)];
  const typical = target.typical;
  const { signal, loading, error } = useSignal(typical.signal_file);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const dxLabel = labelOf(DIAGNOSIS_OPTIONS, target.code);
  const marksCurrent = useMemo(() => [highlightFor({ field: 'diagnosis', status: 'partial' }, current)], [current]);
  const marksTypical = useMemo(() => [highlightFor({ field: 'diagnosis', status: 'partial' }, typical)], [typical]);
  const rowsA = keyRows(current);
  const rowsB = keyRows(typical);
  const differs = rowsA.map((r, i) => {
    const b = rowsB[i];
    // La frequenza conta come diversa solo se lo scarto è clinicamente rilevante
    if (r.numeric !== undefined && b.numeric !== undefined) return Math.abs(r.numeric - b.numeric) > 15;
    return r.value !== b.value;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-brand-950/50 sm:items-start sm:p-4" role="dialog" aria-modal="true" aria-labelledby="compare-title">
      <div className="flex w-full max-w-6xl flex-col overflow-hidden bg-canvas sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:shadow-2xl">
        <div className="safe-top flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <h2 id="compare-title" className="text-lg font-bold text-brand-900">
              Confronto guidato
            </h2>
            <p className="truncate text-sm text-slate-600">
              {target.kind === 'giusta' ? `Stessa diagnosi in un altro paziente: ${dxLabel}` : `La diagnosi che hai scelto: ${dxLabel}`}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="ml-auto h-11 rounded-xl border border-slate-300 bg-white px-4 font-semibold text-slate-700 hover:bg-slate-50"
          >
            Chiudi
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {targets.length > 1 && (
            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2" role="tablist">
              {targets.map((t, i) => (
                <button
                  key={t.code + t.kind}
                  type="button"
                  role="tab"
                  aria-selected={i === sel}
                  onClick={() => setSel(i)}
                  className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${
                    i === sel ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300'
                  }`}
                >
                  <span className="block text-xs opacity-80">{t.kind === 'giusta' ? 'Diagnosi corretta' : 'La tua risposta'}</span>
                  <span className="font-semibold">{labelOf(DIAGNOSIS_OPTIONS, t.code)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Voce</th>
                  <th className="px-3 py-2 font-semibold">Questo caso</th>
                  <th className="px-3 py-2 font-semibold">ECG tipico</th>
                </tr>
              </thead>
              <tbody>
                {rowsA.map((r, i) => (
                  <tr key={r.label} className={`border-t border-slate-100 ${differs[i] ? 'bg-amber-50' : ''}`}>
                    <th scope="row" className="px-3 py-2 text-left font-medium text-slate-600">
                      {r.label}
                      {differs[i] && <span className="ml-1.5 rounded bg-amber-200 px-1 text-[11px] font-bold text-amber-900">diverso</span>}
                    </th>
                    <td className={`px-3 py-2 ${differs[i] ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{r.value}</td>
                    <td className={`px-3 py-2 ${differs[i] ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{rowsB[i].value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <figure>
              <figcaption className="mb-1.5 flex items-baseline gap-2 text-sm">
                <span className="font-semibold text-slate-900">Questo caso</span>
                <span className="text-slate-500">{current.title}</span>
              </figcaption>
              <EcgViewer id="ecg-compare-current" signal={currentSignal} loading={!currentSignal} error={null} highlights={marksCurrent} />
            </figure>
            <figure>
              <figcaption className="mb-1.5 flex flex-wrap items-baseline gap-2 text-sm">
                <span className="font-semibold text-slate-900">ECG tipico: {dxLabel}</span>
                <span className="text-slate-500">
                  {typical.title} · PTB-XL {typical.ptbxl.ecg_id}
                </span>
              </figcaption>
              <EcgViewer id="ecg-compare-typical" signal={signal} loading={loading} error={error} highlights={marksTypical} />
            </figure>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-2 font-semibold text-slate-900">Cosa riconoscere: {dxLabel}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
              {typical.didactic_explanation.key_findings.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              Le derivazioni evidenziate in giallo sono quelle in cui la diagnosi si vede meglio, su entrambi i tracciati.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
