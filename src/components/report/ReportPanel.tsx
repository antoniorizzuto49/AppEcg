import type { ReactNode } from 'react';
import {
  AXIS_OPTIONS,
  DIAGNOSIS_OPTIONS,
  type Option,
  PR_OPTIONS,
  QRS_OPTIONS,
  RHYTHM_OPTIONS,
  ST_T_OPTIONS,
} from '../../data/options';
import type { FieldResult, FieldStatus } from '../../lib/grading';
import type { GradedField, StT, UserReport } from '../../types/ecgCase';

interface Props {
  report: UserReport;
  onChange: (r: UserReport) => void;
  onVerify: () => void;
  onReset: () => void;
  /** Dopo la verifica: esito per voce, usato per colorare i campi. */
  results: Record<GradedField, FieldResult> | null;
}

const STATUS_RING: Record<FieldStatus, string> = {
  correct: 'border-emerald-500 bg-emerald-50',
  partial: 'border-amber-500 bg-amber-50',
  wrong: 'border-red-500 bg-red-50',
  missing: 'border-red-300 bg-red-50/50',
};

/** Checklist di refertazione sistematica. */
export function ReportPanel({ report, onChange, onVerify, onReset, results }: Props) {
  const locked = results !== null;
  const set = <K extends keyof UserReport>(k: K, v: UserReport[K]) => onChange({ ...report, [k]: v });

  const toggleStT = (value: StT) => {
    let next: StT[];
    if (report.st_t.includes(value)) next = report.st_t.filter((v) => v !== value);
    // "Normale" esclude le alterazioni e viceversa
    else if (value === 'normale') next = ['normale'];
    else next = [...report.st_t.filter((v) => v !== 'normale'), value];
    set('st_t', next);
  };

  const toggleDiagnosis = (code: string) => {
    let next: string[];
    if (report.diagnosis.includes(code)) next = report.diagnosis.filter((v) => v !== code);
    // "ECG normale" esclude le altre diagnosi e viceversa
    else if (code === 'NORM') next = ['NORM'];
    else next = [...report.diagnosis.filter((v) => v !== 'NORM'), code];
    set('diagnosis', next);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onVerify();
      }}
    >
      <Field n={1} title="Ritmo" status={results?.rhythm.status}>
        <Choice name="rhythm" options={RHYTHM_OPTIONS} value={report.rhythm} disabled={locked} onPick={(v) => set('rhythm', v)} />
      </Field>

      <Field n={2} title="Frequenza cardiaca" status={results?.heart_rate.status}>
        <label className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={10}
            max={350}
            placeholder="es. 75"
            disabled={locked}
            value={report.heart_rate_bpm}
            onChange={(e) => set('heart_rate_bpm', e.target.value)}
            className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-3 text-base tabular-nums disabled:bg-slate-100"
          />
          <span className="text-sm text-slate-600">bpm</span>
        </label>
      </Field>

      <Field n={3} title="Asse elettrico" status={results?.axis.status}>
        <Choice name="axis" options={AXIS_OPTIONS} value={report.axis} disabled={locked} onPick={(v) => set('axis', v)} />
      </Field>

      <Field n={4} title="Intervallo PR" status={results?.pr.status}>
        <Choice name="pr" options={PR_OPTIONS} value={report.pr} disabled={locked} onPick={(v) => set('pr', v)} />
      </Field>

      <Field n={5} title="Complesso QRS" status={results?.qrs.status}>
        <Choice name="qrs" options={QRS_OPTIONS} value={report.qrs} disabled={locked} onPick={(v) => set('qrs', v)} />
      </Field>

      <Field n={6} title="Ripolarizzazione / ST-T" hint="Puoi selezionare più voci" status={results?.st_t.status}>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {ST_T_OPTIONS.map((o) => (
            <label key={o.value} className={pill(report.st_t.includes(o.value), locked)}>
              <input
                type="checkbox"
                className="sr-only"
                checked={report.st_t.includes(o.value)}
                disabled={locked}
                onChange={() => toggleStT(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      </Field>

      <Field n={7} title="Conclusione diagnostica" hint="Tutte quelle presenti" status={results?.diagnosis.status}>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {DIAGNOSIS_OPTIONS.map((o) => (
            <label key={o.value} className={pill(report.diagnosis.includes(o.value), locked)}>
              <input
                type="checkbox"
                className="sr-only"
                checked={report.diagnosis.includes(o.value)}
                disabled={locked}
                onChange={() => toggleDiagnosis(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      </Field>

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        {locked ? (
          <button
            key="reset"
            type="button"
            onClick={(e) => {
              // senza preventDefault il clic, finito il re-render, invierebbe il form vuoto
              e.preventDefault();
              onReset();
            }}
            className="h-11 flex-1 rounded-lg bg-slate-800 font-semibold text-white hover:bg-slate-900">
            Riprova questo caso
          </button>
        ) : (
          <button key="submit" type="submit" className="h-11 flex-1 rounded-lg bg-red-700 font-semibold text-white hover:bg-red-800">
            Verifica referto
          </button>
        )}
      </div>
    </form>
  );
}

function Field({ n, title, hint, status, children }: { n: number; title: string; hint?: string; status?: FieldStatus; children: ReactNode }) {
  return (
    <fieldset className={`rounded-lg border-l-4 px-3 py-2 ${status ? STATUS_RING[status] : 'border-slate-200'}`}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800">
          <span className="mr-1.5 text-slate-400">{n}.</span>
          {title}
        </span>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
      {children}
    </fieldset>
  );
}

function Choice<T extends string>({
  name,
  options,
  value,
  disabled,
  onPick,
}: {
  name: string;
  options: Option<T>[];
  value: string;
  disabled: boolean;
  onPick: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
      {options.map((o) => (
        <label key={o.value} className={pill(value === o.value, disabled)}>
          <input type="radio" className="sr-only" name={name} checked={value === o.value} disabled={disabled} onChange={() => onPick(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

const pill = (active: boolean, disabled: boolean) =>
  [
    'flex min-h-10 cursor-pointer items-center rounded-lg border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-400',
    active ? 'border-red-700 bg-red-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400',
    disabled ? 'cursor-default opacity-80' : '',
  ].join(' ');
