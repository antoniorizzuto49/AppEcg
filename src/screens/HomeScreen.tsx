import { useMemo } from 'react';
import { CASES } from '../data/cases';
import { DIAGNOSIS_OPTIONS, labelOf } from '../data/options';
import { nextDue, nextSuggestedCase, overview, statsByDiagnosis, weakestDiagnoses } from '../lib/progress';
import { anonLabel } from '../lib/order';
import { ORDERED_CASES, caseNumber } from '../state/order';
import { useProgress } from '../state/progressStore';
import { Bar, Card, SectionTitle, Stat, btnPrimary, dayLabel } from '../components/ui';
import { isPersistent } from '../lib/storage';

/** Home: cosa fare adesso, a che punto sei, dove sbagli di più. */
export function HomeScreen({ now }: { now: number }) {
  const p = useProgress();
  const o = useMemo(() => overview(p, CASES, now), [p, now]);
  const next = useMemo(() => nextSuggestedCase(p, ORDERED_CASES, now), [p, now]);
  const weak = useMemo(() => weakestDiagnoses(statsByDiagnosis(p, CASES)), [p]);
  const nextCase = next ? CASES.find((c) => c.case_id === next.caseId) : null;
  const upcoming = nextDue(p, now);
  const first = o.attempts === 0;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-3 sm:gap-5 sm:p-5">
      <section className="relative overflow-hidden rounded-3xl bg-brand-900 p-5 text-white sm:p-7">
        <PaperBackdrop />
        <div className="relative">
          <p className="text-sm font-medium text-brand-200">{first ? 'Benvenuto' : 'Bentornato'}</p>
          <h1 className="mt-1 text-[28px] leading-tight font-bold tracking-tight text-balance sm:text-4xl">
            {first ? 'Impara a refertare un ECG su tracciati veri' : o.due > 0 ? `Hai ${o.due} ${o.due === 1 ? 'caso' : 'casi'} da ripassare` : 'Pronto per il prossimo caso?'}
          </h1>
          {nextCase && (
            <p className="mt-2 max-w-xl text-brand-100">
              {next?.reason === 'ripasso' ? 'Ripasso: ' : next?.reason === 'migliora' ? 'Da migliorare: ' : 'Nuovo caso: '}
              caso {caseNumber(nextCase.case_id)}, {anonLabel(nextCase).toLowerCase()}
            </p>
          )}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            {nextCase && (
              <a href={next?.reason === 'ripasso' ? '#ripasso' : `#caso-${nextCase.case_id}`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-white px-5 font-semibold text-brand-900 transition-colors hover:bg-brand-50 active:bg-brand-100">
                {first ? 'Inizia il primo caso' : next?.reason === 'ripasso' ? 'Inizia il ripasso' : 'Continua'}
              </a>
            )}
            <a href="#esame" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/30 bg-white/10 px-5 font-semibold text-white transition-colors hover:bg-white/20 active:bg-white/25">
              Simula un esame a tempo
            </a>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={`${o.casesDone}/${o.casesTotal}`} label="Casi svolti" />
        <Stat value={o.passed} label="Casi superati" hint="punteggio ≥ 80" />
        <Stat value={o.recentAvg ?? '—'} label="Media recente" hint="ultimi 20 tentativi" />
        <Stat value={o.streak} label={o.streak === 1 ? 'Giorno di fila' : 'Giorni di fila'} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle>Ripasso intelligente</SectionTitle>
          {o.due > 0 ? (
            <>
              <p className="text-slate-700">
                <b className="text-brand-900 tabular-nums">{o.due}</b> {o.due === 1 ? 'caso torna' : 'casi tornano'} oggi: sono quelli sbagliati, o da
                consolidare.
              </p>
              <a href="#ripasso" className={`${btnPrimary} mt-4 w-full sm:w-auto`}>
                Ripassa ora
              </a>
            </>
          ) : (
            <p className="text-slate-700">
              {upcoming ? `Nessun caso da ripassare oggi. Il prossimo ripasso è ${dayLabel(upcoming, now)}.` : 'I casi che sbagli tornano qui dopo un giorno, quelli giusti dopo una settimana o più.'}
            </p>
          )}
        </Card>
        <Card>
          <SectionTitle aside={<a href="#progressi" className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">Statistiche</a>}>
            Dove sbagli di più
          </SectionTitle>
          {weak.length ? (
            <ul className="flex flex-col gap-2">
              {weak.map((s) => (
                <li key={s.code}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-slate-800">{labelOf(DIAGNOSIS_OPTIONS, s.code)}</span>
                    <span className="text-slate-500 tabular-nums">
                      {s.correct}/{s.attempts} giuste
                    </span>
                  </div>
                  <Bar value={s.correct / s.attempts} tone="bad" label={`${labelOf(DIAGNOSIS_OPTIONS, s.code)}: diagnosi giuste`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-700">Dopo qualche caso qui compaiono le diagnosi da rinforzare.</p>
          )}
        </Card>
      </div>

      {!isPersistent() && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Questo browser non permette di salvare i dati: i progressi valgono solo finché la pagina resta aperta.
        </p>
      )}
    </main>
  );
}

/** Griglia millimetrata e un battito, appena visibili sullo sfondo del riquadro iniziale. */
function PaperBackdrop() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]" aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <pattern id="mm" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M8 0H0V8" fill="none" stroke="#fff" strokeWidth="0.5" />
        </pattern>
        <pattern id="cm" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="url(#mm)" />
          <path d="M40 0H0V40" fill="none" stroke="#fff" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#cm)" />
    </svg>
  );
}
