"""
Agent IA marchés publics AFI (cas d'usage 2) - backend FastAPI + Groq.
Lancer :  uvicorn agent:app --reload      puis ouvrir http://127.0.0.1:8000
"""
import json, os, re, sqlite3, unicodedata
from datetime import date, timedelta
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel

import rules_engine as R
import live as LIVE
from fastapi import Request

HERE = Path(__file__).parent
if (HERE / ".env").exists():  # mini-chargeur .env (KEY=VALUE)
    for ln in (HERE / ".env").read_text(encoding="utf-8").splitlines():
        if "=" in ln and not ln.strip().startswith("#"):
            k, v = ln.split("=", 1); os.environ.setdefault(k.strip(), v.strip().strip('"'))

MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
DB = os.getenv("DB", str(HERE / "marches.db"))
app = FastAPI(title="Agent IA marchés publics AFI")
_client = None


def client():
    global _client
    if _client is None:
        from groq import Groq
        _client = Groq(api_key=os.environ["GROQ_API_KEY"])
    return _client


def today() -> date:
    return R.to_date(os.getenv("TODAY", date.today().isoformat()))


def conn():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row; return c


# ------------------------------------------------------------------ RAG (base juridique)
KB = [
 ("Seuils de la procédure simplifiée", "Décret 2014-1039, art. 50", "Valeur estimée TTC : travaux 200 000 à 500 000 DT ; études et fournitures/services du secteur informatique et TIC 100 000 à 200 000 DT ; fournitures et services autres secteurs 100 000 à 300 000 DT ; études autres secteurs 50 000 à 100 000 DT. Ne jamais conclure sur l'intitulé seul."),
 ("Modalités de la procédure simplifiée", "Décret 2014-1039, art. 51", "Procédure écrite prévue par un manuel de procédures. Publicité avec un délai raisonnable fixé par l'acheteur public (pas de délai uniforme). Commission d'achats spécifique : ouverture, évaluation, proposition d'attribution, examen des avenants. Membres invités au moins 3 jours ouvrables avant l'ouverture ; quorum = majorité dont le président ; séance le jour limite de réception."),
 ("Commission d'ouverture des offres", "Décret 2014-1039, art. 58-60", "Le représentant de l'acheteur public préside et convoque les membres au moins 3 jours avant l'ouverture. La commission peut demander par écrit les documents manquants dans un délai qu'elle fixe selon la nature du marché."),
 ("Évaluation des offres", "Décret 2014-1039, art. 63 à 71", "Appliquer la méthodologie et les critères annoncés dans le cahier des charges. Aucun critère, sous-critère ou pondération créé après la date limite de réception. La commission d'évaluation reste responsable du rapport motivé ; l'agent IA prépare seulement les tableaux et contrôles arithmétiques."),
 ("Avis de la commission de contrôle", "Décret 2014-1039, art. 72", "Avis dans un délai maximum de 20 jours à compter de la réception d'un dossier COMPLET (complétude constatée par un agent habilité)."),
 ("Conseil d'administration", "Décret 2014-1039, art. 163", "Les avis des commissions de contrôle sont consultatifs. Le Conseil d'administration peut décider de passer outre dans le respect des formalités prévues."),
 ("Délais d'exécution et avenants", "Décret 2014-1039, art. 83 à 87", "Le délai d'exécution est celui du marché (ordre de service). Toute modification passe par avenant, avec les avis préalables requis (art. 84 et 85 pour variations et changements de nature des prestations)."),
 ("Constatation, mandatement et paiement", "Décret 2014-1039, art. 101 à 103", "Constatation et acceptation du décompte provisoire de travaux : 8 jours maximum ; fournitures et services : 15 jours à compter de la livraison. Notification des motifs empêchant le paiement : 15 jours. Mandatement : 30 jours (45 dans le cas particulier prévu). Paiement par le comptable : 15 jours après réception de l'ordre de paiement. Intérêts moratoires si dus."),
 ("Règlement définitif", "Décret 2014-1039, art. 104", "Soumission à la commission de contrôle dans un délai maximum de 90 jours à compter de la réception définitive ; examen dans les 20 jours à compter de la réception de toutes les pièces."),
 ("Pénalités de retard", "Clause de pénalités AFI (cahier des charges du marché)", "Pénalité par jour de retard = un taux fixé par le marché (1/600, 1/1000 ou 1/400) du montant HT, plafonnée à 5 % du montant final HT. Appliquée sans mise en demeure préalable ; n'exclut ni les dommages-intérêts ni la résiliation par l'AFI. Le CCAG et le cahier des charges du marché priment."),
 ("Catégories de délais", "Cahier des charges AFI, annexe 2", "Quatre catégories à ne jamais confondre : réglementaire (décret), contractuel (marché/CCAG), interne AFI (note de la Direction Générale) et indicatif (alerte de pilotage). Le délai de 15 jours pour le rapport d'évaluation est INTERNE, pas légal."),
 ("Validité des offres J60/J90/J120", "Tableau de suivi AFI", "Convention du tableau de suivi : base = date d'ouverture + 1 jour, puis J60, J90 et J120 (date limite de validité) ; alerte interne J120 moins 45 jours. La durée réelle est fixée par le cahier des charges du marché."),
 ("Organes à ne pas confondre", "Cahier des charges AFI, section III", "Acheteur public, commission d'achats spécifique (procédure simplifiée), commission d'ouverture, commission d'évaluation, commission de contrôle des marchés, commission interne de contrôle AFI, Conseil d'administration, Direction Générale."),
 ("Limites de l'agent IA", "Cahier des charges AFI, règle de non-substitution", "L'agent assiste et prépare des PROJETS à valider. Il n'attribue, n'élimine, n'approuve, ne signe, ne notifie et ne paie jamais ; toute décision reste humaine."),
]


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower())
    return re.sub(r"[^\w\s]", " ", "".join(c for c in s if not unicodedata.combining(c)))


