"""
Importe les fichiers Excel de l'AFI dans une base SQLite.

Usage :
  python import_data.py --suivi as_.xlsx --plan plan_2026.xlsx [--db marches.db] [--today 2026-11-28]

Tables créées :
  marches_suivi      <- tableau de suivi 'آجال الصفقات' (passation, jusqu'au contrat)
  plan_previsionnel  <- plan prévisionnel annuel 2026 (appels d'offres + consultations)
  execution_demo     <- données d'exécution FICTIVES (fictif=1), absentes des fichiers fournis
"""
import argparse
import re
import sqlite3
import unicodedata
import warnings
from datetime import date, datetime, timedelta

from openpyxl import load_workbook

from rules_engine import to_date

warnings.filterwarnings("ignore")

MOIS_AR = {"جانفي": 1, "فيفري": 2, "مارس": 3, "افريل": 4, "ماي": 5, "جوان": 6,
           "جويلية": 7, "اوت": 8, "سبتمبر": 9, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12}


def _norm_ar(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    return re.sub(r"[أإآ]", "ا", s).strip()


def parse_mois_ar(txt):
    """'أفريل 2026' -> '2026-04' (None si non reconnu)."""
    if not txt:
        return None
    t = _norm_ar(str(txt))
    m = re.search(r"(\d{4})", t)
    if not m:
        return None
    for nom, num in MOIS_AR.items():
        if nom in t:
            return f"{m.group(1)}-{num:02d}"
    return None


def iso(x):
    """Date/datetime/texte -> 'AAAA-MM-JJ' ou None."""
    if x in (None, ""):
        return None
    try:
        return to_date(x).isoformat()
    except Exception:
        return None


def txt(x):
    return None if x in (None, "") else str(x).strip()


def num(x):
    try:
        return None if x in (None, "") else float(x)
    except (TypeError, ValueError):
        return None


SCHEMA = """
DROP TABLE IF EXISTS marches_suivi; DROP TABLE IF EXISTS plan_previsionnel; DROP TABLE IF EXISTS execution_demo;
CREATE TABLE marches_suivi (
  numero INTEGER, reference TEXT, objet TEXT, nature TEXT, delai_contractuel_jours INTEGER,
  statut_texte TEXT, date_plan TEXT, date_tuneps TEXT, date_ouverture TEXT,
  date_envoi_evaluation TEXT, date_15j_depouillement TEXT, date_rapport_evaluation TEXT,
  autorisation_dg TEXT, date_limite_plus1 TEXT, j60 TEXT, j90 TEXT, j120 TEXT, j120_moins_45 TEXT,
  num_commission TEXT, date_soumission_commission TEXT, observation_cm TEXT, societe TEXT,
  col_conseil_admin TEXT, col_contrat TEXT,
  -- valeurs calculées par Excel, conservées pour vérifier notre moteur
  xl_diff_plan_tuneps REAL, xl_diff_ins_ouv REAL, xl_duree_depouillement REAL
);
CREATE TABLE plan_previsionnel (
  feuille TEXT, numero TEXT, objet TEXT, cout_mille_dt REAL, delai_jours REAL,
  mode TEXT, procedure TEXT, financement TEXT,
  m_cahier_charges TEXT, m_publicite TEXT, m_ouverture TEXT, m_commission_achats TEXT,
  m_envoi_commission TEXT, m_reponse_commission TEXT, m_publication TEXT, m_notification TEXT, m_debut TEXT
);
CREATE TABLE execution_demo (
  reference TEXT, objet TEXT, nature TEXT, titulaire TEXT, montant_ht REAL,
  delai_contractuel_jours INTEGER, date_os TEXT, avancement_physique_pct REAL,
  avancement_financier_pct REAL, taux_penalite_denominateur INTEGER, fictif INTEGER DEFAULT 1
);
"""


def import_suivi(con, path):
    wb = load_workbook(path, data_only=True)
    ws = wb.worksheets[0]
    n = 0
    for r in ws.iter_rows(min_row=5, values_only=True):
        r = list(r) + [None] * (40 - len(r))
        if r[1] in (None, "") or not str(r[1]).strip().isdigit():
            continue
        if not txt(r[2]) and not txt(r[3]):
            continue  # ligne modèle vide du tableau (formules sans données)
        if not r[14]:  # pas encore ouvert : les dates J60/J90/J120 de l'Excel sont des artefacts de formule
            r[21] = r[22] = r[23] = r[24] = r[25] = None
        con.execute("INSERT INTO marches_suivi VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
            int(r[1]), txt(r[2]), txt(r[3]), txt(r[5]), int(num(r[6])) if num(r[6]) else None,
            txt(r[10]), iso(r[11]), iso(r[13]), iso(r[14]), iso(r[16]), iso(r[17]), iso(r[18]),
            txt(r[20]), iso(r[21]), iso(r[22]), iso(r[23]), iso(r[24]), iso(r[25]),
            txt(r[26]), iso(r[27]), txt(r[28]), txt(r[29]), txt(r[30]), txt(r[33]),
            num(r[12]), num(r[15]), num(r[19])))
        n += 1
    return n


