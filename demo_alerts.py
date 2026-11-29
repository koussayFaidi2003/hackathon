"""
Démo : ce que l'agent saura répondre à partir de la base.
Usage : python demo_alerts.py [--db marches.db] [--today 2026-11-28]
"""
import argparse
import sqlite3
from datetime import timedelta

from rules_engine import analyse_avancement, jours_restants, penalite_retard, to_date


def niveau(j):
    if j < 0:
        return "DÉPASSÉE"
    if j <= 15:
        return "CRITIQUE"
    if j <= 30:
        return "vigilance"
    return "ok"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="marches.db")
    ap.add_argument("--today", default="2026-11-28")
    a = ap.parse_args()
    today = to_date(a.today)
    db = sqlite3.connect(a.db)
    db.row_factory = sqlite3.Row

    print(f"=== 1. Validité des offres (J120) - marchés en attente de contrat - au {today} ===")
    print("    (à vérifier : une prorogation de validité a pu être demandée aux soumissionnaires)")
    rows = db.execute("""SELECT numero, reference, societe, j120, j120_moins_45 FROM marches_suivi
                         WHERE statut_texte LIKE '%انتظار%' AND j120 IS NOT NULL ORDER BY j120""").fetchall()
    for r in rows:
        j = jours_restants(r["j120"], today)
        if niveau(j) in ("CRITIQUE", "vigilance") or (j < 0 and j > -30):
            print(f"  N°{r['numero']:>2} {r['reference'] or '':<9} {(r['societe'] or '')[:24]:<25} J120={r['j120']}  "
                  f"restant={j:>4} j  [{niveau(j)}]")

    print(f"\n=== 2. Ouvertures de plis à venir (après le {today}) ===")
    for r in db.execute("SELECT numero, reference, date_ouverture FROM marches_suivi "
                        "WHERE date_ouverture > ? ORDER BY date_ouverture", (str(today),)):
        print(f"  N°{r['numero']:>2} {r['reference']:<9} ouverture le {r['date_ouverture']} (dans {jours_restants(r['date_ouverture'], today)} j)")

    print(f"\n=== 3. Suivi d'exécution - DONNÉES FICTIVES - au {today} ===")
    print(f"  {'Réf':<8}{'%délai':>7}{'%réalisé':>9}{'indice':>8}  {'niveau':<14}{'retard':>7}  pénalité retenue (DT)")
    for r in db.execute("SELECT * FROM execution_demo ORDER BY reference"):
        fin_prevue = to_date(r["date_os"]) + timedelta(days=r["delai_contractuel_jours"])
        ecoule = (today - to_date(r["date_os"])).days / r["delai_contractuel_jours"] * 100
        retard = max((today - fin_prevue).days, 0) if r["avancement_physique_pct"] < 100 else 0
        an = analyse_avancement(r["avancement_physique_pct"], ecoule,
                                r["delai_contractuel_jours"]) if r["avancement_physique_pct"] else None
        pen = penalite_retard(r["montant_ht"], r["taux_penalite_denominateur"], retard)
        print(f"  {r['reference']:<8}{ecoule:>6.0f}%{r['avancement_physique_pct']:>8.0f}%"
              f"{an['indice']:>8}  {an['niveau']:<14}{retard:>6}j  {pen['penalite_retenue']:>12,.0f}"
              f"{'  (plafond 5% atteint)' if pen['plafond_atteint'] and retard else ''}")
    print("\n  Exemple détaillé (cas de la grille, DEMO-01) :")
    an = analyse_avancement(40, 65, 360)
    print(f"   écart = {an['ecart_points']} points | indice = {an['indice']} | niveau = {an['niveau']}")
    print(f"   durée projetée = {an['duree_projetee_jours']} j au lieu de 360 (retard prévisible ~{an['retard_previsible_jours']} j)")
    print(f"   [{an['hypothese']}] [{an['statut']}]")


if __name__ == "__main__":
    main()
