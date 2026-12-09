"""
Modelli didattici per diagnosi, usati da generate_cases.py.

Ogni modello è scritto una volta e riempito con le misure reali del tracciato
(PTB-XL+, algoritmo GE 12SL). Segnaposto disponibili nei testi:
  {hr} {n_qrs} {rr} {pr} {qrs} {qtc} {axis} {age} {sex_word}

Le fonti sono id di src/data/references.ts. I testi sono originali: nessuna frase
è copiata dalle fonti citate. Vanno comunque revisionati da un cardiologo.
"""

# Fonti comuni per le voci "tecniche" della checklist
COMMON_SOURCES = {
    "rhythm": ["aha-ecg-2"],
    "heart_rate": ["aha-ecg-1"],
    "axis": ["aha-ecg-2", "litfl-axis"],
    "pr": ["aha-ecg-2", "litfl-pr"],
    "qrs": ["aha-ecg-3", "litfl-qrs"],
    "st_t": ["aha-ecg-4", "litfl-st"],
    "diagnosis": ["aha-ecg-2"],
}

# Spiegazioni generiche, completate dalle misure del tracciato
GENERIC_FEEDBACK = {
    "heart_rate": "Conta i QRS nella striscia di 10 secondi (circa {n_qrs}) e moltiplica per 6, oppure misura un R-R con il calibro (circa {rr} ms). L'algoritmo automatico misura {hr} bpm.",
    "heart_rate_irregular": "Con R-R irregolari un singolo intervallo non basta: conta i QRS nei 10 secondi (circa {n_qrs}) e moltiplica per 6. L'algoritmo automatico misura una media di {hr} bpm; la tolleranza qui è un po' più ampia.",
    "axis": {
        "normale": "L'asse QRS stimato è di circa {axis}°, dentro l'intervallo normale (da -30° a +90°). Il modo rapido: QRS prevalentemente positivo in I e in II.",
        "sinistra": "L'asse QRS stimato è di circa {axis}°, cioè oltre -30°: deviazione assiale sinistra. Il segno rapido: QRS positivo in I ma prevalentemente negativo in II e aVF.",
        "destra": "L'asse QRS stimato è di circa {axis}°, cioè oltre +90°: deviazione assiale destra. Il segno rapido: QRS prevalentemente negativo in I e positivo in aVF.",
        "indeterminato": "L'asse QRS stimato è di circa {axis}°, nel quadrante tra -90° e ±180°: asse indeterminato (QRS negativo sia in I sia in aVF).",
    },
    "axis_border": " Il valore è vicino al limite tra due categorie, quindi accetto entrambe.",
    "pr": {
        "normale": "PR di circa {pr} ms, dentro i limiti normali (120-200 ms). Si misura dall'inizio della P all'inizio del QRS, dove la P è più evidente.",
        "allungato_bav1": "PR di circa {pr} ms: supera i 200 ms, quindi è allungato (BAV di I grado). Ogni P è comunque seguita da un QRS.",
        "corto": "PR di circa {pr} ms, sotto i 120 ms: corto. In questi casi cerca un'onda delta, segno di pre-eccitazione.",
        "non_valutabile": "Senza onde P organizzate non esiste un intervallo PR da misurare: la risposta corretta è 'Non valutabile'.",
    },
    "pr_border": " Il valore è entro 20 ms (mezzo quadratino) dal limite: misurando a mano si può cadere dall'altra parte, quindi accetto anche la categoria adiacente.",
    "qrs": {
        "stretto": "QRS di circa {qrs} ms, sotto i 120 ms: stretto. La conduzione nei ventricoli segue le vie normali.",
        "largo_bbd": "QRS di circa {qrs} ms (almeno 120 ms) con aspetto rSR' in V1 e S larga in I e V6: blocco di branca destra completo.",
        "largo_bbs": "QRS di circa {qrs} ms (almeno 120 ms) con R larga e slargata in I, aVL e V5-V6 e QS o rS in V1: blocco di branca sinistra completo.",
    },
}