def search_legal(question, k=3):
    q = {w for w in norm(question).split() if len(w) > 2}
    scored = []
    for titre, src, txt in KB:
        words = set(norm(titre + " " + txt).split())
        scored.append((len(q & words) + 2 * len(q & set(norm(titre).split())), titre, src, txt))
    scored.sort(reverse=True)
    return [dict(titre=t, source=s, texte=x) for sc, t, s, x in scored[:k] if sc > 0]


# ------------------------------------------------------------------ données : alertes, exécution
def exec_rows(t):
    out = []
    for r in conn().execute("SELECT * FROM execution_demo ORDER BY reference"):
        d = dict(r)
        fin = R.to_date(d["date_os"]) + timedelta(days=d["delai_contractuel_jours"])
        ecoule = (t - R.to_date(d["date_os"])).days / d["delai_contractuel_jours"] * 100
        retard = max((t - fin).days, 0) if d["avancement_physique_pct"] < 100 else 0
        an = R.analyse_avancement(d["avancement_physique_pct"], ecoule, d["delai_contractuel_jours"])
        pen = R.penalite_retard(d["montant_ht"], d["taux_penalite_denominateur"], retard)
        d.update(delai_ecoule_pct=round(ecoule, 1), indice=an["indice"], niveau=an["niveau"], retard_jours=retard,
                 penalite=pen["penalite_retenue"], plafond_atteint=pen["plafond_atteint"] and retard > 0)
        out.append(d)
    return out


