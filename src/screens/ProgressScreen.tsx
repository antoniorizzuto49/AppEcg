import { useMemo, useState } from 'react';
import { CASES } from '../data/cases';
import { DIAGNOSIS_OPTIONS, labelOf } from '../data/options';
import { emptyProgress, overview, statsByDiagnosis } from '../lib/progress';
import { setProgress, useProgress } from '../state/progressStore';
import { Bar, Card, SectionTitle, Stat, scoreText, scoreTone } from '../components/ui';
import { OfflineCard } from '../components/OfflineCard';
import { isPersistent } from '../lib/storage';

const MODE_LABEL = { pratica: 'Esercizio', ripasso: 'Ripasso', esame: 'Esame' } as const;
const dateFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Statistiche per diagnosi, storico e impostazioni. */
export function ProgressScreen({ now }: { now: number }) {
  const p = useProgress();
  const o = useMemo(() => overview(p, CASES, now), [p, now]);
  const stats = useMemo(() => statsByDiagnosis(p, CASES).sort((a, b) => order(a.code) - order(b.code)), [p]);
  const recent = p.attempts.slice(-12).reverse();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-3 sm:gap-5 sm:p-5">
      <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">Progressi</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={o.attempts} label="Tentativi" />
        <Stat value={`${o.casesDone}/${o.casesTotal}`} label="Casi svolti" />
        <Stat value={o.passed} label="Casi superati" />
        <Stat value={o.due} label="Da ripassare oggi" />
      </div>

      <Card>
        <SectionTitle>Per diagnosi</SectionTitle>
        <p className="-mt-1 mb-3 text-sm text-slate-600">Quante volte hai indovinato la conclusione diagnostica sui casi di ogni diagnosi.</p>
        <ul className="flex flex-col gap-3">
          {stats.map((s) => (
            <li key={s.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
              <span className="truncate font-medium text-slate-800">{labelOf(DIAGNOSIS_OPTIONS, s.code)}</span>
              <span className="text-right text-sm text-slate-500 tabular-nums">
                {s.attempts ? (
                  <>
                    <b className={scoreText(Math.round((s.correct / s.attempts) * 100))}>{Math.round((s.correct / s.attempts) * 100)}%</b> giuste · media{' '}
                    {s.avgScore} · {s.seen}/{s.total} casi
                  </>
                ) : (
                  `mai provata · ${s.total} casi`
                )}
              </span>
              <div className="col-span-2">
                <Bar
                  value={s.attempts ? s.correct / s.attempts : 0}
                  tone={s.attempts ? scoreTone((s.correct / s.attempts) * 100) : 'brand'}
                  label={`${labelOf(DIAGNOSIS_OPTIONS, s.code)}: diagnosi giuste`}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SectionTitle>Ultimi tentativi</SectionTitle>
        {recent.length ? (
          <ul className="divide-y divide-slate-100">
            {recent.map((a, i) => {
              const c = CASES.find((x) => x.case_id === a.caseId);
              return (
                <li key={`${a.at}-${i}`} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    {c ? (
                      <a href={`#caso-${c.case_id}`} className="block truncate font-medium text-slate-900 hover:underline">
                        {c.title}
                      </a>
                    ) : (
                      <span className="block truncate text-slate-500">Caso non più disponibile</span>
                    )}
                    <span className="block text-xs text-slate-500">
                      {MODE_LABEL[a.mode] ?? a.mode} · {dateFmt.format(a.at)}
                    </span>
                  </span>
                  <span className={`font-bold tabular-nums ${scoreText(a.score)}`}>{a.score}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-slate-600">Ancora nessun tentativo.</p>
        )}
      </Card>

      <OfflineCard />

      <Card>
        <SectionTitle>Impostazioni</SectionTitle>
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-brand-700"
            checked={p.settings.unlockAll}
            onChange={(e) => setProgress((x) => ({ ...x, settings: { ...x.settings, unlockAll: e.target.checked } }))}
          />
          <span>
            <span className="block font-medium text-slate-800">Sblocca tutti i livelli</span>
            <span className="block text-sm text-slate-500">Per chi rivede i casi o vuole saltare il percorso.</span>
          </span>
        </label>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm text-slate-600">
            {isPersistent() ? 'I progressi sono salvati solo su questo dispositivo e browser.' : 'Questo browser non salva i dati: i progressi si perdono chiudendo la pagina.'}
          </p>
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-red-800">Cancellare tutti i progressi? Non si può annullare.</span>
              <button
                type="button"
                onClick={() => {
                  setProgress(() => emptyProgress());
                  setConfirmReset(false);
                }}
                className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white"
              >
                Sì, cancella
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-slate-700">
                Annulla
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmReset(true)} className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">
              Azzera i progressi
            </button>
          )}
        </div>
      </Card>
    </main>
  );
}

/** Ordine delle diagnosi come nella checklist del referto. */
const order = (code: string) => DIAGNOSIS_OPTIONS.findIndex((o) => o.value === code);
