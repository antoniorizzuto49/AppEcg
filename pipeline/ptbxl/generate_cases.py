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
  python pipeline/ptbxl/generate_cases.py [--per-category 8] [--mirror s3|physionet] [--dry-run]
"""
from __future__ import annotations

import argparse
import ast
import itertools
import json
import math
import re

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

FEATS = ["HR_Ventr_Global", "P_Found_Global", "PR_Int_Global", "QRS_Dur_Global", "QT_Int_Global", "QT_IntBazett_Global",
         "R_AxisFrontal_Global", *[f"ST_Amp_{l}" for l in ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]],
         "S_Amp_V1", "R_Amp_V5", "R_Amp_V6", *[f"T_Amp_{l}" for l in ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]]]
LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]


def st_leads(f, min_mv: float = 0.1) -> dict[str, list[str]]:
    """Derivazioni con ST spostato di almeno min_mv (misura 12SL al punto J)."""
    up = [l for l in LEADS if f[f"ST_Amp_{l}"] >= min_mv]
    down = [l for l in LEADS if f[f"ST_Amp_{l}"] <= -min_mv]
    return {"sopra": up, "sotto": down}


def norm_axis(deg):
    """Riporta l'asse 12SL (che va da -90° a 270°) all'intervallo -180°..+180°: 264° = -96°."""
    if deg is None or (isinstance(deg, float) and math.isnan(deg)):
        return deg
    return ((float(deg) + 180) % 360) - 180


# Derivazioni in cui una T negativa non è di per sé patologica
T_EXEMPT = {"aVR", "III", "V1"}
# Derivazioni contigue: ordine di Cabrera per le periferiche, ordine naturale per le precordiali
CONTIG = [("aVL", "I"), ("I", "II"), ("II", "aVF"), ("aVF", "III"),
          ("V1", "V2"), ("V2", "V3"), ("V3", "V4"), ("V4", "V5"), ("V5", "V6"), ("V6", "I")]
LATERAL = ["I", "aVL", "V5", "V6"]
REPORT_T = re.compile(r"t[- ]?(neg|abnorm|abflach|ver[aä]nder|wave|inver|flat)|abnormales? t\b|repolari|t-v[aå]g", re.I)
REPORT_STD = re.compile(r"st[- ]?(senkung|depress|s[aä]nkning)|st segments are depressed", re.I)
REPORT_STE = re.compile(r"st[- ]?(hebung|elevat|h[oö]jning)|st segments? (are )?elevated|st segment elevation", re.I)
# Referti che esprimono dubbio: non bastano da soli a confermare un infarto acuto
HEDGE = re.compile(r"may be|m[oö]glich|possibl|uncertain|cannot be excluded|ej best|chronisch", re.I)
# Giudizi del 12SL sulla ripolarizzazione (non specifici, ma visibili sul tracciato)
STM_T = {"NT", "NSTT"}
STM_STD = {"NST", "STDEP", "STDEP2", "2ST"}


def repol_findings(f, report: str, stm: list[str] = ()) -> dict[str, list[str]]:
    """Alterazioni della ripolarizzazione documentate nel tracciato (misure 12SL), nel giudizio
    del 12SL o nel referto del cardiologo. Restituisce, per ogni alterazione, le prove trovate;
    la chiave "misurate" elenca quelle che risultano anche dalle misure."""
    out: dict[str, list[str]] = {}
    report = report if isinstance(report, str) else ""
    tneg = [l for l in LEADS if l not in T_EXEMPT and f[f"T_Amp_{l}"] <= -0.1]
    if tneg:
        out.setdefault("inversione_t", []).append("T negativa ≥1 mm in " + ", ".join(tneg) + " (12SL)")
    if REPORT_T.search(report):
        out.setdefault("inversione_t", []).append("alterazioni della T citate nel referto originale")
    if STM_T & set(stm):
        out.setdefault("inversione_t", []).append("alterazioni aspecifiche della T secondo il 12SL")
    std = [l for l in LEADS if l != "aVR" and f[f"ST_Amp_{l}"] <= -0.1]
    if len(std) >= 2:
        out.setdefault("sotto_st", []).append("ST sottoslivellato ≥1 mm in " + ", ".join(std) + " (12SL)")
    # Soglia della definizione universale di infarto: 0,5 mm in due derivazioni contigue
    mild = sorted({l for a, b in CONTIG for l in (a, b)
                   if all(x != "aVR" and f[f"ST_Amp_{x}"] <= -0.05 for x in (a, b))}, key=LEADS.index)
    if mild and not std[1:]:
        out.setdefault("sotto_st", []).append("ST sottoslivellato di 0,5-1 mm in " + ", ".join(mild)
                                              + " (12SL), giudicato non significativo dal cardiologo")
    if REPORT_STD.search(report):
        out.setdefault("sotto_st", []).append("sottoslivellamento ST citato nel referto originale")
    if STM_STD & set(stm):
        out.setdefault("sotto_st", []).append("alterazioni aspecifiche del tratto ST secondo il 12SL")
    if REPORT_STE.search(report):
        out.setdefault("sopra_st", []).append("sopraslivellamento ST citato nel referto originale")
    return out


def measured(f) -> set[str]:
    """Alterazioni che risultano dalle misure 12SL (non solo dal referto)."""
    out = set()
    if any(l not in T_EXEMPT and f[f"T_Amp_{l}"] <= -0.1 for l in LEADS):
        out.add("inversione_t")
    if sum(l != "aVR" and f[f"ST_Amp_{l}"] <= -0.1 for l in LEADS) >= 2:
        out.add("sotto_st")
    return out


def lvh_strain(f) -> bool:
    """Pattern da sovraccarico: T negativa in almeno due derivazioni laterali."""
    return sum(f[f"T_Amp_{l}"] <= -0.1 for l in LATERAL) >= 2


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
        # Etichetta modificata in seconda lettura: il referto non è più affidabile
        if row.second_opinion or "edit:" in str(row.report).lower():
            continue
        if not bool(row.validated_by_human):
            continue
        rhy = {c for c in codes if c in RHYTHM_CODES}
        diag = {c for c, v in codes.items() if c not in RHYTHM_CODES and v > 0}
        f = feats.loc[ecg_id]
        s = stm.loc[ecg_id]
        hr, pr, qrs, qtc, ax = (f[k] for k in ["HR_Ventr_Global", "PR_Int_Global", "QRS_Dur_Global",
                                                 "QT_IntBazett_Global", "R_AxisFrontal_Global"])
        validated = True  # già filtrato sopra
        rep = str(row.report).lower()
        sure = lambda c: codes.get(c, 0) >= 50  # noqa: E731  (15 = "possibile/suggestivo" in PTB-XL)
        flut_word = bool(re.search(r"flatter|flutter|fladder", rep))
        fib_word = bool(re.search(r"flimmer|fibrill", rep))
        # Nei ritmi sinusali "puri" nessun altro codice, nemmeno con likelihood 0
        # (es. STE_, STD_, LPR, PAC): il modello dice "nessun'altra alterazione".
        pure = set(codes) - RHYTHM_CODES <= {"NORM"}

        p_found = f["P_Found_Global"] == 1
        sinus_rhythm = {"NORM", "STACH", "SBRAD", "1AVB", "CRBBB", "CLBBB", "LAFB", "LVH", "AMI", "IMI"}

        def add(key, ok):
            # Ritmo sinusale dichiarato ma il 12SL non trova onde P: record ambiguo, scartato
            if ok and (key not in sinus_rhythm or p_found):
                out[key].append(int(ecg_id))

        if validated:
            add("NORM", set(codes) - RHYTHM_CODES == {"NORM"} and diag == {"NORM"} and rhy == {"SR"} and has(s, "NML") and has(s, "NSR")
                and between(hr, 60, 95) and between(pr, 130, 190) and between(qrs, 0, 104)
                and between(qtc, 370, 440) and between(ax, -20, 80))
            add("STACH", pure and diag <= {"NORM"} and rhy == {"STACH"} and between(hr, 105, 250)
                and between(qrs, 0, 109) and between(pr, 120, 200))
            add("SBRAD", pure and diag <= {"NORM"} and rhy == {"SBRAD"} and between(hr, 0, 52)
                and between(qrs, 0, 109) and between(pr, 120, 200))
            # Il referto deve dire la stessa cosa dell'etichetta (es. niente "Vorhofflimmern/-flattern"
            # o "atrial tachycardia" etichettati come flutter)
            add("AFIB", diag <= {"NORM"} and rhy == {"AFIB"} and has(s, "AFIB") and between(qrs, 0, 109)
                and fib_word and not flut_word)
            add("AFLT", diag <= {"NORM"} and rhy == {"AFLT"} and has(s, "FLUT") and between(qrs, 0, 109)
                and flut_word and not fib_word and "tachycardia" not in rep)
            add("1AVB", diag == {"1AVB"} and sure("1AVB") and rhy <= {"SR", "SBRAD"} and bool(rhy) and has(s, "FAV")
                and between(pr, 225, 600) and between(qrs, 0, 109))
            add("CRBBB", diag == {"CRBBB"} and sure("CRBBB") and rhy <= SINUS and bool(rhy) and has(s, "RBBB")
                and between(qrs, 125, 250) and between(pr, 120, 200))
            add("CLBBB", diag == {"CLBBB"} and sure("CLBBB") and rhy <= SINUS and bool(rhy) and has(s, "LBBB")
                and between(qrs, 130, 250) and between(pr, 120, 200))
            add("LAFB", diag == {"LAFB"} and sure("LAFB") and rhy == {"SR"} and between(ax, -90, -50) and between(qrs, 0, 109))
            add("LVH", diag == {"LVH"} and sure("LVH") and rhy == {"SR"} and has(s, "LVH") and between(qrs, 0, 109)
                and between(ax, -20, 80) and sokolow(f) >= 3.5)
        # Infarti acuti: oltre alla validazione si chiede coerenza tra codici SCP, misure ST
        # e giudizio del 12SL.
        # Etichetta in contraddizione con la misura (es. 1AVB con PR normale): record scartato
        label_ok = not ("1AVB" in codes and not between(pr, 201, 999))
        # Solo infarti in fase acuta o subacuta (PTB-XL: Stadium I = acuto, II = subacuto,
        # III = cronico). "unknown" comprende anche infarti vecchi e aneurismi, che danno
        # sopraslivellamento persistente senza essere uno STEMI.
        acute = row.infarction_stadium1 in ("Stadium I", "Stadium I-II", "Stadium II") and "ANEUR" not in codes
        stemi_ok = label_ok and acute and rhy <= SINUS and bool(rhy) and between(qrs, 0, 119) \
            and (has(s, "STEMI", "AC") or (bool(REPORT_STE.search(rep)) and not HEDGE.search(rep)))
        add("AMI", stemi_ok and max(codes.get("AMI", 0), codes.get("ASMI", 0)) >= 80
            and between(f["ST_Amp_V2"], 0.2, 99) and between(f["ST_Amp_V3"], 0.2, 99))
        add("IMI", stemi_ok and max(codes.get("IMI", 0), codes.get("ILMI", 0)) >= 80
            # Soglia della quarta definizione universale: 1 mm in due derivazioni contigue
            and between(f["ST_Amp_II"], 0.1, 99) and between(f["ST_Amp_III"], 0.1, 99)
            and between(f["ST_Amp_aVF"], 0.1, 99)
            # Reciproco in aVL dalle misure, oppure sopraslivellamento descritto dal cardiologo
            and (between(f["ST_Amp_aVL"], -99, -0.1) or (bool(REPORT_STE.search(rep)) and not HEDGE.search(rep)))
            and has(s, "NSR", "STACH", "SBRAD"))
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


DIAG_SHORT = {
    "NORM": "ECG normale", "STACH": "Tachicardia sinusale", "SBRAD": "Bradicardia sinusale",
    "AFIB": "Fibrillazione atriale", "AFLT": "Flutter atriale", "1AVB": "BAV di I grado",
    "CRBBB": "Blocco di branca destra", "CLBBB": "Blocco di branca sinistra", "LAFB": "Emiblocco anteriore sinistro",
    "LVH": "Ipertrofia ventricolare sinistra", "AMI": "STEMI anteriore", "IMI": "STEMI inferiore",
    "LMI": "Infarto laterale", "NDT": "Alterazioni aspecifiche ST-T",
}


def audit(key, ecg_id, row, f, codes, also, repol, strain) -> dict:
    """Controlli automatici registrati nel caso, per la revisione del medico."""
    checks = [
        f"Etichetta PTB-XL {key}: {codes} (validata da cardiologo: {bool(row.validated_by_human)})",
        f"Referto originale: {str(row.report).strip()}",
        "Misure 12SL coerenti con la diagnosi (criteri in select())",
    ]
    if also:
        checks.append("Diagnosi associate accettate: " + ", ".join(also))
    if repol:
        checks.append("Ripolarizzazione: " + "; ".join(sum(repol.values(), [])))
    if strain:
        checks.append("Pattern da sovraccarico ventricolare sinistro: chiave ST-T adattata")
    return {"esito": "coerente", "controlli": checks}


def build_case(key: str, idx: int, ecg_id: int, row, f, case_id: str, stm: list[str] = ()) -> dict:
    t = TEMPLATES[key]
    age = int(row.age)
    age = 90 if age > 89 else age  # PTB-XL codifica gli over 89 come 300
    sex = "F" if int(row.sex) == 1 else "M"
    hr, pr, qrs = r(f["HR_Ventr_Global"]), r(f["PR_Int_Global"]), r(f["QRS_Dur_Global"])
    qt, qtc = r(f["QT_Int_Global"]), r(f["QT_IntBazett_Global"])
    ax = r(norm_axis(f["R_AxisFrontal_Global"]))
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
    # Il cardiologo stesso scrive che l'asse è difficile da stabilire
    hard_axis = bool(re.search(r"schwierig bestimmbare|indeterminate axis", str(row.report), re.I))
    if hard_axis and axis != "indeterminato":
        axis_acc = sorted(set(axis_acc) | {"indeterminato"})
    border = {axis_category(ax + d) for d in (-10, 10)} - {axis, None}
    axis_fb = fill(GENERIC_FEEDBACK["axis"][axis]) + (GENERIC_FEEDBACK["axis_border"] if border else "") + (
        " Il cardiologo che ha refertato il tracciato lo giudica difficile da stabilire (derivazioni quasi"
        " isodifasiche), quindi accetto anche 'Indeterminato'." if hard_axis and axis != "indeterminato" else "")

    # PR: non valutabile senza P organizzate; altrimenti categoria con tolleranza di 10 ms
    if t["rhythm"] in ("fa", "flutter") or pr is None:
        pr_cat, pr_acc = "non_valutabile", []
    else:
        pr_cat = pr_category(pr)
        # La carta si legge a mezzo quadratino (20 ms): entro 20 ms da una soglia
        # accetto anche la categoria adiacente
        pr_acc = {pr_category(pr + d) for d in (-20, 20)}
        # Un altro algoritmo di PTB-XL+ (Uni-G, ECGdeli) che misura un PR di poco diverso
        # (entro 30 ms) ma oltre la soglia: anche quella lettura è accettabile
        for alt_pr in (ALT_PR.get(ecg_id) or {}).values():
            if alt_pr is not None and abs(alt_pr - pr) <= 30:
                pr_acc.add(pr_category(round(alt_pr)))
        pr_acc = sorted(pr_acc - {pr_cat})
    pr_fb = fill(GENERIC_FEEDBACK["pr"][pr_cat]) + (GENERIC_FEEDBACK["pr_border"] if pr_acc else "")

    qrs_cat = {"CRBBB": "largo_bbd", "CLBBB": "largo_bbs"}.get(key, "stretto")
    codes = ast.literal_eval(row.scp_codes)
    sinus = t["rhythm"] == "sinusale"

    # Altre diagnosi vere nello stesso tracciato: sceglierle insieme alla principale non è un errore.
    also: dict[str, str] = {}
    # Vicino alle soglie (±3 bpm, ±10 ms) chi misura poco diversamente arriva all'altra
    # conclusione senza sbagliare: le diagnosi al limite sono accettate come aggiuntive.
    if sinus and hr < 63 and key != "SBRAD":
        also["SBRAD"] = f"frequenza sinusale di {hr} bpm, " + ("sotto 60" if hr < 60 else "al limite dei 60")
    if sinus and hr > 97 and key != "STACH":
        also["STACH"] = f"frequenza sinusale di {hr} bpm, " + ("sopra 100" if hr > 100 else "al limite dei 100")
    if sinus and pr is not None and pr > 180 and key != "1AVB":
        also["1AVB"] = f"PR di {pr} ms, " + ("oltre 200" if pr > 200 else "al limite dei 200")
    elif sinus and "LPR" in codes and key != "1AVB":
        also["1AVB"] = "PR allungato secondo il referto del cardiologo"
    for code, label in [("LAFB", "LAFB"), ("CRBBB", "CRBBB"), ("CLBBB", "CLBBB"), ("NDT", "NDT")]:
        if code in codes and key != code:
            also[code] = f"codice {label} nell'etichetta PTB-XL"
    if ("LVH" in codes or "VCLVH" in codes) and key != "LVH":
        also["LVH"] = "criteri di voltaggio per ipertrofia nell'etichetta PTB-XL"
    elif key != "LVH" and qrs < 120 and sokolow(f) >= 3.5:
        also["LVH"] = f"criteri di voltaggio presenti (Sokolow-Lyon circa {sokolow(f) * 10:.0f} mm)"
    if key not in ("LAFB", "IMI") and "LAFB" not in also and qrs < 120 and -90 <= ax <= -45:
        also["LAFB"] = f"asse di circa {ax}° con QRS stretto"
    if key == "AMI" and ("ALMI" in codes or "LMI" in codes):
        also["LMI"] = "infarto anterolaterale (ALMI) nell'etichetta PTB-XL"
    if key == "IMI" and ("ILMI" in codes or "LMI" in codes):
        also["LMI"] = "infarto inferolaterale (ILMI) nell'etichetta PTB-XL"

    # T alte, piatte o assenti nel referto: non sono "inversione", ma la diagnosi di
    # alterazioni aspecifiche ST-T è corretta
    if key not in ("NORM", "CRBBB", "CLBBB", "AMI", "IMI") and "NDT" not in also and re.search(
            r"t (vergr|fehlend|flach|abgeflacht)|t waves? (are )?(flat|tall|peaked)|t abnorm|abnormales t", str(row.report), re.I):
        also["NDT"] = "alterazioni dell'onda T descritte nel referto originale"

    # Ripolarizzazione: la chiave del modello si adatta a ciò che c'è davvero nel tracciato
    st_expected = list(t["st_t"])
    st_accepted = [list(x) for x in t.get("st_t_accepted", [])]
    st_fb = fill(t["feedback"]["st_t"])
    repol = repol_findings(f, row.report, stm)
    strain = key == "LVH" and (lvh_strain(f) or "sotto_st" in repol)
    if strain:
        st_expected = [x for x in ("sotto_st", "inversione_t") if x in repol]
        found = sorted(repol)
        st_accepted = [list(c) for n in range(1, len(found) + 1) for c in itertools.combinations(found, n)
                       if set(c) & set(st_expected)]
        st_fb = fill(t["feedback"]["st_t_strain"])
        if not measured(f) & set(st_expected):
            # Riportato dal cardiologo ma sotto 1 mm nelle misure: accetto anche "Normale"
            st_accepted.append(["normale"])
            st_fb += " Qui le alterazioni sono descritte nel referto originale ma restano sotto 1 mm nelle misure automatiche, quindi accetto anche 'Normale'."
        else:
            st_fb += " 'Normale' quindi non è corretto."
    elif st_expected == ["normale"] and repol and key not in ("CRBBB", "CLBBB", "AFLT"):
        found = sorted(repol)
        combos = [list(c) for n in range(1, len(found) + 1) for c in itertools.combinations(found, n)]
        st_accepted = st_accepted + [c for c in combos if c not in st_accepted]
        if key != "NORM" and "NDT" not in also:
            also["NDT"] = "alterazioni minori della ripolarizzazione documentate"
        st_fb += (" In questo tracciato però ci sono anche alterazioni minori (" + "; ".join(sum(repol.values(), []))
                  + "): descriverle non è un errore.")
    hr_fb = fill(GENERIC_FEEDBACK["heart_rate_irregular" if irregular else "heart_rate"])

    feedback = {
        "rhythm": fill(t["feedback"]["rhythm"]),
        "heart_rate": hr_fb,
        "axis": axis_fb,
        "pr": pr_fb,
        "qrs": fill(GENERIC_FEEDBACK["qrs"][qrs_cat]),
        "st_t": st_fb,
        "diagnosis": fill(t["feedback"]["diagnosis"]) + (
            " Nello stesso tracciato sono presenti anche: " + "; ".join(
                f"{DIAG_SHORT[c]} ({why})" for c, why in also.items()) + ". Indicarle insieme alla diagnosi principale è corretto."
            if also else ""),
    }
    # Dove guardare sul tracciato per ogni voce: le derivazioni con ST spostato vengono
    # dalle misure 12SL di questo tracciato, le altre dal modello della diagnosi.
    st = st_leads(f)
    field_leads = {
        "axis": ["I", "II", "aVF"] + (["III", "aVL"] if key == "LAFB" else []),
        "qrs": {"CRBBB": ["V1", "V2", "I", "V6"], "CLBBB": ["V1", "I", "aVL", "V6"],
                "LVH": ["V1", "V5", "V6"]}.get(key, ["V1", "V6"]),
        # Derivazioni con ST spostato, più quelle con T negativa se la chiave la prevede
        "st_t": [l for l in LEADS if l in st["sopra"] + st["sotto"] or (
            any("inversione_t" in x for x in [st_expected, *st_accepted])
            and l not in T_EXEMPT and f[f"T_Amp_{l}"] <= -0.1)],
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
        "st_t": st_expected,
        "diagnosis": t["diagnosis"],
    }
    if also:
        answer["diagnosis_also"] = list(also)
    if axis_acc:
        answer["axis_accepted"] = axis_acc
    if st_accepted:
        answer["st_t_accepted"] = st_accepted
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
            "st_t_changes": ("Pattern da sovraccarico: T negative" + (" e ST sottoslivellato" if "sotto_st" in st_expected else "")
                             + " nelle derivazioni laterali") if strain else ST_TEXT[key],
            "qtc_ms": f"Circa {qtc} ms (Bazett)" + (", poco affidabile con R-R irregolari" if irregular else
                                                    ", sovrastimato da Bazett a frequenze sopra 100" if hr > 100 else ""),
            "primary_diagnosis": DIAG_TEXT[key] + (
                "; inoltre " + ", ".join(DIAG_SHORT[c].lower() for c in also) if also else ""),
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
        "audit": audit(key, ecg_id, row, f, codes, also, repol, strain),
        "review": {
            "status": "bozza",
            "reviewed_by": None,
            "notes": "Caso generato da modello: diagnosi da PTB-XL (validata da cardiologo), misure dall'algoritmo GE 12SL (PTB-XL+). Storia clinica inventata.",
        },
    }


ALT_PR: dict[int, dict[str, float]] = {}


def load_alt_pr(base: str) -> None:
    """PR secondo Uni-G (globale) ed ECGdeli (mediana del PQ per derivazione: i suoi campi
    "Global" sono il massimo tra le derivazioni)."""
    u = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/features/unig_features.csv"), index_col="ecg_id",
                    usecols=["ecg_id", "PR_Int_Global"])["PR_Int_Global"]
    e = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/features/ecgdeli_features.csv"), index_col="ecg_id",
                    usecols=["ecg_id", *[f"PQ_Int_{l}" for l in LEADS]]).median(axis=1)
    for ecg_id in set(u.index) | set(e.index):
        ALT_PR[int(ecg_id)] = {k: (None if pd.isna(v) else float(v)) for k, v in
                               (("Uni-G", u.get(ecg_id)), ("ECGdeli", e.get(ecg_id)))}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--per-category", type=int, default=8)
    ap.add_argument("--mirror", choices=MIRRORS, default="s3")
    ap.add_argument("--dry-run", action="store_true", help="mostra solo i record scelti")
    args = ap.parse_args()
    base = MIRRORS[args.mirror]

    db = pd.read_csv(fetch(base, f"{PTBXL}/ptbxl_database.csv"), index_col="ecg_id")
    feats = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/features/12sl_features.csv"),
                        usecols=["ecg_id", *FEATS], index_col="ecg_id")
    stm = pd.read_csv(fetch(base, f"{PTBXL_PLUS}/labels/12sl_statements.csv"),
                      usecols=["ecg_id", "statements"], index_col="ecg_id")["statements"].map(ast.literal_eval)

    load_alt_pr(base)
    cands = select(db, feats, stm)
    # I casi già pubblicati restano se superano ancora tutti i controlli (così il medico non
    # deve rivedere da capo quelli già visti); gli altri posti si riempiono con i tracciati più
    # puliti tra al massimo 3 candidati per posto, distribuiti lungo la lista.
    existing = {json.loads(p.read_text())["ptbxl"]["ecg_id"] for p in OUT.glob("*.json")}
    picks = {}
    for k, v in cands.items():
        kept = [i for i in v if i in existing][: args.per_category]
        pool = [i for i in spread(v, args.per_category * 3) if i not in kept]
        scored = sorted((noise_score(base, db.loc[i]), i) for i in pool)
        fresh = [i for sc, i in scored if sc < MAX_NOISE][: args.per_category - len(kept)]
        picks[k] = sorted(kept + fresh)
    dropped = sorted(existing - {i for v in picks.values() for i in v})
    for k, v in picks.items():
        print(f"{k:6s} {len(cands[k]):5d} candidati -> {v}")
    print(f"scartati rispetto alla versione precedente: {dropped}")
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
            case = build_case(key, i, ecg_id, row, feats.loc[ecg_id], case_id, stm.loc[ecg_id])
            (OUT / f"{case_id}.json").write_text(json.dumps(case, indent=2, ensure_ascii=False) + "\n")
            print(f"  {case_id}: {case['title']}")


if __name__ == "__main__":
    main()