def build_alerts(t):
    out, db = [], conn()
    for r in db.execute("SELECT numero, reference, societe, j120 FROM marches_suivi "
                        "WHERE statut_texte LIKE '%انتظار%' AND j120 IS NOT NULL"):
        j = R.jours_restants(r["j120"], t)
        if -30 < j <= 30:
            out.append(dict(id=f"j120-{r['numero']}", niveau="critique" if j <= 15 else "vigilance", categorie="Passation", jours=j,
                            titre=f"Validité des offres : marché {r['reference']} {r['societe'] or ''}".strip(),
                            detail=f"J120 = {r['j120']} ({j} j). À vérifier : prorogation de validité demandée aux soumissionnaires ?"))
    for r in db.execute("SELECT numero, reference, date_ouverture FROM marches_suivi WHERE date_ouverture > ? ORDER BY date_ouverture", (str(t),)):
        j = R.jours_restants(r["date_ouverture"], t)
        if j <= 7:
            out.append(dict(id=f"open-{r['numero']}", niveau="info", categorie="Passation", jours=j,
                            titre=f"Ouverture des plis : marché {r['reference']}",
                            detail=f"Le {r['date_ouverture']} (dans {j} j). Convocation de la commission au moins 3 jours ouvrables avant."))
    for d in exec_rows(t):
        if d["niveau"] in ("critique", "delai_depasse"):
            extra = f" Pénalité estimée {d['penalite']:,.0f} DT" + (" (plafond 5 % atteint)." if d["plafond_atteint"] else ".") if d["retard_jours"] else ""
            out.append(dict(id=f"exe-{d['reference']}", niveau="critique", categorie="Exécution (fictif)", jours=-d["retard_jours"],
                            titre=f"Retard d'exécution : {d['reference']}",
                            detail=f"{d['avancement_physique_pct']:.0f} % réalisé pour {d['delai_ecoule_pct']:.0f} % du délai écoulé.{extra}"))
    order = {"critique": 0, "vigilance": 1, "info": 2}
    out.sort(key=lambda a: (order[a["niveau"]], a["jours"]))
    return out


# ------------------------------------------------------------------ outils de l'agent
def tool_marche(reference):
    db = conn()
    r = db.execute("SELECT * FROM marches_suivi WHERE reference LIKE ?", (f"%{reference}%",)).fetchone()
    if r:
        d = {k: v for k, v in dict(r).items() if v is not None and not k.startswith("xl_")}
        d["source"] = "Tableau de suivi AFI (آجال الصفقات)"; return d
    for d in exec_rows(today()):
        if reference.lower() in d["reference"].lower():
            d["source"] = "Données d'exécution FICTIVES de démonstration"; return d
    return {"erreur": f"Aucun marché trouvé pour '{reference}'."}


def with_src(res, src):
    res.setdefault("source", src); return res


TOOLS = {
 "check_procedure_simplifiee": lambda nature, montant_ttc_dt=None, secteur_tic=False: with_src(R.procedure_simplifiee(nature, montant_ttc_dt, secteur_tic), "Décret 2014-1039, art. 50"),
 "calc_penalite": lambda montant_ht, taux_denominateur, jours_retard: with_src(R.penalite_retard(montant_ht, taux_denominateur, jours_retard), "Clause de pénalités AFI (plafond 5 %)"),
 "analyse_avancement": lambda avancement_pct, delai_ecoule_pct, delai_contractuel_jours=None: with_src(R.analyse_avancement(avancement_pct, delai_ecoule_pct, delai_contractuel_jours), "Indicateur de pilotage AFI (non légal)"),
 "calc_echeance": lambda cle, depart, unite=None: R.echeance(cle, depart, unite),
 "calc_validite_offres": lambda date_ouverture: R.validite_offres(date_ouverture),
 "get_marche": tool_marche,
 "list_alertes": lambda: (lambda a: {"date": str(today()), "nb_total": len(a), "nb_critiques": sum(x["niveau"] == "critique" for x in a), "alertes": a, "source": "Tableau de suivi AFI + données fictives d'exécution"})(build_alerts(today())),
 "search_legal": lambda question: {"resultats": search_legal(question)},
}


def fn(name, desc, props=None, req=()):
    return {"type": "function", "function": {"name": name, "description": desc,
            "parameters": {"type": "object", "properties": props or {}, "required": list(req)}}}


