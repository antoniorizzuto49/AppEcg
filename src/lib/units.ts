/**
 * Taratura standard della carta ECG e conversioni.
 * 25 mm/s  ->  1 mm = 40 ms,  5 mm = 200 ms
 * 10 mm/mV ->  1 mm = 0,1 mV
 */
export const PAPER_SPEED_MM_PER_S = 25;
export const GAIN_MM_PER_MV = 10;

export const MS_PER_MM = 1000 / PAPER_SPEED_MM_PER_S; // 40 ms

export const mmToMs = (mm: number) => mm * MS_PER_MM;
export const secondsToMm = (s: number) => s * PAPER_SPEED_MM_PER_S;
export const microvoltToMm = (uv: number) => (uv / 1000) * GAIN_MM_PER_MV;

/** Frequenza (bpm) corrispondente a un intervallo RR in ms. */
export const bpmFromMs = (ms: number) => (ms > 0 ? 60000 / ms : 0);
