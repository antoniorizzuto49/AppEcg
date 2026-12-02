#!/usr/bin/env python3
"""
Genera casi didattici da record reali di PTB-XL usando i modelli per diagnosi
(templates.py) e le misure automatiche di PTB-XL+ (algoritmo GE 12SL).

Per ogni diagnosi:
  1. seleziona i record "puliti" (nessun rumore o artefatto segnalato, refertati
     e validati da un cardiologo in PTB-XL, misure 12SL coerenti con la diagnosi);
  2. ne prende alcuni, distribuiti lungo la lista, in modo deterministico;
  3. esporta il segnale (public/signals/) e scrive il caso in src/data/cases/generated/.

I testi vengono dal modello della diagnosi, i numeri dal tracciato. Ogni caso
nasce in stato "bozza": la revisione di un cardiologo resta necessaria.

Uso:
  python pipeline/ptbxl/generate_cases.py [--per-category 4] [--mirror s3|physionet] [--dry-run]
"""
from __future__ import annotations

import argparse
import ast
import json
import math

import numpy as np
import pandas as pd
import wfdb

from export_cases import CACHE, MIRRORS, PTBXL, PTBXL_PLUS, ROOT, axis_category, export_signal, fetch
from templates import COMMON_SOURCES, GENERIC_FEEDBACK, TEMPLATES

OUT = ROOT / "src" / "data" / "cases" / "generated"

NOISE = ["baseline_drift", "static_noise", "burst_noise", "electrodes_problems", "extra_beats", "pacemaker"]
RHYTHM_CODES = {"SR", "STACH", "SBRAD", "SARRH", "AFIB", "AFLT", "SVTAC", "PSVT", "SVARR", "PACE", "BIGU", "TRIGU"}
SINUS = {"SR", "STACH", "SBRAD", "SARRH"}

# Record già usati dai casi scritti a mano, o ambigui tra due categorie
EXCLUDE = {178, 12632, 19067, 1063}

FEATS = ["HR_Ventr_Global", "PR_Int_Global", "QRS_Dur_Global", "QT_Int_Global", "QT_IntBazett_Global",
         "R_AxisFrontal_Global", *[f"ST_Amp_{l}" for l in ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]],
         "S_Amp_V1", "R_Amp_V5", "R_Amp_V6"]
LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def st_leads(f, min_mv: float = 0.1) -> dict[str, list[str]]:
    """Derivazioni con ST spostato di almeno min_mv (misura 12SL al punto J)."""
    up = [l for l in LEADS if f[f"ST_Amp_{l}"] >= min_mv]
    down = [l for l in LEADS if f[f"ST_Amp_{l}"] <= -min_mv]
    return {"sopra": up, "sotto": down}


def sokolow(f) -> float:
    """Indice di Sokolow-Lyon in mV: S in V1 + R maggiore tra V5 e V6."""
    return abs(f["S_Amp_V1"]) + max(f["R_Amp_V5"], f["R_Amp_V6"])


def between(v, lo, hi):
    return v is not None and not (isinstance(v, float) and math.isnan(v)) and lo <= v <= hi


def has(stm: list[str], *codes: str) -> bool:
    return any(s == c or s.startswith(c) for s in stm for c in codes)


