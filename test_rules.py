"""Tests du moteur de règles. Lancer : python test_rules.py  (ou pytest)."""
from datetime import date

from rules_engine import (add_days, analyse_avancement, echeance, penalite_retard,
                          procedure_simplifiee, validite_offres)


def test_seuils_art50_bornes():
    # Travaux : 200 000 - 500 000 DT
    assert procedure_simplifiee("travaux", 199_999)["eligible"] is False
    assert procedure_simplifiee("travaux", 200_000)["eligible"] is True
    assert procedure_simplifiee("travaux", 500_000)["eligible"] is True
    assert procedure_simplifiee("travaux", 500_001)["eligible"] is False
    # Informatique / TIC : 100 000 - 200 000
    assert procedure_simplifiee("fournitures", 150_000, secteur_tic=True)["eligible"] is True
    assert procedure_simplifiee("fournitures", 200_001, secteur_tic=True)["eligible"] is False
    # Fournitures autres secteurs : 100 000 - 300 000
    assert procedure_simplifiee("fournitures", 300_000)["eligible"] is True
    assert procedure_simplifiee("fournitures", 300_001)["eligible"] is False
    # Études autres secteurs : 50 000 - 100 000
    assert procedure_simplifiee("etudes", 49_999)["eligible"] is False
    assert procedure_simplifiee("etudes", 50_000)["eligible"] is True


def test_montant_manquant_on_ne_conclut_pas():
    r = procedure_simplifiee("fournitures", None, secteur_tic=True)  # "50 ordinateurs"
    assert r["eligible"] is None and "montant" in r["informations_manquantes"][0]


def test_validite_offres_reproduit_excel():
    # Marché N°1 du tableau de suivi : ouverture 2026-05-19
    v = validite_offres("2026-05-19")
    assert (v["J60"], v["J90"], v["J120"], v["J120_moins_45"]) == (
        "2026-07-19", "2026-08-18", "2026-09-17", "2026-08-03")


def test_penalites_plafond_5_pct():
    # Le plafond de 5 % est atteint après 30 j (1/600), 50 j (1/1000), 20 j (1/400)
    for den, jours in ((600, 30), (1000, 50), (400, 20)):
        p = penalite_retard(1_000_000, den, jours)
        assert p["plafond_atteint"] and p["jours_pour_atteindre_plafond"] == jours
        assert p["penalite_retenue"] == 50_000
    p = penalite_retard(1_000_000, 1000, 10)
    assert p["penalite_retenue"] == 10_000 and not p["plafond_atteint"]
    assert penalite_retard(1_000_000, 1000, 500)["penalite_retenue"] == 50_000  # jamais au-delà du plafond


def test_cas_de_la_grille_40_vs_65():
    a = analyse_avancement(40, 65, 360)
    assert a["niveau"] == "critique" and a["ecart_points"] == 25.0
    assert a["duree_projetee_jours"] == 585 and a["retard_previsible_jours"] == 225


def test_delai_depasse_n_est_pas_normal():
    assert analyse_avancement(90, 120, 200)["niveau"] == "delai_depasse"
    assert analyse_avancement(100, 120, 200)["niveau"] == "termine"


def test_jours_ouvrables_vs_calendaires():
    # vendredi 2026-05-22 + 15 j calendaires = 2026-06-06 ; + 15 j ouvrables = 2026-06-12
    assert add_days("2026-05-22", 15).isoformat() == "2026-06-06"
    assert add_days("2026-05-22", 15, "ouvrable").isoformat() == "2026-06-12"
    # un jour férié décale l'échéance d'un jour ouvrable
    assert add_days("2026-05-22", 15, "ouvrable", holidays=["2026-05-25"]).isoformat() == "2026-06-15"


def test_article_104_et_delai_interne():
    e = echeance("reglement_definitif_soumission", "2026-01-10")
    assert e["echeance"] == "2026-04-10" and e["categorie"] == "reglementaire" and e["source"] == "Art. 104"
    i = echeance("rapport_evaluation_interne", "2026-05-22")
    assert i["categorie"] == "interne"  # jamais présenté comme un délai légal
    assert i["hypothese"] is not None   # l'hypothèse d'unité est affichée


def test_invitation_commission_3_jours_ouvrables_avant():
    e = echeance("invitation_commission_ouverture", "2026-05-20")  # mercredi
    assert e["echeance"] == "2026-05-15"  # vendredi (3 jours ouvrables avant)


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for f in fns:
        f()
        print("OK  ", f.__name__)
    print(f"\n{len(fns)} tests passés")
