# Règles du jeu

Les règles sont calculées côté serveur (BCK-03), pour qu'un téléphone modifié ne puisse pas les fausser. Ce document décrit celles qui sont en place ; il s'enrichira avec les quêtes, les rencontres et les bornes.

## Pas

- Chaque téléphone envoie le total de pas de chaque jour. Le total d'un jour est la somme des téléphones du joueur.
- Garde-fous contre la triche : au plus 12 000 pas par heure écoulée depuis le dernier envoi du joueur (tous téléphones confondus) et au plus 100 000 pas par jour (`config/steps.php`).
- L'objectif du jour vaut 5 000 pas par défaut ; le joueur le règle entre 1 000 et 50 000.

## Progression du compagnon

Le compagnon est recalculé à chaque ouverture de l'accueil (`GET /api/me`), à chaque envoi de pas et à chaque changement d'objectif. Le calcul repart toujours de l'historique complet des pas : renvoyer deux fois les mêmes pas ne donne jamais deux fois l'XP, et changer l'objectif du jour corrige aussitôt le bonus.

| Valeur | Règle |
| ------ | ----- |
| XP | 1 XP pour 10 pas, plus 50 XP de bonus chaque jour où l'objectif est atteint, plus l'XP des récompenses de quête déjà récupérées (`user_rewards`) et de chaque passage récompensé à une borne (`passages.reward_xp`, bonus des [événements](#événements) compris). |
| Niveau | Passer du niveau N au niveau N + 1 demande N × 1 000 XP : 1 000 XP pour le niveau 2, 2 000 de plus pour le niveau 3, etc. L'API renvoie l'XP gagnée dans le niveau en cours (`xp`) et celle qu'il faut pour passer au suivant (`xp_for_next_level`). |
| Humeur (0 à 100) | La part de l'objectif atteinte aujourd'hui ou hier, la meilleure des deux. Elle tombe à 0 après deux jours sans marcher, et remonte dès la première balade. Chaque coup de patte reçu d'un ami dans la journée ajoute 5 points, 15 au plus par jour, sans dépasser 100. |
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

## Rencontres

Une rencontre, c'est deux joueurs qui se sont vus en vrai. Elle fait avancer les tâches `meet` des quêtes (« Croise un autre joueur ») chez les deux joueurs. Le Bluetooth entre téléphones étant reporté ([fonctionnalites-sociales.md § 11](fonctionnalites-sociales.md#11-écarté-ou-reporté-et-pourquoi)), le serveur la valide sur l'une de ces deux preuves.

**Le QR de l'autre joueur.** L'un montre son QR de rencontre (valable 60 secondes), l'autre le scanne. Ce QR n'est pas le QR d'ami : l'usage est écrit dans le jeton, donc montrer son QR à un inconnu pour une rencontre ne lui permet pas de devenir ami. Un QR à jour ne prouve pas que les deux sont au même endroit : une capture envoyée par message arrive en quelques secondes. Le serveur recoupe donc les positions.

- Chaque joueur doit avoir une position de moins de 10 minutes : celle envoyée avec le scan, ou la dernière reçue (l'app envoie la sienne dès qu'elle montre son QR, puis chaque minute). L'app ne lit la position qu'avec le consentement « position géographique » : sans lui, elle refuse de scanner.
- Les deux positions doivent être à 100 m au plus l'une de l'autre, plus la précision du GPS de chacun, plafonnée à 50 m comme pour les lieux : 200 m au plus.
- Une position simulée bloque son auteur 24 h, comme ailleurs. Le refus est alors le même que pour deux joueurs trop éloignés.

**Un passage à la même borne.** Deux joueurs dont les passages à une même borne sont à moins de 10 minutes d'écart se sont rencontrés. C'est la preuve la plus forte : chaque passage porte un jeton signé et à usage unique (D2), et la présence du joueur à une borne rattachée à un lieu est déjà vérifiée. L'heure retenue est celle du scan, pas celle de l'envoi : un passage gardé hors ligne puis envoyé plus tard crée la rencontre à la bonne heure. Une erreur pendant la création de la rencontre est journalisée et n'empêche pas le passage.

**Dans tous les cas :**

- une seule rencontre par paire et par jour : la suivante ne compte pas en plus ;
- un joueur bloqué pour triche (position simulée, téléportation) ne rencontre personne, ni par QR ni à une borne ; la triche n'est jamais annoncée ;
- deux joueurs dont l'un a bloqué l'autre ne se rencontrent pas, et rien ne le leur indique ;
- seule une zone approximative est gardée (geohash de 6 caractères, environ 1,2 km sur 0,6 km), jamais les positions. Elle est effacée au bout de 30 jours (`php artisan rencontres:oublier-zones`, chaque nuit) ; il reste la paire et la date, qui comptent pour les quêtes.

Les seuils se règlent dans `config/encounters.php`. Le code est dans `app/Services/EncounterService.php`, les tests dans `tests/Feature/Encounters/`.
