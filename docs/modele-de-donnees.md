# Modèle de données

Ce document décrit les tables en place dans la base MariaDB. Le schéma est géré par les migrations Laravel (`scubatana.backend/database/migrations`) : c'est la seule source de vérité, ce document en est le résumé. Les besoins d'origine sont au § 5.4 du [cahier des charges](cahier-des-charges.md) ; la conception des quêtes suit la proposition d'Evan sur la PR #10.

## Vue d'ensemble

```mermaid
erDiagram
    place_types ||--o{ places : "type"
    places ||--o{ place_points : "contour"
    places |o--o{ terminals : "accueille"
    terminals ||--o{ passages : "enregistre"
    events ||--o{ event_terminal : "bornes concernées"
    terminals ||--o{ event_terminal : "concernée par"
    accessories |o--o{ events : "accessoire de saison"
    events ||--o{ event_passage : "a récompensé"
    passages ||--o{ event_passage : "bonus reçus"
    accessories |o--o{ event_passage : "accessoire donné"
    task_types ||--o{ quest_tasks : "type"
    quests ||--o{ quest_tasks : "étapes et tâches"
    places |o--o{ quest_tasks : "lieu visé"
    place_types |o--o{ quest_tasks : "type de lieu visé"
    places |o--o{ quests : "zone de ciblage"
    users ||--o{ user_quests : "reçoit"
    quests ||--o{ user_quests : "donnée à"
    user_quests ||--o{ user_quest_tasks : "avancement"
    quest_tasks ||--o{ user_quest_tasks : "suivie par"
    user_quest_tasks ||--o{ user_quest_task_places : "lieux validés"
    places ||--o{ user_quest_task_places : "validé par"
    quests ||--o{ quest_rewards : "récompenses"
    quest_tasks |o--o{ quest_rewards : "récompense de tâche"
    accessories |o--o{ quest_rewards : "accessoire donné"
    user_quests ||--o{ user_rewards : "gagne"
    quest_rewards ||--o{ user_rewards : "gagnée par"
    users ||--o{ user_accessories : "débloque"
    accessories ||--o{ user_accessories : "débloqué par"
    users ||--o| user_positions : "dernière position"
    users ||--o{ quest_bans : "blocages"
    users ||--o| companions : "possède"
    users ||--o{ activities : "marche"
    users ||--o{ friendships : "ajoute"
    users ||--o{ cheers : "envoie un coup de patte"
    friendships ||--o{ messages : "contient"
    users ||--o{ messages : "écrit"
    users ||--o{ passages : "passe à"
    users ||--o{ encounters : "rencontre"
    users ||--o{ blocks : "bloque un joueur"
    users ||--o{ reports : "signale un joueur"
```

Tables antérieures, non redessinées : `users` (avec `friend_code`, code d'invitation unique de 8 caractères, et les réglages de partage avec les amis `share_steps` et `share_streak`, vrais par défaut : voir [fonctionnalites-sociales.md § 2](fonctionnalites-sociales.md#2-ce-que-chacun-partage)), `companions`, `activities` (les pas d'un jour, par téléphone), et les tables techniques `login_codes`, `personal_access_tokens`, `sessions`, `cache`, `jobs`.

## Catalogue : ce qui se configure

Les types, les textes, les conditions, les lieux et les bornes sont des **données** : on en ajoute ou on en change sans livrer l'app ni écrire de migration.

