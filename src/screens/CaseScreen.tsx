import { CASES } from '../data/cases';
import { ORDERED_CASES } from '../state/order';
import { navigate } from '../state/router';
import { PracticeScreen } from './PracticeScreen';
import { TopBar, nextBtn } from '../components/TopBar';

/** Un caso aperto dall'elenco (o da un link): esercizio libero. */
export function CaseScreen({ caseId }: { caseId: string }) {
  const ecgCase = CASES.find((c) => c.case_id === caseId);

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

  // Caso successivo nell'ordine mescolato (dopo l'ultimo si ricomincia dal primo)
  const i = ORDERED_CASES.indexOf(ecgCase);
  const after = ORDERED_CASES[(i + 1) % ORDERED_CASES.length];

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
              Caso {i + 1} di {ORDERED_CASES.length}
            </>
          }
          action={
            after !== ecgCase && (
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
