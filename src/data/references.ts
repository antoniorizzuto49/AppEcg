/**
 * Bibliografia dell'app. Ogni caso cita queste voci per id.
 * Gli articoli scientifici sono stati verificati su PubMed (PMID e DOI).
 */
/**
 * Come una fonte è usata e se questo uso resta lecito in un'app commerciale
 * (anche gratuita ma con pubblicità: per le licenze NC conta come uso commerciale).
 *  - 'ok': uso compatibile (citazione bibliografica, dati con licenza permissiva)
 *  - 'no': licenza NonCommercial; i contenuti che ne dipendono vanno sostituiti
 *          o esclusi prima di qualsiasi uso commerciale
 */
export type CommercialUse = 'ok' | 'no';

export interface Reference {
  id: string;
  short: string; // etichetta breve mostrata accanto alla spiegazione
  citation: string;
  url: string;
  pmid?: string;
  /** Licenza dichiarata dalla fonte (o "copyright dell'editore" per gli articoli). */
  license: string;
  /** Come la usiamo: citata come riferimento, dati riutilizzati, modello di struttura. */
  usage: 'citazione' | 'dati' | 'modello didattico';
  commercial_use: CommercialUse;
  /** Data in cui licenza e pagina sono state verificate. */
  checked?: string;
}

const ARTICLE = { license: "Copyright dell'editore", usage: 'citazione', commercial_use: 'ok', checked: '2026-12-01' } as const;
const LITFL = {
  license: 'CC BY-NC-SA 4.0',
  usage: 'citazione',
  commercial_use: 'no',
  checked: '2026-12-01',
} as const;
const litfl = (id: string, title: string, slug: string): Reference => ({
  id,
  short: `LITFL: ${title}`,
  citation: `Life in the Fast Lane (LITFL), ECG Library: ${title}. Citato come lettura di approfondimento; nessun testo o immagine riprodotti.`,
  url: `https://litfl.com/${slug}/`,
  ...LITFL,
});

