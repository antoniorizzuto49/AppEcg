import type { EcgCase } from '../../types/ecgCase';
import ptbxl00178 from './ptbxl-00178.json';
import ptbxl12632 from './ptbxl-12632.json';
import ptbxl19067 from './ptbxl-19067.json';

/**
 * Elenco dei casi, in ordine di livello. Per aggiungerne uno: esporta il record con
 * pipeline/ptbxl/export_cases.py, scrivi il JSON del caso qui accanto e importalo.
 */
export const CASES: EcgCase[] = ([ptbxl00178, ptbxl12632, ptbxl19067] as EcgCase[]).sort((a, b) => a.level - b.level);
