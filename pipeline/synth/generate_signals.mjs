#!/usr/bin/env node
/**
 * Generatore di tracciati ECG SINTETICI per i casi dimostrativi dell'MVP.
 *
 * Serve solo finché la pipeline PTB-XL (passo 3) non produce casi da record reali.
 * Il formato in uscita è identico a quello che produrrà la pipeline:
 *   500 Hz, 10 s, 12 derivazioni nell'ordine PTB-XL, campioni interi in µV.
 *
 * Modello: ogni battito è una somma di gaussiane (P, Q, R, S, T) con ampiezze
 * diverse per derivazione, più un eventuale spostamento del tratto ST.
 * Le derivazioni periferiche III, aVR, aVL, aVF NON sono generate a parte:
 * si ricavano da I e II con le leggi di Einthoven/Goldberger, quindi il
 * tracciato è sempre coerente (es. l'asse calcolato a mano torna).
 *
 * Uso:  node pipeline/synth/generate_signals.mjs   (scrive in public/signals/)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FS = 500; // Hz, come records500 di PTB-XL
const DURATION = 10; // s
const N = FS * DURATION;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../public/signals');

const INDEPENDENT = ['I', 'II', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
const ALL_LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

/** Generatore pseudo-casuale con seme fisso: i file sono riproducibili. */
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussianNoise(rand) {
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

const gauss = (t, mu, sigma) => Math.exp(-0.5 * ((t - mu) / sigma) ** 2);
/** Gaussiana asimmetrica: l'onda T sale più lentamente di quanto scende. */
const asymGauss = (t, mu, sUp, sDown) => gauss(t, mu, t < mu ? sUp : sDown);
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/**
 * Forma d'onda di un battito, con t in secondi relativo al picco R.
 * `timing` è comune a tutte le derivazioni, `amp` è specifico della derivazione (mV).
 */
function beatValue(t, timing, amp) {
  const { pr, qrs, qt, hasP } = timing;
  const qrsOn = -qrs / 2;
  const jPoint = qrs / 2;
  const tEnd = qrsOn + qt;
  let v = 0;
  if (hasP && amp.P) {
    // Onda P di ~100 ms che inizia `pr` secondi prima dell'inizio del QRS
    v += amp.P * gauss(t, qrsOn - pr + 0.05, 0.022);
  }
  if (amp.Q) v += amp.Q * gauss(t, -qrs * 0.28, qrs * 0.09);
  if (amp.R) v += amp.R * gauss(t, 0, qrs * 0.11);
  if (amp.S) v += amp.S * gauss(t, qrs * 0.28, qrs * 0.1);
  if (amp.T) {
    const tPeak = tEnd - 0.1;
    v += amp.T * asymGauss(t, tPeak, 0.05, 0.032);
  }
  if (amp.ST) {
    // Spostamento del tratto ST: parte dal punto J e si esaurisce con la fine della T
    v += amp.ST * sigmoid((t - jPoint) / 0.004) * (1 - sigmoid((t - (tEnd - 0.06)) / 0.025));
  }
  return v;
}

/**
 * Costruisce il segnale di un caso.
 * @param {object} spec
 *   beats: tempi dei picchi R (s)
 *   timing: { pr, qrs, qt, hasP }
 *   amps: ampiezze per derivazione indipendente
 *   fib: ampiezza dell'attività fibrillatoria per derivazione (solo FA)
 */
function synthesize(spec, seed) {
  const rand = mulberry32(seed);
  const sig = {};
  for (const lead of INDEPENDENT) sig[lead] = new Float64Array(N);

  // Fasi casuali per la linea di base e le onde f (uguali per tutte le derivazioni
  // del piano frontale, così restano coerenti dopo la derivazione di III, aVR...)
  const wanderPhase = rand() * 2 * Math.PI;
  const fibComponents = Array.from({ length: 4 }, () => ({
    f: 5 + rand() * 2.5, // 5-7.5 Hz: frequenza tipica delle onde f
    phase: rand() * 2 * Math.PI,
    w: 0.5 + rand() * 0.5,
  }));

  for (let i = 0; i < N; i++) {
    const t = i / FS;
    for (const lead of INDEPENDENT) {
      const amp = spec.amps[lead];
      let v = 0;
      for (const r of spec.beats) {
        const dt = t - r;
        if (dt < -0.45 || dt > 0.6) continue; // fuori dalla finestra del battito
        v += beatValue(dt, spec.timing, amp);
      }
      if (spec.fib?.[lead]) {
        let f = 0;
        for (const c of fibComponents) f += c.w * Math.sin(2 * Math.PI * c.f * t + c.phase);
        v += (spec.fib[lead] * f) / 1.5;
      }
      // Lieve deriva della linea di base (respiro) e rumore di fondo
      v += 0.02 * Math.sin(2 * Math.PI * 0.18 * t + wanderPhase + lead.length);
      v += 0.008 * gaussianNoise(rand);
      sig[lead][i] = v;
    }
  }

  // Derivazioni periferiche ricavate (Einthoven e Goldberger)
  const out = {};
  const I = sig.I;
  const II = sig.II;
  const derived = {
    III: (k) => II[k] - I[k],
    aVR: (k) => -(I[k] + II[k]) / 2,
    aVL: (k) => I[k] - II[k] / 2,
    aVF: (k) => II[k] - I[k] / 2,
  };
  for (const lead of ALL_LEADS) {
    const arr = new Array(N);
    for (let k = 0; k < N; k++) {
      const mv = derived[lead] ? derived[lead](k) : sig[lead][k];
      arr[k] = Math.round(mv * 1000); // mV -> µV interi
    }
    out[lead] = arr;
  }
  return { sampling_rate: FS, duration_s: DURATION, units: 'uV', leads: ALL_LEADS, signals: out };
}

/** Battiti regolari con piccola aritmia respiratoria. */
function regularBeats(hr, start, seed) {
  const rand = mulberry32(seed);
  const rr = 60 / hr;
  const beats = [];
  for (let t = start - rr; t < DURATION + rr; t += rr + (rand() - 0.5) * 0.02) beats.push(t);
  return beats;
}

/** Battiti irregolarmente irregolari (FA): RR casuali attorno alla media. */
function irregularBeats(meanHr, seed) {
  const rand = mulberry32(seed);
  const mean = 60 / meanHr;
  const beats = [];
  let t = -0.5;
  while (t < DURATION + 1) {
    beats.push(t);
    t += mean * (0.62 + rand() * 0.76); // range ~0.62x-1.38x del RR medio
  }
  return beats;
}

/** Frequenza media misurata sui battiti che cadono nei 10 s. */
function measuredHr(beats) {
  const inside = beats.filter((b) => b >= 0 && b <= DURATION);
  const rr = (inside.at(-1) - inside[0]) / (inside.length - 1);
  return Math.round(60 / rr);
}

// ---------------------------------------------------------------------------
// Ampiezze di base (mV) di un ECG normale. Asse risultante ~ +55°.
// ---------------------------------------------------------------------------
const NORMAL_AMPS = {
  I: { P: 0.08, Q: -0.05, R: 0.75, S: -0.1, T: 0.22 },
  II: { P: 0.13, Q: -0.06, R: 1.15, S: -0.15, T: 0.3 },
  V1: { P: 0.06, R: 0.25, S: -0.95, T: 0.08 },
  V2: { P: 0.07, R: 0.45, S: -1.35, T: 0.45 },
  V3: { P: 0.07, R: 0.8, S: -0.9, T: 0.45 },
  V4: { P: 0.07, Q: -0.04, R: 1.3, S: -0.5, T: 0.4 },
  V5: { P: 0.07, Q: -0.08, R: 1.4, S: -0.25, T: 0.35 },
  V6: { P: 0.06, Q: -0.08, R: 1.2, S: -0.1, T: 0.3 },
};
const withChanges = (base, changes) =>
  Object.fromEntries(Object.entries(base).map(([k, v]) => [k, { ...v, ...(changes[k] ?? {}) }]));

const CASES = [
  {
    id: 'normal-001',
    seed: 11,
    beats: regularBeats(72, 0.35, 101),
    timing: { pr: 0.16, qrs: 0.09, qt: 0.38, hasP: true },
    amps: NORMAL_AMPS,
  },
  {
    id: 'stemi-ant-001',
    seed: 22,
    beats: regularBeats(96, 0.2, 202),
    timing: { pr: 0.15, qrs: 0.09, qt: 0.34, hasP: true },
    // Sopraslivellamento ST V1-V4 (max V2-V3) con T iperacute, perdita della R
    // in V1-V3, lieve sopraslivellamento in I/aVL e speculare sottoslivellamento
    // in II, III, aVF (III = II - I, aVF = II - I/2).
    amps: withChanges(NORMAL_AMPS, {
      I: { ST: 0.08, T: 0.28 },
      II: { ST: -0.1, T: 0.08 },
      V1: { R: 0.06, S: -0.85, ST: 0.22, T: 0.35 },
      V2: { R: 0.1, S: -0.95, ST: 0.38, T: 0.75 },
      V3: { R: 0.25, S: -0.7, ST: 0.35, T: 0.75 },
      V4: { R: 0.75, S: -0.45, ST: 0.24, T: 0.6 },
      V5: { ST: 0.08, T: 0.4 },
    }),
  },
  {
    id: 'af-001',
    seed: 33,
    beats: irregularBeats(112, 303),
    timing: { pr: 0, qrs: 0.085, qt: 0.32, hasP: false },
    amps: withChanges(NORMAL_AMPS, {
      I: { T: 0.15 },
      II: { T: 0.18 },
      V5: { T: 0.25 },
      V6: { T: 0.2 },
    }),
    // Onde f più evidenti in V1 e nelle inferiori, come nella realtà
    fib: { I: 0.03, II: 0.07, V1: 0.11, V2: 0.07, V3: 0.04, V4: 0.03, V5: 0.03, V6: 0.02 },
  },
];

mkdirSync(OUT_DIR, { recursive: true });
for (const c of CASES) {
  const signal = synthesize(c, c.seed);
  const file = join(OUT_DIR, `${c.id}.json`);
  writeFileSync(file, JSON.stringify(signal));
  console.log(`${c.id}: ${measuredHr(c.beats)} bpm medi -> ${file}`);
}
