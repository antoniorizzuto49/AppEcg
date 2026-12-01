import type { EcgCase } from '../../types/ecgCase';
import normal001 from './normal-001.json';
import stemiAnt001 from './stemi-ant-001.json';
import af001 from './af-001.json';

/**
 * Elenco dei casi disponibili. Per aggiungere un caso: crea il JSON accanto a
 * questo file (stesso schema), metti il segnale in public/signals e importalo qui.
 */
export const CASES: EcgCase[] = [normal001, stemiAnt001, af001] as EcgCase[];