export const REFERENCES: Record<string, Reference> = {
  'aha-ecg-1': {
    id: 'aha-ecg-1',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2007, parte I',
    citation:
      'Kligfield P, et al. Recommendations for the standardization and interpretation of the electrocardiogram: part I: the electrocardiogram and its technology. Circulation. 2007;115(10):1306-24.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180200',
    pmid: '17322457',
  },
  'aha-ecg-2': {
    id: 'aha-ecg-2',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2007, parte II',
    citation:
      'Mason JW, et al. Recommendations for the standardization and interpretation of the electrocardiogram: part II: electrocardiography diagnostic statement list. Circulation. 2007;115(10):1325-32.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180201',
    pmid: '17322456',
  },
  'aha-ecg-3': {
    id: 'aha-ecg-3',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2009, parte III',
    citation:
      'Surawicz B, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part III: intraventricular conduction disturbances. J Am Coll Cardiol. 2009;53(11):976-81.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.013',
    pmid: '19281930',
  },
  'aha-ecg-4': {
    id: 'aha-ecg-4',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2009, parte IV',
    citation:
      'Rautaharju PM, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part IV: the ST segment, T and U waves, and the QT interval. J Am Coll Cardiol. 2009;53(11):982-91.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.014',
    pmid: '19281931',
  },
  'aha-ecg-5': {
    id: 'aha-ecg-5',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2009, parte V',
    citation:
      'Hancock EW, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part V: electrocardiogram changes associated with cardiac chamber hypertrophy. J Am Coll Cardiol. 2009;53(11):992-1002.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.015',
    pmid: '19281932',
  },
  'aha-ecg-6': {
    id: 'aha-ecg-6',
    ...ARTICLE,
    short: 'AHA/ACCF/HRS 2009, parte VI',
    citation:
      'Wagner GS, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part VI: acute ischemia/infarction. J Am Coll Cardiol. 2009;53(11):1003-11.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.016',
    pmid: '19281933',
  },
  'udmi-4': {
    id: 'udmi-4',
    ...ARTICLE,
    short: 'Quarta definizione universale di IMA 2018',
    citation:
      'Thygesen K, et al. Fourth Universal Definition of Myocardial Infarction (2018). J Am Coll Cardiol. 2018;72(18):2231-64.',
    url: 'https://doi.org/10.1016/j.jacc.2018.08.1038',
    pmid: '30153967',
  },
  'esc-acs-2023': {
    id: 'esc-acs-2023',
    ...ARTICLE,
    short: 'Linee guida ESC 2023 SCA',
    citation: 'Byrne RA, et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J. 2023;44(38):3720-826.',
    url: 'https://doi.org/10.1093/eurheartj/ehad191',
    pmid: '37622654',
  },
  'esc-af-2024': {
    id: 'esc-af-2024',
    ...ARTICLE,
    short: 'Linee guida ESC 2024 FA',
    citation:
      'Van Gelder IC, et al. 2024 ESC Guidelines for the management of atrial fibrillation developed in collaboration with EACTS. Eur Heart J. 2024;45(36):3314-414.',
    url: 'https://doi.org/10.1093/eurheartj/ehae176',
    pmid: '39210723',
  },
  'ptbxl': {
    id: 'ptbxl',
    short: 'PTB-XL (dati)',
    citation:
      'Wagner P, et al. PTB-XL, a large publicly available electrocardiography dataset. Sci Data. 2020;7(1):154. Dati su PhysioNet, licenza CC BY 4.0.',
    url: 'https://doi.org/10.1038/s41597-020-0495-6',
    pmid: '32451379',
    license: 'CC BY 4.0',
    usage: 'dati',
    commercial_use: 'ok',
    checked: '2026-12-01',
  },
  'ptbxl-plus': {
    id: 'ptbxl-plus',
    short: 'PTB-XL+ (misure automatiche)',
    citation:
      'Strodthoff N, et al. PTB-XL+, a comprehensive electrocardiographic feature dataset. Sci Data. 2023;10(1):279. Misure dell\'algoritmo GE 12SL, licenza CC BY 4.0.',
    url: 'https://doi.org/10.1038/s41597-023-02153-8',
    pmid: '37179420',
    license: 'CC BY 4.0',
    usage: 'dati',
    commercial_use: 'ok',
    checked: '2026-12-01',
  },
  'ecgmadesimple': {
    id: 'ecgmadesimple',
    short: 'ECG Made Simple (struttura didattica)',
    citation:
      'ECG Made Simple, Practice ECG Cases. Usato come modello per l\'organizzazione a livelli e per il formato "storia clinica, poi interpretazione". Nessun contenuto è stato copiato.',
    url: 'https://ecgmadesimple.ca/practice-ecg-cases/',
    license: 'Nessuna licenza dichiarata sul sito (diritti riservati)',
    usage: 'modello didattico',
    commercial_use: 'ok',
    checked: '2026-12-01',
  },

  // LITFL: licenza CC BY-NC-SA 4.0 (footer di litfl.com, verificato il 2026-12-01).
  // Usato solo come lettura consigliata: va rimosso o sostituito per un uso commerciale.
  'litfl-nsr': litfl('litfl-nsr', 'Normal Sinus Rhythm', 'normal-sinus-rhythm-ecg-library'),
  'litfl-af': litfl('litfl-af', 'Atrial Fibrillation', 'atrial-fibrillation-ecg-library'),
  'litfl-ant-mi': litfl('litfl-ant-mi', 'Anterior Myocardial Infarction', 'anterior-myocardial-infarction-ecg-library'),
  'litfl-axis': litfl('litfl-axis', 'ECG Axis Interpretation', 'ecg-axis-interpretation'),
  'litfl-pr': litfl('litfl-pr', 'PR Interval', 'pr-interval-ecg-library'),
  'litfl-qt': litfl('litfl-qt', 'QT Interval', 'qt-interval-ecg-library'),
  'litfl-st': litfl('litfl-st', 'The ST Segment', 'st-segment-ecg-library'),
  'litfl-lowv': litfl('litfl-lowv', 'Low QRS Voltage', 'low-qrs-voltage-ecg-library'),
  'litfl-rbbb': litfl('litfl-rbbb', 'Right Bundle Branch Block (RBBB)', 'right-bundle-branch-block-rbbb-ecg-library'),
  'litfl-lbbb': litfl('litfl-lbbb', 'Left Bundle Branch Block (LBBB)', 'left-bundle-branch-block-lbbb-ecg-library'),
  'litfl-lafb': litfl('litfl-lafb', 'Left Anterior Fascicular Block (LAFB)', 'left-anterior-fascicular-block-lafb-ecg-library'),
  'litfl-lvh': litfl('litfl-lvh', 'Left Ventricular Hypertrophy (LVH)', 'left-ventricular-hypertrophy-lvh-ecg-library'),
  'litfl-1avb': litfl('litfl-1avb', 'First Degree Heart Block', 'first-degree-heart-block-ecg-library'),
  'litfl-flutter': litfl('litfl-flutter', 'Atrial Flutter', 'atrial-flutter-ecg-library'),
  'litfl-stach': litfl('litfl-stach', 'Sinus Tachycardia', 'sinus-tachycardia-ecg-library'),
  'litfl-sbrad': litfl('litfl-sbrad', 'Sinus Bradycardia', 'sinus-bradycardia-ecg-library'),
  'litfl-inf-stemi': litfl('litfl-inf-stemi', 'Inferior STEMI', 'inferior-stemi-ecg-library'),
  'litfl-qrs': litfl('litfl-qrs', 'QRS Interval', 'qrs-interval-ecg-library'),
  'litfl-top150': {
    id: 'litfl-top150',
    short: 'LITFL: Top 150 ECG',
    citation: 'Life in the Fast Lane (LITFL), Top 150 ECG. Raccolta di casi consigliata per esercitarsi; nessun caso riprodotto.',
    url: 'https://litfl.com/top-100/ecg/',
    ...LITFL,
  },
};

/** Fonti usate da un caso (spiegazioni + fonti generali), senza duplicati. */
export function caseSourceIds(c: { field_sources?: Record<string, string[]>; sources?: string[] }): string[] {
  return [...new Set([...Object.values(c.field_sources ?? {}).flat(), ...(c.sources ?? [])])];
}

/**
 * Riepilogo licenze di un caso: elenca le fonti con licenza NonCommercial.
 * Se `commercialReady` è false, il caso va rivisto prima di un uso commerciale.
 */
export function caseLicenseSummary(c: { field_sources?: Record<string, string[]>; sources?: string[] }) {
  const refs = caseSourceIds(c).map((id) => REFERENCES[id]).filter(Boolean);
  const nonCommercial = refs.filter((r) => r.commercial_use === 'no');
  return { commercialReady: nonCommercial.length === 0, nonCommercial };
}
