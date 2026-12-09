import type { EcgSignal } from '../types/ecgCase';
import type { Highlight } from './highlight';
import { LEFT_MARGIN_MM, type LeadSegment, PAPER_HEIGHT_MM, PAPER_WIDTH_MM, ROW_HEIGHT_MM, buildSegments, rowBaselineMm } from './layout';
import { GAIN_MM_PER_MV, bpmFromMs, microvoltToMm, mmToMs, secondsToMm } from './units';

/**
 * Trasformazione carta -> schermo.
 * Un punto a `xMm` millimetri dal bordo della carta si trova a
 * `offsetX + xMm * scale` pixel CSS dal bordo del canvas.
 */
export interface Viewport {
  scale: number; // pixel CSS per millimetro
  offsetX: number;
  offsetY: number;
}

export interface CaliperState {
  enabled: boolean;
  aMm: number; // posizione orizzontale delle due linee, in mm di carta
  bMm: number;
}

export interface RenderOptions {
  showLabels: boolean;
  caliper: CaliperState;
  /** Zone da evidenziare dopo la correzione. */
  highlights?: Highlight[];
  /** Campioni dei QRS riconosciuti nella striscia del ritmo (per numerarli). */
  beats?: number[];
}

const COLORS = {
  outside: '#e7ecee',
  // Carta millimetrata rosa classica
  paper: '#fff7f7',
  minor: '#f8c9c9',
  major: '#e58a8f',
  trace: '#0d1117',
  label: '#8f1d26',
  caliper: '#1b5561',
  caliperBg: 'rgba(27, 85, 97, 0.94)',
};

export const toScreenX = (v: Viewport, mm: number) => v.offsetX + mm * v.scale;
export const toScreenY = (v: Viewport, mm: number) => v.offsetY + mm * v.scale;
export const toPaperX = (v: Viewport, px: number) => (px - v.offsetX) / v.scale;

/** Disegna l'intero foglio ECG. `width`/`height` sono in pixel CSS. */
export function renderEcg(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  view: Viewport,
  signal: EcgSignal | null,
  opts: RenderOptions,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = COLORS.outside;
  ctx.fillRect(0, 0, width, height);

  drawGrid(ctx, width, height, view);
  if (signal) {
    const hl = opts.highlights ?? [];
    if (hl.length) drawHighlightBoxes(ctx, view, signal.duration_s, hl);
    drawCalibrationPulses(ctx, view);
    drawTraces(ctx, view, signal);
    if (opts.showLabels) drawLabels(ctx, view, signal.duration_s);
    if (hl.length) drawHighlightTags(ctx, view, signal, hl, opts.beats ?? []);
  }
  if (opts.caliper.enabled) drawCaliper(ctx, height, view, opts.caliper);
}

/**
 * Griglia millimetrata: linee sottili ogni 1 mm, spesse ogni 5 mm.
 * Si disegnano solo le linee visibili; quelle da 1 mm spariscono quando
 * sarebbero più fitte di ~3 px (diventerebbero solo un alone rosa).
 */
