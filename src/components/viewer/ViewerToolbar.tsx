interface Props {
  zoomPct: number;
  showLabels: boolean;
  caliperOn: boolean;
  readout: { ms: number; bpm: number };
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onToggleLabels: () => void;
  onToggleCaliper: () => void;
}

const base = 'inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-lg border px-2.5 text-sm font-medium sm:h-9 sm:min-w-9';
const btn = `${base} border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100`;
const btnOn = `${base} border-brand-700 bg-brand-700 text-white hover:bg-brand-800`;

/** Barra comandi sopra il tracciato: zoom, calibro, etichette delle derivazioni. */
export function ViewerToolbar(p: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
      <div className="flex items-center gap-1">
        <button type="button" className={btn} onClick={p.onZoomOut} aria-label="Riduci zoom">
          −
        </button>
        <span className="hidden w-14 text-center text-sm tabular-nums text-slate-600 sm:inline">{p.zoomPct}%</span>
        <button type="button" className={btn} onClick={p.onZoomIn} aria-label="Aumenta zoom">
          +
        </button>
        <button type="button" className={btn} onClick={p.onReset}>
          Adatta
        </button>
      </div>

      <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />

      <button type="button" className={p.caliperOn ? btnOn : btn} onClick={p.onToggleCaliper} aria-pressed={p.caliperOn}>
        Calibro
      </button>
      <button type="button" className={p.showLabels ? btnOn : btn} onClick={p.onToggleLabels} aria-pressed={p.showLabels}>
        Derivazioni
      </button>

      {p.caliperOn && (
        <div className="ml-auto rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold tabular-nums text-brand-800" aria-live="polite">
          {Math.round(p.readout.ms)} ms · {Math.round(p.readout.bpm)} bpm
        </div>
      )}
    </div>
  );
}
