"""
Vérifie que le moteur de règles retrouve les calculs du tableau de suivi AFI.
Usage : python verify_excel.py [--db marches.db]
"""
import argparse
import sqlite3

from rules_engine import add_days, days_between, validite_offres


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="marches.db")
    db = sqlite3.connect(ap.parse_args().db)
    db.row_factory = sqlite3.Row
    rows = db.execute("SELECT * FROM marches_suivi").fetchall()

    checks = {k: [0, 0, []] for k in (
        "J60", "J90", "J120", "J120 - 45 j", "15 jours de dépouillement (calendaires)",
        "Différence plan -> TUNEPS", "Différence TUNEPS -> ouverture", "Durée de dépouillement")}

    def test(name, ref, got, expected):
        c = checks[name]
        if expected is None or got is None:
            return  # donnée absente dans l'Excel : rien à comparer
        c[1] += 1
        if str(got) == str(expected) or (isinstance(expected, float) and float(got) == expected):
            c[0] += 1
        else:
            c[2].append((ref, got, expected))

    for r in rows:
        ref = f"{r['numero']} ({r['reference']})"
        if r["date_ouverture"]:
            v = validite_offres(r["date_ouverture"])
            test("J60", ref, v["J60"], r["j60"])
            test("J90", ref, v["J90"], r["j90"])
            test("J120", ref, v["J120"], r["j120"])
            test("J120 - 45 j", ref, v["J120_moins_45"], r["j120_moins_45"])
        if r["date_envoi_evaluation"]:
            test("15 jours de dépouillement (calendaires)", ref,
                 add_days(r["date_envoi_evaluation"], 15).isoformat(), r["date_15j_depouillement"])
        if r["date_plan"] and r["date_tuneps"]:
            test("Différence plan -> TUNEPS", ref, days_between(r["date_plan"], r["date_tuneps"]), r["xl_diff_plan_tuneps"])
        if r["date_tuneps"] and r["date_ouverture"]:
            test("Différence TUNEPS -> ouverture", ref, days_between(r["date_tuneps"], r["date_ouverture"]), r["xl_diff_ins_ouv"])
        if r["date_envoi_evaluation"] and r["date_rapport_evaluation"]:
            test("Durée de dépouillement", ref, days_between(r["date_envoi_evaluation"], r["date_rapport_evaluation"]), r["xl_duree_depouillement"])

    print(f"{len(rows)} marchés dans le tableau de suivi\n")
    print(f"{'Règle':<44}{'OK':>5}{'/':>2}{'testés':<8}")
    for name, (ok, tot, bad) in checks.items():
        print(f"{name:<44}{ok:>5}{'/':>2}{tot:<8}")
    for name, (ok, tot, bad) in checks.items():
        for ref, got, exp in bad[:5]:
            print(f"  ⚠ {name} | marché {ref} : moteur={got} / Excel={exp}")


if __name__ == "__main__":
    main()
