import { useCallback, useEffect, useRef, useState } from 'react';
import type { EcgSignal } from '../../types/ecgCase';
import type { Highlight } from '../../lib/highlight';
import { detectBeats } from '../../lib/beats';
import { RHYTHM_STRIP_LEAD } from '../../lib/layout';
import { PAPER_HEIGHT_MM, PAPER_WIDTH_MM } from '../../lib/layout';
import { type CaliperState, type Viewport, caliperReadout, renderEcg, toPaperX, toScreenX } from '../../lib/render';
import { ViewerToolbar } from './ViewerToolbar';

interface Props {
  signal: EcgSignal | null;
  loading: boolean;
  error: string | null;
  /** Zone da evidenziare dopo la correzione (vuoto prima della verifica). */
  highlights?: Highlight[];
  /** Testo sopra il tracciato quando ci sono evidenziazioni. */
  highlightBar?: React.ReactNode;
  /** id della sezione (default "ecg-viewer"; serve se nella pagina ci sono più tracciati). */
  id?: string;
}

const MAX_SCALE = 40; // px per mm: abbastanza per misurare un PR al millisecondo
const HANDLE_HIT_PX = 14;

/**
 * Visualizzatore ECG su canvas.
 *
 * Lo stato di vista (zoom/pan) e del calibro vive in ref, non in React state:
 * durante un trascinamento si ridisegna a 60 fps senza far renderizzare React.
 * Solo la lettura del calibro (ms/bpm) passa in uno state per la toolbar.
 */
