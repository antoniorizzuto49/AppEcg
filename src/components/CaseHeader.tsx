import { useState } from 'react';
import type { EcgCase } from '../types/ecgCase';
import { anonLabel } from '../lib/order';

const LEVEL_CLS = ['', 'bg-emerald-100 text-emerald-800', 'bg-emerald-100 text-emerald-800', 'bg-sky-100 text-sky-800', 'bg-amber-100 text-amber-800', 'bg-orange-100 text-orange-800', 'bg-red-100 text-red-800'];

interface Props {
  ecgCase: EcgCase;
  /** Numero del caso nell'ordine mescolato. */
  number: number;
  /**
   * false prima della correzione: niente titolo, livello, argomento o id PTB-XL (tutti indizi
   * sulla diagnosi), e storia clinica nascosta finché non la si chiede.
   */
  revealed: boolean;
}

/** Intestazione del caso. Prima della risposta mostra solo sesso ed età. */
export function CaseHeader({ ecgCase, number, revealed }: Props) {
  const v = ecgCase.clinical_vignette;
  const id = ecgCase.ptbxl.ecg_id;
  const [showStory, setShowStory] = useState(false);
  const story = revealed || showStory;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-case-id={ecgCase.case_id}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-slate-900">{revealed ? ecgCase.title : `Caso ${number} · ${anonLabel(ecgCase)}`}</h2>
        {revealed && (
          <>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LEVEL_CLS[ecgCase.level]}`}>Livello {ecgCase.level}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{ecgCase.category}</span>
            {id !== null && (
              <a
                href={`https://physionet.org/content/ptb-xl/1.0.3/`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200"
                title="Tracciato reale dal dataset pubblico PTB-XL (CC BY 4.0)"
              >
                PTB-XL · ecg_id {id}
              </a>
            )}
          </>
        )}
      </div>
      {story ? (
        <>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Storia clinica</h3>
          <p className="text-sm leading-relaxed text-slate-700">{v.presentation}</p>
          {v.reconstructed && (
            <p className="mt-2 text-xs text-slate-500">
              Età e sesso sono quelli reali del paziente; PTB-XL non contiene dati clinici, quindi la storia è ricostruita a scopo didattico.
            </p>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={() => setShowStory(true)}
          className="min-h-10 text-left text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          Mostra la storia clinica <span className="font-normal text-slate-500">(può suggerire la diagnosi)</span>
        </button>
      )}
    </section>
  );
}
