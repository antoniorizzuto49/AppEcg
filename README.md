# AppEcg

Web app didattica per esercitarsi nella refertazione di ECG a 12 derivazioni:
visualizzatore su carta millimetrata con calibro digitale, checklist di refertazione
guidata e correzione con spiegazione degli errori tipici.

> Strumento esclusivamente didattico per esercitazione. Non destinato all'uso clinico o diagnostico.

## Avvio

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # test del motore di correzione
npm run build      # build di produzione in dist/
```

## Cosa c'è

- **Visualizzatore** (`src/components/viewer`, `src/lib/render.ts`): canvas con griglia 1/5 mm,
  25 mm/s e 10 mm/mV, impaginazione 3×4 più striscia del ritmo in DII, impulso di taratura.
  Zoom con rotella, pizzico o pulsanti; trascinamento per spostarsi; calibro con due linee
  trascinabili (ms e bpm); etichette delle derivazioni attivabili.
- **Referto guidato** (`src/components/report/ReportPanel.tsx`): ritmo, frequenza, asse, PR,
  QRS, ST-T (scelta multipla), diagnosi principale (codici SCP-ECG di PTB-XL).
- **Correzione** (`src/lib/grading.ts`): esito per voce (corretto, parziale, errato), punteggio,
  referto modello, reperti chiave, derivazioni da guardare, insidie.
- **Casi** (`src/data/cases/*.json`, schema in `src/types/ecgCase.ts`): metadati didattici;
  il segnale sta in `public/signals/` e viene caricato su richiesta.

## Dati

I tre casi inclusi usano tracciati **sintetici** generati da `pipeline/synth/generate_signals.mjs`
(`npm run gen:signals`), nello stesso formato che produrrà la pipeline PTB-XL:
500 Hz, 10 s, 12 derivazioni nell'ordine PTB-XL, campioni interi in µV.

Ogni caso ha un blocco `review`: prima di qualsiasi distribuzione i contenuti vanno
revisionati da un cardiologo.

Fonte dei dati reali (prossimo passo): Wagner P. et al., *PTB-XL, a large publicly available
electrocardiography dataset*, PhysioNet, licenza CC BY 4.0.