| Table | Rôle | Points notables |
| ----- | ---- | --------------- |
| `place_types` | Les types de lieux | `code`, `label`, `icon`, `color`, `on_map` (affiché sur la carte ou non), `active`. Livrés avec : `park`, `point_of_interest`, `partner`, `bus_stop`, et `zone` (non affiché, sert au ciblage). |
| `places` | Un lieu ponctuel ou une grande zone | `latitude` et `longitude` (point de référence), `radius_m` pour un lieu ponctuel (enregistré à la création, 100 m si rien n'est donné, pour qu'un changement de la valeur par défaut ne change pas les lieux existants ; vidé quand on trace un contour), rectangle englobant (`min_lat`, `max_lat`, `min_lng`, `max_lng`) toujours renseigné : calculé depuis le rayon pour un lieu ponctuel, depuis le contour pour une zone. C'est lui que la carte et la validation interrogent. `attributes` (JSON libre), `source` et `external_id` pour les imports (unique ensemble), `synced_at`, `active`. |
| `place_points` | Le contour d'une grande zone | Les sommets dans l'ordre (`position`) : 4 pour un carré, autant qu'il faut pour une forêt. |
| `terminals` | Les bornes IoT installées sur le terrain | `code` (identifiant MQTT et NFC, unique sur 32 car.), `name`, `secret` (secret HMAC-SHA256 chiffré au repos par Laravel et masqué des réponses JSON), `place_id` (lieu rattaché, mis à `null` si le lieu est retiré), `accessory_id` (accessoire à gagner à cette borne, facultatif), `status` (`online` ou `offline`), `firmware`, `last_seen_at` (dernier signal de vie MQTT reçu ; `Terminal::isOnline()` vérifie aussi sa fraîcheur). |
| `events` | Les événements limités dans le temps (BOR-05) | `name` (40 car., affiché sur l'écran de la borne), `description`, `starts_at` (inclus) et `ends_at` (exclu), `bonus_xp` (XP ajoutée au passage récompensé, 0 par défaut), `accessory_id` (accessoire de saison, facultatif, `earnable`), `all_terminals` (toutes les bornes, y compris les futures), `active`. Refusé s'il finit avant de commencer, s'il ne donne ni XP ni accessoire, ou si l'accessoire n'est pas `earnable` (modèle `Event`). |
| `event_terminal` | Les bornes concernées par un événement | `event_id` et `terminal_id`, clé primaire sur les deux. Ignorée quand `events.all_terminals` est vrai. |
| `task_types` | Les types de tâches | `code`, `label`, `app_action`, `params_schema` (forme attendue des paramètres), `active`. |
| `accessories` | Les accessoires du compagnon | `code`, `label`, `category` (une des catégories de `config/companion.php`), `image` (le dessin SVG, 100 × 100), `earnable` (se gagne par une récompense), `active`. Un accessoire ajouté ici apparaît dans l'app sans livraison. |
| `quests` | Les quêtes | `name`, `description`, `icon`, attribution (`auto_assign`, `target_ambition`, `target_zone_id`), `repeat` (`once`, `daily`, `weekly`), `starts_at`, `ends_at`, `status` (`draft`, `published`, `archived`). |
| `quest_tasks` | Les tâches d'une quête, rangées par étape | `step`, `position`, `task_type_id`, `description`, `target`, lieu visé (`place_id`) ou type de lieu visé (`place_type_id`), `params` (JSON). Plusieurs tâches partagent le même `step` : il faut toutes les finir pour débloquer l'étape suivante. |
| `quest_rewards` | Les récompenses d'une quête | `xp` et/ou `accessory_id`. Rattachée à une tâche (`quest_task_id`), à une étape (`step`) ou, sans l'un ni l'autre, à la fin de la quête. Une quête peut en avoir plusieurs à chaque niveau. Refusée si elle ne peut jamais être gagnée : étape qui n'existe pas, accessoire qui n'est pas `earnable`, ou ni XP ni accessoire. |

**`app_action`.** L'app ne connaît que six actions : `auto` (le serveur fait avancer seul, comme les pas), `checkin` (le joueur envoie sa position), `scan` (il scanne un code), `answer` (il répond à un quiz), `meet` (il croise un joueur), `photo` (il prend une photo dans un lieu, seule sa position est envoyée). Un nouveau type de tâche qui réutilise une de ces actions ne demande aucune mise à jour de l'app. Livrés avec : `steps` (auto), `visit_place` et `visit_place_type` (checkin), `scan_code` (scan), `quiz` (answer), `meet_player` (meet), `photo_place` et `photo_place_type` (photo).

**Lieu ponctuel ou zone.** Un lieu sans points se valide par son rayon (`radius_m`) ; un lieu avec points se valide par « dedans ou dehors » du contour, après un premier filtre sur le rectangle englobant. La précision du GPS élargit la zone, au plus de 50 m (`config/places.php`), pour qu'une précision absurde ne valide pas un lieu lointain. C'est `Place::contains()`.

## Côté joueur

| Table | Rôle | Points notables |
| ----- | ---- | --------------- |
| `user_quests` | Une quête donnée à un joueur pour une période | `period` vaut `once`, un jour (`2026-10-13`) ou une semaine ISO (`2026-W42`) ; unique par joueur, quête et période. `current_step`, `source` (`rule` pour une attribution automatique, `manual` pour un admin), `assigned_at`, `expires_at` (le plus tôt entre la fin de la quête et la fin de la période), `completed_at`, `failed_at`. |
| `user_quest_tasks` | L'avancement d'une tâche | `value`, `baseline` (la valeur de départ au déblocage de l'étape, par exemple le total de pas du joueur à ce moment), `completed_at`. |
| `user_quest_task_places` | Les lieux déjà validés pour une tâche | Unique par tâche et lieu : « passe par 3 arrêts de bus » demande 3 arrêts différents. |
| `user_rewards` | Les récompenses gagnées | `xp` et `accessory_id` recopiés au moment du gain, `earned_at`, `claimed_at` (rempli quand le joueur appuie sur « Récupérer »). Unique par quête du joueur et récompense : une récompense ne se gagne qu'une fois. |
| `user_accessories` | Les accessoires débloqués | `accessory_id`, `quest_id` (la quête qui l'a donné, vide pour un passage en borne, un événement ou un palier de série de coups de patte), `unlocked_at`. Unique par joueur et accessoire. |
| `user_positions` | La dernière position connue | Une seule ligne par joueur, remplacée à chaque nouvelle position : `latitude`, `longitude`, `accuracy_m`, `mocked` (position simulée signalée par Android), `recorded_at`. |
| `quest_bans` | Les blocages sur les tâches de localisation | `reason`, `evidence` (JSON), `starts_at`, `ends_at`. |
| `friendships` | Les demandes et liens d'amitié (APP-07) | `user_id` (demandeur) et `friend_id` (invité), `status` (`pending` ou `accepted`), `accepted_at`. Unique sur `(user_id, friend_id)` et consulté dans les deux sens par `Friendship::between()`. |
| `cheers` | Les coups de patte entre amis (§ 3.2 des fonctionnalités sociales) | `user_id` (celui qui l'envoie), `friend_id` (l'ami qui le reçoit), `day` (le jour, heure de Paris). Unique sur `(user_id, friend_id, day)` : un par jour et par ami, même avec deux requêtes simultanées. Index sur `(friend_id, day)` pour retrouver ceux reçus dans la journée. |
| `messages` | Les messages entre amis (APP-11) | `friendship_id` (l'amitié, donc la conversation), `sender_id` (l'expéditeur ; le destinataire est l'autre ami), `body` (texte brut, 500 caractères), `read_at` (vide tant que le destinataire ne l'a pas lu). Le modèle `Message` refuse un expéditeur qui n'est pas l'un des deux amis. Index sur `(friendship_id, created_at)` pour lire la conversation dans l'ordre. Les coups de patte affichés dans la conversation restent dans `cheers`. Règles dans [api/messages.md](api/messages.md). |
| `passages` | Les passages validés en borne (BOR-02, BCK-04) | `terminal_id`, `user_id`, `token_hash` (empreinte SHA-256 unique du jeton NFC pour empêcher tout rejeu), `scanned_at`, `reward_xp` (l'XP gagnée, bonus des événements compris ; 0 si le joueur est déjà passé sur cette borne le même jour), `accessory_id` (l'accessoire débloqué par ce passage, sinon `null`). |
| `event_passage` | Ce que chaque événement a donné à un passage (BOR-05) | `passage_id`, `event_id`, `bonus_xp` (la part de `passages.reward_xp` venue de cet événement), `accessory_id` (l'accessoire de l'événement débloqué par ce passage, sinon `null`). Unique par passage et événement ; une ligne seulement si l'événement a donné quelque chose. Garde ce qui a été donné même si l'événement change ensuite. |
| `encounters` | Deux joueurs qui se sont croisés (APP-08) | Voir ci-dessous. |
| `blocks` | Un joueur qui en bloque un autre (APP-07) | `user_id` (celui qui bloque), `blocked_id` (le joueur bloqué). Unique par paire ; le modèle `Block` refuse qu'un joueur se bloque lui-même. `Block::between($a, $b)` trouve un blocage dans un sens ou dans l'autre. À ne pas confondre avec `quest_bans`, l'anti-triche. Règles dans [api/securite.md](api/securite.md). |
| `reports` | Un joueur qui en signale un autre (APP-07) | `user_id` (celui qui signale), `reported_id` (le joueur signalé), `reported_pseudo` (son pseudo au moment du signalement), `reason` (`pseudo`, `behavior`, `other` : enum `ReportReason`), `comment` (facultatif, 500 caractères), `message_body` (copie du message signalé, sinon `null`), `status` (`pending` puis `reviewed` : enum `ReportStatus`). Pas d'unicité : un joueur peut être signalé plusieurs fois. Le modèle `Report` refuse qu'un joueur se signale lui-même ; `Report::pending()` liste ceux à examiner. |

## Règles garanties par la base et les modèles

- **Rien d'utilisé ne disparaît.** Une quête, une tâche, une récompense, un lieu, un type, un accessoire ou un événement déjà utilisés ne peuvent pas être supprimés : clés étrangères en `restrict`. Une quête sans joueur se supprime seulement après ses récompenses et ses tâches, pour qu'un clic n'efface pas 40 tâches d'un coup. Un accessoire qu'on ne veut plus proposer, ou un événement qu'on veut arrêter, passe en `active = false`.
- **Une quête commencée ne change plus de structure.** Dès qu'un joueur l'a reçue, seuls son nom, sa description, son icône et son statut (pour l'archiver) peuvent changer, et pour ses tâches seule la description. Ajouter, retirer ou modifier une tâche ou une récompense lève une erreur (`Quest`, `QuestTask` et `QuestReward`).
- **Supprimer un compte efface tout ce qui le concerne** : ses quêtes, leur avancement, ses récompenses, ses accessoires, sa position, ses blocages anti-triche, ses amitiés, ses coups de patte envoyés et reçus, ses conversations, ses passages et ce que les événements leur ont donné, ses rencontres, ainsi que les blocages entre joueurs dans les deux sens (en cascade). **Seule exception : les signalements** (`reports`). Pour la modération, ils restent : `user_id` et `reported_id` passent à `null` (`nullOnDelete`), et `reported_pseudo` garde le nom du joueur signalé.
- **Une conversation ne survit pas à l'amitié.** Les messages sont rattachés à `friendships` en cascade : retirer un ami, le bloquer ou supprimer un compte les efface pour les deux joueurs. Seul le texte d'un message signalé reste, copié dans `reports.message_body`.
- **Un blocage anti-triche (`quest_bans`) ne gêne que la localisation.** `User::isBannedFromLocationTasks()` dit si un blocage est en cours.

## Rencontres

`encounters` garde une ligne par paire, toujours dans le même ordre : le modèle `Encounter` range le plus petit identifiant dans `user_id`, le plus grand dans `other_user_id`, et refuse qu'un joueur se rencontre lui-même. `Encounter::involving($joueur)` retrouve les rencontres d'un joueur des deux côtés, et `Encounter::between($a, $b)` celles d'une paire, dans n'importe quel ordre. Une paire n'a qu'une rencontre par jour (à l'heure de Paris).

Pour respecter la minimisation du RGPD, aucune coordonnée brute n'est gardée : `zone` contient un geohash de précision 6 (`Geo::geohash()`), soit une case d'environ 1,2 km sur 0,6 km : le milieu des deux positions pour un QR, le lieu de la borne pour un passage. Cette zone est effacée au bout de 30 jours par la commande quotidienne `rencontres:oublier-zones` ; la ligne reste, car les tâches `meet` comptent les rencontres. `validated_at` est renseigné une fois la rencontre recoupée côté serveur.

`user_reward_xp` et `other_reward_xp` gardent l'XP donnée au joueur de `user_id` et à celui de `other_user_id` : 0 pour les rencontres d'avant le bonus, ou pour un joueur qui avait déjà atteint sa limite du jour.

## Pour plus tard

Photos, import automatique des arrêts de bus et des zones (GTFS, OpenStreetMap), interface admin pour créer les quêtes, rôle admin en base, table des sponsors, consentements. Restent aussi à modéliser : partenaires et équipes.
