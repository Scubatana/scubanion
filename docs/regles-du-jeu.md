# Règles du jeu

Les règles sont calculées côté serveur (BCK-03), pour qu'un téléphone modifié ne puisse pas les fausser. Ce document décrit celles qui sont en place ; il s'enrichira avec les quêtes, les rencontres et les bornes.

## Pas

- Chaque téléphone envoie le total de pas de chaque jour. Le total d'un jour est la somme des téléphones du joueur.
- Garde-fous contre la triche : au plus 12 000 pas par heure écoulée depuis le dernier envoi du joueur (tous téléphones confondus) et au plus 100 000 pas par jour (`config/steps.php`).
- Les pas des jours antérieurs à l'inscription ne comptent pas : un compte neuf ne peut pas gagner de niveaux avec un historique inventé.
- L'objectif du jour vaut 5 000 pas par défaut ; le joueur le règle entre 1 000 et 50 000.

## Progression du compagnon

Le compagnon est recalculé à chaque ouverture de l'accueil (`GET /api/me`), à chaque envoi de pas et à chaque changement d'objectif. Le calcul repart toujours de l'historique complet des pas : renvoyer deux fois les mêmes pas ne donne jamais deux fois l'XP, et changer l'objectif du jour corrige aussitôt le bonus.

| Valeur | Règle |
| ------ | ----- |
| XP | 1 XP pour 10 pas, plus 50 XP de bonus chaque jour où l'objectif est atteint, plus l'XP des récompenses de quête déjà récupérées (`user_rewards`), de chaque passage récompensé à une borne (`passages.reward_xp`, bonus des [événements](#événements) compris) et de chaque rencontre (`encounters.user_reward_xp` ou `other_reward_xp` selon le côté). |
| Niveau | Passer du niveau N au niveau N + 1 demande N × 1 000 XP : 1 000 XP pour le niveau 2, 2 000 de plus pour le niveau 3, etc. L'API renvoie l'XP gagnée dans le niveau en cours (`xp`) et celle qu'il faut pour passer au suivant (`xp_for_next_level`). |
| Humeur (0 à 100) | La part de l'objectif atteinte aujourd'hui ou hier, la meilleure des deux. Elle tombe à 0 après deux jours sans marcher, et remonte dès la première balade. |
| Santé (0 à 100) | La part moyenne de l'objectif atteinte sur les 7 jours précédant aujourd'hui. Elle reflète la régularité et bouge lentement. |

Les jours antérieurs à la création du compte comptent comme des jours où l'objectif est atteint : un nouveau compagnon commence au niveau 1, avec 0 XP, une humeur et une santé à 100.

Pour un objectif de 5 000 pas tenu chaque jour, le joueur gagne 550 XP par jour : niveau 2 au bout de 2 jours, niveau 3 au bout de 6, niveau 4 au bout de 11, niveau 5 au bout de 19.

Dans l'app, la bulle du compagnon change selon son état : une santé sous 40 passe en premier, puis l'humeur (70 et plus, de 30 à 69, moins de 30).

Le code est dans `scubatana.backend/app/Services/CompanionProgressService.php`, les tests dans `tests/Feature/Me/CompanionProgressTest.php` et `tests/Unit/Services/CompanionProgressServiceTest.php`.

## Quêtes

La conception suit la proposition d'Evan sur la PR #10.

**Attribution.** Au lancement de l'app (`GET /api/me/quests`), le serveur donne au joueur chaque quête publiée et en cours, attribuée automatiquement, dont il remplit les conditions : l'ambition visée (ou aucune), et la zone visée (ou aucune) qui contient sa dernière position connue. Un admin peut aussi donner une quête à un joueur précis (`php artisan quetes:donner {quête} {joueur}`). Il n'y a pas de prérequis : un joueur qui n'a pas droit à une quête ne la reçoit pas.

**Périodes.** Une quête `once` est donnée une fois. Une quête `daily` est redonnée chaque jour à minuit, une quête `weekly` chaque lundi (heure de Paris). Chaque période a sa propre ligne `user_quests`, qui expire à la fin de la période ou de la quête, la plus proche des deux.

**Étapes.** Une quête reçue est active tout de suite, et un joueur peut en avoir plusieurs à la fois. Il faut finir toutes les tâches de l'étape en cours pour débloquer la suivante ; le joueur ne voit jamais les étapes suivantes. Une quête expirée ou ratée disparaît de l'app, sauf s'il lui reste des récompenses à récupérer.

| Action | Comment la tâche avance |
| ------ | ----------------------- |
| `auto` (pas) | les pas comptent seulement depuis le déblocage de l'étape : le total du joueur à ce moment est gardé dans `baseline`. La tâche avance à chaque envoi de pas, sans attendre que le joueur ouvre ses quêtes |
| `checkin` | le joueur est dans le rayon du lieu (100 m par défaut) ou à l'intérieur de son contour, avec une marge égale à la précision du GPS, plafonnée à 50 m. Un lieu précis se valide en une visite. Pour un type de lieu, n'importe quel lieu actif de ce type convient, mais chaque lieu ne compte qu'une fois (« passe par 3 arrêts de bus » demande 3 arrêts différents). La tâche se valide toute seule dès qu'une position envoyée par l'app (chaque minute, app ouverte) tombe dans le lieu ; le bouton « Je suis sur place » reste là pour valider tout de suite |
| `photo` | le joueur prend une photo depuis l'app, dans le lieu ou dans un lieu du type demandé, avec les mêmes règles de distance qu'un `checkin`. Seul le bouton « Prendre la photo » valide la tâche : passer devant le lieu ne suffit pas. La photo ne quitte jamais le téléphone ; le serveur ne reçoit que la position au moment de la photo |
| `scan` | le code envoyé correspond, sans tenir compte de la casse ni des espaces ; il n'est jamais envoyé à l'app |
| `answer` | quiz : une question à la fois, dans l'ordre, un seul essai. Une erreur fait rater la quête. Les réponses ne sortent jamais du serveur |
| `meet` | chaque rencontre validée depuis le déblocage de l'étape compte |

**Hors ligne.** Une validation faite hors ligne est acceptée jusqu'à 24 h après, si la quête était encore en cours à ce moment-là. Une validation de lieu plus ancienne que la dernière position connue passe quand même le contrôle de vitesse, comparée à cette position.

**Récompenses.** Une récompense (`quest_rewards`) donne de l'XP, un accessoire, ou les deux. Elle se gagne à l'un de ces trois moments :

- en finissant une tâche (récompense rattachée à la tâche) ;
- en finissant toute une étape (récompense rattachée au numéro d'étape) ;
- en finissant la quête (récompense sans tâche ni étape).

Une récompense gagnée attend dans `user_rewards` jusqu'à ce que le joueur la récupère avec le bouton « Récupérer » : l'XP s'ajoute alors au compagnon et l'accessoire est débloqué. Une récompense déjà gagnée reste récupérable même si la quête est ensuite ratée ou expire. Les accessoires marqués `earnable` dans la table `accessories` sont verrouillés tant que le joueur ne les a pas débloqués.

**Anti-triche.** La position envoyée pour valider un lieu passe par le même contrôle que la position envoyée chaque minute : une vitesse impossible ou une position simulée bloque le joueur 24 h. Un joueur bloqué (`quest_bans`) échoue silencieusement aux tâches de localisation : rien ne lui est affiché, ses validations de lieu échouent simplement.

Une tâche de pas compte les pas reçus par le serveur après le déblocage de son étape. Pour que les pas faits app fermée ne comptent pas dans une quête attribuée à l'ouverture, l'app envoie d'abord ces pas, puis demande ses quêtes (au lancement comme au retour dans l'app).

**Limite connue (négligeable).** Des pas faits app ouverte juste avant un déblocage, mais pas encore envoyés à ce moment (synchro toutes les 20 secondes, ou téléphone sans réseau), comptent pour l'étape débloquée. Le corriger demanderait de dater les pas plus finement qu'au jour.

Le code est dans `app/Services/QuestEngine.php` (avancement), `QuestAssigner.php` (attribution) et `QuestPresenter.php` (ce qui est envoyé à l'app), les tests dans `tests/Feature/Quests/QuestEngineTest.php`.

## Bornes

Un passage à une borne rapporte 100 XP, une fois par jour et par borne, plus le bonus des [événements](#événements) en cours. Une borne peut aussi porter un accessoire : le joueur le gagne avec sa première récompense à cette borne, une seule fois, et le retrouve dans l'inventaire de son compagnon. Le jeton lu sur la borne prouve que quelqu'un était devant elle, mais pas que c'est le joueur qui l'envoie : un joueur sur place pourrait scanner plusieurs fois et donner les jetons à des amis restés chez eux. Pour une borne rattachée à un lieu, le serveur vérifie donc aussi la position du joueur. Il y a deux cas.

**L'app envoie la position du scan.** Elle doit tomber dans le lieu de la borne, avec la même marge que pour valider un lieu dans une quête : le rayon du lieu (100 m par défaut) ou son contour, plus la précision du GPS plafonnée à 50 m. Cette règle vaut pour une position qui date du scan : entre 5 minutes avant l'heure du jeton et 10 minutes après (la borne écrit son jeton jusqu'à 5 minutes avant sa lecture, plus 5 minutes de tolérance sur les horloges). Une position plus ancienne ou plus récente, par exemple un GPS qui a mis du temps à répondre, n'est pas refusée : elle compte comme une position reçue parmi les autres, et on applique la règle sans position ci-dessous. Une position simulée ne prouve rien, et bloque le joueur 24 h comme ailleurs.

**Un joueur bloqué** (position simulée ou téléportation, voir [Anti-triche](#quêtes)) ne valide aucun passage à une borne rattachée à un lieu pendant son blocage, avec ou sans position. Comme pour les quêtes, rien ne le lui indique : il reçoit le même refus que s'il était loin. La position envoyée avec un passage n'est enregistrée qu'une fois le jeton reconnu valable et pas encore utilisé : un jeton faux, expiré ou déjà servi ne modifie ni la position du joueur, ni ses blocages.

**L'app n'envoie pas de position** (localisation refusée, pas de signal), ou une position qui ne date pas du scan. Le serveur reprend la dernière position reçue du joueur (refusée si elle était simulée), et vérifie qu'il a pu aller de là jusqu'à la borne à 150 km/h au plus (`BORNE_MAX_TRAVEL_SPEED_KMH`). La borne écrit son jeton jusqu'à 5 minutes avant sa lecture (`BORNE_TOKEN_REFRESH_MINUTES`) : le serveur retient le moment de lecture le plus favorable au joueur. Un joueur dont on n'a jamais reçu de position est refusé : rien ne prouve qu'il est à la borne, il doit activer sa localisation et scanner à nouveau.

| Dernière position connue | Résultat |
| ------------------------ | -------- |
| aucune | refusé |
| à 1 km, 2 minutes avant le scan | accepté |
| à Paris pour une borne à Nice, 10 minutes avant | refusé |
| à Paris pour une borne à Nice, 6 heures avant | accepté : le trajet était possible |

Un refus ne consomme pas le jeton : le joueur peut le renvoyer avec sa localisation activée, ou une fois sur place. Il ne bloque pas le joueur. La borne n'affiche rien.

**Limites connues.** Une app modifiée peut envoyer n'importe quelle position, et un ami qui coupe sa localisation n'est arrêté que si sa dernière position le trahit. La vérification bloque surtout l'ami qui reçoit un jeton à l'autre bout de la ville ou du pays avec l'app normale. Une borne sans lieu n'est pas vérifiée.

Le code est dans `app/Services/PassageService.php`, les tests dans `tests/Feature/Bornes/PassageTest.php`.

## Rencontres

Une rencontre, c'est deux joueurs qui se sont vus en vrai. Elle rapporte 50 XP à chacun (`ENCOUNTER_REWARD_XP`) et fait avancer leurs tâches `meet`. Le Bluetooth n'est pas utilisé ([fonctionnalites-sociales.md](fonctionnalites-sociales.md) § 11) ; une rencontre se prouve de deux façons :

1. **QR de rencontre** : l'un affiche son QR (depuis une tâche `meet`, bouton « Valider une rencontre »), l'autre le scanne. Comme une capture du QR peut s'envoyer par message, le serveur recoupe les positions :
   - chaque joueur doit avoir une position de moins de 10 minutes : celle envoyée avec le scan, sinon la dernière reçue. L'app envoie la sienne dès l'ouverture de la feuille, pour que l'autre puisse la recouper ;
   - les deux positions doivent être à 100 m au plus l'une de l'autre, plus la précision du GPS de chacun, plafonnée à 50 m (soit 200 m au plus) ;
   - une position simulée bloque son auteur 24 h, et le refus est alors le même que « trop loin ».
2. **Passage à la même borne** à moins de 10 minutes d'écart : le serveur crée la rencontre tout seul en recevant le second passage. C'est l'heure du scan qui compte, pas celle de l'envoi : un passage hors ligne envoyé plus tard rencontre bien les joueurs passés au même moment. Une erreur dans la rencontre n'empêche jamais le passage.

Règles communes :
- une seule rencontre par paire et par jour, donc un seul bonus : se scanner plusieurs fois ne rapporte rien de plus ;
- chaque joueur touche le bonus pour ses 5 premières rencontres du jour (`ENCOUNTER_DAILY_REWARDS`). Les suivantes sont enregistrées et font avancer les tâches `meet`, sans XP. Le compte est propre à chacun : rencontrer un joueur qui a atteint sa limite rapporte quand même le bonus ;
- à une borne, le bonus s'ajoute à l'XP du passage : 100 XP pour le passage, plus 50 XP par joueur rencontré, dans la limite du jour ;
- l'XP donnée est gardée dans la rencontre : changer le bonus plus tard ne modifie pas les rencontres passées, et celles d'avant le bonus valent 0 XP ;
- un joueur bloqué pour triche ne rencontre personne, et rien ne le lui dit ;
- deux joueurs dont l'un a bloqué l'autre ne se rencontrent pas, et rien ne le leur dit ;
- le QR de rencontre est distinct du QR d'ami : l'un ne rend pas amis, l'autre ne prouve pas une rencontre ;
- seule une zone approximative est gardée (geohash de 6 caractères, environ 1,2 km sur 0,6 km), effacée au bout de 30 jours. La rencontre elle-même reste, car elle compte pour les tâches `meet` et pour l'XP.

**Limite connue.** Supprimer un compte efface ses rencontres (RGPD) : l'XP qu'elles avaient donnée à l'autre joueur disparaît aussi, soit jusqu'à 50 XP par rencontre.

## Événements

Un événement est limité dans le temps (BOR-05) : un bonus d'XP pour un week-end, un accessoire de saison, ou les deux. Il a une période, des bornes concernées (une liste, ou toutes les bornes) et sa récompense. Il se crée avec `php artisan evenements:creer` ([api/evenements.md](api/evenements.md#créer-un-événement)) et l'app l'annonce avec `GET /api/events`.

- **Quand il s'applique.** L'événement est actif, la borne est concernée, et l'heure du scan est dans sa période : le début est inclus, la fin exclue (un week-end va du samedi 00:00 au lundi 00:00). C'est l'heure du scan qui compte, celle écrite et signée par la borne dans le jeton, et non l'heure d'envoi : un scan fait hors ligne pendant l'événement compte, même envoyé après la fin ; un scan fait avant le début ne compte pas, même envoyé pendant.
- **Seul le passage récompensé en profite**, c'est-à-dire le premier du jour à cette borne. L'événement ne change pas la règle « une fois par jour et par borne » : rescanner ne cumule pas les bonus. Un passage refusé (position, jeton déjà utilisé) ne donne rien.
- **Bonus.** Le bonus de l'événement s'ajoute aux 100 XP du passage : avec +50, le passage rapporte 150 XP.
- **Accessoire.** Il est gagné au premier passage récompensé pendant l'événement, à n'importe quelle borne concernée, s'il est encore actif et que le joueur ne l'a pas déjà, quelle qu'en soit l'origine. Un même accessoire n'est jamais donné deux fois, même si la borne et l'événement le proposent tous les deux.
- **Plusieurs événements en même temps** se cumulent : leurs bonus s'additionnent et chacun donne son accessoire. Avec un événement à +50 et un autre à +30, le passage rapporte 100 + 50 + 30 = 180 XP.
- Le message de la borne et de l'app nomme les événements appliqués : « Bravo Lea ! +150 XP, bonus Week-end au parc, nouvel accessoire : Couronne ». Un événement qui n'a plus rien à donner au joueur (pas de bonus, accessoire déjà gagné) n'est pas cité.

Ce que chaque événement a donné est gardé dans `event_passage` ([modele-de-donnees.md](modele-de-donnees.md)) : changer ensuite le bonus ou la période d'un événement ne modifie pas les passages déjà faits.

Le code est dans `app/Services/PassageService.php` et `app/Models/Event.php`, les tests dans `tests/Feature/Bornes/EventPassageTest.php`, `tests/Feature/Bornes/EventApiTest.php`, `tests/Feature/Bornes/CreateEventCommandTest.php` et `tests/Unit/Models/EventTest.php`.
