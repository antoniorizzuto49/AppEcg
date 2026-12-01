/**
 * Bibliografia dell'app. Ogni caso cita queste voci per id.
 * Gli articoli scientifici sono stati verificati su PubMed (PMID e DOI).
 */
export interface Reference {
  id: string;
  short: string; // etichetta breve mostrata accanto alla spiegazione
  citation: string;
  url: string;
  pmid?: string;
}

export const REFERENCES: Record<string, Reference> = {
  'aha-ecg-1': {
    id: 'aha-ecg-1',
    short: 'AHA/ACCF/HRS 2007, parte I',
    citation:
      'Kligfield P, et al. Recommendations for the standardization and interpretation of the electrocardiogram: part I: the electrocardiogram and its technology. Circulation. 2007;115(10):1306-24.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180200',
    pmid: '17322457',
  },
  'aha-ecg-2': {
    id: 'aha-ecg-2',
    short: 'AHA/ACCF/HRS 2007, parte II',
    citation:
      'Mason JW, et al. Recommendations for the standardization and interpretation of the electrocardiogram: part II: electrocardiography diagnostic statement list. Circulation. 2007;115(10):1325-32.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180201',
    pmid: '17322456',
  },
  'aha-ecg-3': {
    id: 'aha-ecg-3',
    short: 'AHA/ACCF/HRS 2009, parte III',
    citation:
      'Surawicz B, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part III: intraventricular conduction disturbances. J Am Coll Cardiol. 2009;53(11):976-81.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.013',
    pmid: '19281930',
  },
  'aha-ecg-4': {
    id: 'aha-ecg-4',
    short: 'AHA/ACCF/HRS 2009, parte IV',
    citation:
      'Rautaharju PM, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part IV: the ST segment, T and U waves, and the QT interval. J Am Coll Cardiol. 2009;53(11):982-91.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.014',
    pmid: '19281931',
  },
  'aha-ecg-6': {
    id: 'aha-ecg-6',
    short: 'AHA/ACCF/HRS 2009, parte VI',
    citation:
      'Wagner GS, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part VI: acute ischemia/infarction. J Am Coll Cardiol. 2009;53(11):1003-11.',
    url: 'https://doi.org/10.1016/j.jacc.2008.12.016',
    pmid: '19281933',
  },
  'udmi-4': {
    id: 'udmi-4',
    short: 'Quarta definizione universale di IMA 2018',
    citation:
      'Thygesen K, et al. Fourth Universal Definition of Myocardial Infarction (2018). J Am Coll Cardiol. 2018;72(18):2231-64.',
    url: 'https://doi.org/10.1016/j.jacc.2018.08.1038',
    pmid: '30153967',
  },
  'esc-acs-2023': {
    id: 'esc-acs-2023',
    short: 'Linee guida ESC 2023 SCA',
    citation: 'Byrne RA, et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J. 2023;44(38):3720-826.',
    url: 'https://doi.org/10.1093/eurheartj/ehad191',
    pmid: '37622654',
  },
  'esc-af-2024': {
    id: 'esc-af-2024',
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
  },
  'ptbxl-plus': {
    id: 'ptbxl-plus',
    short: 'PTB-XL+ (misure automatiche)',
    citation:
      'Strodthoff N, et al. PTB-XL+, a comprehensive electrocardiographic feature dataset. Sci Data. 2023;10(1):279. Misure dell\'algoritmo GE 12SL, licenza CC BY 4.0.',
    url: 'https://doi.org/10.1038/s41597-023-02153-8',
    pmid: '37179420',
  },
  'ecgmadesimple': {
    id: 'ecgmadesimple',
    short: 'ECG Made Simple (struttura didattica)',
    citation:
      'ECG Made Simple, Practice ECG Cases. Usato come modello per l\'organizzazione a livelli e per il formato "storia clinica, poi interpretazione". Nessun contenuto è stato copiato.',
    url: 'https://ecgmadesimple.ca/practice-ecg-cases/',
  },
};
