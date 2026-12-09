import { useMemo, useState } from 'react';
import { CASES, CATEGORIES } from '../data/cases';
import { type CardState, isPassed, levelStatuses } from '../lib/progress';
import { useProgress } from '../state/progressStore';
import { LEVEL_NAMES, scoreText } from '../components/ui';

/** Elenco dei casi per livello, con filtro per argomento e stato di ogni caso. */
export function CasesScreen({ now }: { now: number }) {
  const p = useProgress();
  const [topic, setTopic] = useState('');
  const levels = useMemo(() => levelStatuses(p, CASES), [p]);
  const visible = topic ? CASES.filter((c) => c.category === topic) : CASES;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-3 sm:p-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">Casi</h1>
        <p className="text-slate-600">{CASES.length} tracciati reali da PTB-XL, ordinati per livello.</p>
      </div>

      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Argomento">
        {['', ...CATEGORIES].map((cat) => (
          <button
            key={cat || 'tutti'}
            type="button"
            onClick={() => setTopic(cat)}
            aria-pressed={topic === cat}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap ${
              topic === cat ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300'
            }`}
          >
            {cat ? `${cat} (${CASES.filter((c) => c.category === cat).length})` : `Tutti (${CASES.length})`}
          </button>
        ))}
      </div>

      {levels.map((l) => {
        const list = visible.filter((c) => c.level === l.level);
        if (!list.length) return null;
        return (
          <section key={l.level} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-slate-100 px-4 py-3">
              <h2 className="font-bold text-brand-950">
                Livello {l.level} · {LEVEL_NAMES[l.level] ?? ''}
              </h2>
              <span className="text-sm text-slate-500 tabular-nums">
                {l.passed}/{l.total} superati
              </span>
              {!l.unlocked && (
                <span className="w-full text-sm text-slate-500 sm:ml-auto sm:w-auto">
                  Bloccato: supera {levels[levels.indexOf(l) - 1]?.toUnlockNext} casi del livello {l.level - 1}
                </span>
              )}
            </header>
            <ul className="divide-y divide-slate-100">
              {list.map((c) => {
                const card = p.cards[c.case_id];
                const n = CASES.indexOf(c) + 1;
                const body = (
                  <>
                    <span className="w-8 shrink-0 text-sm font-semibold text-slate-400 tabular-nums">{n}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{c.title}</span>
                      <span className="block truncate text-xs text-slate-500">{c.category}</span>
                    </span>
                    <Status card={card} now={now} locked={!l.unlocked} />
                  </>
                );
                return (
                  <li key={c.case_id}>
                    {l.unlocked ? (
                      <a href={`#caso-${c.case_id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-brand-50/60 active:bg-brand-50">
                        {body}
                      </a>
                    ) : (
                      <div className="flex min-h-14 items-center gap-3 px-4 py-2 opacity-60" aria-disabled="true">
                        {body}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

function Status({ card, now, locked }: { card?: CardState; now: number; locked: boolean }) {
  if (locked) return <span className="text-xs font-semibold text-slate-400">Bloccato</span>;
  if (!card) return <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">Nuovo</span>;
  const due = card.due <= now;
  return (
    <span className="flex shrink-0 items-center gap-2">
      {due && <span className="rounded-full bg-ecg-100 px-2 py-0.5 text-xs font-semibold text-ecg-700">Da ripassare</span>}
      <span className={`text-sm font-bold tabular-nums ${scoreText(card.bestScore)}`} title="Miglior punteggio">
        {isPassed(card.bestScore) ? '✓ ' : ''}
        {card.bestScore}
      </span>
    </span>
  );
}