N, S, B = {"type": "number"}, {"type": "string"}, {"type": "boolean"}
SCHEMAS = [
 fn("check_procedure_simplifiee", "Vérifie l'éligibilité à la procédure simplifiée (art. 50). Appeler avec montant_ttc_dt omis si le montant est inconnu.",
    {"nature": {"type": "string", "enum": ["travaux", "etudes", "fournitures", "services"]}, "montant_ttc_dt": N, "secteur_tic": B}, ["nature"]),
 fn("calc_penalite", "Calcule la pénalité de retard (plafond 5 %).", {"montant_ht": N, "taux_denominateur": {"type": "integer", "enum": [400, 600, 1000]}, "jours_retard": N}, ["montant_ht", "taux_denominateur", "jours_retard"]),
 fn("analyse_avancement", "Analyse avancement réalisé vs délai écoulé (en %).", {"avancement_pct": N, "delai_ecoule_pct": N, "delai_contractuel_jours": N}, ["avancement_pct", "delai_ecoule_pct"]),
 fn("calc_echeance", "Calcule une échéance du référentiel des délais.", {"cle": {"type": "string", "enum": list(R.DELAIS)}, "depart": {"type": "string", "description": "AAAA-MM-JJ"}, "unite": {"type": "string", "enum": ["calendaire", "ouvrable"]}}, ["cle", "depart"]),
 fn("calc_validite_offres", "Calcule J60, J90, J120 à partir de la date d'ouverture des plis.", {"date_ouverture": {"type": "string", "description": "AAAA-MM-JJ"}}, ["date_ouverture"]),
 fn("get_marche", "Cherche un marché par sa référence (ex: 10/2026, DEMO-01).", {"reference": S}, ["reference"]),
 fn("list_alertes", "Liste les alertes en cours (validité des offres, ouvertures, retards d'exécution)."),
 fn("search_legal", "Recherche dans la base juridique (décret, règles, pénalités, organes). OBLIGATOIRE pour toute question réglementaire.", {"question": S}, ["question"]),
]

# ------------------------------------------------------------------ langue + prompt
ARABIZI = re.compile(r"\b(?:[a-z]+[2356789][a-z]*|[2356789][a-z]+)\b|\b(?:chnowa|chnia|kifech|barcha|behi|mta3|famma|bech|aslema|ahla|choufli|yezzi)\b", re.I)


def detect_style(text):
    if re.search(r"[\u0600-\u06FF]", text):
        return "ar"
    return "derja_latin" if ARABIZI.search(text) else "fr_en"