export function EcgViewer({ signal, loading, error, highlights = [], highlightBar, id = 'ecg-viewer' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const viewRef = useRef<Viewport>({ scale: 1, offsetX: 0, offsetY: 0 });
  const fitScaleRef = useRef(1);
  const caliperRef = useRef<CaliperState>({ enabled: false, aMm: 60, bMm: 80 });
  const showLabelsRef = useRef(true);
  const signalRef = useRef<EcgSignal | null>(signal);
  const frameRef = useRef<number | null>(null);
  const highlightsRef = useRef<Highlight[]>(highlights);
  const beatsRef = useRef<number[]>([]);

  const [showLabels, setShowLabels] = useState(true);
  const [caliperOn, setCaliperOn] = useState(false);
  const [readout, setReadout] = useState(caliperReadout(caliperRef.current));
  const [zoomPct, setZoomPct] = useState(100);

  // ---- Disegno (al massimo una volta per frame) ----
  const draw = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const { width, height } = sizeRef.current;
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Vista corrente esposta per i test di calibrazione (e2e/): px per mm e spostamento
      const v = viewRef.current;
      canvas.dataset.scale = String(v.scale);
      canvas.dataset.offsetX = String(v.offsetX);
      canvas.dataset.offsetY = String(v.offsetY);
      renderEcg(ctx, width, height, viewRef.current, signalRef.current, {
        showLabels: showLabelsRef.current,
        caliper: caliperRef.current,
        highlights: highlightsRef.current,
        beats: beatsRef.current,
      });
    });
  }, []);

  /** Riporta la vista all'intero foglio, centrato. */
  const fitToPaper = useCallback(() => {
    const { width, height } = sizeRef.current;
    if (!width || !height) return;
    const whole = Math.min(width / PAPER_WIDTH_MM, height / PAPER_HEIGHT_MM);
    // Su schermi stretti l'intero foglio sarebbe illeggibile: si adatta in altezza,
    // si parte dal bordo sinistro e si scorre col dito.
    const narrow = width < 640;
    const scale = narrow ? height / PAPER_HEIGHT_MM : whole;
    fitScaleRef.current = whole;
    viewRef.current = {
      scale,
      offsetX: narrow ? 0 : (width - PAPER_WIDTH_MM * scale) / 2,
      offsetY: (height - PAPER_HEIGHT_MM * scale) / 2,
    };
    setZoomPct(Math.round((scale / whole) * 100));
    draw();
  }, [draw]);

  /** Zoom attorno a un punto dello schermo (il punto sotto il cursore resta fermo). */
  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const v = viewRef.current;
      const min = fitScaleRef.current * 0.8;
      const scale = Math.min(MAX_SCALE, Math.max(min, v.scale * factor));
      const k = scale / v.scale;
      viewRef.current = { scale, offsetX: cx - (cx - v.offsetX) * k, offsetY: cy - (cy - v.offsetY) * k };
      setZoomPct(Math.round((scale / fitScaleRef.current) * 100));
      draw();
    },
    [draw],
  );

  // ---- Dimensionamento: il canvas segue il contenitore, nitido anche su schermi retina ----
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ro = new ResizeObserver(() => {
      const width = container.clientWidth;
      // Altezza proporzionale al foglio, ma mai troppo bassa su smartphone
      const height = Math.round(Math.min(Math.max(width * (PAPER_HEIGHT_MM / PAPER_WIDTH_MM), width < 640 ? 440 : 320), window.innerHeight * 0.75));
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.height = `${height}px`;
      // Primo disegno o larghezza cambiata (rotazione dello smartphone, finestra ridimensionata):
      // la vista precedente non avrebbe più senso, quindi si riadatta il foglio.
      const widthChanged = sizeRef.current.width !== width;
      sizeRef.current = { width, height };
      if (widthChanged) fitToPaper();
      else draw();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [draw, fitToPaper]);

  // Nuovo caso: nuovo segnale, vista riadattata al foglio
  useEffect(() => {
    signalRef.current = signal;
    beatsRef.current = signal ? detectBeats(signal.signals[RHYTHM_STRIP_LEAD], signal.sampling_rate) : [];
    fitToPaper();
  }, [signal, fitToPaper]);

  useEffect(() => {
    highlightsRef.current = highlights;
    draw();
  }, [highlights, draw]);

  // ---- Interazioni con puntatore (mouse, dito, penna) ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pointers = new Map<number, { x: number; y: number }>();
    let mode: 'none' | 'pan' | 'caliperA' | 'caliperB' | 'pinch' = 'none';
    let last = { x: 0, y: 0 };
    let pinchDist = 0;

    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const updateReadout = () => setReadout(caliperReadout(caliperRef.current));

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        mode = 'pinch';
        return;
      }
      const c = caliperRef.current;
      const v = viewRef.current;
      const hit = e.pointerType === 'touch' ? HANDLE_HIT_PX * 1.6 : HANDLE_HIT_PX;
      if (c.enabled && Math.abs(p.x - toScreenX(v, c.aMm)) < hit) mode = 'caliperA';
      else if (c.enabled && Math.abs(p.x - toScreenX(v, c.bMm)) < hit) mode = 'caliperB';
      else mode = 'pan';
      last = p;
    };

    const onMove = (e: PointerEvent) => {
      const p = local(e);
      const c = caliperRef.current;
      const v = viewRef.current;
      if (!pointers.has(e.pointerId)) {
        // Solo hover: cursore a doppia freccia sopra le linee del calibro
        const near = c.enabled && Math.min(Math.abs(p.x - toScreenX(v, c.aMm)), Math.abs(p.x - toScreenX(v, c.bMm))) < HANDLE_HIT_PX;
        canvas.style.cursor = near ? 'ew-resize' : 'grab';
        return;
      }
      pointers.set(e.pointerId, p);

      if (mode === 'pinch' && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) zoomAt(dist / pinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinchDist = dist;
      } else if (mode === 'pan') {
        v.offsetX += p.x - last.x;
        v.offsetY += p.y - last.y;
        canvas.style.cursor = 'grabbing';
        draw();
      } else if (mode === 'caliperA' || mode === 'caliperB') {
        const mm = Math.max(0, Math.min(PAPER_WIDTH_MM, toPaperX(v, p.x)));
        if (mode === 'caliperA') c.aMm = mm;
        else c.bMm = mm;
        updateReadout();
        draw();
      }
      last = p;
    };

    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 1) {
        // Dopo un pinch, il dito rimasto continua a spostare il foglio
        last = [...pointers.values()][0];
        mode = 'pan';
      } else if (pointers.size === 0) {
        mode = 'none';
        canvas.style.cursor = 'grab';
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [draw, zoomAt]);

  // ---- Comandi della toolbar ----
  const toggleLabels = () => {
    showLabelsRef.current = !showLabelsRef.current;
    setShowLabels(showLabelsRef.current);
    draw();
  };

  const toggleCaliper = () => {
    const c = caliperRef.current;
    c.enabled = !c.enabled;
    if (c.enabled) {
      // Le linee compaiono al centro della zona visibile, distanti 20 mm (800 ms)
      const center = toPaperX(viewRef.current, sizeRef.current.width / 2);
      c.aMm = Math.max(0, center - 10);
      c.bMm = Math.min(PAPER_WIDTH_MM, center + 10);
      setReadout(caliperReadout(c));
    }
    setCaliperOn(c.enabled);
    draw();
  };

  const zoomCenter = (factor: number) => zoomAt(factor, sizeRef.current.width / 2, sizeRef.current.height / 2);

  return (
    <section id={id} className="scroll-mt-16 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <ViewerToolbar
        zoomPct={zoomPct}
        showLabels={showLabels}
        caliperOn={caliperOn}
        readout={readout}
        onZoomIn={() => zoomCenter(1.25)}
        onZoomOut={() => zoomCenter(0.8)}
        onReset={fitToPaper}
        onToggleLabels={toggleLabels}
        onToggleCaliper={toggleCaliper}
      />
      {highlightBar}
      <div ref={containerRef} className="relative w-full">
        <canvas
          ref={canvasRef}
          className="block w-full cursor-grab touch-none select-none"
          aria-label="Tracciato ECG a 12 derivazioni. Trascina per spostare, rotella o pizzico per lo zoom."
          role="img"
        />
        {(loading || error) && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-sm font-medium text-slate-600">
            {error ?? 'Caricamento del tracciato…'}
          </div>
        )}
      </div>
      <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
        25 mm/s · 10 mm/mV · quadratino 1 mm = 40 ms / 0,1 mV · quadrato grande 5 mm = 200 ms / 0,5 mV
      </p>
    </section>
  );
}