def select(db: pd.DataFrame, feats: pd.DataFrame, stm: pd.Series) -> dict[str, list[int]]:
    """Restituisce, per ogni diagnosi, gli ecg_id candidati (ordinati)."""
    out: dict[str, list[int]] = {k: [] for k in TEMPLATES}
    for ecg_id, row in db.iterrows():
        if ecg_id in EXCLUDE or ecg_id not in feats.index or ecg_id not in stm.index:
            continue
        if any(isinstance(row[n], str) and row[n].strip() for n in NOISE):
            continue
        codes: dict = ast.literal_eval(row.scp_codes)
        rhy = {c for c in codes if c in RHYTHM_CODES}
        diag = {c for c, v in codes.items() if c not in RHYTHM_CODES and v > 0}
        f = feats.loc[ecg_id]
        s = stm.loc[ecg_id]
        hr, pr, qrs, qtc, ax = (f[k] for k in ["HR_Ventr_Global", "PR_Int_Global", "QRS_Dur_Global",
                                                 "QT_IntBazett_Global", "R_AxisFrontal_Global"])
        validated = bool(row.validated_by_human)

        def add(key, ok):
            if ok:
                out[key].append(int(ecg_id))

        if validated:
            add("NORM", diag == {"NORM"} and rhy == {"SR"} and has(s, "NML") and has(s, "NSR")
                and between(hr, 60, 95) and between(pr, 130, 190) and between(qrs, 0, 104)
                and between(qtc, 370, 440) and between(ax, -20, 80))
            add("STACH", diag <= {"NORM"} and rhy == {"STACH"} and between(hr, 105, 250)
                and between(qrs, 0, 109) and between(pr, 120, 200))
            add("SBRAD", diag <= {"NORM"} and rhy == {"SBRAD"} and between(hr, 0, 52)
                and between(qrs, 0, 109) and between(pr, 120, 200))
            add("AFIB", diag <= {"NORM"} and rhy == {"AFIB"} and has(s, "AFIB") and between(qrs, 0, 109))
            add("AFLT", diag <= {"NORM"} and rhy == {"AFLT"} and has(s, "FLUT") and between(qrs, 0, 109))
            add("1AVB", diag == {"1AVB"} and rhy <= {"SR", "SBRAD"} and bool(rhy) and has(s, "FAV")
                and between(pr, 220, 600) and between(qrs, 0, 109))
            add("CRBBB", diag == {"CRBBB"} and rhy <= SINUS and bool(rhy) and has(s, "RBBB")
                and between(qrs, 125, 250) and between(pr, 120, 200))
            add("CLBBB", diag == {"CLBBB"} and rhy <= SINUS and bool(rhy) and has(s, "LBBB")
                and between(qrs, 130, 250) and between(pr, 120, 200))
            add("LAFB", diag == {"LAFB"} and rhy == {"SR"} and between(ax, -90, -50) and between(qrs, 0, 109))
            add("LVH", diag == {"LVH"} and rhy == {"SR"} and has(s, "LVH") and between(qrs, 0, 109)
                and between(ax, -20, 80) and sokolow(f) >= 3.5)
        # Gli infarti acuti sono raramente "validati" in PTB-XL: si chiede assenza di rumore
        # e coerenza tra codici SCP, misure ST e giudizio del 12SL.
        stemi_ok = rhy <= SINUS and bool(rhy) and between(qrs, 0, 119) and has(s, "STEMI", "AC")
        add("AMI", stemi_ok and max(codes.get("AMI", 0), codes.get("ASMI", 0)) >= 80
            and between(f["ST_Amp_V2"], 0.2, 99) and between(f["ST_Amp_V3"], 0.2, 99))
        add("IMI", stemi_ok and max(codes.get("IMI", 0), codes.get("ILMI", 0)) >= 80
            and between(f["ST_Amp_II"], 0.1, 99) and between(f["ST_Amp_III"], 0.15, 99)
            and between(f["ST_Amp_aVF"], 0.12, 99)
            and between(f["ST_Amp_aVL"], -99, -0.1) and has(s, "NSR", "STACH", "SBRAD"))
    return out


MAX_NOISE = 0.3  # oltre questa soglia il tracciato è troppo disturbato per un caso didattico


