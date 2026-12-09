# Verifica dei casi ECG, caso per caso

Data: 9 dicembre 2026. Tutti i casi restano **bozze** da far rivedere al medico.

Per ogni caso ho confrontato: etichetta SCP di PTB-XL e referto originale del cardiologo, misure automatiche GE 12SL (PTB-XL+), chiave di correzione dell'app. Criteri: AHA/ACCF/HRS 2009 (asse, PR, QRS, ST-T), quarta definizione universale di infarto e ESC 2023 (soglie ST), ESC 2024 (fibrillazione atriale), LITFL.

## Cause degli errori di correzione (errori nostri)

1. **Diagnosi a scelta singola**: in un tracciato con due diagnosi vere (es. BAV I a 54 bpm, STEMI con BAV I) la seconda era segnata sbagliata. Ora la diagnosi è a scelta multipla: la principale serve, le altre vere sono accettate.
2. **Frequenza**: tolleranza solo del 10%. Sotto i 60 bpm contare un QRS in più o in meno in 10 s (6 bpm) bastava per 'parziale'. Ora il margine è almeno 6 bpm.
3. **ST-T nei blocchi di branca**: il solo 'sopraslivellamento ST' (tipico in V1-V3 nel BBS) non era tra le risposte accettate.
4. **ST-T fisso dal modello**: alcuni tracciati con T negative o sovraccarico avevano comunque 'Normale' come unica risposta. Ora la chiave tiene conto di misure e referto.
5. **Asse oltre 180°**: il 12SL usa la scala -90°..270°; 264° andava letto come -96°.

## Casi della versione precedente (49)