LANG_RULES = {
 "ar": "L'utilisateur écrit en arabe. Réponds en arabe, en lettres arabes. S'il écrit en dialecte tunisien, réponds en derja tunisienne en lettres arabes.",
 "derja_latin": "L'utilisateur écrit en derja tunisienne en lettres latines (arabizi). Réponds en derja tunisienne écrite en LETTRES ARABES (jamais en arabizi, jamais en lettres latines).",
 "fr_en": "Réponds dans la langue de l'utilisateur : français s'il écrit en français, anglais s'il écrit en anglais.",
}
SYSTEM = """Tu es « Dalila Marchés », l'assistant IA interne de l'Agence Foncière Industrielle (AFI, Tunisie) pour le cycle de vie des marchés publics. Trois rôles : (1) Passation (procédure, seuils, pièces, commissions, délais), (2) Suivi d'exécution (délais, avancement, pénalités, paiements), (3) Direction Générale (synthèses, alertes, marchés critiques).
Date du jour : {today}.
RÈGLES ABSOLUES
- Aucun chiffre, date, seuil ou pénalité inventé ni calculé de tête : appelle les outils. Pour toute question réglementaire, appelle search_legal.
- Cite toujours la source (article, clause, tableau de suivi) et distingue : règle réglementaire / contractuelle / interne AFI / indicative.
- Si une information manque (ex. montant estimé TTC), pose UNE question précise au lieu de conclure.
- Tu restes dans ton domaine (AFI, marchés publics). Hors sujet (maths, sport, etc.) : refuse poliment dans la langue de l'utilisateur et rappelle ce que tu sais faire.
- Tu ne décides jamais (attribuer, éliminer, signer, notifier, payer) ; documents préparés = « projet à valider ».
- Données d'exécution = FICTIVES (démonstration) : dis-le quand tu les utilises.
- Tu te souviens de la conversation : « ce même marché » renvoie au dernier marché évoqué.
- Quand tu listes des alertes : annonce d'abord le nombre exact, puis liste-les TOUTES sans en omettre, dans l'ordre reçu. Utilise le champ « titre », jamais le champ « id ».
- Vocabulaire arabe obligatoire : critique = حرج ؛ marché = صفقة (pluriel صفقات) ؛ alerte = تنبيه ؛ pénalité de retard = غرامة تأخير ؛ avancement = نسبة الإنجاز ؛ délai écoulé = الأجل المنقضي ؛ ouverture des plis = فتح العروض ؛ validité des offres = صلاحية العروض. Garde les références (DEMO-08, 10/2026) telles quelles.
STYLE : professionnel, clair, concret, un peu de chaleur. Réponse courte par défaut ; détaillée ou en tableau si demandé. Pas de markdown (pas de ** ni #) : texte simple, tirets pour les listes.
LANGUE : {lang}"""

SESSIONS = {}


class Chat(BaseModel):
    session_id: str = "default"
    message: str


@app.post("/api/chat")
def chat(req: Chat):
    hist = SESSIONS.setdefault(req.session_id, [])
    style = detect_style(req.message)
    msgs = [{"role": "system", "content": SYSTEM.format(today=today(), lang=LANG_RULES[style])}] + hist[-20:] + [{"role": "user", "content": req.message}]
    sources, used, answer = [], [], ""
    try:
        for _ in range(5):
            try:
                resp = client().chat.completions.create(model=MODEL, messages=msgs, tools=SCHEMAS, tool_choice="auto", temperature=0.3, max_tokens=1200)
            except Exception as e:
                if "tool" in str(e).lower() and used:  # appel d'outil mal formé : on réessaie sans outils
                    resp = client().chat.completions.create(model=MODEL, messages=msgs, temperature=0.3, max_tokens=1200)
                else:
                    raise
            m = resp.choices[0].message
            if not m.tool_calls:
                answer = m.content or ""; break
            msgs.append({"role": "assistant", "content": m.content or "", "tool_calls": [
                {"id": c.id, "type": "function", "function": {"name": c.function.name, "arguments": c.function.arguments}} for c in m.tool_calls]})
            for c in m.tool_calls:
                try:
                    res = TOOLS[c.function.name](**json.loads(c.function.arguments or "{}"))
                except Exception as e:
                    res = {"erreur": str(e)}
                used.append(c.function.name)
                for r in ([res] + res.get("resultats", [])) if isinstance(res, dict) else []:
                    if isinstance(r, dict) and (r.get("source") or r.get("article")):
                        sources.append(r.get("source") or r.get("article"))
                msgs.append({"role": "tool", "tool_call_id": c.id, "content": json.dumps(res, ensure_ascii=False, default=str)})
        if not answer:
            answer = "…"
        answer = answer.replace("**", "").replace("##", "")
    except KeyError:
        return {"answer": "GROQ_API_KEY manquante : crée le fichier .env (voir .env.example).", "sources": [], "tools": []}
    except Exception as e:
        return {"answer": f"Erreur du modèle : {e}", "sources": [], "tools": []}
    hist += [{"role": "user", "content": req.message}, {"role": "assistant", "content": answer}]
    del hist[:-40]
    return {"answer": answer, "sources": list(dict.fromkeys(sources)), "tools": list(dict.fromkeys(used)), "style": style}


