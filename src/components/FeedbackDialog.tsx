import { useEffect, useRef, useState } from 'react';
import { btnPrimary, btnSecondary } from './ui';

const TOPICS = ['Errore nella correzione', 'Errore nel caso o nel tracciato', 'Spiegazione poco chiara', 'Problema dell’app', 'Suggerimento'] as const;

interface Props {
  /** Identificativo del caso aperto, aggiunto al testo per ritrovarlo. */
  caseId: string;
  /** Etichetta anonima del caso (es. "Caso 4"). */
  caseLabel: string;
  /** Punteggio, se il caso è già stato corretto. */
  score?: number;
  onClose: () => void;
}

/** Testo del feedback pronto da incollare o inviare: argomento, messaggio e riferimenti del caso. */
export function feedbackText(topic: string, message: string, caseId: string, caseLabel: string, score?: number) {
  return [
    `Argomento: ${topic}`,
    `Caso: ${caseLabel} (${caseId})${score != null ? ` · punteggio ${score}` : ''}`,
    '',
    message.trim(),
    '',
    `— AppEcg, ${new Date().toLocaleString('it-IT')}`,
  ].join('\n');
}

/**
 * Feedback sul caso aperto. L'app non ha un server: il testo si copia o si apre
 * nell'app di posta, già compilato con i riferimenti del caso.
 */
export function FeedbackDialog({ caseId, caseLabel, score, onClose }: Props) {
  const [topic, setTopic] = useState<string>(TOPICS[0]);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState<'ok' | 'manual' | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    textRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const text = feedbackText(topic, message, caseId, caseLabel, score);
  const empty = !message.trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      // Negli iframe senza permesso per gli appunti: si seleziona il testo da copiare a mano
      setCopied('manual');
      requestAnimationFrame(() => previewRef.current?.select());
    }
  };
  const mailto = `mailto:?subject=${encodeURIComponent(`AppEcg · ${topic} · ${caseId}`)}&body=${encodeURIComponent(text)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="safe-bottom flex max-h-[92dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="feedback-title" className="text-lg font-semibold text-slate-900">
              Invia feedback
            </h2>
            <p className="text-xs text-slate-500">
              {caseLabel} · {caseId}
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-10 min-w-10 rounded-lg text-xl text-slate-500 hover:bg-slate-100" aria-label="Chiudi">
            ×
          </button>
        </div>

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Argomento
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
            data-testid="feedback-topic"
          >
            {TOPICS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Cosa hai notato
          <textarea
            ref={textRef}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setCopied(null);
            }}
            rows={5}
            placeholder="Es. la correzione segna sbagliato l’asse ma secondo me è normale perché…"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            data-testid="feedback-message"
          />
        </label>

        {copied === 'manual' && (
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            Copia non permessa qui: il testo è selezionato, copialo a mano.
            <textarea ref={previewRef} readOnly value={text} rows={6} className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
          </label>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btnPrimary} flex-1`} disabled={empty} onClick={copy} data-testid="feedback-copy">
            {copied === 'ok' ? 'Copiato ✓' : 'Copia testo'}
          </button>
          <a
            href={empty ? undefined : mailto}
            aria-disabled={empty}
            target="_blank"
            rel="noopener"
            className={`${btnSecondary} flex-1 ${empty ? 'pointer-events-none opacity-50' : ''}`}
            data-testid="feedback-mail"
          >
            Apri email
          </a>
        </div>
        <p className="text-xs text-slate-500">Il caso e il punteggio vengono aggiunti al testo in automatico.</p>
      </div>
    </div>
  );
}
