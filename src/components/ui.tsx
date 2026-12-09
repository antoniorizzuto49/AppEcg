import type { ReactNode } from 'react';

/** Mattoncini grafici comuni alle schermate. */

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>{children}</section>;
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight text-brand-950">{children}</h2>
      {aside}
    </div>
  );
}

/** Barra di avanzamento orizzontale (valore tra 0 e 1). */
export function Bar({ value, tone = 'brand', label }: { value: number; tone?: 'brand' | 'good' | 'warn' | 'bad'; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const color = { brand: 'bg-brand-600', good: 'bg-emerald-600', warn: 'bg-amber-500', bad: 'bg-red-600' }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Stat({ value, label, hint }: { value: ReactNode; label: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="text-2xl font-bold tracking-tight text-brand-900 tabular-nums sm:text-3xl">{value}</div>
      <div className="text-sm font-medium text-slate-600">{label}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export const btnPrimary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 font-semibold text-white transition-colors hover:bg-brand-800 active:bg-brand-900 disabled:bg-slate-300';
export const btnSecondary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-800 transition-colors hover:bg-slate-50 active:bg-slate-100';

/** Tono del punteggio: verde da 80, ambra da 50, rosso sotto. */
export const scoreTone = (s: number): 'good' | 'warn' | 'bad' => (s >= 80 ? 'good' : s >= 50 ? 'warn' : 'bad');
export const scoreText = (s: number) => (s >= 80 ? 'text-emerald-700' : s >= 50 ? 'text-amber-700' : 'text-red-700');

const dayFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
/** "oggi", "domani" o la data per esteso. */
export function dayLabel(t: number, now: number) {
  const a = new Date(t);
  const b = new Date(now);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  const diff = Math.round((a.getTime() - b.getTime()) / 86_400_000);
  if (diff <= 0) return 'oggi';
  if (diff === 1) return 'domani';
  return dayFmt.format(new Date(t));
}

/** Descrizione dei livelli (schema ECG Made Simple). */
export const LEVEL_NAMES: Record<number, string> = {
  1: 'Basi',
  2: 'Aritmie e blocchi AV',
  3: 'Conduzione e ipertrofie',
  4: 'Ischemia e infarto',
  5: 'Ragionamento avanzato',
  6: 'Elettrofisiologia',
};
