# AppEcg

Web app didattica per esercitarsi nella refertazione di ECG a 12 derivazioni:
visualizzatore su carta millimetrata con calibro digitale, checklist di refertazione
guidata e correzione con spiegazione degli errori tipici.

> Strumento esclusivamente didattico per esercitazione. Non destinato all'uso clinico o diagnostico.

## Avvio

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # test unitari (correzione, casi, calibrazione, progressi, esame)
npm run test:e2e   # test nel browser (serve `npm run build` e `npx vite preview --port 4173`)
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
- **Casi** (`src/data/cases/*.json` scritti a mano, `src/data/cases/generated/` dai modelli
  per diagnosi; schema in `src/types/ecgCase.ts`): metadati didattici;
  il segnale sta in `public/signals/` e viene caricato su richiesta.

## Allenamento

- **Nessun indizio prima della risposta**: i casi sono mescolati con un seme proprio del
  dispositivo (`src/lib/order.ts`, mai due diagnosi uguali di fila) e anonimi ("Caso 12 · Uomo,
  61 anni"). Titolo, livello, argomento, id PTB-XL e storia clinica compaiono solo dopo la
  correzione (la storia si può aprire prima, con l'avviso che può suggerire la diagnosi).
- **Home** (`src/screens/HomeScreen.tsx`): caso consigliato, casi svolti e superati, giorni di fila
  e diagnosi su cui si sbaglia di più.
- **Ripasso a intervalli** (`src/lib/progress.ts`): sistema di Leitner. Un caso con punteggio
  sotto 80 torna il giorno dopo; ogni risposta giusta lo sposta a 3, 7, 16, 35 giorni. Conta solo
  il primo tentativo su un caso (dopo la correzione le risposte sono note).
- **Esame a tempo** (`src/lib/exam.ts`, `src/screens/ExamScreen.tsx`): 5, 10 o 15 casi misti,
  3 minuti a caso, casi da tutti gli argomenti con diagnosi alternate, correzione solo alla fine; sopravvive alla ricarica.
- **Confronto guidato** (`src/lib/typical.ts`, `src/components/CompareView.tsx`): dopo la
  correzione il caso è affiancato all'ECG tipico della diagnosi giusta (e di quella scelta per
  errore), con le derivazioni chiave evidenziate e le voci che cambiano in risalto.
- **Progressi** salvati solo sul dispositivo (localStorage, chiave `appecg.progress.v1`).
- **Offline (PWA)**: `pwa/sw.template.js`, generato in `dist/sw.js` dalla build; il guscio
  dell'app è salvato all'installazione, i tracciati alla prima apertura (o tutti dai Progressi).
- **Smartphone**: barra di navigazione in basso, referto una voce alla volta con pulsanti grandi
  e avanzamento automatico.

Navigazione sull'ancora dell'URL: `#home`, `#casi`, `#caso-<case_id>`, `#ripasso`, `#esame`, `#progressi`.

## Dati e fonti

I casi usano **tracciati reali** del dataset pubblico PTB-XL (500 Hz, 10 s, 12 derivazioni),
con le misure automatiche di PTB-XL+ (algoritmo GE 12SL). Entrambi sono su PhysioNet con
licenza CC BY 4.0 e vanno citati:

- Wagner P, et al. PTB-XL, a large publicly available electrocardiography dataset. Sci Data. 2020;7:154. doi:10.1038/s41597-020-0495-6
- Strodthoff N, et al. PTB-XL+, a comprehensive electrocardiographic feature dataset. Sci Data. 2023;10:279. doi:10.1038/s41597-023-02153-8

Per esportare nuovi record:

```bash
pip install wfdb pandas
python3 pipeline/ptbxl/export_cases.py 178 12632 19067
```

Lo script scarica i file dal sito PhysioNet o dal suo mirror ufficiale AWS
(`--mirror physionet|s3`), salva il segnale in `public/signals/` e una bozza del caso con
metadati e misure in `pipeline/ptbxl/out/`. Vignetta, spiegazioni e chiave di correzione
si scrivono a mano partendo dalla bozza.

### Casi generati dai modelli per diagnosi

```bash
python3 pipeline/ptbxl/generate_cases.py            # fino a 8 casi per diagnosi
python3 pipeline/ptbxl/generate_cases.py --dry-run  # mostra solo i record scelti
```

`pipeline/ptbxl/templates.py` contiene un modello didattico per ogni diagnosi (ECG normale,
tachicardia e bradicardia sinusale, fibrillazione e flutter atriale, BAV I grado, blocchi di
branca destra e sinistra, emiblocco anteriore sinistro, ipertrofia ventricolare sinistra,
STEMI anteriore e inferiore), con testi originali e fonti. Lo script:

1. seleziona i record con diagnosi validata da un cardiologo in PTB-XL (etichetta certa,
   nessuna seconda lettura, referto concorde con l'etichetta), senza rumore o artefatti
   segnalati, e con misure 12SL coerenti con la diagnosi (per esempio QRS ≥ 120 ms nei
   blocchi di branca, Sokolow-Lyon ≥ 35 mm nell'ipertrofia, onde P trovate nei ritmi
   sinusali, ST sopraslivellato nelle derivazioni giuste e infarto in fase acuta negli STEMI);
2. tra i candidati tiene i tracciati meno disturbati (stima automatica del rumore);
3. scrive i casi in `src/data/cases/generated/`, con frequenza, PR, QRS, QTc e asse reali.
   Vicino ai limiti di una categoria (asse ±10°, PR ±10 ms) accetta anche quella adiacente.
   Le altre diagnosi vere nello stesso tracciato (es. bradicardia in un BAV I a 54 bpm) sono
   accettate insieme alla principale; la chiave ST-T tiene conto di misure e referto.
   I casi già presenti restano se superano ancora i controlli.

La verifica caso per caso (dicembre 2026) è in `docs/verifica-casi.md`.

I file in `generated/` non vanno modificati a mano: si rigenerano. I casi scritti a mano
restano in `src/data/cases/`.

Ogni spiegazione cita le sue fonti (`field_sources`, elenco in `src/data/references.ts`):
raccomandazioni AHA/ACCF/HRS per la standardizzazione e l'interpretazione dell'ECG,
linee guida ESC 2023 sulle sindromi coronariche acute, ESC 2024 sulla fibrillazione atriale,
quarta definizione universale di infarto. PMID e DOI sono verificati su PubMed.

L'organizzazione a livelli (1-6) e il formato "storia clinica, poi interpretazione" sono
ispirati a [ECG Made Simple](https://ecgmadesimple.ca/practice-ecg-cases/); nessun testo,
immagine o caso è stato copiato.

Le storie cliniche sono ricostruite (PTB-XL non contiene dati clinici) e tutti i testi sono
in stato `bozza`: prima di qualsiasi distribuzione vanno revisionati da un cardiologo.

## Licenze delle fonti

Ogni fonte in `src/data/references.ts` dichiara `license`, `usage` e `commercial_use`.
Oggi l'app è per uso personale e didattico, non commerciale.

| Fonte | Licenza | Uso nell'app | Uso commerciale |
|---|---|---|---|
| PTB-XL, PTB-XL+ | CC BY 4.0 | dati (tracciati, misure) | sì, con attribuzione |
| Linee guida e raccomandazioni AHA/ACCF/HRS, ESC, UDMI | copyright dell'editore | solo citazione | sì (citare è lecito) |
| ECG Made Simple | nessuna licenza dichiarata | solo modello di struttura, nessun contenuto | sì, senza copiare |
| LITFL (ECG Library, Top 150 ECG) | CC BY-NC-SA 4.0 | lettura consigliata, nessun testo copiato | **no** |

Un'app gratuita con pubblicità conta come uso commerciale per le licenze NC.
`caseLicenseSummary(caso)` elenca le fonti non commerciali di un caso: prima di una
pubblicazione commerciale vanno rimosse o sostituite con fonti compatibili.
