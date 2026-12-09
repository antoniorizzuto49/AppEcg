#!/usr/bin/env node
/**
 * Test end-to-end nel browser (Playwright), sull'app compilata e servita da `vite preview`.
 *
 *  1. Casi: per ogni caso compila il referto dall'interfaccia con la chiave e con tutte le
 *     risposte alternative corrette di src/lib/__fixtures__/alternative-answers.json
 *     (un'alternativa per voce in ogni giro: le voci sono corrette in modo indipendente).
 *     Ogni giro deve dare 100.
 *  2. Calibrazione: a diversi livelli di zoom, su desktop e smartphone, misura sui pixel del
 *     canvas la distanza tra le linee spesse della griglia (5 mm) e controlla che il calibro
 *     legga 40 ms per mm.
 *
 * Uso: npm run build && npx vite preview --port 4173 & node e2e/run.mjs [--url http://localhost:4173/]
 * Variabili: E2E_ONLY=cases|calibration, CHROMIUM_PATH (eseguibile del browser, facoltativo).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('..', import.meta.url).pathname;
const URL_ARG = process.argv.indexOf('--url');
const BASE = URL_ARG > 0 ? process.argv[URL_ARG + 1] : 'http://localhost:4173/';
const ONLY = process.env.E2E_ONLY;

// ---- Etichette delle opzioni, lette dal sorgente (così il test segue l'app) ----
const optionsSrc = readFileSync(join(ROOT, 'src/data/options.ts'), 'utf8');
function optionLabels(name) {
  const block = optionsSrc.split(`export const ${name}`)[1].split('];')[0];
  return Object.fromEntries([...block.matchAll(/value: '([^']+)', label: '([^']+)'/g)].map((m) => [m[1], m[2]]));
}
const LABELS = {
  rhythm: optionLabels('RHYTHM_OPTIONS'),
  axis: optionLabels('AXIS_OPTIONS'),
  pr: optionLabels('PR_OPTIONS'),
  qrs: optionLabels('QRS_OPTIONS'),
  st_t: optionLabels('ST_T_OPTIONS'),
  diagnosis: optionLabels('DIAGNOSIS_OPTIONS'),
};
const FIELDSET = { rhythm: 0, heart_rate_bpm: 1, axis: 2, pr: 3, qrs: 4, st_t: 5, diagnosis: 6 };

const casesDir = join(ROOT, 'src/data/cases');
const CASES = [
  ...readdirSync(casesDir).filter((f) => f.endsWith('.json')).map((f) => join(casesDir, f)),
  ...readdirSync(join(casesDir, 'generated')).map((f) => join(casesDir, 'generated', f)),
].map((p) => JSON.parse(readFileSync(p, 'utf8')));
const ALT = JSON.parse(readFileSync(join(ROOT, 'src/lib/__fixtures__/alternative-answers.json'), 'utf8'));

const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error('  ✗ ' + msg);
};

/** Unico punto che sa come si apre un caso: se cambia la navigazione, si cambia qui. */
async function openCase(page, id) {
  const title = CASES.find((c) => c.case_id === id).title;
  await page.goto(new URL(`#caso-${id}`, BASE).href);
  // Caso giusto a schermo e tracciato caricato
  await page.waitForFunction(
    ([hash, t]) =>
      location.hash === hash && document.querySelector('main h2')?.textContent === t && !document.body.innerText.includes('Caricamento del tracciato'),
    [`#caso-${id}`, title],
    { timeout: 10000 },
  );
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
async function pick(page, field, value) {
  const label = LABELS[field === 'heart_rate_bpm' ? 'rhythm' : field][value];
  if (!label) throw new Error(`etichetta mancante per ${field}=${value}`);
  await page.locator('form fieldset').nth(FIELDSET[field]).locator('label', { hasText: new RegExp(`^${esc(label)}$`) }).click();
}

async function fill(page, report) {
  await pick(page, 'rhythm', report.rhythm);
  await page.locator('form input[type=number]').fill(String(report.heart_rate_bpm));
  await pick(page, 'axis', report.axis);
  await pick(page, 'pr', report.pr);
  await pick(page, 'qrs', report.qrs);
  for (const s of report.st_t) await pick(page, 'st_t', s);
  for (const d of report.diagnosis) await pick(page, 'diagnosis', d);
}

async function score(page) {
  await page.click('text=Verifica referto');
  const tabs = await page.locator('[role=tablist]').innerText();
  const m = tabs.match(/·\s*(\d+)/);
  return m ? Number(m[1]) : NaN;
}

async function retry(page) {
  await page.locator('[role=tab]', { hasText: 'Referto' }).click();
  await page.click('text=Riprova questo caso');
}

async function testCases(browser) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE);
  let rounds = 0;
  let answers = 0;
  for (const c of CASES) {
    const k = c.answer_key;
    const key = {
      rhythm: k.rhythm,
      heart_rate_bpm: String(k.heart_rate_bpm),
      axis: k.axis,
      pr: k.pr,
      qrs: k.qrs,
      st_t: k.st_t,
      diagnosis: [k.diagnosis, ...(k.diagnosis_also ?? [])],
    };
    // Raggruppa le alternative per voce e costruisce i giri: nel giro i, ogni voce usa la sua
    // i-esima alternativa (o la chiave se ne ha meno)
    const byField = {};
    for (const a of ALT[c.case_id] ?? []) (byField[a.field] ??= []).push(a);
    const n = Math.max(1, ...Object.values(byField).map((v) => v.length));
    await openCase(page, c.case_id);
    for (let i = 0; i < n; i++) {
      const report = { ...key };
      const used = [];
      for (const [field, list] of Object.entries(byField)) {
        if (list[i]) {
          report[field] = list[i].value;
          used.push(`${field}=${JSON.stringify(list[i].value)} (${list[i].why})`);
        }
      }
      try {
        await fill(page, report);
      } catch (e) {
        await page.screenshot({ path: '/tmp/e2e-fail.png' });
        throw new Error(`${c.case_id}, giro ${i}: ${e.message.split('\n')[0]}`);
      }
      const s = await score(page);
      rounds++;
      answers += used.length;
      if (s !== 100) {
        const wrong = await page.locator('ol > li').evaluateAll((els) =>
          els.filter((e) => !e.innerText.includes('Corretto')).map((e) => e.innerText.split('\n')[0]),
        );
        fail(`${c.case_id}: punteggio ${s} con ${used.join('; ') || 'la chiave'} — voci non corrette: ${wrong.join(', ')}`);
      }
      await retry(page);
    }
  }
  if (errors.length) fail(`errori nella console: ${[...new Set(errors)].join(' | ')}`);
  console.log(`Casi: ${CASES.length}, giri: ${rounds}, risposte alternative provate: ${answers}`);
  await page.close();
}

