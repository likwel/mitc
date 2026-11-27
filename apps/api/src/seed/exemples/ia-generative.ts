import type { DomainExamples } from './format.js';

const raw = String.raw;

export const genaiExamples: DomainExamples = {
  BEGINNER: {
    1: {
      intro: 'Un prompt structuré à copier dans l’assistant de votre choix.',
      files: [
        [
          'prompt.txt',
          'text',
          raw`Contexte : je gère une boutique de vanille à Sambava.
Tâche : rédige un message pour annoncer la nouvelle récolte à nos clients fidèles.
Contraintes : 80 mots maximum, ton chaleureux, une seule invitation à commander.
Exemple de ton : « Bonne nouvelle, la récolte est arrivée ! »`,
        ],
      ],
      preview: [
        'texte',
        `Bonne nouvelle, la récolte est arrivée !
Notre vanille de Sambava vient d'être préparée avec soin : gousses souples,
parfum intense. Merci pour votre fidélité, vous en profitez en premier.
Passez votre commande cette semaine, nous avons hâte de vous lire.

(exemple de réponse : elle varie d'un essai à l'autre)`,
      ],
      explain: [
        'Le contexte dit qui écrit et à qui.',
        'Les contraintes fixent la longueur, le ton et l’action attendue.',
        'L’exemple de ton montre le style voulu.',
      ],
    },
  },
  INTERMEDIATE: {
    0: {
      intro: 'Un prompt réutilisable qui répond dans un format exploitable.',
      files: [
        [
          'prompt.txt',
          'text',
          raw`Classe le message placé entre <message> et </message>.
Réponds uniquement en JSON : {"categorie": "livraison|facture|autre", "urgent": true|false}

<message>{{texte}}</message>`,
        ],
        [
          'messages.csv',
          'csv',
          raw`texte;categorie_attendue;urgent_attendu
Mon colis n'est pas arrivé depuis 10 jours;livraison;true
Pouvez-vous me renvoyer la facture de mars ?;facture;false`,
        ],
      ],
      preview: [
        'texte',
        `Entrée : Mon colis n'est pas arrivé depuis 10 jours
Sortie : {"categorie": "livraison", "urgent": true}

Entrée : Pouvez-vous me renvoyer la facture de mars ?
Sortie : {"categorie": "facture", "urgent": false}`,
      ],
      explain: [
        '{{texte}} est remplacé par chaque message.',
        'Les balises séparent la consigne de la donnée.',
        'messages.csv sert à vérifier les réponses.',
      ],
    },
    3: {
      intro: 'Recevoir un webhook sur son poste.',
      files: [
        [
          'recevoir.py',
          'python',
          raw`import json
from http.server import BaseHTTPRequestHandler, HTTPServer

class Webhook(BaseHTTPRequestHandler):
    def do_POST(self):
        taille = int(self.headers.get("Content-Length", 0))
        commande = json.loads(self.rfile.read(taille))
        print("Commande", commande["commande"], "-", commande["montant"], "Ar")
        self.send_response(204)
        self.end_headers()

HTTPServer(("127.0.0.1", 8080), Webhook).serve_forever()`,
        ],
        ['commande.json', 'json', raw`{"commande": 1042, "montant": 45000}`],
      ],
      preview: [
        'texte',
        `$ python recevoir.py
(dans un autre terminal)
$ curl -X POST http://127.0.0.1:8080 -d @commande.json
Commande 1042 - 45000 Ar`,
      ],
      explain: [
        'Le serveur attend les envois au lieu d’interroger sans cesse.',
        '204 confirme la réception sans contenu.',
        'En production, vérifiez la signature de l’expéditeur.',
      ],
    },
  },
  ADVANCED: {
    0: {
      intro: 'Appeler un modèle par son API (une clé est nécessaire).',
      files: [
        [
          'resume.py',
          'python',
          raw`import os
from anthropic import Anthropic

client = Anthropic()  # lit la variable d'environnement ANTHROPIC_API_KEY
reponse = client.messages.create(
    model=os.environ["MODELE"],
    max_tokens=300,
    messages=[{"role": "user", "content": "Résume en une phrase : livraison rapide, mais carton abîmé."}],
)
print(reponse.content[0].text)
print("Tokens :", reponse.usage.input_tokens, "+", reponse.usage.output_tokens)`,
        ],
      ],
      preview: [
        'texte',
        `$ pip install anthropic
$ export ANTHROPIC_API_KEY=...  MODELE=<identifiant du modèle>
$ python resume.py
Le client apprécie la rapidité de livraison mais signale un carton endommagé.
Tokens : 31 + 24
(exemple de réponse)`,
      ],
      explain: [
        'La clé reste dans l’environnement, jamais dans le code.',
        'max_tokens borne la longueur et le coût.',
        'usage indique les tokens facturés.',
      ],
    },
    1: {
      intro: 'La mécanique d’un RAG, avec une recherche simplifiée et sans API.',
      files: [
        [
          'rag.py',
          'python',
          raw`import re

documents = {
    "Remboursement": "Le remboursement est effectué sous 14 jours après le retour.",
    "Livraison": "La livraison à Antananarivo prend deux jours.",
    "Horaires": "La boutique ouvre du lundi au samedi.",
}

def mots(texte):
    return set(re.findall(r"\w{4,}", texte.lower()))

question = "Sous combien de jours arrive le remboursement ?"
titre = max(documents, key=lambda t: len(mots(question) & mots(t + " " + documents[t])))
print("Passage retrouvé :", titre)
print("Prompt envoyé au modèle :")
print("Réponds avec ce passage : " + documents[titre])
print("Question : " + question)`,
        ],
      ],
      preview: [
        'texte',
        `$ python rag.py
Passage retrouvé : Remboursement
Prompt envoyé au modèle :
Réponds avec ce passage : Le remboursement est effectué sous 14 jours après le retour.
Question : Sous combien de jours arrive le remboursement ?`,
      ],
      explain: [
        'La recherche choisit le document partageant le plus de mots avec la question.',
        'Un vrai système compare des embeddings et plusieurs passages.',
        'Seul le passage utile est transmis au modèle.',
      ],
    },
    2: {
      intro: 'La boucle d’outils d’un agent : le modèle demande, votre programme exécute.',
      files: [
        [
          'agent.py',
          'python',
          raw`import json

OUTILS = {"stock_produit": lambda code: {"code": code, "stock": 3}}

# Demande telle qu'un modèle la formulerait (simulée ici).
demande = {"outil": "stock_produit", "arguments": {"code": "VAN-01"}}

if demande["outil"] not in OUTILS:
    raise SystemExit("Outil non autorisé")
resultat = OUTILS[demande["outil"]](**demande["arguments"])
print("Résultat renvoyé au modèle :", json.dumps(resultat))
if resultat["stock"] < 5:
    print("Brouillon de commande préparé, en attente de validation humaine")`,
        ],
      ],
      preview: [
        'texte',
        `$ python agent.py
Résultat renvoyé au modèle : {"code": "VAN-01", "stock": 3}
Brouillon de commande préparé, en attente de validation humaine`,
      ],
      explain: [
        'Seuls les outils listés peuvent être exécutés.',
        'Le résultat revient au modèle pour décider de la suite.',
        'L’action engageante attend une validation.',
      ],
    },
    3: {
      intro: 'Mesurer une application sur un jeu de référence.',
      files: [
        [
          'evaluation.py',
          'python',
          raw`def application(question):
    """Remplacez par l'appel à votre application."""
    reponses = {"délai": "14 jours", "ville": "Antananarivo"}
    return next((r for mot, r in reponses.items() if mot in question), "je ne sais pas")

jeu = [
    {"question": "Quel est le délai de remboursement ?", "attendu": "14 jours"},
    {"question": "Dans quelle ville est la boutique ?", "attendu": "Antananarivo"},
    {"question": "Quel est le tarif ?", "attendu": "12 000 Ar"},
]
for cas in jeu:
    cas["ok"] = cas["attendu"].lower() in application(cas["question"]).lower()
    print("OK    " if cas["ok"] else "ÉCHEC ", cas["question"])
print(f"Score : {sum(c['ok'] for c in jeu)}/{len(jeu)}")`,
        ],
      ],
      preview: [
        'texte',
        `$ python evaluation.py
OK     Quel est le délai de remboursement ?
OK     Dans quelle ville est la boutique ?
ÉCHEC  Quel est le tarif ?
Score : 2/3`,
      ],
      explain: [
        'Le même jeu sert à comparer toutes les versions.',
        'Chaque échec désigne un cas à corriger.',
        'Ici, l’application ne connaît pas le tarif.',
      ],
    },
  },
  EXPERT: {
    1: {
      intro: 'Préparer et contrôler des exemples d’ajustement fin.',
      files: [
        [
          'exemples.jsonl',
          'json',
          raw`{"messages": [{"role": "user", "content": "Colis non reçu depuis 10 jours"}, {"role": "assistant", "content": "{\"categorie\": \"livraison\", \"urgent\": true}"}]}
{"messages": [{"role": "user", "content": "Copie de la facture de mars ?"}, {"role": "assistant", "content": "{\"categorie\": \"facture\", \"urgent\": false}"}]}`,
        ],
        [
          'verifier.py',
          'python',
          raw`import json
from collections import Counter

categories = Counter()
for numero, ligne in enumerate(open("exemples.jsonl", encoding="utf-8"), 1):
    reponse = json.loads(ligne)["messages"][-1]["content"]
    categories[json.loads(reponse)["categorie"]] += 1
print(numero, "exemples valides")
print(dict(categories))`,
        ],
      ],
      preview: [
        'texte',
        `$ python verifier.py
2 exemples valides
{'livraison': 1, 'facture': 1}`,
      ],
      explain: [
        'Chaque ligne est une conversation complète.',
        'La réponse attendue est elle-même un JSON valide.',
        'Le compte par catégorie révèle un jeu déséquilibré.',
      ],
    },
  },
};
