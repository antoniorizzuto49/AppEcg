import { useMemo } from 'react';
import { CASES } from '../data/cases';
import { levelStatuses } from '../lib/progress';
import { useProgress } from '../state/progressStore';
import { navigate } from '../state/router';
import { PracticeScreen } from './PracticeScreen';
import { TopBar, nextBtn } from '../components/TopBar';

/** Un caso aperto dall'elenco (o da un link): esercizio libero. */
export function CaseScreen({ caseId }: { caseId: string }) {
  const p = useProgress();
  const ecgCase = CASES.find((c) => c.case_id === caseId);
  const open = useMemo(() => new Set(levelStatuses(p, CASES).filter((l) => l.unlocked).map((l) => l.level)), [p]);

  if (!ecgCase)
    return (
      <main className="mx-auto w-full max-w-xl p-6 text-center">
        <h1 className="text-xl font-bold text-brand-950">Caso non trovato</h1>
        <p className="mt-2 text-slate-600">Il link potrebbe riferirsi a un caso rimosso o rinominato.</p>
        <a href="#casi" className="mt-4 inline-block font-semibold text-brand-700 underline">
          Vai all'elenco dei casi
        </a>
      </main>
    );

  // Caso successivo nell'ordine dell'elenco, tra i livelli aperti (si ricomincia dall'inizio)
  const i = CASES.indexOf(ecgCase);
  const after = [...CASES.slice(i + 1), ...CASES.slice(0, i)].find((c) => open.has(c.level));

  return (
    <PracticeScreen
      key={ecgCase.case_id}
      ecgCase={ecgCase}
      mode="pratica"
      onOpenCase={(id) => navigate({ name: 'caso', caseId: id })}
      topBar={
        <TopBar
          back={{ href: '#casi', label: 'Casi' }}
          center={
            <>
              Caso {i + 1} di {CASES.length} · Livello {ecgCase.level}
            </>
          }
          action={
            after && (
              <a href={`#caso-${after.case_id}`} className={nextBtn}>
                Successivo →
              </a>
            )
          }
        />
      }
    />
  );
}
