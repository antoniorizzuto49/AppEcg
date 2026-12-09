/**
 * Schema dati di un caso didattico.
 *
 * Il caso è diviso in due file:
 *  - i metadati didattici (questo tipo, `EcgCase`), piccoli e inclusi nel bundle;
 *  - il segnale (`EcgSignal`), caricato su richiesta da `public/signals/`.
 *
 * I nomi dei campi in `ptbxl` ricalcano le colonne di `ptbxl_database.csv`
 * (PTB-XL 1.0.3), così la pipeline potrà riempirli direttamente dai record reali.
 */

/** Ordine standard delle derivazioni in PTB-XL (stesso ordine dei file WFDB). */
export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as const;
export type LeadName = (typeof LEADS)[number];

/** Segnale a 12 derivazioni, come esportato dalla pipeline. */
export interface EcgSignal {
  /** Hz. PTB-XL fornisce 100 Hz (records100) e 500 Hz (records500). */
  sampling_rate: number;
  duration_s: number;
  /** I campioni sono interi in microvolt (µV) per contenere la dimensione del JSON. */
  units: 'uV';
  leads: LeadName[];
  signals: Record<LeadName, number[]>;
}

// ---- Valori ammessi nella checklist di refertazione ----

export type Rhythm = 'sinusale' | 'fa' | 'flutter' | 'altro';
export type Axis = 'normale' | 'sinistra' | 'destra' | 'indeterminato';
export type PrInterval = 'normale' | 'allungato_bav1' | 'corto' | 'non_valutabile';
export type QrsComplex = 'stretto' | 'largo_bbd' | 'largo_bbs';
export type StT = 'normale' | 'sopra_st' | 'sotto_st' | 'inversione_t';

/** Risposta dello studente (tutti i campi possono essere ancora vuoti). */
export interface UserReport {
  rhythm: Rhythm | '';
  heart_rate_bpm: string; // stringa: è il valore grezzo dell'input numerico
  axis: Axis | '';
  pr: PrInterval | '';
  qrs: QrsComplex | '';
  st_t: StT[];
  /** Codici SCP-ECG scelti (es. ["AMI"], ["1AVB", "SBRAD"]): un tracciato può averne più d'uno. */
  diagnosis: string[];
}

/** Chiave di correzione: è ciò che il motore confronta con `UserReport`. */
export interface AnswerKey {
  rhythm: Rhythm;
  heart_rate_bpm: number;
  /** Tolleranza percentuale sulla frequenza (default 10%). */
  heart_rate_tolerance_pct?: number;
  axis: Axis;
  /** Altre risposte accettate (es. asse difficile da stabilire per bassi voltaggi). */
  axis_accepted?: Axis[];
  pr: PrInterval;
  /** Altre categorie accettate (PR misurato vicino a un limite). */
  pr_accepted?: PrInterval[];
  qrs: QrsComplex;
  st_t: StT[];
  /** Combinazioni alternative considerate comunque corrette. */
  st_t_accepted?: StT[][];
  /** Diagnosi principale (codice SCP). */
  diagnosis: string;
  /** Altri codici accettati al posto della principale (sinonimi o sottotipi). */
  diagnosis_accepted?: string[];
  /**
   * Altre diagnosi vere nello stesso tracciato (es. bradicardia sinusale in un BAV I a 54 bpm):
   * sceglierle insieme alla principale è corretto, da sole valgono "parziale".
   */
  diagnosis_also?: string[];
}

export type GradedField = 'rhythm' | 'heart_rate' | 'axis' | 'pr' | 'qrs' | 'st_t' | 'diagnosis';

export interface EcgCase {
  case_id: string;
  title: string;
  /**
   * Livello 1-6, sullo schema di ECG Made Simple: 1-3 basi (onde, intervalli,
   * aritmie comuni), 4-5 ragionamento critico, 6 elettrofisiologia.
   */
  level: 1 | 2 | 3 | 4 | 5 | 6;
  category: string;
  /** Percorso del segnale relativo a `public/` (es. "signals/normal-001.json"). */
  signal_file: string;

  /** Metadati in formato PTB-XL. `ecg_id` è null per i tracciati sintetici. */
  ptbxl: {
    ecg_id: number | null;
    source: 'ptb-xl' | 'synthetic';
    age: number;
    /** Convenzione PTB-XL: 0 = maschio, 1 = femmina. */
    sex: 0 | 1;
    /** Dizionario codice SCP -> likelihood (0-100), come nella colonna `scp_codes`. */
    scp_codes: Record<string, number>;
    heart_axis: string | null;
    infarction_stadium1?: string | null;
    /** Referto originale del cardiologo in PTB-XL (spesso in tedesco). */
    original_report?: string;
    sampling_rate: number;
  };

  /** Misure automatiche dell'algoritmo GE 12SL (PTB-XL+), in ms e gradi. */
  measurements?: {
    hr_bpm: number;
    pr_ms: number | null;
    qrs_ms: number;
    qt_ms: number;
    qtc_bazett_ms: number;
    qrs_axis_deg: number;
  };

  /** Struttura richiesta dal prompt "cardiologo" usato dalla pipeline. */
  clinical_vignette: {
    age: number;
    sex: 'M' | 'F';
    presentation: string;
    /** true se la storia è inventata a scopo didattico (PTB-XL non ha dati clinici). */
    reconstructed?: boolean;
  };
  ground_truth_report: {
    rhythm: string;
    heart_rate_bpm: number;
    axis: string;
    p_wave: string;
    pr_interval_ms: string;
    qrs_complex: string;
    st_t_changes: string;
    qtc_ms: string;
    primary_diagnosis: string;
  };
  didactic_explanation: {
    key_findings: string[];
    leads_to_inspect: string[];
    common_pitfalls: string;
  };

  answer_key: AnswerKey;
  /** Spiegazione mostrata accanto a ogni voce dopo la verifica. */
  field_feedback: Record<GradedField, string>;
  /** Fonti (id di src/data/references.ts) a sostegno di ogni spiegazione. */
  field_sources: Record<GradedField, string[]>;
  /**
   * Dove guardare sul tracciato per ogni voce, usato per evidenziare gli errori.
   * `st_up` e `st_down`: derivazioni con ST spostato di almeno 1 mm secondo le misure
   * 12SL di questo tracciato. Le voci mancanti usano `leads_to_inspect`.
   */
  field_leads?: Partial<Record<GradedField, LeadName[]>> & { st_up?: LeadName[]; st_down?: LeadName[] };
  /** Fonti generali del caso (dati, struttura didattica). */
  sources: string[];
  /**
   * Provenienza e licenza dei contenuti del caso stesso. Le licenze delle fonti
   * citate sono in src/data/references.ts (vedi caseLicenseSummary).
   */
  content_license?: { testi: string; tracciato: string };

  /** Controlli automatici fatti dalla pipeline (etichetta, referto, misure), per il revisore. */
  audit?: { esito: string; controlli: string[] };

  /** Tracciabilità: nessun caso va venduto senza revisione di un cardiologo. */
  review: {
    status: 'bozza' | 'revisionato';
    reviewed_by: string | null;
    notes?: string;
  };
}