| Caso | Diagnosi | Esito | Nota |
|---|---|---|---|
| 00178 | NORM | Corretto | Asse misurato 81°, vicino a +90°: ora accetto anche la deviazione destra. |
| 01005 | LAFB | Corretto |  |
| 01773 | AFLT | Corretto |  |
| 02277 | STACH | Corretto |  |
| 02329 | SBRAD | Corretto |  |
| 03105 | NORM | Corretto |  |
| 03507 | SBRAD | Corretto |  |
| 03975 | LVH | Corretto |  |
| 04347 | NORM | Corretto |  |
| 04474 | SBRAD | Corretto |  |
| 08456 | LVH | Corretto |  |
| 09657 | 1AVB | Corretto | Ora accetto anche il lieve sottoslivellamento segnalato dal 12SL. |
| 09751 | LAFB | Corretto | Da far vedere al medico: il referto cita QT lungo, il 12SL misura QTc 425 ms. |
| 10016 | STACH | Corretto |  |
| 11353 | AMI | Corretto | Il referto cita anche un possibile infarto inferiore vecchio. |
| 11727 | STACH | Corretto |  |
| 12147 | AFIB | Corretto |  |
| 12632 | AFIB | Corretto |  |
| 12899 | IMI | Corretto |  |
| 12902 | CRBBB | Corretto |  |
| 13807 | NORM | Corretto |  |
| 13911 | AFIB | Corretto |  |
| 17194 | NORM | Corretto |  |
| 17794 | AFIB | Corretto |  |
| 18472 | SBRAD | Corretto |  |
| 18611 | CRBBB | Corretto |  |
| 19067 | AMI | Corretto | Etichetta anche anterolaterale (ALMI): ora 'infarto laterale' in aggiunta è accettato. |
| 20243 | CRBBB | Corretto |  |
| 20889 | 1AVB | Corretto |  |
| 02430 | AFLT | Errore nostro | FC 47: contando 7 QRS in 10 s (42 bpm) la risposta era segnata parziale. Corretta la tolleranza. |
| 03155 | CRBBB | Errore nostro | FC 58: aggiungere 'bradicardia sinusale' alla diagnosi era segnato sbagliato. |
| 04387 | 1AVB | Errore nostro | BAV I a 54 bpm: 'bradicardia sinusale' (vera) non era accettata. |
| 09284 | CLBBB | Errore nostro | BBS: descrivere solo il sopraslivellamento V1-V4 (che c'è) era segnato sbagliato. |
| 11174 | CLBBB | Errore nostro | BBS: solo 'sopraslivellamento ST' (presente in V1-V2) era segnato sbagliato. |
| 12986 | AFLT | Errore nostro | Asse mostrato come 264° invece di -96° e nessuna alternativa accettata; ora accetto anche la deviazione sinistra. |
| 13921 | LAFB | Errore nostro | Il referto dice T negative in V1-V2: 'inversione onda T' era segnata sbagliata. |
| 14788 | LVH | Errore nostro | Ipertrofia con T negative in I, aVL, V5-V6 (sovraccarico): la chiave diceva ST-T normale. Corretta. |
| 15438 | CLBBB | Errore nostro | BBS: solo 'sopraslivellamento ST' era segnato sbagliato. |
| 16134 | LAFB | Errore nostro | Il referto dice T anomale in alta laterale: l'inversione T non era accettata; PR 204 ms: BAV I ora accettato in aggiunta. |
| 20139 | AMI | Errore nostro | STEMI con PR 212 ms: aggiungere 'BAV di I grado' era segnato sbagliato. |
| 20189 | CLBBB | Errore nostro | BBS: solo 'sopraslivellamento ST' era segnato sbagliato. |
| 01535 | — | Rimosso: fonte debole | Ipertrofia solo 'suggerita' dal cardiologo (likelihood 15 in PTB-XL), 12SL 'borderline'. |
| 17413 | — | Rimosso: fonte debole | BAV I con likelihood 15 in PTB-XL e referto automatico non confermato (il PR di 258 ms però è chiaro). |
| 05216 | — | Rimosso: fonte dubbia | Non validato da un cardiologo in PTB-XL, referto automatico non confermato, più diagnosi sovrapposte (LAFB, possibile infarto inferiore, QRS 116 ms). |
| 14306 | — | Rimosso: fonte dubbia | In seconda lettura il cardiologo ha aggiunto possibile infarto anterosettale e alterazioni ST-T: non è più una tachicardia sinusale 'pulita'. |
| 15106 | — | Rimosso: fonte dubbia | Etichettato flutter, ma il referto dice 'tachicardia atriale con blocco 2:1'. |
| 20406 | — | Rimosso: fonte dubbia | Etichettato fibrillazione, ma il referto dice 'fibrillazione/flutter'. |
| 06303 | — | Rimosso: fonte errata | Etichetta PTB-XL con BAV I ma PR misurato 166 ms e referto che non lo cita. In più la tachicardia sinusale (118 bpm) non era accettata. |
| 00532 | — | Rimosso: misura ambigua | Il 12SL dice ritmo sinusale ma non trova onde P; asse -66°. Meglio non usarlo come caso didattico. |

Riepilogo: 29 corretti, 12 con errore nostro (corretti), 8 rimossi per fonte dubbia o debole.

## Casi nuovi

Scelti con criteri più severi: validati da cardiologo, nessuna seconda lettura, etichetta e referto concordi, misure coerenti, onde P trovate nei ritmi sinusali, infarti solo in fase acuta o subacuta (Stadium I-II), niente aneurismi.

| Caso | Diagnosi | Esito | Nota |
|---|---|---|---|
| 00330 | AFIB | Coerente |  |
| 00338 | CLBBB | Coerente |  |
| 00389 | NORM | Coerente |  |
| 00827 | IMI | Coerente | Infarto inferolaterale (anche V5-V6): 'infarto laterale' accettato in aggiunta. |
| 00866 | AFIB | Coerente |  |
| 02076 | LVH | Coerente | Il referto cita un sopraslivellamento ST aspecifico: accettato. |
| 02452 | STACH | Coerente |  |
| 02940 | CLBBB | Coerente |  |
| 03252 | LVH | Coerente |  |
| 03306 | AFLT | Coerente |  |
| 03496 | 1AVB | Coerente |  |
| 03941 | SBRAD | Coerente |  |
| 04440 | 1AVB | Coerente |  |
| 04619 | LAFB | Coerente | Il 12SL ipotizza un infarto inferiore di età indeterminata: il medico verifichi le onde Q in II, III, aVF. |
| 06152 | AFIB | Coerente |  |
| 06179 | AFLT | Coerente |  |
| 06727 | 1AVB | Coerente |  |
| 07079 | 1AVB | Coerente |  |
| 07127 | STACH | Coerente |  |
| 08049 | LVH | Coerente | Sottoslivellamento ST descritto dal cardiologo ma sotto 1 mm nelle misure: accettato anche 'Normale'. |
| 08075 | IMI | Coerente | Il 12SL legge ipertrofia con sovraccarico; il cardiologo un infarto inferiore precoce. Caso utile ma da confermare. |
| 08215 | AFIB | Coerente |  |
| 09108 | 1AVB | Coerente |  |
| 10160 | AFLT | Coerente |  |
| 10956 | SBRAD | Coerente |  |
| 11364 | NORM | Coerente |  |
| 11731 | STACH | Coerente |  |
| 11940 | AMI | Coerente | Infarto subacuto in evoluzione (ST sopraslivellato e T negative). |
| 11944 | AMI | Coerente | Infarto subacuto in evoluzione (ST sopraslivellato e T negative). |
| 11978 | CRBBB | Coerente |  |
| 12627 | CRBBB | Coerente |  |
| 12781 | LVH | Coerente |  |
| 13441 | CRBBB | Coerente |  |
| 13976 | AFIB | Coerente |  |
| 14822 | LAFB | Coerente |  |
| 14878 | NORM | Coerente |  |
| 15932 | SBRAD | Coerente |  |
| 16100 | CLBBB | Coerente |  |
| 16182 | LVH | Coerente | Ipertrofia con alterazioni ST-T marcate e PR 204 ms. |
| 16265 | STACH | Coerente |  |
| 16531 | LAFB | Coerente |  |
| 17292 | STACH | Coerente |  |
| 17953 | LAFB | Coerente |  |
| 18376 | CLBBB | Coerente |  |
| 18640 | NORM | Coerente |  |
| 19424 | SBRAD | Coerente |  |
| 20248 | CRBBB | Coerente |  |

Totale casi ora: 88 (47 nuovi).

Ogni caso generato contiene anche il campo `audit` con i controlli fatti (etichetta, referto, diagnosi associate, ripolarizzazione).

## Falsi errori (seconda verifica, 9 dicembre 2026)

Per ogni caso `pipeline/ptbxl/alternative_answers.py` ricava dal tracciato, senza guardare la chiave, le risposte che darebbe un refertatore esperto misurando da sé: frequenza contata in 10 s (±1 complesso), da RR medio e da quadratini; asse con il metodo dei quadranti; ST-T dalle soglie della definizione universale in due derivazioni contigue; diagnosi associate misurabili (bradi/tachicardia, BAV I, voltaggi da ipertrofia, emiblocco, estensione laterale, alterazioni aspecifiche ST-T). Il test `src/lib/falseErrors.test.ts` (553 risposte) controlla che nessuna sia segnata sbagliata.

Falsi errori trovati e corretti: 27, in 20 casi.

| Tipo | Casi |
|---|---|
| Frequenza al limite (57-63 o 97-103 bpm): bradicardia o tachicardia sinusale aggiunta segnata sbagliata | 02076, 03975, 11944, 12627, 14788, 16100, 16134, 18376 |
| PR al limite (191-200 ms): BAV I aggiunto segnato sbagliato | 11944 |
| Sottoslivellamento ST di 0,5-1 mm in due derivazioni contigue: descriverlo era segnato sbagliato | 02452, 03496, 04347, 04440, 07079, 12632, 12781, 17292 |
| Stesse alterazioni: "alterazioni aspecifiche ST-T" aggiunta alla diagnosi segnata sbagliata | 02452, 03496, 04440, 07079, 09657, 09751, 10016, 12632, 17292 |
| Asse che il cardiologo giudica "difficile da stabilire": "Indeterminato" segnato sbagliato | 13441 |

### Terzo giro: PR, durata del QRS e ritmo

Il simulatore ora prova anche il PR misurato a mano (±20 ms, cioè mezzo quadratino, la risoluzione di lettura della carta), la durata del QRS (±10 ms, perché inizio e fine del QRS sono netti) con la morfologia indicata dal 12SL, e il ritmo come lo chiamano il 12SL e il cardiologo. In totale ci sono 1132 risposte alternative su 87 casi.

- **PR**: 16 falsi errori. Con un PR entro 20 ms da 120 o da 200 ms, la categoria adiacente era segnata sbagliata. Casi: 00338, 02076, 02277, 02452, 03105, 03252, 03975, 09751, 10016, 11940, 17292, 18472, 20139, 20189, 20243, 20248. Ora la tolleranza è di 20 ms. I casi di BAV I restano solo con PR ≥ 225 ms, così "Normale" non diventa mai accettabile in un BAV I: tolti 06727 (PR 220) e 09108 (PR 224), aggiunto 19931 (PR 226).
- **Durata del QRS**: nessun falso errore.
- **Ritmo**: nessun falso errore.
- **19931 (nuovo)**: il referto descrive onde T alte o assenti, quindi "alterazioni aspecifiche ST-T" è accettata insieme alla diagnosi.

Con ±20 ms sul QRS, 3 blocchi di branca completi (QRS 134-138 ms) sarebbero risultati "stretti": non l'ho considerato corretto, perché il cardiologo li refertava come blocchi completi.

## Quarto giro: licenza PTB-XL+, confronto tra algoritmi, test nel browser e calibrazione (9 dicembre 2026)

- **Licenza PTB-XL+ 1.0.1**: CC BY 4.0 (LICENSE.txt su PhysioNet), uso commerciale consentito con attribuzione, come PTB-XL.
- **Confronto con tre algoritmi** (GE 12SL, Uni-G, ECGdeli): dettagli in `docs/confronto-algoritmi.md`. Corretti 2 casi: 03155 (ECGdeli PR 202 ms: accetto anche PR allungato) e 19067 (Uni-G asse 0°: accetto anche asse normale). Da far guardare al medico: 02430 (Uni-G QRS 154 ms in un flutter), 07079 (ECGdeli PR 187 ms in un BAV I con 12SL 234 ms), 11353 (Uni-G PR 108 ms).
- **Test nel browser** (`e2e/run.mjs`, Playwright): apre ogni caso dall'interfaccia e compila il referto con la chiave e con tutte le 1132 risposte alternative. 87 casi, 344 giri, tutti a 100. Ha trovato un bug: "Riprova questo caso" inviava subito il referto vuoto (il pulsante diventava "Verifica referto" durante il clic), quindi l'utente finiva in Correzione con punteggio 0. Corretto.
- **Calibrazione**: test unitari (`src/lib/render.test.ts`, 77 test) su 15 viste tra desktop e smartphone, zoom da 80% a 800%: 1 mm = 40 ms e 0,1 mV, impulso di taratura 10 mm, griglia e calibro. Corretto un errore sistematico di mezzo pixel nel disegno della griglia. Nel browser (desktop, desktop retina, smartphone; 5 livelli di zoom) le linee spesse cadono ogni 5 mm entro 1 px e il calibro di 25 mm legge 1000 ms e 60 bpm.
- **CI** (`.github/workflows/ci.yml`): a ogni push e pull request esegue test unitari, build e test nel browser.
