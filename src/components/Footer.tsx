export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-[1600px] px-4 py-3 text-center text-xs text-slate-600">
        <p className="font-semibold text-slate-800">
          Strumento esclusivamente didattico per esercitazione. Non destinato all'uso clinico o diagnostico.
        </p>
        <p className="mt-1">
          I tracciati dimostrativi sono sintetici. I casi derivati da PTB-XL citeranno la fonte: Wagner P. et al., PTB-XL, a large publicly
          available electrocardiography dataset, PhysioNet (CC BY 4.0).
        </p>
      </div>
    </footer>
  );
}
