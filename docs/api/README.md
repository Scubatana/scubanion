# API de Scubanion

Ce dossier est le contrat entre l'API (`scubatana.backend`) et l'app (`scubatana.frontend`) : chaque route, ce qu'elle attend et ce qu'elle renvoie. Une PR qui ajoute ou change une route met à jour le fichier de son domaine dans le même dossier, un fichier par domaine.

## Conventions

- **Adresse** : `{API}/api/...`. En dev, `{API}` vaut `http://localhost:8000` ; en prod, l'adresse du serveur. Dans l'app, elle vient de `NUXT_PUBLIC_API_URL`.
- **Format** : JSON dans les deux sens. Envoyer `Accept: application/json` (et `Content-Type: application/json` avec un corps).
- **Authentification** : toutes les routes sauf `POST /auth/code` et `POST /auth/verify` demandent le jeton obtenu à la connexion, dans l'en-tête `Authorization: Bearer <jeton>`. Un jeton n'expire pas, mais il est révoqué à la déconnexion et quand le joueur se connecte sur un autre téléphone.
- **Dates** : jour au format `AAAA-MM-JJ`, mois au format `AAAA-MM`, à l'heure de Paris.

## Erreurs

| Code | Quand | Corps |
| ---- | ----- | ----- |
| 401 | Jeton absent, invalide ou révoqué | `{"message": "Ta session a expiré. Reconnecte-toi."}` |
| 404 | Élément supprimé, inconnu ou qui appartient à un autre joueur | `{"message": "Cet élément n'existe plus ou n'est plus disponible."}` |
| 409 | Action impossible dans l'état actuel (ex. personnaliser un compagnon avant d'avoir un profil) | `{"message": "<texte affichable>"}` |
| 422 | Données refusées | `{"message": "...", "errors": {"<champ>": ["<texte affichable>"]}}` |
| 429 | Trop de requêtes. Chaque action a son propre compteur : atteindre la limite de l'une ne bloque pas les autres | `{"message": "Trop de tentatives. Réessaie dans un moment."}` |

Les erreurs du framework (401, 403, 404, 405, 429, 500) sont traduites dans `App\Support\FrameworkErrorMessage` : elles ne citent jamais le nom d'une classe ni la cause technique.

Les messages de `errors` sont en français et peuvent être affichés tels quels sous le champ concerné.

## Domaines

Un fichier par domaine dans ce dossier :

- [Connexion et compte](compte.md) : code par email, profil, joueur, suppression du compte.
- [Compagnon](compagnon.md) : apparence, progression et catalogue des accessoires.
- [Pas](pas.md) : envoi des pas, historique, objectif quotidien.
- [Quêtes](quetes.md) : position du joueur, liste des quêtes, validation des tâches, récupération des récompenses.
- [Carte](carte.md) : lieux et bornes dans un rectangle géographique, types de lieux.
- [Amis](amis.md) : code d'ami, demandes reçues et envoyées, activité des amis.
- [Messages](messages.md) : conversations entre amis, envoi, messages non lus.
- [Bornes](bornes.md) : validation d'un passage par jeton NFC signé, historique des passages.
- [Événements](evenements.md) : événements limités dans le temps (bonus d'XP, accessoire de saison) et leur création.
- [Sécurité entre joueurs](securite.md) : bloquer, débloquer et signaler un joueur.
- [Rencontres](rencontres.md) : QR de rencontre et validation d'une rencontre entre deux joueurs.

Chaque nouvelle fonctionnalité (rencontres, équipes…) ajoute son propre fichier dans ce dossier, pour que les PR en parallèle ne se gênent pas.
