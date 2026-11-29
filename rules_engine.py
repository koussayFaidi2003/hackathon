"""
Moteur de règles déterministe - Agent IA marchés publics AFI (cas d'usage 2).

Principe : l'IA ne calcule JAMAIS une date, un seuil ou une pénalité.
Elle appelle ces fonctions et reformule le résultat. Chaque résultat
contient sa source, sa catégorie (réglementaire / contractuel / interne /
indicatif) et sa formule, pour que l'utilisateur puisse vérifier.

Aucune dépendance externe.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Iterable, Optional, Union

DateLike = Union[date, datetime, str]

# Week-end de l'administration tunisienne (lundi=0 ... dimanche=6)
WEEKEND = (5, 6)

# ---------------------------------------------------------------------------
# Outils de dates
# ---------------------------------------------------------------------------


def to_date(x: DateLike) -> date:
    """Convertit datetime / date / 'AAAA-MM-JJ' / 'JJ/MM/AAAA [HH:MM]' en date."""
    if isinstance(x, datetime):
        return x.date()
    if isinstance(x, date):
        return x
    s = str(x).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%d/%m/%Y %H:%M", "%d/%m/%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Date non reconnue : {x!r}")


def add_days(start: DateLike, n: int, unit: str = "calendaire",
             holidays: Iterable[DateLike] = ()) -> date:
    """
    Ajoute n jours à start. Le jour de départ n'est pas compté.
    unit = 'calendaire' ou 'ouvrable' (hors week-end et jours fériés fournis).
    """
    d = to_date(start)
    if unit == "calendaire":
        return d + timedelta(days=n)
    if unit != "ouvrable":
        raise ValueError("unit doit être 'calendaire' ou 'ouvrable'")
    hol = {to_date(h) for h in holidays}
    left = n
    while left > 0:
        d += timedelta(days=1)
        if d.weekday() not in WEEKEND and d not in hol:
            left -= 1
    return d


def days_between(a: DateLike, b: DateLike) -> int:
    """Nombre de jours calendaires de a vers b (positif si b est après a)."""
    return (to_date(b) - to_date(a)).days


# ---------------------------------------------------------------------------
# Référentiel des délais (cahier des charges, annexe 2 + articles du décret)
# Catégorie : reglementaire | contractuel | interne | indicatif
# 'unite_precisee' = False -> le texte du cahier ne dit pas calendaire/ouvrable :
# on calcule en calendaire par défaut et on AFFICHE l'hypothèse.
# ---------------------------------------------------------------------------
DELAIS = {
    "invitation_commission_ouverture": dict(
        label="Invitation des membres de la commission d'ouverture",
        jours=3, categorie="reglementaire", article="Art. 58 / Art. 51",
        unite_precisee=True, unite="ouvrable", sens="avant",
        note="Au moins 3 jours avant la date d'ouverture (Art. 51 : jours ouvrables)."),
    "avis_commission_controle": dict(
        label="Avis de la commission de contrôle sur le rapport d'évaluation",
        jours=20, categorie="reglementaire", article="Art. 72",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la réception d'un dossier COMPLET (complétude validée par un agent habilité)."),
    "constatation_decompte_travaux": dict(
        label="Constatation et acceptation du décompte provisoire (travaux)",
        jours=8, categorie="reglementaire", article="Art. 101",
        unite_precisee=False, unite="calendaire", sens="apres", note=""),
    "constatation_fournitures_services": dict(
        label="Constatation des prestations (fournitures et services)",
        jours=15, categorie="reglementaire", article="Art. 101",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la livraison."),
    "notification_motifs_paiement": dict(
        label="Notification des motifs empêchant l'acompte / paiement pour solde",
        jours=15, categorie="reglementaire", article="Art. 102",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la constatation."),
    "mandatement": dict(
        label="Mandatement / émission de l'acte équivalent",
        jours=30, categorie="reglementaire", article="Art. 103",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="30 jours (45 jours dans le cas particulier prévu par le texte)."),
    "paiement_comptable": dict(
        label="Paiement par le comptable ou l'agent habilité",
        jours=15, categorie="reglementaire", article="Art. 103",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la réception de l'ordre de paiement, pièces justificatives complètes."),
    "reglement_definitif_soumission": dict(
        label="Règlement définitif : soumission à la commission de contrôle",
        jours=90, categorie="reglementaire", article="Art. 104",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la réception définitive."),
    "reglement_definitif_examen": dict(
        label="Règlement définitif : examen par la commission de contrôle",
        jours=20, categorie="reglementaire", article="Art. 104",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="À compter de la réception de toutes les pièces et éclaircissements."),
    "rapport_evaluation_interne": dict(
        label="Établissement / transmission du rapport d'évaluation",
        jours=15, categorie="interne", article="Note DG (référence à fournir)",
        unite_precisee=False, unite="calendaire", sens="apres",
        note="DÉLAI INTERNE AFI, pas un délai du décret. Le tableau de suivi l'utilise en jours "
             "calendaires ; le cahier des charges parle de jours ouvrables : à confirmer."),
}


def echeance(cle: str, depart: DateLike, unite: Optional[str] = None,
             jours: Optional[int] = None, holidays: Iterable[DateLike] = ()) -> dict:
    """Calcule une échéance du référentiel avec source, catégorie et hypothèse."""
    d = DELAIS[cle]
    u = unite or d["unite"]
    n = jours if jours is not None else d["jours"]
    if d["sens"] == "avant":
        due = add_days(depart, -n, u, holidays) if u == "calendaire" else _sub_working(depart, n, holidays)
    else:
        due = add_days(depart, n, u, holidays)
    hypothese = None
    if not d["unite_precisee"] and unite is None:
        hypothese = "Unité non précisée dans la source : calcul en jours calendaires par défaut."
    return {
        "delai": d["label"], "categorie": d["categorie"], "source": d["article"],
        "depart": to_date(depart).isoformat(), "duree": n, "unite": u,
        "echeance": due.isoformat(),
        "formule": f"{to_date(depart).isoformat()} {'-' if d['sens']=='avant' else '+'} {n} jours {u}s",
        "hypothese": hypothese, "note": d["note"],
    }


def _sub_working(start: DateLike, n: int, holidays: Iterable[DateLike]) -> date:
    d = to_date(start)
    hol = {to_date(h) for h in holidays}
    left = n
    while left > 0:
        d -= timedelta(days=1)
        if d.weekday() not in WEEKEND and d not in hol:
            left -= 1
    return d


# ---------------------------------------------------------------------------
# Validité des offres : J60 / J90 / J120 (convention du tableau de suivi AFI)
# ---------------------------------------------------------------------------
def validite_offres(date_limite_reception: DateLike) -> dict:
    """
    Reproduit le tableau de suivi AFI : base = date d'ouverture + 1 jour,
    puis J60 / J90 / J120, et l'alerte interne 'J120 - 45 jours'.
    (La durée de validité réelle est fixée par le cahier des charges du marché.)
    """
    base = to_date(date_limite_reception) + timedelta(days=1)
    return {
        "base": base.isoformat(),
        "J60": (base + timedelta(days=60)).isoformat(),
        "J90": (base + timedelta(days=90)).isoformat(),
        "J120": (base + timedelta(days=120)).isoformat(),
        "J120_moins_45": (base + timedelta(days=75)).isoformat(),
        "categorie": "interne",
        "source": "Tableau de suivi AFI (convention : ouverture + 1 jour, puis +60/+90/+120)",
    }


def jours_restants(echeance_date: DateLike, aujourd_hui: DateLike) -> int:
    """Jours restants avant une échéance (négatif = dépassée)."""
    return days_between(aujourd_hui, echeance_date)


# ---------------------------------------------------------------------------
# Procédure simplifiée - Article 50 (seuils en DT, valeur estimée TTC)
# ---------------------------------------------------------------------------
SEUILS_ART50 = {
    "travaux": (200_000, 500_000),
    "etudes_fournitures_services_tic": (100_000, 200_000),
    "fournitures_services_autres": (100_000, 300_000),
    "etudes_autres": (50_000, 100_000),
}
LIBELLES_ART50 = {
    "travaux": "Travaux",
    "etudes_fournitures_services_tic": "Études et fournitures/services du secteur informatique et TIC",
    "fournitures_services_autres": "Fournitures de biens ou services (autres secteurs)",
    "etudes_autres": "Études (autres secteurs)",
}


def categorie_art50(nature: str, secteur_tic: bool = False) -> str:
    """nature : 'travaux' | 'etudes' | 'fournitures' | 'services'."""
    n = nature.lower()
    if n == "travaux":
        return "travaux"
    if secteur_tic and n in ("etudes", "fournitures", "services"):
        return "etudes_fournitures_services_tic"
    if n == "etudes":
        return "etudes_autres"
    if n in ("fournitures", "services"):
        return "fournitures_services_autres"
    raise ValueError("nature inconnue : travaux | etudes | fournitures | services")


def procedure_simplifiee(nature: str, montant_ttc_dt: Optional[float],
                         secteur_tic: bool = False) -> dict:
    """
    Vérifie l'éligibilité à la procédure simplifiée (Art. 50).
    Si le montant est inconnu, l'agent DOIT le demander : on ne conclut jamais
    sur l'intitulé du besoin seul. Bornes considérées incluses (à confirmer
    sur la version consolidée du décret).
    """
    cat = categorie_art50(nature, secteur_tic)
    bas, haut = SEUILS_ART50[cat]
    out = {
        "categorie": LIBELLES_ART50[cat], "fourchette_ttc_dt": (bas, haut),
        "article": "Art. 50 (décret 2014-1039, version consolidée à vérifier)",
        "statut_source": "reglementaire",
        "avertissement": "Bornes et seuils à confirmer sur la version consolidée applicable à la date de la procédure.",
    }
    if montant_ttc_dt is None:
        out.update(eligible=None, informations_manquantes=["montant estimé TTC (DT)"],
                   conclusion="Information manquante : donner la valeur estimée TTC pour conclure.")
        return out
    out["montant_ttc_dt"] = montant_ttc_dt
    if bas <= montant_ttc_dt <= haut:
        out.update(eligible=True, conclusion=f"Éligible à la procédure simplifiée : {montant_ttc_dt:,.0f} DT est dans la fourchette {bas:,}-{haut:,} DT.")
    elif montant_ttc_dt < bas:
        out.update(eligible=False, conclusion=f"En dessous de la fourchette de l'article 50 ({bas:,} DT) : voir les règles applicables aux seuils inférieurs.")
    else:
        out.update(eligible=False, conclusion=f"Au-dessus de la fourchette de l'article 50 ({haut:,} DT) : procédure d'appel d'offres à examiner.")
    return out


# ---------------------------------------------------------------------------
# Pénalités de retard (clause type AFI)
# ---------------------------------------------------------------------------
def penalite_retard(montant_ht: float, taux_denominateur: int, jours_retard: int,
                    plafond_pct: float = 5.0) -> dict:
    """
    Pénalité = montant HT x (1/taux_denominateur) x jours de retard,
    plafonnée à plafond_pct % du montant HT (clause : 1/600, 1/1000 ou 1/400 ; plafond 5 %).
    Résultat INDICATIF : le CCAG et le cahier des charges du marché priment
    (exonérations, suspensions). Validation humaine obligatoire.
    """
    par_jour = montant_ht / taux_denominateur
    brute = par_jour * max(jours_retard, 0)
    plafond = montant_ht * plafond_pct / 100
    jours_plafond = plafond / par_jour
    retenue = min(brute, plafond)
    return {
        "montant_ht": montant_ht, "taux": f"1/{taux_denominateur}", "jours_retard": jours_retard,
        "penalite_par_jour": round(par_jour, 3), "penalite_brute": round(brute, 3),
        "plafond": round(plafond, 3), "penalite_retenue": round(retenue, 3),
        "plafond_atteint": brute >= plafond, "jours_pour_atteindre_plafond": round(jours_plafond, 1),
        "formule": f"{montant_ht:,.0f} x (1/{taux_denominateur}) x {jours_retard} j = {brute:,.0f} ; plafond {plafond_pct}% = {plafond:,.0f}",
        "statut": "indicatif - validation humaine requise",
    }


# ---------------------------------------------------------------------------
# Analyse avancement / délai (exemple de la grille : 40 % réalisé, 65 % du délai écoulé)
# ---------------------------------------------------------------------------
# Seuils d'alerte = PARAMÈTRES INDICATIFS (pilotage), pas des règles juridiques.
SEUIL_VIGILANCE = 0.90
SEUIL_CRITIQUE = 0.70


def analyse_avancement(avancement_pct: float, delai_ecoule_pct: float,
                       delai_contractuel_jours: Optional[int] = None) -> dict:
    """
    Indice de performance = avancement / délai écoulé.
    Projection LINÉAIRE indicative : si le rythme actuel continue, durée totale
    = délai contractuel / indice.
    """
    if delai_ecoule_pct <= 0:
        raise ValueError("delai_ecoule_pct doit être > 0")
    indice = avancement_pct / delai_ecoule_pct
    ecart = delai_ecoule_pct - avancement_pct
    if avancement_pct >= 100:
        niveau = "termine"
    elif delai_ecoule_pct > 100:
        niveau = "delai_depasse"  # le délai contractuel est écoulé et le marché n'est pas terminé
    elif indice >= SEUIL_VIGILANCE:
        niveau = "normal"
    elif indice >= SEUIL_CRITIQUE:
        niveau = "vigilance"
    else:
        niveau = "critique"
    res = {
        "avancement_pct": avancement_pct, "delai_ecoule_pct": delai_ecoule_pct,
        "ecart_points": round(ecart, 1), "indice": round(indice, 3), "niveau": niveau,
        "statut": "indicatif - seuils de pilotage paramétrables, pas des règles légales",
    }
    if avancement_pct > 0 and delai_contractuel_jours:
        duree = delai_contractuel_jours / indice if indice > 0 else None
        if duree:
            res.update(duree_projetee_jours=round(duree), retard_previsible_jours=max(round(duree - delai_contractuel_jours), 0),
                       hypothese="Projection linéaire au rythme actuel.")
    return res
