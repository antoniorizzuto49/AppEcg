import type { ReactNode } from 'react';

/** Barra sopra un caso: indietro a sinistra, stato al centro, azione a destra. */
export function TopBar({ back, center, action }: { back: { href: string; label: string } | ReactNode; center?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-2">
      {back && typeof back === 'object' && 'href' in back ? (
        <a href={back.href} className="inline-flex min-h-11 items-center rounded-lg pr-2 text-sm font-semibold text-brand-700 hover:text-brand-900">
          ‹ {back.label}
        </a>
      ) : (
        back
      )}
      <div className="min-w-0 flex-1 truncate text-center text-sm text-slate-500">{center}</div>
      {action}
    </div>
  );
}

export const nextBtn =
  'inline-flex min-h-11 items-center rounded-xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-800 hover:bg-brand-50 active:bg-brand-100';
