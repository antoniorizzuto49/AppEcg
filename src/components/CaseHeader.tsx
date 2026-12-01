import type { EcgCase } from '../types/ecgCase';

const DIFFICULTY_CLS: Record<EcgCase['difficulty'], string> = {
  base: 'bg-emerald-100 text-emerald-800',
  intermedio: 'bg-amber-100 text-amber-800',
  avanzato: 'bg-red-100 text-red-800',
};

/** Vignetta clinica: dà il contesto senza svelare la diagnosi. */
export function CaseHeader({ ecgCase }: { ecgCase: EcgCase }) {
  const v = ecgCase.clinical_vignette;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-slate-900">{ecgCase.title}</h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${DIFFICULTY_CLS[ecgCase.difficulty]}`}>{ecgCase.difficulty}</span>
        <span className="text-sm text-slate-500">
          {v.sex === 'M' ? 'Uomo' : 'Donna'}, {v.age} anni
        </span>
        {ecgCase.ptbxl.source === 'synthetic' && (
          <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500" title="Tracciato generato al computer per la demo">
            tracciato sintetico
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-slate-700">{v.presentation}</p>
    </section>
  );
}
