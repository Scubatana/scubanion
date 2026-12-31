# Messages

Deux amis s'écrivent en texte libre (APP-11, [fonctionnalites-sociales.md](../fonctionnalites-sociales.md) § 8). Leur conversation montre aussi leurs coups de patte, mêlés aux messages dans l'ordre où ils ont été envoyés.

Il y a **une conversation par amitié** : dans les routes ci-dessous, `{id}` est l'identifiant de l'amitié, le même que dans `GET /me/friends` ([amis.md](amis.md)). Elle s'ouvre toute seule quand deux joueurs deviennent amis, et disparaît avec l'amitié : retirer un ami, le bloquer ou supprimer son compte efface les messages pour les deux, définitivement.

## Élément d'une conversation

```json
{ "type": "message", "id": 48, "mine": false, "body": "On va au parc ?", "sent_at": "2026-12-31T18:24:00+01:00" }
```

```json
{ "type": "cheer", "id": 7, "mine": true, "sent_at": "2026-12-31T18:20:00+01:00" }
```

- `type` : `message`, ou `cheer` pour un coup de patte, qui n'a pas de `body`.
- `id` : identifiant du message ou du coup de patte. Les deux viennent de tables différentes et **peuvent avoir le même numéro** : l'app les distingue avec `type` et `id`.
- `mine` : vrai si le joueur connecté l'a envoyé.
- `body` : texte brut, à afficher tel quel, jamais comme du HTML.

L'expéditeur ne sait pas si son message a été lu : l'API ne le dit pas.

## Erreurs communes

Pour les trois routes `/me/conversations/{id}…` :

- **404** si la conversation n'existe pas ou plus, si le joueur n'en fait pas partie, ou si l'un des deux a bloqué l'autre. La réponse est la même dans tous les cas, pour ne pas révéler un blocage ([securite.md](securite.md)).
- **409** si le lien n'est encore qu'une invitation.

Les limites ci-dessous sont comptées à part des autres routes : recharger une conversation ne consomme pas le quota de l'envoi de position, par exemple.

## `GET /me/conversations`

Tous les amis du joueur, la conversation la plus récente en premier. Les amis sans échange sont à la fin, pour pouvoir commencer à leur écrire.

```json
{
  "unread": 2,
  "conversations": [
    {
      "id": 12,
      "unread": 2,
      "player": {
        "id": 3,
        "pseudo": "Yanis",
        "companion": { "name": "Bulle", "species": "dog", "color": "sand", "accessories": ["cap"], "level": 3 }
      },
      "last": { "type": "message", "id": 48, "mine": false, "body": "On va au parc ?", "sent_at": "2026-12-31T18:24:00+01:00" }
    }
  ]
}
```

- `unread` : messages reçus et pas encore lus, au total puis par conversation. Les coups de patte ne comptent pas.
- `player` : l'ami. `companion` vaut `null` s'il n'en a pas encore.
- `last` : le dernier élément de la conversation, ou `null`.
- Limite : 60 par minute et par joueur, puis **429**.

## `GET /me/conversations/{id}`

Les 30 derniers éléments de la conversation, du plus ancien au plus récent.

| Paramètre | Règle |
| --------- | ----- |
| `before` | facultatif. La valeur `before` de la réponse précédente, telle quelle, pour obtenir les éléments plus anciens. |

```json
{ "items": ["..."], "before": "20261231182400-1-48" }
```

- `before` : à renvoyer pour charger la suite, ou `null` au début de la conversation. L'app ne doit pas l'interpréter.
- Les coups de patte échangés pendant une amitié précédente n'apparaissent pas.
- Lire la conversation ne marque rien comme lu : voir `POST /me/conversations/{id}/read`.
- **422** sur `before` : curseur invalide.
- Limite : 60 par minute et par joueur, puis **429**.

Côté app, la conversation ouverte est rechargée 5 secondes après chaque réponse, sans `before`, et seulement tant qu'elle est affichée à l'écran.

## `POST /me/conversations/{id}/messages`

Envoie un message. Réponse **201** : l'élément créé.

| Champ | Règle |
| ----- | ----- |
| `body` | obligatoire. 500 caractères au plus. Les espaces autour sont retirés ; un message vide est refusé. |

- **422** sur `body` : absent, vide ou trop long.
- Limite : 20 messages par minute et par joueur, toutes conversations confondues, puis **429**.

## `POST /me/conversations/{id}/read`

Marque comme lus les messages reçus dans cette conversation, jusqu'à celui indiqué compris.

| Champ | Règle |
| ----- | ----- |
| `up_to` | obligatoire. Identifiant du dernier message affiché. |

```json
{ "unread": 0 }
```

- `unread` : les messages reçus qui restent non lus dans cette conversation. Un message arrivé après `up_to` le reste.
- **422** sur `up_to` : absent, ou autre chose qu'un nombre entier positif.
- Limite : 60 par minute et par joueur, puis **429**.

## Signaler un message

`POST /me/reports` avec `message_id` : voir [securite.md](securite.md#post-mereports).
