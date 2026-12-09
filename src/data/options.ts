import type { Axis, PrInterval, QrsComplex, Rhythm, StT } from '../types/ecgCase';

/** Voci della checklist. Le etichette sono quelle mostrate allo studente. */
export interface Option<T extends string> {
  value: T;
  label: string;
}

export const RHYTHM_OPTIONS: Option<Rhythm>[] = [
  { value: 'sinusale', label: 'Sinusale' },
  { value: 'fa', label: 'Fibrillazione atriale' },
  { value: 'flutter', label: 'Flutter atriale' },
  { value: 'altro', label: 'Altro' },
];

export const AXIS_OPTIONS: Option<Axis>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'sinistra', label: 'Deviazione assiale sinistra' },
  { value: 'destra', label: 'Deviazione assiale destra' },
  { value: 'indeterminato', label: 'Indeterminato' },
];

export const PR_OPTIONS: Option<PrInterval>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'allungato_bav1', label: 'Allungato / BAV I' },
  { value: 'corto', label: 'Corto' },
  { value: 'non_valutabile', label: 'Non valutabile' },
];

export const QRS_OPTIONS: Option<QrsComplex>[] = [
  { value: 'stretto', label: 'Stretto' },
  { value: 'largo_bbd', label: 'Largo / BBD' },
  { value: 'largo_bbs', label: 'Largo / BBS' },
];

export const ST_T_OPTIONS: Option<StT>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'sopra_st', label: 'Sopraslivellamento ST' },
  { value: 'sotto_st', label: 'Sottoslivellamento ST' },
  { value: 'inversione_t', label: 'Inversione onda T' },
];

/**
 * Diagnosi principali, identificate dal codice SCP-ECG usato in PTB-XL
 * (vedi scp_statements.csv). Così il confronto con le etichette dei record
 * reali sarà diretto.
 */
export const DIAGNOSIS_OPTIONS: Option<string>[] = [
  { value: 'NORM', label: 'ECG normale' },
  { value: 'STACH', label: 'Tachicardia sinusale' },
  { value: 'SBRAD', label: 'Bradicardia sinusale' },
  { value: 'AFIB', label: 'Fibrillazione atriale' },
  { value: 'AFLT', label: 'Flutter atriale' },
  { value: '1AVB', label: 'BAV di I grado' },
  { value: 'CRBBB', label: 'Blocco di branca destra completo' },
  { value: 'CLBBB', label: 'Blocco di branca sinistra completo' },
  { value: 'LAFB', label: 'Emiblocco anteriore sinistro' },
  { value: 'LVH', label: 'Ipertrofia ventricolare sinistra' },
  { value: 'AMI', label: 'STEMI / infarto anteriore' },
  { value: 'IMI', label: 'STEMI / infarto inferiore' },
  { value: 'LMI', label: 'STEMI / infarto laterale' },
  { value: 'ISCAN', label: 'Ischemia subendocardica anteriore' },
  { value: 'NDT', label: 'Alterazioni aspecifiche ST-T' },
];

export const labelOf = <T extends string>(options: Option<T>[], value: string) =>
  options.find((o) => o.value === value)?.label ?? value;