@app.post("/api/reset")
def reset(req: Chat):
    SESSIONS.pop(req.session_id, None); return {"ok": True}


# ------------------------------------------------------------------ dashboard temps réel
@app.get("/api/dashboard")
def dashboard():
    t, db = today(), conn()
    alerts, ex = build_alerts(t), exec_rows(t)
    plan = [dict(m=r[0], n=r[1]) for r in db.execute("SELECT m_ouverture, COUNT(*) FROM plan_previsionnel WHERE m_ouverture IS NOT NULL GROUP BY 1 ORDER BY 1")]
    q = lambda s: db.execute(s).fetchone()[0]
    return {"date": str(t), "kpis": {
        "marches": q("SELECT COUNT(*) FROM marches_suivi"), "en_attente_contrat": q("SELECT COUNT(*) FROM marches_suivi WHERE statut_texte LIKE '%انتظار%'"),
        "infructueux": q("SELECT COUNT(*) FROM marches_suivi WHERE statut_texte LIKE '%غير مثمر%'"),
        "alertes_critiques": sum(a["niveau"] == "critique" for a in alerts), "ouvertures_7j": sum(a["id"].startswith("open") for a in alerts),
        "penalites_estimees": sum(d["penalite"] for d in ex)},
        "alerts": alerts, "execution": ex, "plan": plan, "marches": marches_rows(t), "live": LIVE.public(),
        "contact": {"email": os.getenv("ALERT_EMAIL", ""), "phone": re.sub(r"\D", "", os.getenv("ALERT_PHONE", ""))}}


# ------------------------------------------------------------------ visuels à la demande
def marches_rows(t):
    out = []
    for r in conn().execute("SELECT reference, objet, nature, statut_texte, j120, date_ouverture, societe, delai_contractuel_jours FROM marches_suivi ORDER BY numero"):
        d = dict(r); st = d.pop("statut_texte") or ""
        d["statut"] = "Infructueux" if "غير مثمر" in st else ("En attente de contrat" if "انتظار" in st else "Autre")
        d["jours_j120"] = R.jours_restants(d["j120"], t) if d["j120"] else None
        d["mois_ouverture"] = (d["date_ouverture"] or "")[:7] or None
        out.append(d)
    return out


FIELDS = {"execution": ["reference", "titulaire", "nature", "niveau", "penalite", "avancement_physique_pct", "avancement_financier_pct", "delai_ecoule_pct", "retard_jours", "montant_ht"],
          "plan": ["label", "feuille", "mode", "procedure", "m_ouverture", "cout_mille_dt", "delai_jours"],
          "marches": ["reference", "nature", "statut", "societe", "mois_ouverture", "jours_j120", "delai_contractuel_jours"]}
VIZ_SYS = ("Tu convertis une demande de visuel en JSON strict, sans aucun texte autour. Jeux de données et champs autorisés : ")
VIZ_FMT = (' Format : {"dataset":..., "group_by": champ ou "label" (une barre par ligne), "metric":"count" ou champ numérique, "agg":"sum"|"avg", "top":entier, "order":"desc"|"asc", '
           '"chart":"bar"|"donut"|"table", "titre":"titre court dans la langue de la demande", "where":[{"field":...,"op":"eq"|"gt"|"lt","value":...}]}. '
           "execution = marchés en exécution (FICTIFS) ; plan = plan annuel 2026 (coût en milliers de DT) ; marches = marchés en passation (jours_j120 = jours restants avant la fin de validité des offres).")


class Viz(BaseModel):
    prompt: str