# Tutte le combinazioni non vuote di alterazioni: nei blocchi di branca e nel flutter le
# alterazioni secondarie si possono descrivere in modi diversi, tutti accettabili.
ANY_SECONDARY = [["sopra_st"], ["sotto_st"], ["inversione_t"], ["sopra_st", "sotto_st"], ["sopra_st", "inversione_t"],
                 ["sotto_st", "inversione_t"], ["sopra_st", "sotto_st", "inversione_t"]]
STEMI_COMBOS = [["sopra_st", "sotto_st"], ["sopra_st", "inversione_t"], ["sopra_st", "sotto_st", "inversione_t"]]

TEMPLATES = {
    "NORM": {
        "level": 1, "category": "ECG normale", "diagnosis": "NORM", "rhythm": "sinusale",
        "st_t": ["normale"],
        "contexts": [
            "ECG di controllo prima di un intervento chirurgico programmato. Nessun sintomo cardiologico.",
            "Visita per il certificato di idoneità all'attività sportiva. Asintomatico, nessun farmaco.",
            "ECG richiesto dal medico di base durante un controllo annuale. Nessun disturbo riferito.",
        ],
        "title": "controllo di routine",
        "feedback": {
            "rhythm": "Ritmo sinusale: ogni QRS è preceduto da un'onda P con la stessa morfologia, positiva in II e negativa in aVR.",
            "st_t": "Il tratto ST è sulla linea isoelettrica e le onde T sono concordanti con il QRS. Una T negativa isolata in V1 o in III è una variante normale.",
            "diagnosis": "Tutti i parametri rientrano nella norma: ECG normale. Nel referto: ritmo sinusale a {hr} bpm, asse normale, conduzione e ripolarizzazione regolari.",
        },
        "key_findings": [
            "Ritmo sinusale regolare a circa {hr} bpm.",
            "PR {pr} ms, QRS {qrs} ms, QTc circa {qtc} ms: tutti nella norma.",
            "Asse QRS di circa {axis}°.",
            "Ripolarizzazione senza alterazioni.",
        ],
        "leads": ["II (striscia del ritmo)", "aVR", "I", "aVF", "V1-V6"],
        "pitfalls": "Leggere anche un ECG normale con lo schema completo: è lì che si impara a misurare PR, QRS e QT. Piccole variazioni dell'R-R con il respiro (aritmia sinusale) sono fisiologiche. Una T negativa isolata in V1 o in III non è patologica.",
        "sources": {"rhythm": ["litfl-nsr"], "diagnosis": ["litfl-nsr"]},
    },
    "STACH": {
        "level": 1, "category": "Ritmi sinusali", "diagnosis": "STACH", "rhythm": "sinusale",
        "st_t": ["normale"],
        "contexts": [
            "Si presenta con febbre da due giorni e brividi. Nessun dolore toracico.",
            "ECG eseguito in Pronto Soccorso per un attacco d'ansia con palpitazioni regolari, ora in miglioramento.",
            "Riferisce gastroenterite con vomito da ieri e si sente debole. Nessun dolore toracico.",
        ],
        "title": "palpitazioni regolari",
        "feedback": {
            "rhythm": "Ritmo sinusale: P positive in II e negative in aVR davanti a ogni QRS, solo più frequenti del normale.",
            "st_t": "Nessuna alterazione significativa della ripolarizzazione. Con frequenze alte le onde P possono avvicinarsi alla T precedente: non scambiarle per alterazioni della T.",
            "diagnosis": "Tachicardia sinusale (frequenza sopra 100 bpm con ritmo sinusale). Quasi sempre è una risposta a una causa (febbre, dolore, disidratazione, ansia, anemia): nel referto va indicata, in clinica va cercata la causa.",
        },
        "key_findings": [
            "Frequenza di circa {hr} bpm, oltre il limite di 100.",
            "Onde P sinusali davanti a ogni QRS.",
            "PR {pr} ms e QRS {qrs} ms nella norma.",
        ],
        "leads": ["II (striscia del ritmo)", "aVR", "V1"],
        "pitfalls": "A frequenze elevate la P può fondersi con la T precedente e far pensare a un'altra tachicardia sopraventricolare: cerca le P nella striscia lunga e nelle derivazioni dove sono più evidenti. Un flutter con conduzione 2:1 dà spesso una frequenza fissa intorno a 150/min: diffida di una 'tachicardia sinusale' che non varia mai.",
        "sources": {"rhythm": ["litfl-stach"], "diagnosis": ["litfl-stach"]},
    },
    "SBRAD": {
        "level": 1, "category": "Ritmi sinusali", "diagnosis": "SBRAD", "rhythm": "sinusale",
        "st_t": ["normale"],
        "contexts": [
            "Corridore amatoriale, ECG per il certificato sportivo. Asintomatico.",
            "ECG di controllo in un paziente in terapia con beta-bloccante per ipertensione. Nessun disturbo.",
            "ECG pre-operatorio. Riferisce di non aver mai avuto svenimenti.",
        ],
        "title": "ECG di controllo",
        "feedback": {
            "rhythm": "Ritmo sinusale: P positive in II e negative in aVR davanti a ogni QRS, solo più lente del normale.",
            "st_t": "Nessuna alterazione significativa della ripolarizzazione.",
            "diagnosis": "Bradicardia sinusale (frequenza sotto 60 bpm con ritmo sinusale). Negli sportivi e durante terapie che rallentano il cuore è spesso un reperto benigno; diventa importante se ci sono sintomi.",
        },
        "key_findings": [
            "Frequenza di circa {hr} bpm, sotto il limite di 60.",
            "Onde P sinusali davanti a ogni QRS, con rapporto 1:1.",
            "PR {pr} ms e QRS {qrs} ms nella norma.",
        ],
        "leads": ["II (striscia del ritmo)", "aVR"],
        "pitfalls": "Prima di dire 'bradicardia sinusale' verifica che ogni P sia seguita da un QRS: P non condotte farebbero pensare a un blocco atrioventricolare. Controlla anche che le P siano sinusali e non un ritmo giunzionale lento.",
        "sources": {"rhythm": ["litfl-sbrad"], "diagnosis": ["litfl-sbrad"]},
    },
    "AFIB": {
        "level": 2, "category": "Aritmie sopraventricolari", "diagnosis": "AFIB", "rhythm": "fa",
        "st_t": ["normale"], "st_t_accepted": [["sotto_st"]], "irregular": True,
        "contexts": [
            "Riferisce da due giorni il cuore che batte in modo disordinato. Nessun dolore toracico.",
            "ECG di controllo in un paziente con affanno lieve da qualche settimana. Polso radiale irregolare.",
            "Arriva per un episodio di cardiopalmo iniziato stamattina. Pressione nella norma.",
        ],
        "title": "battito irregolare",
        "feedback": {
            "rhythm": "Fibrillazione atriale: intervalli R-R irregolarmente irregolari e nessuna onda P distinta. Sono i due elementi che le linee guida ESC 2024 richiedono per la diagnosi su ECG.",
            "st_t": "Nessuna alterazione primaria della ripolarizzazione. Con frequenze elevate un lieve sottoslivellamento può comparire anche senza ischemia, quindi lo accetto.",
            "diagnosis": "Fibrillazione atriale. Nel referto indica la frequenza ventricolare media; in clinica si valuta subito il rischio tromboembolico (CHA2DS2-VA secondo le linee guida ESC 2024).",
        },
        "key_findings": [
            "R-R irregolarmente irregolari, senza uno schema che si ripete.",
            "Nessuna onda P organizzata; linea di base irregolare.",
            "QRS stretti ({qrs} ms): conduzione ai ventricoli per le vie normali.",
            "Frequenza ventricolare media di circa {hr} bpm.",
        ],
        "leads": ["II (striscia del ritmo)", "V1"],
        "pitfalls": "A frequenze alte gli R-R possono sembrare regolari: confronta con il calibro almeno 4-5 intervalli. Il flutter ha onde a dente di sega regolari e spesso R-R regolari; le extrasistoli atriali frequenti danno irregolarità ma con P visibili. In FA il QTc calcolato su R-R irregolari non è affidabile.",
        "sources": {"rhythm": ["esc-af-2024", "litfl-af"], "diagnosis": ["esc-af-2024", "litfl-af"]},
    },
    "AFLT": {
        "level": 2, "category": "Aritmie sopraventricolari", "diagnosis": "AFLT", "rhythm": "flutter",
        "st_t": ["normale"], "st_t_accepted": ANY_SECONDARY, "irregular": True,
        "contexts": [
            "Riferisce palpitazioni e lieve affanno da ieri. Ha una broncopneumopatia cronica.",
            "ECG eseguito per cardiopalmo in un paziente operato di bypass anni fa.",
            "Arriva per stanchezza e battito accelerato da qualche giorno.",
        ],
        "title": "palpitazioni",
        "feedback": {
            "rhythm": "Flutter atriale: al posto delle P ci sono onde F regolari 'a dente di sega', circa 300 al minuto, meglio visibili in II, III, aVF e V1. Il rapporto con i QRS può essere fisso o variabile.",
            "st_t": "Le onde F si sovrappongono al tratto ST e alla T e possono simulare alterazioni della ripolarizzazione: qui non si giudica il tratto ST come se fosse un ritmo sinusale, quindi accetto le diverse descrizioni.",
            "diagnosis": "Flutter atriale. Nel referto indica il tipo di conduzione (per esempio 2:1, 4:1 o variabile) e la frequenza ventricolare.",
        },
        "key_findings": [
            "Onde F regolari a dente di sega, senza linea isoelettrica tra un'onda e l'altra.",
            "Frequenza ventricolare di circa {hr} bpm.",
            "QRS stretti ({qrs} ms).",
        ],
        "leads": ["II", "III", "aVF", "V1"],
        "pitfalls": "Con conduzione 2:1 una onda F cade dentro il QRS o la T e il tracciato può sembrare una tachicardia sinusale a circa 150/min: cerca la seconda onda F. Se la conduzione è variabile gli R-R diventano irregolari e si rischia di dire fibrillazione atriale: guarda la regolarità delle onde atriali, non solo dei QRS.",
        "sources": {"rhythm": ["litfl-flutter"], "diagnosis": ["litfl-flutter"]},
    },
    "1AVB": {
        "level": 2, "category": "Disturbi della conduzione", "diagnosis": "1AVB", "rhythm": "sinusale",
        "st_t": ["normale"],
        "contexts": [
            "ECG di controllo in un paziente in terapia con beta-bloccante. Nessun sintomo.",
            "ECG pre-operatorio in un paziente senza disturbi cardiaci noti.",
            "Visita cardiologica di controllo per ipertensione. Asintomatico.",
        ],
        "title": "ECG di controllo",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali regolari, ognuna seguita da un QRS.",
            "st_t": "Nessuna alterazione significativa della ripolarizzazione.",
            "diagnosis": "BAV di I grado: PR costantemente sopra 200 ms con ogni P condotta. Di solito è benigno, ma va segnalato e confrontato con ECG precedenti e con la terapia in corso.",
        },
        "key_findings": [
            "PR di circa {pr} ms, oltre il limite di 200 ms.",
            "Ogni P è seguita da un QRS (conduzione 1:1).",
            "QRS stretto ({qrs} ms).",
        ],
        "leads": ["II (striscia del ritmo)", "V1"],
        "pitfalls": "Misura il PR dove la P è più evidente e dall'inizio della P all'inizio del QRS, non al picco della R. Se alcune P non sono seguite da QRS non è più un I grado: cerca il Mobitz. Con PR molto lunghi la P può nascondersi nella T precedente.",
        "sources": {"pr": ["litfl-1avb"], "diagnosis": ["litfl-1avb"]},
    },
    "CRBBB": {
        "level": 3, "category": "Disturbi della conduzione", "diagnosis": "CRBBB", "rhythm": "sinusale",
        "st_t": ["normale"], "st_t_accepted": ANY_SECONDARY,
        "contexts": [
            "ECG di controllo in un paziente senza sintomi cardiaci.",
            "ECG richiesto prima di iniziare una terapia. Nessun disturbo riferito.",
            "Controllo per ipertensione arteriosa. Asintomatico.",
        ],
        "title": "ECG di controllo",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS.",
            "st_t": "Nel blocco di branca destra la T è spesso negativa in V1-V3: è un'alterazione secondaria al disturbo di conduzione, non un segno di ischemia. Accetto sia 'Normale' (nessuna alterazione primaria) sia la descrizione delle alterazioni secondarie.",
            "diagnosis": "Blocco di branca destra completo: QRS di almeno 120 ms, rSR' in V1-V2 e S larga in I e V6.",
        },
        "key_findings": [
            "QRS di circa {qrs} ms, oltre i 120 ms.",
            "Aspetto rSR' ('a M') in V1-V2.",
            "Onda S larga e impastata in I, aVL e V5-V6.",
        ],
        "leads": ["V1", "V2", "I", "V6"],
        "pitfalls": "Se il QRS è tra 110 e 119 ms con lo stesso aspetto si parla di blocco incompleto. Il BBD non impedisce di riconoscere un infarto: il sopraslivellamento ST resta valutabile. Non confondere l'aspetto in V1 con la pre-eccitazione o con la sindrome di Brugada.",
        "sources": {"qrs": ["litfl-rbbb"], "diagnosis": ["litfl-rbbb"]},
    },
    "CLBBB": {
        "level": 3, "category": "Disturbi della conduzione", "diagnosis": "CLBBB", "rhythm": "sinusale",
        "st_t": ["normale"], "st_t_accepted": ANY_SECONDARY,
        "contexts": [
            "ECG di controllo in un paziente con ipertensione di lunga data. Nessun dolore toracico.",
            "ECG eseguito per affanno da sforzo da alcuni mesi.",
            "Controllo cardiologico programmato. Asintomatico al momento.",
        ],
        "title": "ECG di controllo",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS.",
            "st_t": "Nel blocco di branca sinistra ST e T vanno in direzione opposta al QRS (sopraslivellamento in V1-V3, sottoslivellamento e T negative in I, aVL, V5-V6): sono alterazioni secondarie attese. Accetto sia 'Normale' (nessuna alterazione primaria) sia la loro descrizione.",
            "diagnosis": "Blocco di branca sinistra completo: QRS di almeno 120 ms, R larghe e slargate in I, aVL, V5-V6 e QS o rS in V1.",
        },
        "key_findings": [
            "QRS di circa {qrs} ms, oltre i 120 ms.",
            "R larghe e slargate in I, aVL, V5-V6, senza onda q settale.",
            "QS o rS profondo in V1-V2.",
            "ST-T discordanti rispetto al QRS.",
        ],
        "leads": ["V1", "V6", "I", "aVL"],
        "pitfalls": "Il sopraslivellamento ST in V1-V3 del BBS è atteso e non va letto come STEMI: per l'ischemia acuta servono criteri specifici (Sgarbossa), citati anche nelle linee guida ESC 2023. Un BBS di nuova insorgenza con dolore toracico va gestito come sospetto infarto.",
        "sources": {"qrs": ["litfl-lbbb"], "st_t": ["esc-acs-2023"], "diagnosis": ["litfl-lbbb", "aha-ecg-3"]},
    },
    "LAFB": {
        "level": 3, "category": "Disturbi della conduzione", "diagnosis": "LAFB", "rhythm": "sinusale",
        "st_t": ["normale"],
        "contexts": [
            "ECG di controllo in un paziente iperteso. Nessun sintomo.",
            "ECG pre-operatorio. Nessun disturbo cardiaco noto.",
            "Controllo annuale dal medico di base. Asintomatico.",
        ],
        "title": "ECG di controllo",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS.",
            "st_t": "Nessuna alterazione significativa della ripolarizzazione.",
            "diagnosis": "Emiblocco anteriore sinistro: asse tra -45° e -90°, qR in I e aVL, rS in II, III e aVF, QRS sotto i 120 ms.",
        },
        "key_findings": [
            "Asse QRS di circa {axis}°: deviazione assiale sinistra marcata.",
            "qR in I e aVL, rS in II, III e aVF.",
            "QRS non allargato ({qrs} ms).",
        ],
        "leads": ["I", "aVL", "II", "III", "aVF"],
        "pitfalls": "Una deviazione sinistra tra -30° e -45° non basta per l'emiblocco. Prima di dirlo escludi un infarto inferiore pregresso (onde Q in II, III, aVF) e la pre-eccitazione, che possono spostare l'asse a sinistra.",
        "sources": {"axis": ["litfl-lafb", "aha-ecg-3"], "diagnosis": ["litfl-lafb", "aha-ecg-3"]},
    },
    "LVH": {
        "level": 3, "category": "Ipertrofie", "diagnosis": "LVH", "rhythm": "sinusale",
        "st_t": ["normale"], "st_t_accepted": [["inversione_t"], ["sotto_st", "inversione_t"]],
        "contexts": [
            "Iperteso da molti anni, con pressione poco controllata. ECG di controllo.",
            "ECG eseguito durante una visita per soffio cardiaco. Nessun dolore toracico.",
            "Controllo cardiologico in un paziente con ipertensione. Asintomatico.",
        ],
        "title": "ipertensione di lunga data",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS.",
            "st_t": "Il cardiologo non ha segnalato alterazioni della ripolarizzazione. Nell'ipertrofia può comparire il pattern da sovraccarico (ST sottoslivellato e T negativa asimmetrica in V5-V6), per questo accetto anche quella descrizione.",
            "st_t_strain": "Qui c'è il pattern da sovraccarico (strain): T negative asimmetriche, a volte con ST lievemente sottoslivellato, nelle derivazioni laterali (I, aVL, V5-V6). È un'alterazione secondaria all'ipertrofia, ma va descritta.",
            "diagnosis": "Ipertrofia ventricolare sinistra: aumento dei voltaggi del QRS (per esempio con l'indice di Sokolow-Lyon, S in V1 più R in V5 o V6 ≥ 35 mm). I criteri di voltaggio sono specifici ma poco sensibili.",
        },
        "key_findings": [
            "Voltaggi del QRS aumentati nelle precordiali.",
            "QRS non allargato ({qrs} ms).",
            "Ritmo sinusale a circa {hr} bpm.",
        ],
        "leads": ["V1", "V5", "V6", "aVL"],
        "pitfalls": "Nei giovani e nelle persone magre i voltaggi alti possono essere normali. Un ECG senza criteri di voltaggio non esclude l'ipertrofia: l'esame di riferimento è l'ecocardiogramma. Controlla sempre che la taratura sia 10 mm/mV.",
        "sources": {"diagnosis": ["litfl-lvh", "aha-ecg-5"]},
    },
    "AMI": {
        "level": 4, "category": "Sindromi coronariche acute", "diagnosis": "AMI", "rhythm": "sinusale",
        "st_t": ["sopra_st"], "st_t_accepted": STEMI_COMBOS,
        "contexts": [
            "Dolore toracico oppressivo da circa un'ora, irradiato al braccio sinistro, con sudorazione.",
            "Arriva in Pronto Soccorso per un senso di peso al petto comparso a riposo, con nausea.",
            "Dolore retrosternale iniziato durante uno sforzo e non passato con il riposo.",
        ],
        "title": "dolore toracico",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS.",
            "st_t": "Il reperto chiave è il sopraslivellamento ST nelle precordiali anteriori (V1-V4). Le soglie al punto J sono 2 mm in V2-V3 nell'uomo sopra i 40 anni (2,5 mm sotto i 40, 1,5 mm nella donna) e 1 mm nelle altre derivazioni, in almeno due derivazioni contigue. Segnalare anche sottoslivellamenti speculari o T negative non è un errore.",
            "diagnosis": "Infarto anteriore con sopraslivellamento ST (STEMI anteriore). Con un quadro clinico compatibile richiede la riperfusione immediata secondo le linee guida ESC 2023.",
        },
        "key_findings": [
            "Sopraslivellamento ST in derivazioni contigue anteriori (V2-V3 e oltre), sopra le soglie.",
            "Eventuali onde Q o QS in V1-V3 indicano necrosi in evoluzione.",
            "QRS di {qrs} ms: nessun blocco di branca che confonda la lettura.",
        ],
        "leads": ["V1", "V2", "V3", "V4", "I", "aVL"],
        "pitfalls": "Misura il sopraslivellamento al punto J rispetto al tratto PR. La ripolarizzazione precoce dà sopraslivellamento concavo senza onde Q e senza reciproco. BBS e ipertrofia ventricolare sinistra possono dare sopraslivellamento in V1-V3. Un aneurisma dopo un vecchio infarto può mantenere ST sopraslivellato: aiutano la clinica e il confronto con ECG precedenti.",
        "sources": {"st_t": ["aha-ecg-6", "udmi-4", "litfl-ant-mi"], "diagnosis": ["esc-acs-2023", "udmi-4", "litfl-ant-mi"]},
    },
    "IMI": {
        "level": 4, "category": "Sindromi coronariche acute", "diagnosis": "IMI", "rhythm": "sinusale",
        "st_t": ["sopra_st"], "st_t_accepted": STEMI_COMBOS,
        "contexts": [
            "Dolore epigastrico e toracico da un'ora, con nausea e sudorazione fredda.",
            "Arriva per dolore toracico oppressivo comparso a riposo, con un episodio di vomito.",
            "Dolore al petto e alla mandibola da circa due ore. Si sente debole.",
        ],
        "title": "dolore toracico",
        "feedback": {
            "rhythm": "Ritmo sinusale: P sinusali davanti a ogni QRS. Nell'infarto inferiore controlla con cura PR e P: bradicardie e blocchi atrioventricolari sono frequenti.",
            "st_t": "Il reperto chiave è il sopraslivellamento ST in almeno due derivazioni inferiori (II, III, aVF), con soglia di 1 mm al punto J. Spesso c'è un sottoslivellamento speculare in I e aVL: segnalarlo non è un errore, anzi rafforza la diagnosi.",
            "diagnosis": "Infarto inferiore con sopraslivellamento ST (STEMI inferiore). Con un quadro clinico compatibile richiede la riperfusione immediata secondo le linee guida ESC 2023.",
        },
        "key_findings": [
            "Sopraslivellamento ST in II, III e aVF.",
            "Possibile sottoslivellamento speculare in I e aVL.",
            "QRS di {qrs} ms: nessun blocco di branca che confonda la lettura.",
        ],
        "leads": ["II", "III", "aVF", "I", "aVL"],
        "pitfalls": "Se il sopraslivellamento in III è maggiore che in II, pensa alla coronaria destra e valuta il ventricolo destro con le derivazioni destre (V4R). Nella pericardite il sopraslivellamento è diffuso, senza reciproco (tranne aVR) e spesso con PR sottoslivellato.",
        "sources": {"st_t": ["aha-ecg-6", "udmi-4", "litfl-inf-stemi"], "diagnosis": ["esc-acs-2023", "udmi-4", "litfl-inf-stemi"]},
    },
}
