# Rencontres

Une rencontre, c'est deux joueurs qui se sont vus en vrai. Elle donne 50 XP au compagnon de chacun (pour les 5 premières rencontres du jour de chaque joueur) et fait avancer les tâches `meet` de leurs quêtes. Les règles complètes sont dans [les règles du jeu](../regles-du-jeu.md#rencontres). Côté app, deux routes ; la rencontre à la borne, elle, se fait toute seule sur `POST /me/passages` ([bornes.md](bornes.md)).

## `GET /me/encounters/qr`

Donne le QR de rencontre du joueur, à afficher pour que l'autre le scanne. Il ne vaut que 60 secondes : l'app en redemande un avant `expires_at`. Un QR de rencontre ne sert pas à ajouter un ami, et un QR d'ami ne prouve pas une rencontre.

Réponse **200** :

```json
{ "token": "eyJpdiI6...", "expires_at": "2026-12-08T15:01:00+01:00" }
```

Erreur : **409** si le profil n'est pas rempli.

Limite : 30 requêtes par minute.

## `POST /me/encounters`

Valide une rencontre avec le joueur dont on a scanné le QR.

| Champ | Règle |
| ----- | ----- |
| `token` | obligatoire, le texte lu dans le QR de l'autre joueur |
| `latitude`, `longitude` | facultatifs, mais l'un ne va pas sans l'autre : la position du téléphone au moment du scan |
| `accuracy_m` | facultatif, la précision de cette position en mètres |
| `mocked` | facultatif, vrai si Android signale une position simulée |
| `recorded_at` | facultatif, l'heure de la position (maintenant par défaut), au plus 5 minutes dans le futur |

Une capture du QR peut s'envoyer par message : le serveur recoupe donc les positions des deux joueurs. Il prend celle envoyée avec le scan, sinon la dernière reçue (`POST /me/position`), et chacune doit avoir moins de 10 minutes. Les deux doivent être à 100 m au plus l'une de l'autre, plus la précision du GPS de chacun, plafonnée à 50 m. La position envoyée passe par le même contrôle que `POST /me/position` : une position simulée bloque le joueur 24 h.

Réponse **201** pour une nouvelle rencontre, **200** si les deux joueurs se sont déjà rencontrés ce jour-là (elle ne compte qu'une fois) :

```json
{ "player": { "pseudo": "Lea" }, "met_at": "2026-12-08T15:00:00+01:00", "new": true, "reward_xp": 50, "companion": { "level": 2, "xp": 70, "...": "..." } }
```

`reward_xp` est l'XP que cette rencontre vient de donner au joueur qui a scanné : 0 si elle était déjà comptée, ou s'il a déjà eu ses 5 bonus du jour (`new` reste alors vrai). L'autre joueur a son propre compteur : il peut gagner le bonus quand même. `companion` est le compagnon à jour du joueur qui a scanné, au même format que dans `GET /me` (`null` s'il n'en a pas) ; celui de l'autre joueur est aussi à jour côté serveur.

Erreurs :
- **409** : profil non rempli ;
- **422** sur `token` : QR expiré ou illisible, QR d'ami, son propre QR, ou blocage entre les deux joueurs. Le message est toujours « Ce QR code n'est plus valable. Demande à l'autre joueur de l'afficher à nouveau. » : un joueur bloqué ne l'apprend pas ;
- **422** sur `position` :
  - pas de position récente, ou position à plus de 1 km près, du joueur qui scanne : « Ta position manque ou est trop imprécise : active ta localisation, puis scanne à nouveau. » ;
  - pas de position récente de l'autre : « Demande à {pseudo} d'ouvrir Scubanion avec sa localisation activée, puis scanne à nouveau. » ;
  - trop loin, position simulée ou joueur bloqué pour triche : « Vous semblez trop loin l'un de l'autre : rapprochez-vous, puis scanne à nouveau. ». Le même message pour les trois, pour que la triche ne se voie pas.

Limite : 20 requêtes par minute.
