#!/usr/bin/env python3
"""
Esporta record reali di PTB-XL nel formato dell'app.

Per ogni ecg_id richiesto:
  1. scarica il record a 500 Hz (.hea + .dat) e lo legge con `wfdb`;
  2. salva il segnale in public/signals/ptbxl-<id>.json (µV interi, 10 s, 12 derivazioni);
  3. scrive in pipeline/ptbxl/out/ptbxl-<id>.draft.json una BOZZA di caso con i metadati
     PTB-XL e le misure automatiche di PTB-XL+ (algoritmo GE 12SL): FC, PR, QRS, QT/QTc, asse.

La bozza NON è un caso finito: vignetta, referto modello, spiegazioni e chiave di
correzione vanno scritti e poi revisionati da un medico (vedi README).

Sorgenti (stessi file, due mirror ufficiali):
  - https://physionet.org/files/                 (sito PhysioNet)
  - https://physionet-open.s3.amazonaws.com/     (mirror AWS Open Data di PhysioNet)

Uso:
  pip install wfdb pandas
  python pipeline/ptbxl/export_cases.py 178 19067 12632 [--mirror s3|physionet]

Citazioni obbligatorie (CC BY 4.0):
  Wagner P, Strodthoff N, Bousseljot RD, et al. PTB-XL, a large publicly available
  electrocardiography dataset. Sci Data. 2020;7:154. doi:10.1038/s41597-020-0495-6
  Strodthoff N, Mehari T, Nagel C, et al. PTB-XL+, a comprehensive electrocardiographic
  feature dataset. Sci Data. 2023;10:279. doi:10.1038/s41597-023-02153-8
"""
from __future__ import annotations

import argparse
import ast
import json
import math
import urllib.request
from pathlib import Path

import pandas as pd
import wfdb

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / "cache"
OUT = Path(__file__).resolve().parent / "out"
SIGNALS = ROOT / "public" / "signals"

MIRRORS = {
    "physionet": "https://physionet.org/files",
    "s3": "https://physionet-open.s3.amazonaws.com",
}
PTBXL = "ptb-xl/1.0.3"
PTBXL_PLUS = "ptb-xl-plus/1.0.1"

# Nomi WFDB di PTB-XL -> nomi usati dall'app
LEAD_MAP = {"I": "I", "II": "II", "III": "III", "AVR": "aVR", "AVL": "aVL", "AVF": "aVF",
            "V1": "V1", "V2": "V2", "V3": "V3", "V4": "V4", "V5": "V5", "V6": "V6"}

FEATURES = ["HR_Ventr_Global", "RR_Mean_Global", "PR_Int_Global", "QRS_Dur_Global", "QT_Int_Global",
            "QT_IntBazett_Global", "QT_IntFridericia_Global", "P_AxisFront_Global",
            "R_AxisFrontal_Global", "T_AxisFront_Global", "P_Found_Global"]


def fetch(base: str, rel: str) -> Path:
    """Scarica un file una volta sola nella cache locale."""
    dest = CACHE / rel
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f"  scarico {rel}")
        urllib.request.urlretrieve(f"{base}/{rel}", dest)
    return dest


def clean(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    return v.item() if hasattr(v, "item") else v


def axis_category(deg: float | None) -> str | None:
    """Classi dell'asse QRS frontale secondo AHA/ACCF/HRS 2009 (Surawicz et al.)."""
    if deg is None:
        return None
    if -30 <= deg <= 90:
        return "normale"
    if -90 <= deg < -30:
        return "sinistra"
    if 90 < deg <= 180:
        return "destra"
    return "indeterminato"


def export_signal(base: str, ecg_id: int, row) -> tuple[str, Path]:
    """Scarica il record a 500 Hz e lo salva come JSON dell'app. Restituisce (case_id, percorso)."""
    rec_rel = f"{PTBXL}/{row.filename_hr}"
    fetch(base, rec_rel + ".hea")
    fetch(base, rec_rel + ".dat")
    rec = wfdb.rdrecord(str(CACHE / rec_rel))
    assert rec.fs == 500, rec.fs
    signals = {}
    for i, name in enumerate(rec.sig_name):
        # p_signal è in mV: converto in µV interi
        signals[LEAD_MAP[name.upper()]] = [int(round(x * 1000)) for x in rec.p_signal[:, i]]
    case_id = f"ptbxl-{ecg_id:05d}"
    SIGNALS.mkdir(parents=True, exist_ok=True)
    sig_path = SIGNALS / f"{case_id}.json"
    sig_path.write_text(json.dumps({
        "sampling_rate": 500,
        "duration_s": rec.sig_len / rec.fs,
        "units": "uV",
        "leads": list(LEAD_MAP.values()),
        "signals": {lead: signals[lead] for lead in LEAD_MAP.values()},
        "source": {"dataset": "PTB-XL 1.0.3", "ecg_id": ecg_id, "file": row.filename_hr, "license": "CC BY 4.0"},
    }, separators=(",", ":")))
    return case_id, sig_path


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ecg_ids", nargs="+", type=int)
    ap.add_argument("--mirror", choices=MIRRORS, default="s3")
    args = ap.parse_args()
    base = MIRRORS[args.mirror]

    db = pd.read_csv(fetch(base, f"{PTBXL}/ptbxl_database.csv"), index_col="ecg_id")
    feats = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/features/12sl_features.csv"),
                        usecols=["ecg_id", *FEATURES], index_col="ecg_id")
    stm = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/labels/12sl_statements.csv"),
                      usecols=["ecg_id", "statements"], index_col="ecg_id")

    SIGNALS.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)

    for ecg_id in args.ecg_ids:
        row = db.loc[ecg_id]
        print(f"ecg_id {ecg_id}")
        case_id, sig_path = export_signal(base, ecg_id, row)
        f = feats.loc[ecg_id]
        meas = {k: clean(f[k]) for k in FEATURES}
        draft = {
            "case_id": case_id,
            "signal_file": f"signals/{case_id}.json",
            "ptbxl": {
                "ecg_id": ecg_id,
                "source": "ptb-xl",
                "age": clean(row.age),
                "sex": int(row.sex),
                "scp_codes": ast.literal_eval(row.scp_codes),
                "heart_axis": clean(row.heart_axis),
                "infarction_stadium1": clean(row.infarction_stadium1),
                "validated_by_human": bool(row.validated_by_human),
                "original_report": row.report,
                "sampling_rate": 500,
            },
            "measurements_12sl": meas,
            "statements_12sl": ast.literal_eval(stm.loc[ecg_id, "statements"]),
            "suggested": {
                "heart_rate_bpm": clean(meas["HR_Ventr_Global"]),
                "axis": axis_category(meas["R_AxisFrontal_Global"]),
                "qrs": "stretto" if (meas["QRS_Dur_Global"] or 999) < 120 else "largo (da specificare)",
                "pr": None if not meas["PR_Int_Global"] else
                      ("allungato_bav1" if meas["PR_Int_Global"] > 200 else
                       "corto" if meas["PR_Int_Global"] < 120 else "normale"),
            },
        }
        (OUT / f"{case_id}.draft.json").write_text(json.dumps(draft, indent=2, ensure_ascii=False))
        print(f"  -> {sig_path.relative_to(ROOT)}  ({sig_path.stat().st_size // 1024} KB)")
        print(f"  -> {(OUT / f'{case_id}.draft.json').relative_to(ROOT)}")


if __name__ == "__main__":
    main()
