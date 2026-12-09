#!/usr/bin/env node
/**
 * Test end-to-end dei flussi (Playwright), sull'app compilata e servita da `vite preview`:
 *  1. caso perfetto, progressi salvati, confronto guidato, "Riprova" che non cambia i progressi,
 *     ripasso del caso sbagliato il giorno dopo (orologio simulato);
 *  2. percorso a livelli: sblocco dopo 5 casi superati, "Sblocca tutti", azzeramento;
 *  3. esame a tempo: risposta, ricarica della pagina, scadenza del tempo, risultati e revisione;
 *  4. smartphone (iPhone SE, iPhone 13, Pixel 7): una voce alla volta, avanzamento automatico,
 *     referto completo, nessuna pagina più larga dello schermo;
 *  5. offline: con il service worker un caso già aperto si riapre senza rete.
 *
 * Uso: npm run build && npx vite preview --port 4173 & node e2e/flussi.mjs [--url http://localhost:4173/]
 * Variabili: CHROMIUM_PATH (eseguibile del browser, facoltativo), NO_SW=1 per saltare il test offline.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const ROOT = join(new URL('..', import.meta.url).pathname, 'src/data/cases');
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const handwritten = readdirSync(ROOT).filter((f) => f.endsWith('.json')).map((f) => read(join(ROOT, f)));
const generated = readdirSync(join(ROOT, 'generated')).map((f) => read(join(ROOT, 'generated', f)));
const gen = new Set(generated.map((c) => c.case_id));
// Stesso ordine dell'app (src/data/cases/index.ts)
const cases = [...handwritten, ...generated].sort(
  (a, b) => a.level - b.level || gen.has(a.case_id) - gen.has(b.case_id) || a.case_id.localeCompare(b.case_id),
);
const L = {
  rhythm:{sinusale:'Sinusale',fa:'Fibrillazione atriale',flutter:'Flutter atriale',altro:'Altro'},
  axis:{normale:'Normale',sinistra:'Deviazione assiale sinistra',destra:'Deviazione assiale destra',indeterminato:'Indeterminato'},
  pr:{normale:'Normale',allungato_bav1:'Allungato / BAV I',corto:'Corto',non_valutabile:'Non valutabile'},
  qrs:{stretto:'Stretto',largo_bbd:'Largo / BBD',largo_bbs:'Largo / BBS'},
  st:{normale:'Normale',sopra_st:'Sopraslivellamento ST',sotto_st:'Sottoslivellamento ST',inversione_t:'Inversione onda T'},
  dx:{NORM:'ECG normale',STACH:'Tachicardia sinusale',SBRAD:'Bradicardia sinusale',AFIB:'Fibrillazione atriale',AFLT:'Flutter atriale','1AVB':'BAV di I grado',CRBBB:'Blocco di branca destra completo',CLBBB:'Blocco di branca sinistra completo',LAFB:'Emiblocco anteriore sinistro',LVH:'Ipertrofia ventricolare sinistra',AMI:'STEMI / infarto anteriore',IMI:'STEMI / infarto inferiore',LMI:'STEMI / infarto laterale',ISCAN:'Ischemia subendocardica anteriore',NDT:'Alterazioni aspecifiche ST-T'},
};
const URL_ARG = process.argv.indexOf('--url');
const base = URL_ARG > 0 ? process.argv[URL_ARG + 1] : 'http://localhost:4173/';
let fails = 0, passes = 0;
const check = (cond, msg) => { if (cond) passes++; else { fails++; console.log('FALLITO:', msg); } };

async function fill(p, c, { wrongDx, mobile, skip = [] } = {}) {
  const k = c.answer_key;
  const fs_ = p.locator('form fieldset');
  const pick = async (i, label) => {
    if (skip.includes(i)) return;
    if (mobile) await p.locator('[aria-label^="Voce ' + (i + 1) + '"]').click();
    await fs_.nth(i).getByText(label, { exact: true }).click();
  };
  await pick(0, L.rhythm[k.rhythm]);
  if (mobile) await p.locator('[aria-label^="Voce 2"]').click();
  if (!skip.includes(1)) await fs_.nth(1).locator('input').fill(String(k.heart_rate_bpm));
  await pick(2, L.axis[k.axis]);
  await pick(3, L.pr[k.pr]);
  await pick(4, L.qrs[k.qrs]);
  for (const s of k.st_t) await pick(5, L.st[s]);
  await pick(6, L.dx[wrongDx ?? k.diagnosis]);
  if (mobile) await p.locator('[aria-label^="Voce 7"]').click();
  await p.getByRole('button', { name: 'Verifica referto' }).click();
}
const score = async (p) => (await p.getByRole('tablist').innerText()).match(/· (\d+)/)?.[1];
const noOverflow = async (p, name) => {
  const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(o <= 0, `${name}: pagina più larga dello schermo di ${o}px`);
};

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  const ctxFor = async (opts) => {
    const ctx = await b.newContext(opts);
    ctx.on('page', (pg) => { pg.on('pageerror', (e) => errors.push(e.message)); });
    return ctx;
  };
  const T0 = new Date(2026, 11, 9, 10, 0).getTime();

  // 1) Desktop: caso perfetto, progressi salvati, ripasso del caso sbagliato il giorno dopo
  console.log('Fase 1: Desktop: caso perfetto, progressi salvati, ripasso del caso sbagliato il giorno dopo');
  {
    const ctx = await ctxFor({ viewport: { width: 1366, height: 900 } });
    const p = await ctx.newPage();
    await p.clock.install({ time: T0 });
    await p.goto(base + '#home');
    check(await p.getByText(`0/${cases.length}`).isVisible(), 'home: nessun caso svolto');
    await p.getByRole('link', { name: 'Inizia il primo caso' }).click();
    await p.waitForURL(/#caso-/);
    const id = p.url().split('#caso-')[1];
    check(id === cases[0].case_id, 'primo caso suggerito = primo dell\'elenco');
    await fill(p, cases[0]);
    check((await score(p)) === '100', 'punteggio 100 con risposte esatte');
    await p.getByRole('link', { name: 'Successivo →' }).click();
    await p.waitForURL('**#caso-' + cases[1].case_id);
    await fill(p, cases[1], { wrongDx: cases[1].answer_key.diagnosis === 'NORM' ? 'AFIB' : 'NORM', skip: [1, 2] });
    const s2 = Number(await score(p));
    check(s2 < 100, 'diagnosi sbagliata abbassa il punteggio');
    // Confronto guidato
    await p.getByRole('button', { name: /Confronta con/ }).click();
    check(await p.getByRole('dialog').isVisible(), 'confronto aperto');
    check((await p.getByRole('dialog').locator('canvas').count()) === 2, 'due tracciati nel confronto');
    check((await p.getByRole('dialog').getByRole('tab').count()) === 2, 'confronto: diagnosi giusta e la tua');
    await p.getByRole('dialog').getByRole('tab').nth(1).click();
    check(await p.getByRole('dialog').getByText('La diagnosi che hai scelto').isVisible(), 'tab "la tua risposta"');
    await p.keyboard.press('Escape');
    check(!(await p.getByRole('dialog').isVisible()), 'Esc chiude il confronto');
    // Riprova: non cambia i progressi
    await p.getByRole('tab', { name: 'Referto' }).click();
    await p.getByRole('button', { name: 'Riprova questo caso' }).click();
    await fill(p, cases[1]);
    check((await score(p)) === '100', 'riprova: 100');
    await p.goto(base + '#home');
    await p.reload();
    check(await p.getByText(`2/${cases.length}`).isVisible(), 'progressi salvati dopo ricarica');
    await p.goto(base + '#casi');
    const row = p.locator(`a[href="#caso-${cases[1].case_id}"]`);
    check((await row.innerText()).includes(String(s2)), 'elenco: miglior punteggio = primo tentativo');
    // Il giorno dopo
    await p.clock.setSystemTime(T0 + 26 * 3600e3);
    await p.goto(base + '#home');
    await p.reload();
    check(await p.getByText('Hai 1 caso da ripassare').isVisible(), 'home: 1 caso da ripassare il giorno dopo');
    check((await p.getByLabel('1 da ripassare').count()) >= 1, 'badge ripasso');
    await p.getByRole('link', { name: 'Inizia il ripasso' }).click();
    await p.getByText('Ripasso · 1 di 1').waitFor({ timeout: 5000 }).then(() => check(true), () => check(false, 'sessione di ripasso'));
    check(await p.getByText(cases[1].title).first().isVisible(), 'ripasso: caso sbagliato');
    await fill(p, cases[1]);
    await p.getByRole('button', { name: 'Fine →' }).click();
    check(await p.getByText('Ripasso completato').isVisible(), 'ripasso completato');
    await p.goto(base + '#progressi');
    check(await p.getByText('Ultimi tentativi').isVisible(), 'progressi');
    check((await p.getByText('Ripasso ·').count()) === 1, 'storico: tentativo di ripasso');
    await ctx.close();
  }

  // 2) Sblocco del livello 2 dopo 5 casi superati del livello 1
  console.log('Fase 2: Sblocco del livello 2 dopo 5 casi superati del livello 1');
  {
    const ctx = await ctxFor({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    await p.goto(base + '#casi');
    const l2 = cases.find((c) => c.level === 2);
    check((await p.locator(`a[href="#caso-${l2.case_id}"]`).count()) === 0, 'livello 2 bloccato all\'inizio');
    for (const c of cases.filter((c) => c.level === 1).slice(0, 5)) {
      await p.goto(base + '#caso-' + c.case_id);
      await fill(p, c);
    }
    await p.goto(base + '#casi');
    check((await p.locator(`a[href="#caso-${l2.case_id}"]`).count()) === 1, 'livello 2 sbloccato dopo 5 casi');
    const l3 = cases.find((c) => c.level === 3);
    check((await p.locator(`a[href="#caso-${l3.case_id}"]`).count()) === 0, 'livello 3 ancora bloccato');
    await p.goto(base + '#progressi');
    await p.getByText('Sblocca tutti i livelli').click();
    await p.goto(base + '#casi');
    check((await p.locator(`a[href="#caso-${l3.case_id}"]`).count()) === 1, 'sblocca tutti');
    // Azzera
    await p.goto(base + '#progressi');
    await p.getByRole('button', { name: 'Azzera i progressi' }).click();
    await p.getByRole('button', { name: 'Sì, cancella' }).click();
    await p.goto(base + '#home');
    check(await p.getByText(`0/${cases.length}`).isVisible(), 'azzera i progressi');
    await ctx.close();
  }

  // 3) Esame: risposta, consegna, risultati, ricarica, tempo scaduto
  console.log('Fase 3: Esame: risposta, consegna, risultati, ricarica, tempo scaduto');
  {
    const ctx = await ctxFor({ viewport: { width: 1366, height: 900 } });
    const p = await ctx.newPage();
    await p.clock.install({ time: T0 });
    await p.goto(base + '#esame');
    await p.getByRole('button', { name: '5', exact: false }).first().click();
    await p.getByRole('button', { name: /^Inizia: 5 casi, 15 minuti/ }).click();
    check(await p.getByRole('timer').isVisible(), 'timer visibile');
    check((await p.getByRole('tab').count()) === 0, 'esame: nessuna correzione visibile');
    // Rispondi al primo caso con la chiave giusta
    await p.reload(); // l'esame sopravvive alla ricarica
    check(await p.getByRole('timer').isVisible(), 'esame ripreso dopo ricarica');
    // trova il caso dall'ecg_id mostrato
    const ecgId = Number((await p.getByText(/ecg_id/).innerText()).match(/\d+/)[0]);
    const c = cases.find((x) => x.ptbxl.ecg_id === ecgId);
    const k = c.answer_key; const fs_ = p.locator('form fieldset');
    await fs_.nth(0).getByText(L.rhythm[k.rhythm], { exact: true }).click();
    await fs_.nth(1).locator('input').fill(String(k.heart_rate_bpm));
    await fs_.nth(2).getByText(L.axis[k.axis], { exact: true }).click();
    await fs_.nth(3).getByText(L.pr[k.pr], { exact: true }).click();
    await fs_.nth(4).getByText(L.qrs[k.qrs], { exact: true }).click();
    for (const s of k.st_t) await fs_.nth(5).getByText(L.st[s], { exact: true }).click();
    await fs_.nth(6).getByText(L.dx[k.diagnosis], { exact: true }).click();
    await p.getByRole('button', { name: 'Conferma e avanti' }).click();
    check(await p.getByText('Caso 2 di 5').isVisible(), 'passa al caso 2');
    await p.clock.fastForward(16 * 60e3);
    await p.waitForTimeout(300);
    check(await p.getByText('Esame concluso').isVisible(), 'esame chiuso a tempo scaduto');
    check((await p.getByText('non risposto').count()) === 4, '4 casi non risposti');
    check(await p.getByText('20', { exact: true }).isVisible(), 'punteggio medio 20 (100 + 4×0)');
    await p.getByRole('button', { name: /100/ }).click();
    check((await score(p)) === '100', 'revisione: correzione del caso');
    await p.getByRole('button', { name: '‹ Risultati' }).click();
    await p.goto(base + '#progressi');
    check((await p.getByText(/^Esame ·/).count()) === 1, 'esame nei progressi (solo i risposti)');
    await p.goto(base + '#esame');
    await p.getByRole('button', { name: 'Nuovo esame' }).click();
    check(await p.getByText('Quanti casi').isVisible(), 'nuovo esame');
    await ctx.close();
  }

  // 4) Smartphone: una voce alla volta, avanzamento automatico, nessuno sforamento laterale
  console.log('Fase 4: Smartphone: una voce alla volta, avanzamento automatico, nessuno sforamento laterale');
  for (const dev of ['iPhone SE', 'iPhone 13', 'Pixel 7']) {
    const ctx = await ctxFor({ ...devices[dev] });
    const p = await ctx.newPage();
    for (const h of ['#home', '#casi', '#progressi', '#esame', '#ripasso']) {
      await p.goto(base + h); await p.waitForTimeout(200); await noOverflow(p, `${dev} ${h}`);
    }
    await p.goto(base + '#caso-' + cases[0].case_id);
    await p.waitForTimeout(500);
    await noOverflow(p, `${dev} caso`);
    const visible = async () => (await p.locator('form fieldset:visible').count());
    check((await visible()) === 1, `${dev}: una voce alla volta`);
    await p.locator('form fieldset').nth(0).getByText('Sinusale', { exact: true }).click();
    await p.waitForTimeout(400);
    check(await p.locator('form fieldset').nth(1).isVisible(), `${dev}: avanzamento automatico alla voce 2`);
    check(!(await p.getByRole('button', { name: 'Verifica referto' }).isVisible()), `${dev}: Verifica solo all'ultima voce`);
    // Spostarsi a mano subito dopo una scelta annulla l'avanzamento automatico
    await p.locator('form fieldset').nth(1).locator('input').fill('70');
    await p.locator('[aria-label^="Voce 3"]').click();
    await p.locator('form fieldset').nth(2).getByText('Normale', { exact: true }).click();
    await p.locator('[aria-label^="Voce 1"]').click();
    await p.waitForTimeout(400);
    check(await p.locator('form fieldset').nth(0).isVisible(), `${dev}: la scelta manuale della voce non viene scavalcata`);
    const nav = p.locator('nav[aria-label="Sezioni"]').last();
    check(!(await nav.isVisible()), `${dev}: niente barra in basso dentro un caso`);
    await p.goto(base + '#caso-' + cases[2].case_id);
    try {
      await fill(p, cases[2], { mobile: true });
    } catch (e) {
      await p.screenshot({ path: `/tmp/e2e-${dev.replace(/ /g, '-')}.png`, fullPage: true });
      throw new Error(`${dev}: ${e.message.split('\n')[0]}`);
    }
    check((await score(p)) === '100', `${dev}: referto completo da telefono = 100`);
    await noOverflow(p, `${dev} correzione`);
    await p.goto(base + '#home');
    check(await p.locator('nav[aria-label="Sezioni"]').last().isVisible(), `${dev}: barra in basso in home`);
    await ctx.close();
  }

  // 5) Offline (service worker): un caso aperto online si riapre senza rete
  console.log('Fase 5: Offline (service worker): un caso aperto online si riapre senza rete');
  if (!process.env.NO_SW) {
    const ctx = await ctxFor({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    await p.goto(base + '#home');
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true), null, { timeout: 15000 });
    await p.reload();
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    await p.goto(base + '#caso-' + cases[4].case_id);
    await p.waitForTimeout(1500);
    await ctx.setOffline(true);
    await p.reload();
    await p.goto(base + '#caso-' + cases[4].case_id);
    await p.waitForTimeout(1500);
    check(!(await p.getByText(/Impossibile caricare/).isVisible()), 'offline: tracciato già aperto disponibile');
    check(await p.getByText(cases[4].title).first().isVisible(), 'offline: app caricata senza rete');
    await p.goto(base + '#progressi');
    check(await p.getByRole('button', { name: /Scarica tutti i casi|Tutti i casi sono disponibili/ }).isVisible(), 'offline: pulsante download');
    await ctx.close();
  }

  console.log(`\n${passes} controlli superati, ${fails} falliti`);
  console.log(errors.length ? 'ERRORI JS:\n' + errors.join('\n') : 'nessun errore JavaScript');
  await b.close();
  process.exit(fails || errors.length ? 1 : 0);
})();