function drawGrid(ctx: CanvasRenderingContext2D, width: number, height: number, v: Viewport) {
  const x0 = Math.max(0, toScreenX(v, 0));
  const y0 = Math.max(0, toScreenY(v, 0));
  const x1 = Math.min(width, toScreenX(v, PAPER_WIDTH_MM));
  const y1 = Math.min(height, toScreenY(v, PAPER_HEIGHT_MM));
  if (x1 <= x0 || y1 <= y0) return;

  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  const firstMmX = Math.max(0, Math.floor(toPaperX(v, x0)));
  const lastMmX = Math.min(PAPER_WIDTH_MM, Math.ceil(toPaperX(v, x1)));
  const firstMmY = Math.max(0, Math.floor((y0 - v.offsetY) / v.scale));
  const lastMmY = Math.min(PAPER_HEIGHT_MM, Math.ceil((y1 - v.offsetY) / v.scale));

  // Allineamento al pixel del dispositivo per linee nitide: floor + 0,5 sposta la linea di
  // al massimo mezzo pixel fisico, in entrambe le direzioni (nessuno spostamento sistematico
  // rispetto al tracciato, che non viene arrotondato).
  const d = ctx.getTransform?.().a || 1;
  const snap = (px: number) => (Math.floor(px * d) + 0.5) / d;
  const drawLines = (step: number, color: string, lineWidth: number, skipEvery?: number) => {
    ctx.beginPath();
    for (let mm = Math.ceil(firstMmX / step) * step; mm <= lastMmX; mm += step) {
      if (skipEvery && mm % skipEvery === 0) continue;
      const x = snap(toScreenX(v, mm));
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let mm = Math.ceil(firstMmY / step) * step; mm <= lastMmY; mm += step) {
      if (skipEvery && mm % skipEvery === 0) continue;
      const y = snap(toScreenY(v, mm));
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  if (v.scale >= 3) drawLines(1, COLORS.minor, 1, 5);
  drawLines(5, COLORS.major, v.scale >= 3 ? 1.2 : 0.8);
}

/** Impulso di taratura: 1 mV (10 mm) per 200 ms (5 mm) all'inizio di ogni riga. */
function drawCalibrationPulses(ctx: CanvasRenderingContext2D, v: Viewport) {
  ctx.beginPath();
  for (let row = 0; row < 4; row++) {
    const base = rowBaselineMm(row);
    const pts: [number, number][] = [
      [2, base],
      [3, base],
      [3, base - GAIN_MM_PER_MV],
      [8, base - GAIN_MM_PER_MV],
      [8, base],
      [LEFT_MARGIN_MM - 0.5, base],
    ];
    pts.forEach(([x, y], i) => {
      const sx = toScreenX(v, x);
      const sy = toScreenY(v, y);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
  }
  ctx.strokeStyle = COLORS.trace;
  ctx.lineWidth = traceWidth(v);
  ctx.stroke();
}

const traceWidth = (v: Viewport) => Math.min(2.2, Math.max(1, v.scale * 0.28));

function drawTraces(ctx: CanvasRenderingContext2D, v: Viewport, signal: EcgSignal) {
  const fs = signal.sampling_rate;
  ctx.beginPath();
  for (const seg of buildSegments(signal.duration_s)) {
    const data = signal.signals[seg.lead];
    if (!data) continue;
    const i0 = Math.round(seg.startS * fs);
    const i1 = Math.min(data.length - 1, Math.round(seg.endS * fs) - 1);
    for (let i = i0; i <= i1; i++) {
      const xMm = seg.xMm + secondsToMm(i / fs - seg.startS);
      const yMm = seg.baselineMm - microvoltToMm(data[i]);
      const sx = toScreenX(v, xMm);
      const sy = toScreenY(v, yMm);
      if (i === i0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    // Piccolo segno verticale che separa le colonne, come sulle stampe reali
    if (seg.startS > 0 && seg.endS - seg.startS < signal.duration_s) {
      const sx = toScreenX(v, seg.xMm);
      ctx.moveTo(sx, toScreenY(v, seg.baselineMm - 3));
      ctx.lineTo(sx, toScreenY(v, seg.baselineMm + 3));
    }
  }
  ctx.strokeStyle = COLORS.trace;
  ctx.lineWidth = traceWidth(v);
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawLabels(ctx: CanvasRenderingContext2D, v: Viewport, durationS: number) {
  const fontPx = Math.max(10, Math.min(18, v.scale * 3.2));
  ctx.font = `600 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillStyle = COLORS.label;
  ctx.textBaseline = 'alphabetic';
  for (const seg of buildSegments(durationS)) {
    ctx.fillText(seg.lead, toScreenX(v, seg.xMm + 1.5), toScreenY(v, seg.baselineMm - 12));
  }
}

const TONE = {
  wrong: { fill: 'rgba(220, 38, 38, 0.10)', stroke: 'rgba(220, 38, 38, 0.85)', tag: '#b91c1c' },
  partial: { fill: 'rgba(217, 119, 6, 0.10)', stroke: 'rgba(217, 119, 6, 0.9)', tag: '#b45309' },
};

/** buildSegments mette la striscia del ritmo per ultima, dopo le 12 derivazioni. */
const isStrip = (i: number) => i === 12;

/** Segmenti (riquadri sulla carta) toccati da un'evidenziazione. */
function highlightedSegments(durationS: number, h: Highlight) {
  return buildSegments(durationS).filter((seg, i) => (isStrip(i) ? h.strip : h.leads.includes(seg.lead)));
}

function segmentBox(v: Viewport, seg: LeadSegment) {
  const pad = 0.6;
  const x = toScreenX(v, seg.xMm + pad);
  const y = toScreenY(v, seg.baselineMm - ROW_HEIGHT_MM / 2 + pad);
  return { x, y, w: secondsToMm(seg.endS - seg.startS - 0.05) * v.scale - pad * v.scale, h: (ROW_HEIGHT_MM - 2 * pad) * v.scale };
}

/** Riquadri colorati attorno alle derivazioni da guardare (sotto il tracciato). */
function drawHighlightBoxes(ctx: CanvasRenderingContext2D, v: Viewport, durationS: number, hls: Highlight[]) {
  ctx.save();
  for (const h of hls) {
    const t = TONE[h.tone];
    for (const seg of highlightedSegments(durationS, h)) {
      const b = segmentBox(v, seg);
      ctx.fillStyle = t.fill;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = t.stroke;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }
  ctx.restore();
}

/** Etichette delle voci, frecce ST e numerazione dei QRS (sopra il tracciato). */
function drawHighlightTags(ctx: CanvasRenderingContext2D, v: Viewport, signal: EcgSignal, hls: Highlight[], beats: number[]) {
  const fontPx = Math.max(10, Math.min(15, v.scale * 2.6));
  ctx.save();
  ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  // Più voci sullo stesso riquadro: etichette affiancate
  const used = new Map<string, number>();
  for (const h of hls) {
    const t = TONE[h.tone];
    for (const seg of highlightedSegments(signal.duration_s, h)) {
      const key = `${seg.lead}@${seg.xMm}@${seg.baselineMm}`;
      const n = used.get(key) ?? 0;
      used.set(key, n + 1);
      const b = segmentBox(v, seg);
      let text = h.label;
      if (h.field === 'st_t' && h.stUp?.includes(seg.lead)) text = 'ST ↑';
      else if (h.field === 'st_t' && h.stDown?.includes(seg.lead)) text = 'ST ↓';
      const tw = ctx.measureText(text).width + fontPx;
      const tx = b.x + b.w - tw - 4;
      const ty = b.y + 4 + n * (fontPx + 6);
      ctx.fillStyle = t.tag;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, fontPx + 4, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(text, tx + fontPx / 2, ty + (fontPx + 4) / 2 + 0.5);
    }
  }
  // Numerazione dei QRS sulla striscia del ritmo
  if (beats.length && hls.some((h) => h.beats)) {
    const fs = signal.sampling_rate;
    const y = toScreenY(v, rowBaselineMm(3) + ROW_HEIGHT_MM / 2 - 6);
    ctx.textAlign = 'center';
    beats.forEach((idx, k) => {
      const x = toScreenX(v, LEFT_MARGIN_MM + secondsToMm(idx / fs));
      ctx.fillStyle = TONE.wrong.tag;
      ctx.beginPath();
      ctx.arc(x, y + fontPx / 2, fontPx * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(k + 1), x, y + fontPx / 2 + 0.5);
    });
  }
  ctx.restore();
}

/** Calibro: due linee verticali e la misura dell'intervallo tra di esse. */
function drawCaliper(ctx: CanvasRenderingContext2D, height: number, v: Viewport, c: CaliperState) {
  const xa = toScreenX(v, c.aMm);
  const xb = toScreenX(v, c.bMm);
  ctx.save();
  ctx.strokeStyle = COLORS.caliper;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(xa, 0);
  ctx.lineTo(xa, height);
  ctx.moveTo(xb, 0);
  ctx.lineTo(xb, height);
  ctx.stroke();
  ctx.setLineDash([]);

  // Maniglie in alto, più facili da afferrare con il dito
  ctx.fillStyle = COLORS.caliper;
  for (const x of [xa, xb]) {
    ctx.beginPath();
    ctx.arc(x, 14, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Barra orizzontale ed etichetta con la misura
  const { ms, bpm } = caliperReadout(c);
  const left = Math.min(xa, xb);
  const right = Math.max(xa, xb);
  const y = 34;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  const text = `${Math.round(ms)} ms · ${Math.round(bpm)} bpm`;
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 12;
  const cx = Math.min(Math.max((left + right) / 2, tw / 2 + 4), ctx.canvas.clientWidth - tw / 2 - 4);
  ctx.fillStyle = COLORS.caliperBg;
  ctx.fillRect(cx - tw / 2, y + 6, tw, 20);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, y + 16);
  ctx.restore();
}

/** Distanza tra le linee del calibro e frequenza stimata, se fosse un RR. */
export function caliperReadout(c: CaliperState) {
  const ms = mmToMs(Math.abs(c.bMm - c.aMm));
  return { ms, bpm: bpmFromMs(ms) };
}
