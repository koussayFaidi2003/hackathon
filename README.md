# Agent IA marchés publics AFI — Étape 1 : données + moteur de règles

Cas d'usage 2 (hackathon Agentic). Cette étape construit la partie **sans IA** : les calculs
exacts que l'agent appellera comme des outils (il ne calcule jamais lui-même).

## Lancer
```bash
pip install openpyxl
python import_data.py --suivi as_.xlsx --plan plan_2026.xlsx --db marches.db --today 2026-11-28
python test_rules.py        # 9 tests du moteur
python verify_excel.py      # compare le moteur aux calculs de l'Excel AFI
python demo_alerts.py       # alertes + suivi d'exécution (fictif)
```

## Fichiers
| Fichier | Rôle |
|---|---|
| `rules_engine.py` | Seuils art. 50, délais (art. 72, 101-104, délai interne 15 j), J60/J90/J120, pénalités, analyse avancement/délai |
| `import_data.py` | Excel -> SQLite (`marches_suivi`, `plan_previsionnel`, `execution_demo`) |
| `verify_excel.py` | Preuve que le moteur reproduit l'Excel (8 règles, 100 % de concordance) |
| `test_rules.py` | Tests aux bornes (seuils, plafond 5 %, jours ouvrables, art. 104) |
| `demo_alerts.py` | Exemples de réponses de l'agent |

## Règles de conception (alignées sur le cahier des charges)
- Chaque résultat porte sa **source**, sa **catégorie** (réglementaire / contractuel / interne / indicatif) et sa **formule**.
- Le délai de 15 j pour l'évaluation est **interne**, jamais présenté comme légal.
- Unité (calendaire/ouvrable) non précisée dans la source : calcul calendaire + **hypothèse affichée**.
- Montant inconnu : l'agent **demande** le montant, il ne conclut jamais sur l'intitulé.
- `execution_demo` est **FICTIF** (`fictif=1`) : aucune donnée d'exécution n'existe dans les fichiers fournis.
- Seuils d'alerte d'avancement (0.90 / 0.70) : paramètres de pilotage, pas des règles légales.

## Points à confirmer
- Jours ouvrables ou calendaires pour les 15 jours (l'Excel utilise le calendaire).
- Bornes des seuils de l'art. 50 (considérées incluses) : vérifier la version consolidée du décret.
- Colonnes 30-37 de l'Excel (Conseil d'administration, contrat) : stockées brutes, à clarifier.

## Étape 2 : l'agent (Groq) + interface web
```bash
pip install -r requirements.txt
copy .env.example .env      # puis édite .env : GROQ_API_KEY, ALERT_EMAIL, ALERT_PHONE (format 21620123456)
python -m uvicorn agent:app --reload
# ouvrir http://127.0.0.1:8000  (Chrome ou Edge pour la voix)
```
- `agent.py` : API FastAPI, boucle LLM + outils (Groq `llama-3.3-70b-versatile`), mémoire par session, RAG (base juridique `KB`), détection de langue, alertes, dashboard.
- `static/index.html` : chat, dashboard temps réel (15 s), alertes avec actions (e-mail / WhatsApp / appel), lecture vocale avec surlignage des mots, dictée, mode sombre/clair/contraste, zoom du texte, responsive téléphone/tablette/PC.
