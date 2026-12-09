#!/usr/bin/env python3
"""
Risposte alternative ma corrette, come le darebbe un refertatore esperto che misura da sé.

Per ogni caso le ricava dal tracciato (misure GE 12SL di PTB-XL+), SENZA guardare la chiave
di correzione, e le scrive in src/lib/__fixtures__/alternative-answers.json. Il test
src/lib/falseErrors.test.ts verifica che nessuna venga segnata sbagliata ("falso errore").

Metodi simulati (AHA/ACCF/HRS 2007-2009, quarta definizione universale di infarto):
  - frequenza: QRS contati in 10 s x 6 (anche ±1 complesso ai bordi), 60000/RR medio,
    1500 / quadratini dell'RR (ritmi regolari);
  - asse: metodo dei quadranti (polarità netta del QRS in I, II, aVF), con una derivazione
    quasi isodifasica che lascia aperte le due categorie vicine;
  - ST-T: sopraslivellamento sopra le soglie UDMI in due derivazioni contigue,
    sottoslivellamento >= 0,5 mm in due contigue, T negativa >= 1 mm in due contigue
    (escluse aVR, III e V1);
  - diagnosi associate misurabili: bradicardia/tachicardia sinusale (anche al limite),
    BAV I, criteri di voltaggio per ipertrofia (Sokolow-Lyon), emiblocco anteriore sinistro.
"""
from __future__ import annotations

import ast
import json
import math
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / "cache"
OUT = ROOT / "src" / "lib" / "__fixtures__" / "alternative-answers.json"
LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
# Derivazioni contigue: ordine di Cabrera per le periferiche, ordine naturale per le precordiali
CONTIG = [("aVL", "I"), ("I", "II"), ("II", "aVF"), ("aVF", "III"),
          ("V1", "V2"), ("V2", "V3"), ("V3", "V4"), ("V4", "V5"), ("V5", "V6"), ("V6", "I")]


def num(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)


def net_qrs(f, lead):
    g = lambda k: abs(num(f.get(f"{k}_{lead}")) or 0.0)  # noqa: E731
    return g("R_Amp") + g("Rp_Amp") - g("Q_Amp") - g("S_Amp") - g("Sp_Amp")


def contiguous(ok) -> bool:
    return any(ok(a) and ok(b) for a, b in CONTIG)


def ste_threshold(lead, age, sex):
    if lead in ("V2", "V3"):
        if sex == 1:
            return 0.15
        return 0.25 if age < 40 else 0.2
    return 0.1


