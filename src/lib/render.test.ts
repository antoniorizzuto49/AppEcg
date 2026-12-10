/**
 * Calibrazione del tracciato: 25 mm/s e 10 mm/mV a ogni livello di zoom.
 * Un contesto canvas finto registra le coordinate disegnate e le confronta con i valori attesi:
 * 1 mm di carta = 40 ms = 0,1 mV, cioè `scale` pixel per mm qualunque sia lo zoom.
 */
import { describe, expect, it } from 'vitest';
import { LEADS, type EcgSignal, type LeadName } from '../types/ecgCase';
import { LEFT_MARGIN_MM, PAPER_HEIGHT_MM, PAPER_WIDTH_MM, buildSegments, rowBaselineMm } from './layout';
import { caliperReadout, renderEcg, toPaperX, toScreenX, toScreenY, type Viewport } from './render';
import { GAIN_MM_PER_MV, MS_PER_MM, PAPER_SPEED_MM_PER_S, bpmFromMs, microvoltToMm, mmToMs, secondsToMm } from './units';

type Pt = [number, number];
interface Path {
  color: string;
  lineWidth: number;
  points: { kind: 'M' | 'L'; p: Pt }[];
}

/** Contesto 2D finto: registra ogni path al momento dello stroke. */
function recorder(width: number, height: number) {
  const paths: Path[] = [];
  let cur: Path['points'] = [];
  const ctx = {
    canvas: { clientWidth: width, clientHeight: height },
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    font: '',
    textBaseline: 'alphabetic',
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    measureText: (t: string) => ({ width: t.length * 6 }),
    setLineDash() {},
    save() {},
    restore() {},
    setTransform() {},
    arc() {},
    fill() {},
    closePath() {},
    beginPath() {
      cur = [];
    },
    moveTo(x: number, y: number) {
      cur.push({ kind: 'M', p: [x, y] });
    },
    lineTo(x: number, y: number) {
      cur.push({ kind: 'L', p: [x, y] });
    },
    stroke() {
      paths.push({ color: String(ctx.strokeStyle), lineWidth: ctx.lineWidth, points: cur });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, paths };
}

const FS = 500;
const DUR = 10;
/** Segnale di prova: ogni derivazione costante a un valore noto (in µV). */
function flatSignal(uv: (lead: LeadName) => number): EcgSignal {
  const signals = Object.fromEntries(LEADS.map((l) => [l, new Array(FS * DUR).fill(uv(l))])) as Record<LeadName, number[]>;
  return { sampling_rate: FS, duration_s: DUR, units: 'uV', leads: [...LEADS], signals };
}

const TRACE = '#0d1117';
const MAJOR = '#e58a8f';
const MINOR = '#f8c9c9';

// Zoom provati: intero foglio su desktop e su smartphone, zoom minimo, intermedi e massimo (40 px/mm)
const DESKTOP = { w: 950, h: 610 };
const MOBILE = { w: 358, h: 440 };
const fit = (w: number, h: number) => Math.min(w / PAPER_WIDTH_MM, h / PAPER_HEIGHT_MM);
const VIEWS: [string, number, number, Viewport][] = [];
for (const [name, s] of [
  ['desktop', DESKTOP],
  ['smartphone', MOBILE],
] as const) {
  const f = fit(s.w, s.h);
  for (const k of [0.8, 1, 1.25, 2, 3.7, 8]) VIEWS.push([`${name} ${Math.round(k * 100)}%`, s.w, s.h, { scale: f * k, offsetX: 7, offsetY: -3 }]);
  VIEWS.push([`${name} zoom massimo`, s.w, s.h, { scale: 40, offsetX: -2000, offsetY: -500 }]);
}
// Su smartphone il foglio si adatta all'altezza (vedi EcgViewer.fitToPaper)
VIEWS.push(['smartphone adattato in altezza', MOBILE.w, MOBILE.h, { scale: MOBILE.h / PAPER_HEIGHT_MM, offsetX: 0, offsetY: 0 }]);

describe('costanti della carta', () => {
  it('25 mm/s e 10 mm/mV: 1 mm = 40 ms = 0,1 mV, 5 mm = 200 ms = 0,5 mV', () => {
    expect(PAPER_SPEED_MM_PER_S).toBe(25);
    expect(GAIN_MM_PER_MV).toBe(10);
    expect(MS_PER_MM).toBe(40);
    expect(mmToMs(1)).toBe(40);
    expect(mmToMs(5)).toBe(200);
    expect(secondsToMm(1)).toBe(25);
    expect(microvoltToMm(100)).toBeCloseTo(1, 10);
    expect(microvoltToMm(1000)).toBeCloseTo(10, 10);
    expect(bpmFromMs(1000)).toBe(60);
    expect(bpmFromMs(0)).toBe(0);
  });
  it('il foglio contiene 10 s di striscia e 4 righe da 40 mm', () => {
    const strip = buildSegments(DUR).at(-1)!;
    expect(secondsToMm(strip.endS - strip.startS)).toBe(250);
    expect(strip.xMm + 250).toBeLessThanOrEqual(PAPER_WIDTH_MM);
    expect(rowBaselineMm(3) + 20).toBeLessThanOrEqual(PAPER_HEIGHT_MM);
  });
});

describe.each(VIEWS)('%s', (_name, w, h, v) => {
  it('trasformazione carta <-> schermo: 1 mm = scale px', () => {
    expect(toScreenX(v, 11) - toScreenX(v, 10)).toBeCloseTo(v.scale, 9);
    expect(toScreenY(v, 11) - toScreenY(v, 10)).toBeCloseTo(v.scale, 9);
    expect(toPaperX(v, toScreenX(v, 123.4))).toBeCloseTo(123.4, 9);
  });

  it('tracciato: 25 mm/s in orizzontale e 10 mm/mV in verticale', () => {
    const uv = (l: LeadName) => (l === 'I' ? 1000 : l === 'II' ? -500 : 0); // I a +1 mV, II a -0,5 mV
    const { ctx, paths } = recorder(w, h);
    renderEcg(ctx, w, h, v, flatSignal(uv), { showLabels: false, caliper: { enabled: false, aMm: 0, bMm: 0 } });
    const trace = paths.filter((p) => p.color === TRACE).at(-1)!;
    // Il primo tratto è la derivazione I (riga 0, colonna 0): 2,5 s = 1250 campioni
    const pts = trace.points.slice(0, 1250).map((x) => x.p);
    const dx = v.scale * secondsToMm(1 / FS); // 0,05 mm per campione a 500 Hz
    for (let i = 1; i < pts.length; i += 97) expect(pts[i][0] - pts[i - 1][0]).toBeCloseTo(dx, 6);
    expect(pts[1249][0] - pts[0][0]).toBeCloseTo(v.scale * 25 * (1249 / FS), 6);
    expect(pts[0][0]).toBeCloseTo(toScreenX(v, LEFT_MARGIN_MM), 6);
    // +1 mV = 10 mm sopra la linea di base della riga 0
    for (const [, y] of pts) expect(toScreenY(v, rowBaselineMm(0)) - y).toBeCloseTo(10 * v.scale, 6);
    // La striscia del ritmo (II, ultima) a -0,5 mV = 5 mm sotto la linea di base della riga 3
    const strip = trace.points.slice(-FS * DUR).map((x) => x.p);
    for (const [, y] of strip) expect(y - toScreenY(v, rowBaselineMm(3))).toBeCloseTo(5 * v.scale, 6);
    expect(strip.at(-1)![0] - strip[0][0]).toBeCloseTo(v.scale * 25 * ((FS * DUR - 1) / FS), 6);
  });

  it('impulso di taratura: 1 mV = 10 mm, largo 200 ms = 5 mm', () => {
    const { ctx, paths } = recorder(w, h);
    renderEcg(ctx, w, h, v, flatSignal(() => 0), { showLabels: false, caliper: { enabled: false, aMm: 0, bMm: 0 } });
    const pulse = paths.filter((p) => p.color === TRACE)[0].points.slice(0, 6).map((x) => x.p);
    expect(pulse[1][1] - pulse[2][1]).toBeCloseTo(10 * v.scale, 6); // salita di 1 mV
    expect(pulse[3][0] - pulse[2][0]).toBeCloseTo(5 * v.scale, 6); // plateau di 200 ms
  });

  it('griglia: linee spesse ogni 5 mm, sottili ogni 1 mm, allineate alla carta', () => {
    const { ctx, paths } = recorder(w, h);
    renderEcg(ctx, w, h, v, null, { showLabels: false, caliper: { enabled: false, aMm: 0, bMm: 0 } });
    const xs = (color: string) => {
      const p = paths.find((q) => q.color === color);
      if (!p) return [];
      // linee verticali: coppie moveTo/lineTo con la stessa x
      const out: number[] = [];
      for (let i = 0; i + 1 < p.points.length; i += 2) if (p.points[i].p[0] === p.points[i + 1].p[0]) out.push(p.points[i].p[0]);
      return [...new Set(out)].sort((a, b) => a - b);
    };
    const major = xs(MAJOR);
    expect(major.length).toBeGreaterThan(1);
    for (const x of major) {
      // ogni linea spessa cade su un multiplo di 5 mm (allineamento al pixel: ±0,5 px)
      const mm = toPaperX(v, x);
      expect(Math.abs(mm - Math.round(mm / 5) * 5) * v.scale).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    for (let i = 1; i < major.length; i++) expect(Math.abs(major[i] - major[i - 1] - 5 * v.scale)).toBeLessThanOrEqual(1 + 1e-6);
    if (v.scale >= 3) {
      const minor = xs(MINOR);
      expect(minor.length).toBeGreaterThan(0);
      for (const x of minor) {
        const mm = toPaperX(v, x);
        expect(Math.abs(mm - Math.round(mm)) * v.scale).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(Math.round(mm) % 5).not.toBe(0);
      }
    } else expect(xs(MINOR)).toEqual([]);
  });

  it('calibro: la distanza fra le linee in mm diventa ms e bpm', () => {
    for (const mm of [1, 5, 20, 25]) {
      const r = caliperReadout({ enabled: true, aMm: 50, bMm: 50 + mm });
      expect(r.ms).toBeCloseTo(mm * 40, 9);
      expect(r.bpm).toBeCloseTo(60000 / (mm * 40), 9);
      // linee trascinate in pixel: la lettura non dipende dallo zoom
      const aPx = toScreenX(v, 50);
      const bPx = aPx + mm * v.scale;
      expect(mmToMs(toPaperX(v, bPx) - toPaperX(v, aPx))).toBeCloseTo(mm * 40, 6);
    }
  });
});
