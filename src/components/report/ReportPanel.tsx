import { type ReactNode, useEffect, useRef, useState } from 'react';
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
  /** Testo del pulsante di invio (default "Verifica referto"). */
  submitLabel?: string;
  /** Nasconde "Riprova questo caso" (es. revisione di un esame). */
  hideRetry?: boolean;
}

const STEPS = 7;
const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;

const STATUS_RING: Record<FieldStatus, string> = {
  correct: 'border-emerald-500 bg-emerald-50',
  partial: 'border-amber-500 bg-amber-50',
  wrong: 'border-red-500 bg-red-50',
  missing: 'border-red-300 bg-red-50/50',
};

/** Checklist di refertazione sistematica. */
export function ReportPanel({ report, onChange, onVerify, onReset, results, submitLabel = 'Verifica referto', hideRetry }: Props) {
  const locked = results !== null;
  const set = <K extends keyof UserReport>(k: K, v: UserReport[K]) => onChange({ ...report, [k]: v });

  // Su smartphone una voce alla volta, con pulsanti grandi nella parte bassa dello schermo
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const advanceTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, []);
  // Referto svuotato (nuovo caso o "Riprova"): si riparte dalla prima voce
  const empty = !report.rhythm && !report.heart_rate_bpm && !report.axis && !report.pr && !report.qrs && !report.st_t.length && !report.diagnosis.length;
  useEffect(() => {
    if (empty) setStep(0);
  }, [empty]);
  const goTo = (n: number) => {
    // Una scelta manuale annulla l'avanzamento automatico in sospeso
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
    setStep(Math.max(0, Math.min(STEPS - 1, n)));
    if (isNarrow()) formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  /** Scelta singola su smartphone: si passa da soli alla voce successiva. */
  const pickAndAdvance = <K extends keyof UserReport>(k: K, v: UserReport[K]) => {
    set(k, v);
    if (!isNarrow() || step >= STEPS - 1) return;
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => goTo(step + 1), 220);
  };
  const answered: boolean[] = [
    !!report.rhythm,
    report.heart_rate_bpm.trim() !== '',
    !!report.axis,
    !!report.pr,
    !!report.qrs,
    report.st_t.length > 0,
    report.diagnosis.length > 0,
  ];
  const FIELDS: GradedField[] = ['rhythm', 'heart_rate', 'axis', 'pr', 'qrs', 'st_t', 'diagnosis'];
  const submit = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    onVerify();
  };
  /** Su smartphone, prima della verifica, si vede solo la voce corrente. */
  const stepCls = (i: number) => (locked || i === step ? '' : 'max-lg:hidden');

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
      ref={formRef}
      className="flex scroll-mt-16 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {!locked && (
        <div className="flex items-center gap-1.5 lg:hidden" aria-label="Voci del referto">
          {answered.map((ok, i) => (
            <button
              key={FIELDS[i]}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Voce ${i + 1}${ok ? ', compilata' : ''}`}
              aria-current={i === step ? 'step' : undefined}
              className={`h-9 flex-1 rounded-lg text-sm font-bold tabular-nums transition-colors ${
                i === step ? 'bg-brand-700 text-white' : ok ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}

      <Field n={1} title="Ritmo" status={results?.rhythm.status} className={stepCls(0)}>
        <Choice name="rhythm" options={RHYTHM_OPTIONS} value={report.rhythm} disabled={locked} onPick={(v) => pickAndAdvance('rhythm', v)} />
      </Field>

      <Field n={2} title="Frequenza cardiaca" hint="Usa il calibro o conta i QRS × 6" status={results?.heart_rate.status} className={stepCls(1)}>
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
            onKeyDown={(e) => {
              // Su smartphone "Invio" sulla tastiera numerica passa alla voce successiva
              if (e.key === 'Enter' && isNarrow() && step < STEPS - 1) {
                e.preventDefault();
                goTo(step + 1);
              }
            }}
            enterKeyHint="next"
            className="h-12 w-32 rounded-xl border border-slate-300 bg-white px-3 text-lg tabular-nums focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none disabled:bg-slate-100 lg:h-10 lg:w-28 lg:text-base"
          />
          <span className="text-sm text-slate-600">bpm</span>
        </label>
      </Field>

      <Field n={3} title="Asse elettrico" status={results?.axis.status} className={stepCls(2)}>
        <Choice name="axis" options={AXIS_OPTIONS} value={report.axis} disabled={locked} onPick={(v) => pickAndAdvance('axis', v)} />
      </Field>

      <Field n={4} title="Intervallo PR" status={results?.pr.status} className={stepCls(3)}>
        <Choice name="pr" options={PR_OPTIONS} value={report.pr} disabled={locked} onPick={(v) => pickAndAdvance('pr', v)} />
      </Field>

      <Field n={5} title="Complesso QRS" status={results?.qrs.status} className={stepCls(4)}>
        <Choice name="qrs" options={QRS_OPTIONS} value={report.qrs} disabled={locked} onPick={(v) => pickAndAdvance('qrs', v)} />
      </Field>

      <Field n={6} title="Ripolarizzazione / ST-T" hint="Puoi selezionare più voci" status={results?.st_t.status} className={stepCls(5)}>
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

      <Field n={7} title="Conclusione diagnostica" hint="Tutte quelle presenti" status={results?.diagnosis.status} className={stepCls(6)}>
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

      <div className="safe-bottom sticky bottom-0 z-10 -mx-4 flex gap-2 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur lg:pb-3">
        {locked ? (
          !hideRetry && (
            <button
              key="reset"
              type="button"
              onClick={(e) => {
                // senza preventDefault il clic, finito il re-render, invierebbe il form vuoto
                e.preventDefault();
                onReset();
              }}
              className="h-12 flex-1 rounded-xl bg-slate-800 font-semibold text-white hover:bg-slate-900 lg:h-11"
            >
              Riprova questo caso
            </button>
          )
        ) : (
          <>
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={step === 0}
              aria-label="Voce precedente"
              className="h-12 w-14 rounded-xl border border-slate-300 bg-white text-xl font-semibold text-slate-700 disabled:opacity-40 lg:hidden"
            >
              ‹
            </button>
            {step < STEPS - 1 && (
              <button type="button" onClick={() => goTo(step + 1)} className="h-12 flex-1 rounded-xl bg-brand-700 font-semibold text-white active:bg-brand-800 lg:hidden">
                Avanti ›
              </button>
            )}
            <button
              key="submit"
              type="submit"
              onClick={(e) => {
                // Gestito qui e non dall'invio del form: in un iframe senza "allow-forms"
                // (es. anteprima incorporata) il browser bloccherebbe l'evento submit
                e.preventDefault();
                submit();
              }}
              className={`h-12 flex-1 rounded-xl bg-brand-700 font-semibold text-white hover:bg-brand-800 active:bg-brand-900 lg:h-11 ${step < STEPS - 1 ? 'max-lg:hidden' : ''}`}
            >
              {submitLabel}
            </button>
          </>
        )}
      </div>
    </form>
  );
}

function Field({
  n,
  title,
  hint,
  status,
  className = '',
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  status?: FieldStatus;
  className?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className={`rounded-lg border-l-4 px-3 py-2 ${status ? STATUS_RING[status] : 'border-brand-100'} ${className}`}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-base font-semibold text-slate-800 lg:text-sm">
          <span className="mr-1.5 text-brand-400 tabular-nums">{n}.</span>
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
    'flex min-h-13 cursor-pointer items-center rounded-xl border px-4 py-2 text-base transition-colors select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400 lg:min-h-10 lg:rounded-lg lg:px-3 lg:py-1.5 lg:text-sm',
    active ? 'border-brand-700 bg-brand-700 font-medium text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 active:bg-brand-50',
    disabled ? 'cursor-default opacity-80' : '',
  ].join(' ');
