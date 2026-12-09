import type { LeadName } from '../types/ecgCase';
import { secondsToMm } from './units';

/**
 * Disposizione standard di stampa "3×4 + striscia del ritmo":
 * ogni colonna mostra 2,5 s consecutivi, e la quarta riga mostra DII per 10 s.
 * Tutte le misure sono in millimetri di carta.
 */
export const COLUMN_SECONDS = 2.5;
export const LEFT_MARGIN_MM = 10; // spazio per l'impulso di taratura
export const TOP_MARGIN_MM = 5;
export const ROW_HEIGHT_MM = 40;
export const ROWS = 4;

export const GRID_3X4: LeadName[][] = [
  ['I', 'aVR', 'V1', 'V4'],
  ['II', 'aVL', 'V2', 'V5'],
  ['III', 'aVF', 'V3', 'V6'],
];
export const RHYTHM_STRIP_LEAD: LeadName = 'II';

export const PAPER_WIDTH_MM = LEFT_MARGIN_MM + secondsToMm(COLUMN_SECONDS * 4) + 5; // 265 mm
export const PAPER_HEIGHT_MM = TOP_MARGIN_MM * 2 + ROW_HEIGHT_MM * ROWS; // 170 mm

/** Ordinata (mm) della linea isoelettrica di una riga. */
export const rowBaselineMm = (row: number) => TOP_MARGIN_MM + ROW_HEIGHT_MM * row + ROW_HEIGHT_MM / 2;

/** Un tratto di derivazione da disegnare: quale segnale, quale finestra, dove. */
export interface LeadSegment {
  lead: LeadName;
  startS: number;
  endS: number;
  xMm: number; // ascissa sulla carta dell'istante startS
  baselineMm: number;
}

export function buildSegments(durationS: number): LeadSegment[] {
  const segments: LeadSegment[] = [];
  GRID_3X4.forEach((rowLeads, row) => {
    rowLeads.forEach((lead, col) => {
      const startS = col * COLUMN_SECONDS;
      segments.push({
        lead,
        startS,
        endS: Math.min(startS + COLUMN_SECONDS, durationS),
        xMm: LEFT_MARGIN_MM + secondsToMm(startS),
        baselineMm: rowBaselineMm(row),
      });
    });
  });
  segments.push({
    lead: RHYTHM_STRIP_LEAD,
    startS: 0,
    endS: Math.min(COLUMN_SECONDS * 4, durationS),
    xMm: LEFT_MARGIN_MM,
    baselineMm: rowBaselineMm(3),
  });
  return segments;
}
