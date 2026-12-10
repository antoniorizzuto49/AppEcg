import type { ReactNode } from 'react';
import { type Route, hrefOf } from '../state/router';
import { Logo } from './Logo';
import { Footer } from './Footer';

type Tab = 'home' | 'casi' | 'ripasso' | 'esame' | 'progressi';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z" /> },
  { id: 'casi', label: 'Casi', icon: <path d="M4 5h16M4 10h16M4 15h10M4 20h7" /> },
  { id: 'ripasso', label: 'Ripasso', icon: <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5" /> },
  { id: 'esame', label: 'Esame', icon: <path d="M12 8v4.5l3 2M9 2.5h6M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z" /> },
  { id: 'progressi', label: 'Progressi', icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
];

const tabOf = (r: Route): Tab | null => (r.name === 'caso' ? 'casi' : r.name);

interface Props {
  route: Route;
  dueCount: number;
  /** Schermata di lavoro (caso, esame in corso): niente barra in basso, ci sono già i comandi. */
  immersive?: boolean;
  children: ReactNode;
}

/** Struttura comune: intestazione, navigazione (in alto su desktop, in basso su smartphone), piè di pagina. */
export function AppShell({ route, dueCount, immersive, children }: Props) {
  const active = tabOf(route);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top sticky top-0 z-30 border-b border-brand-900/10 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4">
          <a href="#home" className="flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none">
            <Logo />
            <span className="leading-tight">
              <span className="block text-[17px] font-bold tracking-tight text-brand-900">AppEcg</span>
              <span className="hidden text-xs text-slate-500 sm:block">Allenamento alla refertazione a 12 derivazioni</span>
            </span>
          </a>
          <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Sezioni">
            {TABS.map((t) => (
              <a
                key={t.id}
                href={hrefOf({ name: t.id } as Route)}
                aria-current={active === t.id ? 'page' : undefined}
                className={`relative rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  active === t.id ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
                {t.id === 'ripasso' && dueCount > 0 && <Badge n={dueCount} />}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <div className={`flex flex-1 flex-col ${immersive ? '' : 'pb-20 md:pb-0'}`}>{children}</div>

      <Footer />

      {!immersive && (
        <nav
          aria-label="Sezioni"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
        >
          {TABS.map((t) => (
            <a
              key={t.id}
              href={hrefOf({ name: t.id } as Route)}
              aria-current={active === t.id ? 'page' : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                active === t.id ? 'text-brand-700' : 'text-slate-500'
              }`}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {t.icon}
              </svg>
              {t.label}
              {t.id === 'ripasso' && dueCount > 0 && <Badge n={dueCount} floating />}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}

function Badge({ n, floating }: { n: number; floating?: boolean }) {
  return (
    <span
      aria-label={`${n} da ripassare`}
      className={`inline-flex min-w-5 items-center justify-center rounded-full bg-ecg-600 px-1.5 text-[11px] leading-5 font-bold text-white tabular-nums ${
        floating ? 'absolute top-1.5 left-1/2 ml-2' : 'ml-1.5'
      }`}
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}
