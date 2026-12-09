/**
 * Riconoscimento semplice dei QRS (derivata, energia, soglia, periodo refrattario),
 * sufficiente per numerare i battiti su un tracciato pulito. Restituisce gli indici
 * dei campioni dei picchi.
 */
export function detectBeats(x: number[], fs: number): number[] {
  const n = x.length;
  if (n < fs) return [];
  const d = new Float64Array(n);
  for (let i = 2; i < n - 2; i++) {
    const v = -x[i - 2] - 2 * x[i - 1] + 2 * x[i + 1] + x[i + 2];
    d[i] = v * v;
  }
  // Integrazione su finestra mobile di 120 ms
  const w = Math.round(0.12 * fs);
  const e = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += d[i] - (i >= w ? d[i - w] : 0);
    e[i] = acc / w;
  }
  const sorted = Array.from(e).sort((a, b) => a - b);
  const thr = 0.3 * sorted[Math.floor(n * 0.99)];
  const refractory = Math.round(0.25 * fs);
  const half = Math.round(0.08 * fs);
  const median = [...x].sort((a, b) => a - b)[Math.floor(n / 2)];
  const peaks: number[] = [];
  let i = 0;
  while (i < n) {
    if (e[i] > thr) {
      // Fine del tratto sopra soglia, poi picco del segnale (in valore assoluto) nella zona
      let j = i;
      while (j < n && e[j] > thr) j++;
      let best = Math.max(0, i - half);
      for (let k = best; k < Math.min(n, j); k++) if (Math.abs(x[k] - median) > Math.abs(x[best] - median)) best = k;
      if (!peaks.length || best - peaks[peaks.length - 1] > refractory) peaks.push(best);
      i = Math.max(j, best + refractory);
    } else i++;
  }
  return dropSpurious(peaks);
}

/**
 * Elimina i falsi battiti (di solito un'onda T o P alta presa per un QRS): un picco che
 * divide in due pezzi corti un intervallo R-R normale. Nella fibrillazione atriale un R-R
 * corto è seguito da uno di durata qualsiasi, quindi la somma dei due resta ben sopra la
 * mediana e il battito vero non viene toccato.
 */
function dropSpurious(peaks: number[]): number[] {
  if (peaks.length < 4) return peaks;
  const rr = peaks.slice(1).map((v, i) => v - peaks[i]);
  const med = [...rr].sort((a, b) => a - b)[rr.length >> 1];
  const out = [peaks[0]];
  for (let k = 1; k < peaks.length - 1; k++) {
    const before = peaks[k] - out[out.length - 1];
    const after = peaks[k + 1] - peaks[k];
    const short = Math.min(before, after) < 0.6 * med;
    if (short && before + after < 1.3 * med) continue;
    out.push(peaks[k]);
  }
  out.push(peaks[peaks.length - 1]);
  return out;
}
