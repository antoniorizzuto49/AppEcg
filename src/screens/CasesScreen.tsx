import { type CardState, isPassed } from '../lib/progress';
import { anonLabel } from '../lib/order';
import { ORDERED_CASES } from '../state/order';
import { useProgress } from '../state/progressStore';
import { scoreText } from '../components/ui';

/**
 * Elenco dei casi in ordine mescolato e anonimo: né argomento né livello né titolo,
 * che lascerebbero intuire la diagnosi prima di guardare il tracciato.
 */
export function CasesScreen({ now }: { now: number }) {
  const p = useProgress();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-3 sm:p-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">Casi</h1>
        <p className="text-slate-600">
          {ORDERED_CASES.length} tracciati reali da PTB-XL, mescolati. Argomento e diagnosi si scoprono solo dopo la correzione.
        </p>
      </div>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {ORDERED_CASES.map((c, i) => (
          <li key={c.case_id}>
            <a href={`#caso-${c.case_id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-brand-50/60 active:bg-brand-50">
              <span className="w-8 shrink-0 text-sm font-semibold text-slate-400 tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium text-slate-900">
                Caso {i + 1} · {anonLabel(c)}
              </span>
              <Status card={p.cards[c.case_id]} now={now} />
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

function Status({ card, now }: { card?: CardState; now: number }) {
  if (!card) return <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">Nuovo</span>;
  return (
    <span className="flex shrink-0 items-center gap-2">
      {card.due <= now && <span className="rounded-full bg-ecg-100 px-2 py-0.5 text-xs font-semibold text-ecg-700">Da ripassare</span>}
      <span className={`text-sm font-bold tabular-nums ${scoreText(card.bestScore)}`} title="Miglior punteggio">
        {isPassed(card.bestScore) ? '✓ ' : ''}
        {card.bestScore}
      </span>
    </span>
  );
}