/** Posizioni (px CSS) delle linee spesse della griglia lungo una riga del canvas. */
async function majorGridColumns(page, yCss) {
  return page.locator('canvas').evaluate((cv, y) => {
    const ctx = cv.getContext('2d');
    const dpr = cv.width / cv.clientWidth;
    const row = ctx.getImageData(0, Math.round(y * dpr), cv.width, 1).data;
    const xs = [];
    for (let x = 0; x < cv.width; x++) {
      const [r, g, b] = [row[4 * x], row[4 * x + 1], row[4 * x + 2]];
      // colore delle linee spesse #e58a8f (229,138,143, COLORS.major in render.ts), con tolleranza per l'antialiasing
      if (Math.abs(r - 229) < 14 && Math.abs(g - 138) < 30 && Math.abs(b - 143) < 30) xs.push(x / dpr);
    }
    // pixel adiacenti = stessa linea
    const lines = [];
    for (const x of xs) if (!lines.length || x - lines.at(-1).at(-1) > 1.5 / dpr) lines.push([x]);
    else lines.at(-1).push(x);
    return lines.map((l) => l.reduce((a, b) => a + b, 0) / l.length);
  }, yCss);
}

async function testCalibration(browser) {
  const devices = [
    ['desktop', { viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 }],
    ['desktop retina', { viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 }],
    ['smartphone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ];
  let checks = 0;
  for (const [name, opts] of devices) {
    const page = await browser.newPage(opts);
    await page.goto(BASE);
    await openCase(page, CASES[0].case_id);
    await page.click('button:has-text("Derivazioni")'); // niente etichette sopra la griglia
    for (const clicks of [0, 1, 3, 6, 10]) {
      await page.click('text=Adatta');
      for (let i = 0; i < clicks; i++) await page.click('[aria-label="Aumenta zoom"]');
      await page.waitForTimeout(120);
      const v = await page.locator('canvas').evaluate((cv) => ({
        scale: Number(cv.dataset.scale),
        offsetX: Number(cv.dataset.offsetX),
        offsetY: Number(cv.dataset.offsetY),
        h: cv.clientHeight,
      }));
      // Riga di pixel sulla carta, fra due linee orizzontali della griglia
      let yMm = Math.max(0, (-v.offsetY) / v.scale) + 2.5;
      yMm = Math.floor(yMm / 5) * 5 + 2.5;
      const y = v.offsetY + yMm * v.scale;
      if (y < 0 || y > v.h) continue;
      const cols = await majorGridColumns(page, y);
      const label = `${name}, zoom ${clicks} clic (${v.scale.toFixed(2)} px/mm)`;
      if (cols.length < 2) {
        fail(`${label}: linee della griglia non trovate`);
        continue;
      }
      for (const x of cols) {
        const mm = (x - v.offsetX) / v.scale;
        const err = Math.abs(mm - Math.round(mm / 5) * 5) * v.scale;
        if (err > 1) fail(`${label}: linea a ${mm.toFixed(2)} mm, fuori dal multiplo di 5 mm di ${err.toFixed(2)} px`);
      }
      for (let i = 1; i < cols.length; i++) {
        const mm = (cols[i] - cols[i - 1]) / v.scale;
        // 5 mm (o multipli, se una linea è coperta dal tracciato)
        if (Math.abs(mm - Math.round(mm / 5) * 5) * v.scale > 1.5 || Math.round(mm / 5) < 1)
          fail(`${label}: distanza tra linee spesse ${mm.toFixed(3)} mm invece di 5 mm`);
      }
      checks++;
    }
    // Calibro: trascina la linea A di un numero noto di pixel e controlla la lettura
    await page.click('text=Adatta');
    await page.click('[aria-label="Aumenta zoom"]');
    await page.click('button:has-text("Calibro")');
    const v = await page.locator('canvas').evaluate((cv) => ({ scale: Number(cv.dataset.scale), offsetX: Number(cv.dataset.offsetX) }));
    const box = await page.locator('canvas').boundingBox();
    const before = await page.locator('[aria-live=polite]').first().innerText();
    const ms0 = Number(before.match(/(\d+) ms/)[1]);
    if (Math.abs(ms0 - 800) > 1) fail(`${name}: calibro iniziale ${ms0} ms invece di 800 ms (20 mm)`);
    // Posizione della linea A: centro della vista - 10 mm
    const centerMm = (box.width / 2 - v.offsetX) / v.scale;
    const ax = v.offsetX + (centerMm - 10) * v.scale;
    const dxPx = 5 * v.scale; // 5 mm a sinistra = +200 ms
    if (opts.hasTouch) {
      // il trascinamento col dito usa gli stessi eventi pointer: lo simulo col mouse
    }
    await page.mouse.move(box.x + ax, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + ax - dxPx / 2, box.y + 60);
    await page.mouse.move(box.x + ax - dxPx, box.y + 60);
    await page.mouse.up();
    const after = await page.locator('[aria-live=polite]').first().innerText();
    const ms1 = Number(after.match(/(\d+) ms/)[1]);
    const bpm1 = Number(after.match(/(\d+) bpm/)[1]);
    if (Math.abs(ms1 - 1000) > 2) fail(`${name}: calibro a 25 mm legge ${ms1} ms invece di 1000 ms`);
    if (Math.abs(bpm1 - 60) > 1) fail(`${name}: calibro a 1000 ms legge ${bpm1} bpm invece di 60`);
    checks++;
    await page.close();
  }
  console.log(`Calibrazione: ${checks} controlli su 3 dispositivi`);
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  if (ONLY !== 'calibration') await testCases(browser);
  if (ONLY !== 'cases') await testCalibration(browser);
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} problemi`);
  process.exit(1);
}
console.log('\nNessun problema');