def import_plan(con, path):
    wb = load_workbook(path, data_only=True)
    n = 0
    # Feuille 1 : appels d'offres (8 dates, à partir de la colonne 7)
    ws = wb.worksheets[0]
    for r in ws.iter_rows(min_row=7, values_only=True):
        r = list(r) + [None] * (20 - len(r))
        if not r[1] or not str(r[0] or "").strip().isdigit():
            continue
        d = [parse_mois_ar(x) for x in r[7:16]]
        con.execute("INSERT INTO plan_previsionnel VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    ("طلبات العروض", txt(r[0]), txt(r[1]), num(r[2]), num(r[3]), txt(r[4]), txt(r[5]), txt(r[6]), *d))
        n += 1
    # Feuille 2 : consultations hors cadre (pas de mode/procédure ; 9 dates à partir de la colonne 5)
    ws = wb.worksheets[1]
    for r in ws.iter_rows(min_row=7, values_only=True):
        r = list(r) + [None] * (20 - len(r))
        if not r[1] or not str(r[0] or "").strip().isdigit():
            continue
        # étapes 5-6 = envoi / avis du PDG (au lieu de la commission des marchés)
        d = [parse_mois_ar(x) for x in r[5:14]]
        con.execute("INSERT INTO plan_previsionnel VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    ("الإستشارات", txt(r[0]), txt(r[1]), num(r[2]), num(r[3]), "consultation", None, txt(r[4]), *d))
        n += 1
    return n


def seed_execution_demo(con, today: date):
    """Données FICTIVES (fictif=1). Le cas DEMO-01 reproduit l'exemple de la grille :
    40 % réalisé alors que 65 % du délai contractuel est écoulé."""
    def os_for(elapsed_pct, delai):
        return (today - timedelta(days=round(delai * elapsed_pct / 100))).isoformat()

    rows = [
        # reference, objet, nature, titulaire, montant HT (DT), délai (j), % délai écoulé, % physique, % financier, taux
        ("DEMO-01", "FICTIF - Travaux d'aménagement zone industrielle A (cas de la grille)", "travaux", "Entreprise Fictive 1", 11_500_000, 360, 65, 40, 35, 1000),
        ("DEMO-02", "FICTIF - Travaux de voirie et réseaux zone B", "travaux", "Entreprise Fictive 2", 6_200_000, 540, 50, 52, 48, 600),
        ("DEMO-03", "FICTIF - Mission de contrôle des travaux zone A", "etudes", "Bureau d'Etudes Fictif 1", 70_000, 360, 80, 55, 50, 400),
        ("DEMO-04", "FICTIF - Étude géotechnique zone C", "etudes", "Bureau d'Etudes Fictif 2", 30_000, 30, 100, 100, 100, 1000),
        ("DEMO-05", "FICTIF - Fourniture de 50 ordinateurs", "fournitures", "Fournisseur Fictif 1", 150_000, 90, 95, 60, 40, 1000),
        ("DEMO-06", "FICTIF - Travaux d'éclairage public zone D", "travaux", "Entreprise Fictive 3", 2_400_000, 240, 70, 68, 60, 600),
        ("DEMO-07", "FICTIF - Formation des agents", "services", "Centre de formation Fictif", 90_000, 180, 30, 33, 30, 1000),
        ("DEMO-08", "FICTIF - Travaux de clôture zone E", "travaux", "Entreprise Fictive 4", 1_100_000, 200, 120, 90, 85, 400),
    ]
    for ref, obj, nat, tit, mnt, delai, ecoule, phys, fin, taux in rows:
        con.execute("INSERT INTO execution_demo VALUES (?,?,?,?,?,?,?,?,?,?,1)",
                    (ref, obj, nat, tit, mnt, delai, os_for(ecoule, delai), phys, fin, taux))
    return len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--suivi", required=True)
    ap.add_argument("--plan", required=True)
    ap.add_argument("--db", default="marches.db")
    ap.add_argument("--today", default="2026-11-28")
    a = ap.parse_args()
    con = sqlite3.connect(a.db)
    con.executescript(SCHEMA)
    n1 = import_suivi(con, a.suivi)
    n2 = import_plan(con, a.plan)
    n3 = seed_execution_demo(con, to_date(a.today))
    con.commit()
    print(f"marches_suivi: {n1} lignes | plan_previsionnel: {n2} lignes | execution_demo (FICTIF): {n3} lignes -> {a.db}")


if __name__ == "__main__":
    main()