def noise_score(base: str, row) -> float:
    """Rumore del tracciato (più basso = più pulito): rumore ad alta frequenza nei tratti
    piatti più oscillazione della linea di base, mediana sulle 12 derivazioni (mV)."""
    rel = f"{PTBXL}/{row.filename_hr}"
    fetch(base, rel + ".hea")
    fetch(base, rel + ".dat")
    sig = wfdb.rdrecord(str(CACHE / rel)).p_signal
    scores = []
    for x in sig.T:
        x = np.nan_to_num(x)
        hf = np.abs(np.diff(x))
        win = hf[: len(hf) // 50 * 50].reshape(-1, 50).mean(axis=1)  # finestre da 100 ms
        floor = np.percentile(win, 20)
        base_line = np.convolve(x, np.ones(500) / 500, mode="valid")  # media mobile 1 s
        scores.append(floor * 20 + (base_line.max() - base_line.min()))
    return float(np.median(scores))


def spread(ids: list[int], n: int) -> list[int]:
    """n elementi distribuiti lungo la lista (deterministico)."""
    if len(ids) <= n:
        return ids
    step = len(ids) / n
    return [ids[int(i * step + step / 2)] for i in range(n)]


def r(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else int(round(float(v)))


def pr_category(pr: int) -> str:
    return "allungato_bav1" if pr > 200 else "corto" if pr < 120 else "normale"


RHYTHM_TEXT = {"sinusale": "Ritmo sinusale", "fa": "Fibrillazione atriale", "flutter": "Flutter atriale"}
P_TEXT = {
    "sinusale": "Sinusali: positive in II e aVF, negative in aVR, ognuna seguita da un QRS",
    "fa": "Assenti; linea di base irregolare per l'attività fibrillatoria",
    "flutter": "Assenti; onde F di flutter regolari, meglio visibili in II, III, aVF e V1",
}
QRS_TEXT = {"stretto": "Stretto", "largo_bbd": "Largo, morfologia da blocco di branca destra",
            "largo_bbs": "Largo, morfologia da blocco di branca sinistra"}
AXIS_TEXT = {"normale": "Normale", "sinistra": "Deviato a sinistra", "destra": "Deviato a destra",
             "indeterminato": "Indeterminato"}
ST_TEXT = {
    "NORM": "ST isoelettrico, onde T concordanti",
    "STACH": "Nessuna alterazione significativa",
    "SBRAD": "Nessuna alterazione significativa",
    "AFIB": "Nessuna alterazione primaria",
    "AFLT": "Non valutabile con precisione per la sovrapposizione delle onde F",
    "1AVB": "Nessuna alterazione significativa",
    "CRBBB": "Alterazioni secondarie al blocco di branca (T negative in V1-V3)",
    "CLBBB": "Alterazioni secondarie, discordanti rispetto al QRS",
    "LAFB": "Nessuna alterazione significativa",
    "LVH": "Nessuna alterazione primaria segnalata",
    "AMI": "Sopraslivellamento ST nelle precordiali anteriori",
    "IMI": "Sopraslivellamento ST in II, III e aVF",
}
DIAG_TEXT = {
    "NORM": "ECG nei limiti della norma", "STACH": "Tachicardia sinusale", "SBRAD": "Bradicardia sinusale",
    "AFIB": "Fibrillazione atriale", "AFLT": "Flutter atriale", "1AVB": "Blocco atrioventricolare di I grado",
    "CRBBB": "Blocco di branca destra completo", "CLBBB": "Blocco di branca sinistra completo",
    "LAFB": "Emiblocco anteriore sinistro", "LVH": "Ipertrofia ventricolare sinistra (criteri di voltaggio)",
    "AMI": "Infarto miocardico anteriore con sopraslivellamento ST (STEMI anteriore)",
    "IMI": "Infarto miocardico inferiore con sopraslivellamento ST (STEMI inferiore)",
}


def build_case(key: str, idx: int, ecg_id: int, row, f, case_id: str) -> dict:
    t = TEMPLATES[key]
    age = int(row.age)
    age = 90 if age > 89 else age  # PTB-XL codifica gli over 89 come 300
    sex = "F" if int(row.sex) == 1 else "M"
    hr, pr, qrs = r(f["HR_Ventr_Global"]), r(f["PR_Int_Global"]), r(f["QRS_Dur_Global"])
    qt, qtc, ax = r(f["QT_Int_Global"]), r(f["QT_IntBazett_Global"]), r(f["R_AxisFrontal_Global"])
    irregular = t.get("irregular", False)
    vals = dict(hr=hr, n_qrs=round(hr / 6), rr=round(60000 / hr), pr=pr, qrs=qrs, qtc=qtc, axis=ax,
                age=age, sex_word="donna" if sex == "F" else "uomo")
    fill = lambda s: s.format(**vals)  # noqa: E731
    extra_findings = []
    if key == "LVH":
        extra_findings.append(f"Indice di Sokolow-Lyon misurato: circa {sokolow(f) * 10:.0f} mm (soglia 35 mm).")

    # Asse: categoria dalla misura, con tolleranza di 10° vicino ai limiti
    axis = axis_category(ax)
    axis_acc = sorted({axis_category(ax + d) for d in (-10, 10)} - {axis, None})
    axis_fb = fill(GENERIC_FEEDBACK["axis"][axis]) + (GENERIC_FEEDBACK["axis_border"] if axis_acc else "")

    # PR: non valutabile senza P organizzate; altrimenti categoria con tolleranza di 10 ms
    if t["rhythm"] in ("fa", "flutter") or pr is None:
        pr_cat, pr_acc = "non_valutabile", []
    else:
        pr_cat = pr_category(pr)
        pr_acc = sorted({pr_category(pr + d) for d in (-10, 10)} - {pr_cat})
    pr_fb = fill(GENERIC_FEEDBACK["pr"][pr_cat]) + (GENERIC_FEEDBACK["pr_border"] if pr_acc else "")

    qrs_cat = {"CRBBB": "largo_bbd", "CLBBB": "largo_bbs"}.get(key, "stretto")
    hr_fb = fill(GENERIC_FEEDBACK["heart_rate_irregular" if irregular else "heart_rate"])

    feedback = {
        "rhythm": fill(t["feedback"]["rhythm"]),
        "heart_rate": hr_fb,
        "axis": axis_fb,
        "pr": pr_fb,
        "qrs": fill(GENERIC_FEEDBACK["qrs"][qrs_cat]),
        "st_t": fill(t["feedback"]["st_t"]),
        "diagnosis": fill(t["feedback"]["diagnosis"]),
    }
    # Dove guardare sul tracciato per ogni voce: le derivazioni con ST spostato vengono
    # dalle misure 12SL di questo tracciato, le altre dal modello della diagnosi.
    st = st_leads(f)
    field_leads = {
        "axis": ["I", "II", "aVF"] + (["III", "aVL"] if key == "LAFB" else []),
        "qrs": {"CRBBB": ["V1", "V2", "I", "V6"], "CLBBB": ["V1", "I", "aVL", "V6"],
                "LVH": ["V1", "V5", "V6"]}.get(key, ["V1", "V6"]),
        "st_t": st["sopra"] + st["sotto"],
        "st_up": st["sopra"],
        "st_down": st["sotto"],
    }
    sources = {k: list(dict.fromkeys(v + t["sources"].get(k, []))) for k, v in COMMON_SOURCES.items()}

    answer = {
        "rhythm": t["rhythm"],
        "heart_rate_bpm": hr,
        "heart_rate_tolerance_pct": 12 if irregular else 10,
        "axis": axis,
        "pr": pr_cat,
        "qrs": qrs_cat,
        "st_t": t["st_t"],
        "diagnosis": t["diagnosis"],
    }
    if axis_acc:
        answer["axis_accepted"] = axis_acc
    if t.get("st_t_accepted"):
        answer["st_t_accepted"] = t["st_t_accepted"]
    if pr_acc:
        answer["pr_accepted"] = pr_acc

    return {
        "case_id": case_id,
        "title": f"{'Donna' if sex == 'F' else 'Uomo'} di {age} anni, {t['title']}",
        "level": t["level"],
        "category": t["category"],
        "signal_file": f"signals/{case_id}.json",
        "ptbxl": {
            "ecg_id": ecg_id,
            "source": "ptb-xl",
            "age": age,
            "sex": int(row.sex),
            "scp_codes": ast.literal_eval(row.scp_codes),
            "heart_axis": row.heart_axis if isinstance(row.heart_axis, str) else None,
            "infarction_stadium1": row.infarction_stadium1 if isinstance(row.infarction_stadium1, str) else None,
            "original_report": row.report,
            "sampling_rate": 500,
        },
        "measurements": {"hr_bpm": hr, "pr_ms": pr, "qrs_ms": qrs, "qt_ms": qt, "qtc_bazett_ms": qtc,
                         "qrs_axis_deg": ax},
        "clinical_vignette": {
            "age": age, "sex": sex,
            "presentation": t["contexts"][idx % len(t["contexts"])],
            "reconstructed": True,
        },
        "ground_truth_report": {
            "rhythm": RHYTHM_TEXT[t["rhythm"]],
            "heart_rate_bpm": hr,
            "axis": f"{AXIS_TEXT[axis]} (circa {ax}°)",
            "p_wave": P_TEXT[t["rhythm"]],
            "pr_interval_ms": "Non valutabile" if pr_cat == "non_valutabile" else f"{pr} ms",
            "qrs_complex": f"{QRS_TEXT[qrs_cat]} ({qrs} ms)",
            "st_t_changes": ST_TEXT[key],
            "qtc_ms": f"Circa {qtc} ms (Bazett)" + (", poco affidabile con R-R irregolari" if irregular else ""),
            "primary_diagnosis": DIAG_TEXT[key],
        },
        "didactic_explanation": {
            "key_findings": extra_findings + [fill(k) for k in t["key_findings"]],
            "leads_to_inspect": t["leads"],
            "common_pitfalls": t["pitfalls"],
        },
        "answer_key": answer,
        "field_feedback": feedback,
        "field_sources": sources,
        "field_leads": field_leads,
        "sources": ["ptbxl", "ptbxl-plus", "ecgmadesimple", "litfl-top150"],
        "content_license": {
            "testi": "originali, scritti per l'app (nessuna copia); generati da un modello per diagnosi",
            "tracciato": "PTB-XL, CC BY 4.0",
        },
        "review": {
            "status": "bozza",
            "reviewed_by": None,
            "notes": "Caso generato da modello: diagnosi da PTB-XL (validata da cardiologo), misure dall'algoritmo GE 12SL (PTB-XL+). Storia clinica inventata.",
        },
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--per-category", type=int, default=4)
    ap.add_argument("--mirror", choices=MIRRORS, default="s3")
    ap.add_argument("--dry-run", action="store_true", help="mostra solo i record scelti")
    args = ap.parse_args()
    base = MIRRORS[args.mirror]

    db = pd.read_csv(fetch(base, f"{PTBXL}/ptbxl_database.csv"), index_col="ecg_id")
    feats = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/features/12sl_features.csv"),
                        usecols=["ecg_id", *FEATS], index_col="ecg_id")
    stm = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/labels/12sl_statements.csv"),
                      usecols=["ecg_id", "statements"], index_col="ecg_id")["statements"].map(ast.literal_eval)

    cands = select(db, feats, stm)
    # Tra al massimo 12 candidati distribuiti lungo la lista, tengo i più puliti
    picks = {}
    for k, v in cands.items():
        pool = spread(v, 12)
        scored = sorted((noise_score(base, db.loc[i]), i) for i in pool)
        picks[k] = sorted(i for sc, i in scored[: args.per_category] if sc < MAX_NOISE)
    for k, v in picks.items():
        print(f"{k:6s} {len(cands[k]):5d} candidati -> {v}")
    if args.dry_run:
        return

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.json"):  # rigenera da zero, rimuovendo anche i segnali non più usati
        (ROOT / "public" / json.loads(old.read_text())["signal_file"]).unlink(missing_ok=True)
        old.unlink()
    for key, ids in picks.items():
        for i, ecg_id in enumerate(ids):
            row = db.loc[ecg_id]
            case_id, _ = export_signal(base, ecg_id, row)
            case = build_case(key, i, ecg_id, row, feats.loc[ecg_id], case_id)
            (OUT / f"{case_id}.json").write_text(json.dumps(case, indent=2, ensure_ascii=False) + "\n")
            print(f"  {case_id}: {case['title']}")


if __name__ == "__main__":
    main()