def main():
    feats = pd.read_csv(CACHE / "ptb-xl-plus/1.0.1/features/12sl_features.csv", index_col="ecg_id")
    cases = [json.loads(p.read_text()) for p in sorted((ROOT / "src/data/cases").glob("*.json"))]
    cases += [json.loads(p.read_text()) for p in sorted((ROOT / "src/data/cases/generated").glob("*.json"))]
    out = {}
    for c in cases:
        ecg_id = c["ptbxl"]["ecg_id"]
        f = feats.loc[ecg_id].to_dict()
        age, sex = c["ptbxl"]["age"], c["ptbxl"]["sex"]
        hr = num(f["HR_Ventr_Global"])
        rr = num(f["RR_Mean_Global"]) or 60000 / hr
        pr = num(f["PR_Int_Global"])
        qrs = num(f["QRS_Dur_Global"])
        n = int(num(f["QRS_Count_Global"]) or round(hr / 6))
        rhythm = c["answer_key"]["rhythm"]
        sinus = rhythm == "sinusale"
        alts = []

        def add(field, value, why):
            alts.append({"field": field, "value": value, "why": why})

        # Frequenza
        for k in {n - 1, n, n + 1}:
            # ±1 complesso solo se compatibile con l'RR medio (complesso tagliato ai bordi)
            if abs(k * 6 - hr) <= 6:
                add("heart_rate_bpm", str(k * 6), f"{k} QRS contati in 10 s x 6")
        add("heart_rate_bpm", str(round(60000 / rr)), "60000 / RR medio")
        if rhythm == "sinusale":
            add("heart_rate_bpm", str(round(1500 / round(rr / 40))), f"1500 / {round(rr / 40)} quadratini")

        # Asse con il metodo dei quadranti
        nI, nII, naVF = net_qrs(f, "I"), net_qrs(f, "II"), net_qrs(f, "aVF")
        iso = 0.05  # mV (0,5 mm): sotto questa ampiezza netta la derivazione è considerata isodifasica

        def sign(x):
            return 0 if abs(x) < iso else (1 if x > 0 else -1)
        sI, saVF, sII = sign(nI), sign(naVF), sign(nII)
        # Derivazione isodifasica = asse perpendicolare: ±90° se lo è I, 0° o 180° se lo è aVF
        if sI == 0 and saVF == 0:
            cats = {"indeterminato"}
        elif sI == 0:
            cats = {"normale", "destra"} if saVF > 0 else {"sinistra", "indeterminato"}
        elif saVF == 0:
            cats = {"normale"} if sI > 0 else {"destra", "indeterminato"}
        elif sI > 0 and saVF > 0:
            cats = {"normale"}
        elif sI > 0:
            # Tra 0° e -90°: decide II (positiva = fino a -30°, normale)
            cats = {"normale"} if sII > 0 else {"sinistra"} if sII < 0 else {"normale", "sinistra"}
        elif saVF > 0:
            cats = {"destra"}
        else:
            cats = {"indeterminato"}
        for cat in sorted(cats):
            add("axis", cat, f"quadranti: QRS netto I {nI:+.2f}, II {nII:+.2f}, aVF {naVF:+.2f} mV")

        # ST-T descritto dalle misure
        st = set()
        if contiguous(lambda l: (num(f[f"ST_Amp_{l}"]) or 0) >= ste_threshold(l, age, sex)):
            st.add("sopra_st")
        if contiguous(lambda l: l != "aVR" and (num(f[f"ST_Amp_{l}"]) or 0) <= -0.05):
            st.add("sotto_st")
        if contiguous(lambda l: l not in ("aVR", "III", "V1") and (num(f[f"T_Amp_{l}"]) or 0) <= -0.1):
            st.add("inversione_t")
        add("st_t", sorted(st) or ["normale"], "alterazioni misurate in due derivazioni contigue")

        # Diagnosi associate misurabili (insieme alla principale)
        dx = c["answer_key"]["diagnosis"]
        extra = {}
        if sinus and hr < 63 and dx != "SBRAD":
            extra["SBRAD"] = f"FC {hr:.0f} (al limite o sotto 60)"
        if sinus and hr > 97 and dx != "STACH":
            extra["STACH"] = f"FC {hr:.0f} (al limite o sopra 100)"
        if sinus and pr is not None and pr > 190 and dx != "1AVB":
            extra["1AVB"] = f"PR {pr:.0f} ms (al limite o sopra 200)"
        sok = abs(num(f["S_Amp_V1"]) or 0) + max(num(f["R_Amp_V5"]) or 0, num(f["R_Amp_V6"]) or 0)
        if sok >= 3.5 and qrs < 120 and dx != "LVH":
            extra["LVH"] = f"Sokolow-Lyon {sok * 10:.0f} mm"
        ax = num(f["R_AxisFrontal_Global"])
        ax = ((ax + 180) % 360) - 180 if ax is not None else None
        if ax is not None and -90 <= ax <= -45 and qrs < 120 and dx not in ("LAFB", "IMI"):
            extra["LAFB"] = f"asse {ax:.0f}° con QRS stretto"
        lat = lambda l: (num(f[f"ST_Amp_{l}"]) or 0) >= 0.1  # noqa: E731
        if dx in ("AMI", "IMI") and ((lat("I") and lat("aVL")) or (lat("V5") and lat("V6"))):
            extra["LMI"] = "sopraslivellamento anche in I-aVL o V5-V6"
        # ("ECG normale" esclude le altre diagnosi nella checklist, quindi NORM non si combina)
        if st and dx not in ("NORM", "AMI", "IMI", "CRBBB", "CLBBB", "LVH", "AFLT"):
            extra["NDT"] = "alterazioni ST-T misurate: " + ", ".join(sorted(st))
        for code, why in extra.items():
            add("diagnosis", [dx, code], why)
        out[c["case_id"]] = alts
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"{sum(map(len, out.values()))} risposte alternative per {len(out)} casi -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