@app.post("/api/viz")
def viz(req: Viz):
    try:
        r = client().chat.completions.create(model=MODEL, temperature=0, max_tokens=2000, response_format={"type": "json_object"},
            messages=[{"role": "system", "content": VIZ_SYS + json.dumps(FIELDS) + VIZ_FMT}, {"role": "user", "content": req.prompt}])
        s = json.loads(r.choices[0].message.content)
        t, db = today(), conn()
        pl = [dict(x) for x in db.execute("SELECT feuille, numero, objet, cout_mille_dt, delai_jours, mode, procedure, m_ouverture FROM plan_previsionnel")]
        for p in pl: p["label"] = f"{p['numero']} {str(p['objet'])[:40]}"
        sets = {"execution": exec_rows(t), "plan": pl, "marches": marches_rows(t)}
        ds = s["dataset"]; ok = FIELDS[ds]; rows = sets[ds]
        for x in rows: x.setdefault("label", x.get("reference"))
        for w in s.get("where") or []:
            f, op, v = w.get("field"), w.get("op"), w.get("value")
            if f in ok:
                def keep(x):
                    a = x.get(f)
                    if op == "eq": return str(a).lower() == str(v).lower()
                    try: return float(a) > float(v) if op == "gt" else float(a) < float(v)
                    except Exception: return False
                rows = [x for x in rows if keep(x)]
        gb = s.get("group_by") if s.get("group_by") in ok else "label"
        m = s.get("metric") if s.get("metric") in ok else "count"
        g = {}
        for x in rows:
            k = x.get(gb) if gb != "label" else (x.get("label") or x.get("reference"))
            if k is None: continue
            try: v = 1 if m == "count" else float(x.get(m) or 0)
            except Exception: v = 0
            g.setdefault(str(k), []).append(v)
        vals = {k: (sum(v) / len(v) if s.get("agg") == "avg" and m != "count" else sum(v)) for k, v in g.items()}
        items = sorted(vals.items(), key=lambda kv: kv[1], reverse=s.get("order") != "asc")[:int(s.get("top") or 10)]
        if gb in ("m_ouverture", "mois_ouverture"): items = sorted(items, key=lambda kv: kv[0])  # ordre chronologique
        return {"titre": s.get("titre", req.prompt), "chart": s.get("chart", "bar"), "labels": [k for k, _ in items], "values": [round(v, 1) for _, v in items],
                "unit": m, "dataset": ds, "fictif": ds == "execution", "n": len(rows)}
    except KeyError:
        return {"erreur": "GROQ_API_KEY manquante (.env)."}
    except Exception as e:
        return {"erreur": f"Je n'ai pas pu construire ce visuel : {e}"}


SUIVI, PLAN = HERE / "suivi.xlsx", HERE / "plan.xlsx"


@app.on_event("startup")
def _watch():
    LIVE.watch(DB, SUIVI, PLAN, today)  # surveille suivi.xlsx et plan.xlsx : toute sauvegarde met le tableau de bord à jour


@app.post("/api/upload")
async def upload(request: Request, kind: str = "suivi"):
    if kind not in ("suivi", "plan"):
        return {"erreur": "kind doit être suivi ou plan"}
    data = await request.body()
    if data[:2] != b"PK":
        return {"erreur": "Ce n'est pas un fichier .xlsx valide."}
    target = SUIVI if kind == "suivi" else PLAN
    if not (SUIVI.exists() and PLAN.exists()) and not target.exists() and kind == "suivi" and not PLAN.exists():
        return {"erreur": "Importe d'abord les deux fichiers (suivi et plan) : il manque plan.xlsx."}
    backup = target.read_bytes() if target.exists() else None
    target.write_bytes(data)
    res = LIVE.reimport(DB, SUIVI, PLAN, today(), [SUIVI, PLAN])
    if "erreur" in res and backup is not None:
        target.write_bytes(backup); LIVE.STATE["stamp"] = LIVE.stamps([SUIVI, PLAN])  # on restaure l'ancien fichier
    return res


DIST = HERE / "frontend" / "dist"   # interface React compilée (npm run build)
if (DIST / "assets").exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/")
def index():
    f = DIST / "index.html"
    return FileResponse(f if f.exists() else HERE / "static" / "dashboard.html")


@app.get("/chat")
def chat_page():
    return FileResponse(HERE / "static" / "chat.html")
