import { useMemo, useState } from 'react';
import { CASES } from '../data/cases';
import { dueCaseIds, nextDue } from '../lib/progress';
import { getProgress, useProgress } from '../state/progressStore';
import { navigate } from '../state/router';
import { PracticeScreen } from './PracticeScreen';
import { TopBar, nextBtn } from '../components/TopBar';
import { btnPrimary, btnSecondary, dayLabel, scoreText } from '../components/ui';

const IDS = new Set(CASES.map((c) => c.case_id));

/**
 * Sessione di ripasso: i casi in scadenza, uno dopo l'altro. L'elenco si fissa
 * all'inizio della sessione, così un caso appena svolto non sparisce sotto le dita.
 */
export function ReviewScreen({ now }: { now: number }) {
  const p = useProgress();
  const [queue, setQueue] = useState(() => dueCaseIds(getProgress(), Date.now(), IDS));
  const [index, setIndex] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
  const due = useMemo(() => dueCaseIds(p, now, IDS), [p, now]);

  const restart = () => {
    setQueue(dueCaseIds(getProgress(), Date.now(), IDS));
    setIndex(0);
    setScores({});
  };

  const current = queue[index] ? CASES.find((c) => c.case_id === queue[index]) : undefined;

  if (!current) {
    const done = Object.keys(scores).length;
    const upcoming = nextDue(p, now);
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 sm:p-6">
        <h1 className="text-2xl font-bold tracking-tight text-brand-950">{done ? 'Ripasso completato' : 'Niente da ripassare'}</h1>
        {done > 0 && (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {queue.map((id) => {
              const c = CASES.find((x) => x.case_id === id)!;
              return (
                <li key={id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1 truncate text-slate-800">{c.title}</span>
                  <span className={`font-bold tabular-nums ${scores[id] === undefined ? 'text-slate-400' : scoreText(scores[id])}`}>
                    {scores[id] ?? 'saltato'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-slate-700">
          {due.length
            ? `Restano ${due.length} casi in scadenza.`
            : upcoming
              ? `Il prossimo ripasso è ${dayLabel(upcoming, now)}. I casi sbagliati tornano dopo un giorno, quelli giusti a intervalli sempre più lunghi.`
              : 'Quando sbagli un caso, torna qui il giorno dopo. Quelli giusti tornano dopo una settimana o più.'}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {due.length > 0 && (
            <button type="button" onClick={restart} className={btnPrimary}>
              Ripassa i {due.length} rimasti
            </button>
          )}
          <a href="#home" className={due.length ? btnSecondary : btnPrimary}>
            Torna alla home
          </a>
        </div>
      </main>
    );
  }

  return (
    <PracticeScreen
      key={current.case_id}
      ecgCase={current}
      mode="ripasso"
      onOpenCase={(id) => navigate({ name: 'caso', caseId: id })}
      onGraded={(r) => setScores((s) => ({ ...s, [current.case_id]: r.score }))}
      topBar={
        <TopBar
          back={{ href: '#home', label: 'Esci' }}
          center={
            <span className="font-semibold text-brand-800">
              Ripasso · {index + 1} di {queue.length}
            </span>
          }
          action={
            <button type="button" onClick={() => setIndex((i) => i + 1)} className={nextBtn}>
              {scores[current.case_id] === undefined ? 'Salta →' : index + 1 < queue.length ? 'Successivo →' : 'Fine →'}
            </button>
          }
        />
      }
    />
  );
}
