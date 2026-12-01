import type { EcgSignal } from '../types/ecgCase';
import { LEFT_MARGIN_MM, PAPER_HEIGHT_MM, PAPER_WIDTH_MM, buildSegments, rowBaselineMm } from './layout';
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
}

const COLORS = {
  outside: '#e2e8f0',
  paper: '#fff4f2',
  minor: '#f7c6c0',
  major: '#e8877d',
  trace: '#111827',
  label: '#7f1d1d',
  caliper: '#2563eb',
  caliperBg: 'rgba(37, 99, 235, 0.92)',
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
    drawCalibrationPulses(ctx, view);
    drawTraces(ctx, view, signal);
    if (opts.showLabels) drawLabels(ctx, view, signal.duration_s);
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

  const drawLines = (step: number, color: string, lineWidth: number, skipEvery?: number) => {
    ctx.beginPath();
    for (let mm = Math.ceil(firstMmX / step) * step; mm <= lastMmX; mm += step) {
      if (skipEvery && mm % skipEvery === 0) continue;
      const x = Math.round(toScreenX(v, mm)) + 0.5;
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let mm = Math.ceil(firstMmY / step) * step; mm <= lastMmY; mm += step) {
      if (skipEvery && mm % skipEvery === 0) continue;
      const y = Math.round(toScreenY(v, mm)) + 0.5;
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
