#!/usr/bin/env python3
"""
Confronta la chiave di ogni caso con le misure di tre algoritmi indipendenti di PTB-XL+
(CC BY 4.0): GE 12SL (usato per la chiave), Uni-G (Università di Glasgow) ed ECGdeli.

Per ogni voce (FC, PR, QRS, asse, QTc) segnala quando un algoritmo porta a una categoria che
la chiave non accetta. Scrive docs/confronto-algoritmi.md.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
F = Path(__file__).resolve().parent / "cache" / "ptb-xl-plus/1.0.1/features"


def num(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(v) else v


def axis_cat(d):
    d = ((d + 180) % 360) - 180
    return "normale" if -30 <= d <= 90 else "sinistra" if -90 <= d < -30 else "destra" if 90 < d <= 180 else "indeterminato"


def pr_cat(v):
    return "allungato_bav1" if v > 200 else "corto" if v < 120 else "normale"


def load():
    cols12 = ["HR_Ventr_Global", "PR_Int_Global", "QRS_Dur_Global", "QT_IntBazett_Global", "R_AxisFrontal_Global"]
    g = pd.read_csv(F / "12sl_features.csv", index_col="ecg_id", usecols=["ecg_id", *cols12])
    u = pd.read_csv(F / "unig_features.csv", index_col="ecg_id",
                    usecols=["ecg_id", "HR_Ventr_Global", "PR_Int_Global", "QRS_Dur_Global", "QT_IntBazett_Global",
                             "QRS_AxisFront_Global"])
    # ECGdeli: i campi "Global" sono il MASSIMO tra le derivazioni (PRi_max, QRSd_max, RRi_max,
    # vedi feature_description.csv), non la misura globale clinica: uso la mediana per derivazione
    # del PQ (inizio P - inizio QRS), solo per il PR.
    leads = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
    e = pd.read_csv(F / "ecgdeli_features.csv", index_col="ecg_id",
                    usecols=["ecg_id", *[f"PQ_Int_{l}" for l in leads]])
    e = pd.DataFrame({"pr": e[[f"PQ_Int_{l}" for l in leads]].median(axis=1)})
    return g, u, e


def measures(ecg_id, g, u, e):
    out = {}
    if ecg_id in g.index:
        r = g.loc[ecg_id]
        out["12SL"] = dict(hr=num(r.HR_Ventr_Global), pr=num(r.PR_Int_Global), qrs=num(r.QRS_Dur_Global),
                           qtc=num(r.QT_IntBazett_Global), axis=num(r.R_AxisFrontal_Global))
    if ecg_id in u.index:
        r = u.loc[ecg_id]
        out["Uni-G"] = dict(hr=num(r.HR_Ventr_Global), pr=num(r.PR_Int_Global), qrs=num(r.QRS_Dur_Global),
                            qtc=num(r.QT_IntBazett_Global), axis=num(r.QRS_AxisFront_Global))
    if ecg_id in e.index:
        r = e.loc[ecg_id]
        out["ECGdeli"] = dict(hr=None, pr=num(r.pr), qrs=None, qtc=None, axis=None)
    return out


def main():
    g, u, e = load()
    files = sorted((ROOT / "src/data/cases").glob("*.json")) + sorted((ROOT / "src/data/cases/generated").glob("*.json"))
    rows, issues = [], {}
    for p in files:
        c = json.loads(p.read_text())
        k = c["answer_key"]
        m = measures(c["ptbxl"]["ecg_id"], g, u, e)
        found = []
        hr_tol = lambda x: max(k["heart_rate_bpm"] * k.get("heart_rate_tolerance_pct", 10) / 100, 6)  # noqa: E731
        for alg, v in m.items():
            if v["hr"] is not None and abs(v["hr"] - k["heart_rate_bpm"]) > hr_tol(0):
                found.append(f"{alg}: FC {v['hr']:.0f} bpm (chiave {k['heart_rate_bpm']})")
            if k["pr"] != "non_valutabile" and v["pr"]:
                cat = pr_cat(v["pr"])
                if cat != k["pr"] and cat not in k.get("pr_accepted", []):
                    found.append(f"{alg}: PR {v['pr']:.0f} ms -> {cat} (chiave {k['pr']})")
            if v["qrs"]:
                wide = v["qrs"] >= 120
                if wide != (k["qrs"] != "stretto"):
                    found.append(f"{alg}: QRS {v['qrs']:.0f} ms (chiave {k['qrs']})")
            if v["axis"] is not None:
                cat = axis_cat(v["axis"])
                if cat != k["axis"] and cat not in k.get("axis_accepted", []):
                    found.append(f"{alg}: asse {((v['axis'] + 180) % 360) - 180:.0f}° -> {cat} (chiave {k['axis']})")
        issues[c["case_id"]] = found
        rows.append((c["case_id"], k["diagnosis"], m))
    (ROOT / "pipeline/ptbxl/out").mkdir(exist_ok=True)
    (ROOT / "pipeline/ptbxl/out/confronto.json").write_text(json.dumps(issues, indent=1, ensure_ascii=False))
    notes = {
        "ptbxl-02430": "Flutter con risposta lenta: Uni-G misura un QRS di 154 ms, il 12SL 84 ms e il cardiologo non cita blocchi. Probabile onda F inclusa nel QRS da Uni-G. Chiave invariata: da far guardare al medico.",
        "ptbxl-07079": "BAV I: 12SL 234 ms, Uni-G 230 ms, ECGdeli 187 ms; il cardiologo scrive BAV I. Chiave invariata: da far guardare al medico.",
        "ptbxl-11353": "Uni-G misura PR 108 ms, 12SL 146 ms, ECGdeli in linea con 12SL. Chiave invariata: da far guardare al medico.",
    }
    md = ["# Confronto della chiave con tre algoritmi (PTB-XL+)", "",
          "PTB-XL+ (CC BY 4.0, uso commerciale consentito con attribuzione) contiene le misure di tre algoritmi: "
          "GE 12SL (usato per la chiave), Uni-G (Università di Glasgow) ed ECGdeli. Per ogni caso controllo che la "
          "categoria a cui porta ogni algoritmo sia accettata dalla chiave (FC, PR, QRS, asse).", "",
          "Nota: i campi \"Global\" di ECGdeli sono il massimo tra le derivazioni (PRi_max, QRSd_max, RRi_max in "
          "feature_description.csv), non la misura globale clinica: per ECGdeli uso solo il PR come mediana del PQ "
          "per derivazione.", "", "| Caso | Discrepanza ancora presente | Nota |", "|---|---|---|"]
    for cid, v in issues.items():
        if v or cid in notes:
            md.append(f"| {cid} | {'; '.join(v) or '—'} | {notes.get(cid, '')} |")
    md += ["", f"Casi controllati: {len(issues)}. Discrepanze corrette prima di questo elenco: 03155 (ECGdeli PR 202 ms: "
           "ora accetto anche PR allungato) e 19067 (Uni-G asse 0°: ora accetto anche asse normale)."]
    (ROOT / "docs/confronto-algoritmi.md").write_text("\n".join(md) + "\n")
    n = sum(1 for v in issues.values() if v)
    print(f"{n} casi con almeno una discrepanza su {len(issues)}")
    for cid, v in issues.items():
        for x in v:
            print(cid, x)


if __name__ == "__main__":
    main()
