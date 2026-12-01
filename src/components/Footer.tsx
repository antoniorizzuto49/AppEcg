export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-[1600px] px-4 py-3 text-center text-xs text-slate-600">
        <p className="font-semibold text-slate-800">
          Strumento esclusivamente didattico per esercitazione. Non destinato all'uso clinico o diagnostico.
        </p>
        <p className="mt-1">
          Tracciati: PTB-XL (Wagner P. et al., Sci Data 2020) e misure PTB-XL+ (Strodthoff N. et al., Sci Data 2023), PhysioNet, licenza CC BY 4.0.
        </p>
      </div>
    </footer>
  );
}
