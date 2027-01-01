# Position, carte et catalogue

L'app ne récupère que ce qui la concerne : ses quêtes (`GET /me/quests`, voir [quetes.md](quetes.md)), tous les lieux de la carte en une fois, et le catalogue des types, qu'elle garde en cache.

## `POST /me/position`

La dernière position connue du joueur. L'app l'envoie chaque minute quand elle a l'accès à la localisation. Elle sert à donner les quêtes ciblées sur une zone, et à l'anti-triche. Si cette position tombe dans le lieu d'une tâche de l'étape en cours d'une quête, la tâche est validée comme avec « Je suis sur place » (mêmes règles : anti téléportation, lieux distincts, position de moins de 24 h).

| Champ | Règle |
| ----- | ----- |
| `latitude`, `longitude` | obligatoires |
| `accuracy_m` | précision en mètres, facultative |
| `mocked` | booléen : vrai si Android signale une position simulée |
| `recorded_at` | facultatif (ISO 8601), l'heure de la mesure ; par défaut, l'heure de réception |

Réponse **204**, toujours, quoi que le serveur en conclue. Une seule position est gardée par joueur : chaque envoi remplace le précédent. Une position plus ancienne que celle gardée ne la remplace pas, mais passe quand même le contrôle anti téléportation. Limite : 10 envois par minute.

**Anti-téléportation.** Chaque nouvelle position est comparée à la précédente, y compris celle envoyée pour valider une tâche de lieu (`POST /me/quests/{id}/tasks/{taskId}`). Plus de 1 000 km/h sur plus de 5 km, ou une position simulée, et le joueur est bloqué 24 h sur les tâches de localisation uniquement. Une position annoncée à plus de 1 km près (`POSITION_MAX_ACCURACY_M`) est ignorée : elle ne bloque pas le joueur, ne remplace pas sa dernière position connue et ne valide aucun lieu. Une position simulée bloque toujours. Un nouveau signalement pendant le blocage le prolonge au lieu d'en créer un autre. Le blocage est silencieux : rien n'est affiché, ses validations de lieu échouent simplement. Les preuves (positions, distance, vitesse) sont gardées dans `quest_bans.evidence`.

## `GET /map`

Tous les lieux de la carte, en une seule réponse : ceux dont le type est affiché sur la carte (`on_map`) et qui sont actifs. La carte ne couvre que la région Provence-Alpes-Côte d'Azur, ce qui représente quelques milliers de lieux. L'app les charge une fois, puis déplace la carte, filtre et cherche elle-même, sans rappeler l'API à chaque mouvement.

```json
{
  "places": [
    { "id": 1, "name": "Colline du Château", "type": "point_of_interest", "latitude": 43.6953, "longitude": 7.2806, "radius_m": 150, "outline": null },
    { "id": 7, "name": "Forêt", "type": "forest", "latitude": 43.80, "longitude": 7.25, "radius_m": null, "outline": [[43.76, 7.24], [43.74, 7.26], [43.84, 7.26]] }
  ]
}
```

- `type` renvoie au `code` du catalogue des types de lieux, pour l'icône et la couleur.
- La réponse porte un en-tête `ETag` : renvoyé dans `If-None-Match`, il donne **304** sans corps tant qu'aucun lieu n'a changé.
- L'app garde la dernière réponse sur le téléphone : sans réseau, elle montre les lieux de la dernière connexion.

### D'où viennent les lieux

En plus des lieux créés à la main (ceux des quêtes, les partenaires), les parcs et points d'intérêt de la région viennent d'[OpenStreetMap](https://www.openstreetmap.org/copyright) (données sous licence ODbL, « © les contributeurs d'OpenStreetMap »).

- `php artisan lieux:telecharger-osm` interroge l'API Overpass (une requête par catégorie, avec de nouveaux essais si le serveur est occupé) et écrit `scubatana.backend/database/data/osm-paca.json`, versionné. Catégories gardées : parcs nommés (`leisure=park`), musées, points de vue, attractions (`tourism`), monuments, châteaux et mémoriaux (`historic`). Les arrêts de bus (plus de 24 000 en PACA) ne sont pas importés, pour garder le fichier léger.
- `OsmPlaceSeeder` (appelé par `DatabaseSeeder`) lit ce fichier sans aller sur le réseau et crée ou met à jour les lieux (`source = osm`, `external_id` = identifiant OpenStreetMap). Il ne touche pas à `active` : un lieu désactivé à la main le reste. Un lieu OSM à moins de 150 m d'un lieu du même type déjà créé à la main est ignoré, pour qu'un même parc ne compte pas deux fois dans une quête.
- Le rayon de validation d'un lieu OSM vient de la taille de son emprise, borné entre 40 et 300 m (`config/places.php`).

En production, le service `migrate` de `docker-compose.yml` lance ce seeder à chaque démarrage, après les migrations. Ne jamais lancer `db:seed` sans `--class` : `DatabaseSeeder` crée un compte de test.

## `GET /catalog/types`

Les types de lieux et de tâches actifs. Ce sont des données : on en ajoute sans mettre l'app à jour.

```json
{
  "place_types": [ { "code": "park", "label": "Parc", "icon": "tree", "color": "#4FA871", "on_map": true } ],
  "task_types": [ { "code": "steps", "label": "Marcher", "app_action": "auto" } ]
}
```

La réponse porte un en-tête `ETag`. L'app le garde et le renvoie dans `If-None-Match` : tant que rien n'a changé, le serveur répond **304** sans corps.
