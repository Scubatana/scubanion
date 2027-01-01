# Scubanion : rapport de projet

SAE de BUT3 Informatique (IUT de Nice Côte d'Azur, année 2026-2027). Équipe Scubatana : Thomas Bandieras, Evan Dalmasso, Hamza Karrouchi et Shaleena Lesueur.

- Dépôt GitHub (travail et relectures) : <https://github.com/Scubatana/scubanion>
- Dépôt GitLab IUT (copie évaluée et pipeline officiel) : <https://iut-git.unice.fr/de402549/scubanion>

Ce rapport donne la vue d'ensemble. Les détails sont dans les autres documents de `docs/`, liés au fil du texte. La compilation, l'exécution et le déploiement sont expliqués pas à pas dans le [README](../README.md).

## 1. Description du projet

Scubanion vise la sédentarité et l'isolement social des 18-29 ans. Le joueur élève un compagnon virtuel, à la manière d'un Tamagotchi, qui ne grandit que si son propriétaire sort : il faut marcher, explorer son quartier et rencontrer d'autres joueurs.

- **Marcher** : le podomètre du téléphone compte les pas, qui donnent de l'XP au compagnon. Son humeur et sa santé suivent la régularité de l'activité.
- **Explorer** : des quêtes (quiz, photo de sortie, visite d'un lieu, objectif de pas) envoient le joueur vers des lieux réels, affichés sur une carte OpenStreetMap.
- **Se rencontrer** : deux joueurs valident leur rencontre par QR code ou en passant à la même borne. Amis, messages, podium des pas et coups de patte complètent la partie sociale, avec blocage et signalement.
- **Passer à une borne** : un objet connecté, installé chez un partenaire ou dans un lieu public, donne au téléphone un jeton NFC signé. Le serveur le vérifie, récompense le joueur, et la borne affiche le résultat.

Toutes les récompenses sont calculées par le serveur, pour qu'un téléphone modifié ne puisse pas les fausser ([règles du jeu](regles-du-jeu.md)).

### État au 1er janvier 2027

L'application Android, l'API, le firmware de la borne et la chaîne de tests sont en place. Restent à faire ou à valider :

- la validation d'un passage NFC complet sur la vraie borne (le code est fusionné) ;
- les équipes, le chat d'équipe et les notifications ;
- les jeux sur la borne et les contenus exclusifs de partenaires ;
- la version web et le back-office d'administration.

La liste détaillée des exigences est dans le [cahier des charges](cahier-des-charges.md).

## 2. Architecture du système

### Vue d'ensemble

```mermaid
flowchart LR
  subgraph terrain["Sur le terrain"]
    APP["App Android<br/>Nuxt + Capacitor"]
    BORNE["Borne ESP32<br/>NFC, écran, LED"]
  end
  subgraph serveur["Serveur (conteneurs Docker)"]
    NGINX["nginx"]
    API["API Laravel<br/>(répliquable)"]
    CRON["Planificateur"]
    SUB["Écoute des bornes"]
    DB[("MariaDB")]
    BROKER["Mosquitto"]
    PROM["Prometheus"]
    GRAF["Grafana"]
  end
  BORNE -.->|"jeton signé (NFC)"| APP
  APP -->|"HTTPS, REST JSON"| NGINX --> API --> DB
  CRON --> DB
  API -->|"affichage"| BROKER
  BROKER --> SUB --> DB
  BORNE <-->|"MQTT sur TLS (8883)"| BROKER
  PROM -->|"/metrics"| NGINX
  GRAF --> PROM
```

### Architecture matérielle

- **Téléphone Android du joueur** : capteur de pas, lecteur NFC, GPS et appareil photo. Aucun bracelet ni objet à porter n'est nécessaire.
- **Borne** ([détail du montage](borne-materiel.md)) :
  - carte Freenove ESP32 avec écran tactile de 2,8 pouces (ST7789, 240 × 320) ;
  - tag NFC dynamique Adafruit ST25DV16K, réécrit par la borne, dont la broche GPO (IO35) signale l'arrivée d'un téléphone ;
  - horloge Adafruit DS3231, pour dater les jetons même sans réseau ;
  - anneau de 24 LED WS2812.
- **Serveur** : un VPS Linux qui héberge les conteneurs.

### Architecture logicielle

| Composant | Rôle | Technologies |
| --- | --- | --- |
| Application | Pas, quêtes, carte, social, lecture NFC, file d'attente hors ligne | Nuxt 4, Vue 3, TypeScript, Capacitor 8, Leaflet |
| API | Authentification, règles du jeu, vérification des jetons | PHP 8.4, Laravel 13, Sanctum |
| Planificateur | Tâches périodiques (même image que l'API) | `schedule:work` |
| Écoute des bornes | Abonné MQTT, signal de vie de chaque borne | `bornes:ecouter` |
| Base de données | Joueurs, compagnons, pas, quêtes, lieux, bornes, social | MariaDB 11.4 |
| Broker | Messagerie entre serveur et bornes, un compte par borne | Mosquitto |
| Point d'entrée | HTTP et répartition entre les répliques de l'API | nginx 1.27 |
| Supervision | Métriques et tableau de bord | Prometheus, Grafana |
| Firmware | Jeton, tag NFC, écran, LED, MQTT | C++, Arduino, PlatformIO |

Le fichier [docker-compose.yml](../docker-compose.yml) décrit la pile complète. Trois réseaux séparent les services : `donnees` (interne, base de données), `iot` (broker) et `web`.

**Ce qui tourne sur le serveur public.** Au 1er janvier 2027, `scuba.picsou06.fr` fait tourner l'API, le planificateur et nginx avec un fichier Compose propre à ce serveur, et utilise une MariaDB partagée. Le broker, l'écoute des bornes, Prometheus et Grafana font partie de la pile Compose du dépôt, mais ne sont pas encore installés sur ce serveur.

### Un passage à la borne, de bout en bout

```mermaid
sequenceDiagram
  participant B as Borne
  participant A as App Android
  participant S as API
  participant M as Mosquitto
  B->>B: génère un jeton daté et signé, l'écrit dans le tag NFC
  A->>B: lit le tag
  A->>S: POST /api/me/passages (jeton et session du joueur)
  S->>S: vérifie la signature, la date et l'usage unique
  S-->>A: récompense
  S->>M: message d'affichage
  M-->>B: l'écran montre le résultat
```

La borne ne reçoit aucun identifiant de joueur : c'est la session de l'application qui le désigne. Le jeton reste valable 24 h, ce qui permet au téléphone de l'envoyer plus tard s'il n'a pas de réseau. Le format du jeton et des messages est décrit dans [mqtt.md](mqtt.md), les routes dans [api/](api/README.md), les tables dans [modele-de-donnees.md](modele-de-donnees.md).

## 3. Choix de conception

### Données, protocoles et matériel

| Sujet | Choix | Écarté | Raison |
| --- | --- | --- | --- |
| Base de données | MariaDB, relationnelle | Fichiers JSON | Données très liées : amitiés, inventaires, passages |
| App et serveur | API REST JSON en HTTPS, jeton Sanctum | | Échanges à la demande du téléphone, outillage intégré à Laravel |
| Borne et serveur | MQTT sur TLS | Kafka, oneM2M | Publication et abonnement légers, adaptés à un microcontrôleur. Kafka consomme trop de mémoire pour un seul VPS, oneM2M ajoute une couche sans besoin d'interopérabilité ([justification](r504-justifications.md)) |
| Borne et téléphone | Tag NFC dynamique ST25DV lu par le téléphone | Émulation de carte par le téléphone, tag personnel, lecteurs RC522 et PN532 | La borne réécrit un jeton neuf à chaque passage ; le RC522 ne sait pas se comporter en tag |
| Microcontrôleur | ESP32 | Arduino Uno, Raspberry Pi | Wi-Fi intégré, peu cher et sobre |
| Framework du firmware | Arduino avec PlatformIO | ESP-IDF, IDE Arduino | La borne a peu de tâches simultanées ; dépendances déclarées et identiques pour tous |
| Application | Nuxt et Capacitor | | Une seule base web, accès natif au NFC et au podomètre par plugins |
| Connexion | E-mail et code à usage unique (Brevo) | SMS, mot de passe | Pas de mot de passe à stocker ; les SMS sont payants |
| Rencontres | QR code ou même borne | Bluetooth | Le plugin disponible ne permettait pas au téléphone de s'annoncer aux autres |

### Déploiement, qualité et supervision

- **Conteneurs** : images multi-étapes, basées sur Alpine quand c'est possible (MariaDB garde l'image officielle), chacune avec un contrôle de santé.
- **Orchestration** : Docker Compose. Avec un seul serveur, Swarm n'apporterait rien.
- **Hébergement** : un VPS de l'équipe, déployé par SSH depuis GitLab CI. Un playbook [Ansible](../deploy/README.md) permet de réinstaller le serveur ou de revenir à une version précédente.
- **Passage à l'échelle** : l'API est sans état, on ajoute des répliques avec `BACKEND_REPLICAS` et nginx répartit les requêtes. Les migrations s'exécutent une seule fois, dans un service à part. Les mesures sont dans [r507-pipeline.md](r507-pipeline.md).
- **Qualité** : tests PHPUnit, Vitest et Unity, puis analyse SonarCloud.
- **Supervision** : l'API expose `/metrics`, Prometheus le lit et Grafana affiche entre autres le signal de vie de chaque borne.

### Sécurité et données personnelles

- Jeton de borne signé (HMAC-SHA256) avec un secret propre à chaque borne, daté et à usage unique.
- MQTT chiffré, un compte par borne avec des droits limités à ses propres sujets ; puce NFC verrouillée contre la réécriture.
- Consentements explicites et désactivés par défaut pour la localisation et l'activité, pas d'historique GPS brut, suppression du compte et des données depuis l'application.
- Les secrets ne sont pas dans le dépôt : fichiers `.env` et variables de CI.

## 4. Répartition du travail

Chaque membre est référent d'un lot et porte une étape du pipeline. Le référent n'est pas le seul à travailler sur son lot, et chacun a aussi contribué ailleurs.

| Membre | Référent du lot | Étape du pipeline |
| --- | --- | --- |
| Thomas Bandieras | Application mobile | Tests de l'application |
| Evan Dalmasso | CI/CD et infrastructure, application mobile | SonarQube et déploiement |
| Hamza Karrouchi | Back-end et données | Build et images DockerHub |
| Shaleena Lesueur | Borne IoT | Supervision et passage à l'échelle |

Principales réalisations, d'après les pull requests fusionnées :

- **Thomas Bandieras** : page Amis et coups de patte, podium des pas, messages entre amis, blocage, signalement et ajout par QR code, événements en borne, tests, documentation du système social et du modèle économique.
- **Evan Dalmasso** : socle de l'application, connexion par code, compteur de pas, quêtes photo et album, rencontres, inscription guidée, carte OpenStreetMap, pipeline GitLab, signature de l'APK, déploiement, runner, fiabilité SonarCloud.
- **Hamza Karrouchi** : progression du compagnon, moteur de quêtes, amis, position et anti-triche, bornes côté serveur, lecture NFC dans l'application, images de production, broker dans les compose, Prometheus et Grafana, répliques de l'API, flux de versions, documents de gestion de projet.
- **Shaleena Lesueur** : choix du matériel, firmware de la borne (jeton, tag NFC, écran, LED, MQTT en TLS, verrouillage de la puce), vérification des passages dans l'API, comptes du broker, tests de la borne dans la CI.

Git rattache les différentes identités de chacun grâce au fichier [.mailmap](../.mailmap) : `git shortlog -sn --no-merges` donne le détail des contributions.

## 5. Structure du dépôt

```text
scubanion/
├── scubatana.backend/        API Laravel
│   ├── app/                  contrôleurs, services (règles du jeu), modèles, commandes
│   ├── database/             migrations et données de départ
│   ├── routes/               routes de l'API
│   └── tests/                tests PHPUnit
├── scubatana.frontend/       application Nuxt et Capacitor
│   ├── pages/, components/   écrans
│   ├── composables/, utils/  logique et appels à l'API
│   ├── android/              projet Android natif
│   └── tests/                tests Vitest
├── scubatana.borne/          firmware de la borne
│   ├── src/                  code lié au matériel
│   ├── lib/                  logique pure, testable sur un PC
│   └── test/                 tests Unity
├── scubatana.mariadb/        image et configuration de la base
├── scubatana.mosquitto/      image et configuration du broker
├── scubatana.nginx/          image et configuration de nginx
├── scubatana.prometheus/     collecte des métriques
├── scubatana.grafana/        tableau de bord
├── scubatana.phpmyadmin/     administration de la base en développement
├── scubatana.demo/           maquettes statiques
├── deploy/                   playbook Ansible
├── scripts/                  publication des images
├── docs/                     documentation, dont ce rapport
├── .github/                  workflows, modèles, propriétaires du code
├── .gitlab-ci.yml            pipeline officiel
├── docker-compose.yml        pile complète de production
└── dev-docker-compose.yml    environnement de développement
```

## 6. Stratégie Git et contribution

### Deux dépôts

On travaille sur GitHub : branches, pull requests et relectures. GitLab IUT tire lui-même GitHub (miroir « pull » des branches protégées, avec un délai après chaque envoi) et exécute le pipeline officiel. En temps normal, on ne pousse pas directement sur GitLab, et les pull requests n'y sont pas copiées : on fusionne avec un commit de merge, ce qui conserve les commits de chacun et les numéros de PR.

### Branches et versions

- `master` : la version livrée, et la branche par défaut. Elle ne reçoit que la PR de release `develop` → `master`.
- `develop` : la branche d'intégration. Elle ne reçoit que des PR.
- `feature/…`, `fix/…`, `docs/…`, `ci/…`, `build/…` : une branche courte par tâche, créée depuis `develop`.
- Chaque fusion dans `master` crée le tag `vX.Y.Z`, dont le numéro est calculé à partir des messages de commit.

### Comment contribuer

1. Partir de `develop` à jour et créer sa branche.
2. Faire de petits commits au format [Conventional Commits](https://www.conventionalcommits.org/fr/), en français, avec son vrai nom et l'e-mail de son compte GitLab.
3. Lancer les tests concernés (commandes dans le [README](../README.md)).
4. Ouvrir une PR vers `develop`.
5. Attendre la CI verte et l'approbation d'un autre membre, et résoudre les commentaires.
6. Fusionner avec un commit de merge, sans squash ni rebase.

Les règles complètes sont dans [CONTRIBUTING.md](../CONTRIBUTING.md), les propriétaires de chaque dossier dans [CODEOWNERS](../.github/CODEOWNERS).

### Quand le pipeline se déclenche

| Événement | GitHub Actions | GitLab CI |
| --- | --- | --- |
| Pull request | Tests de l'API (SQLite et MariaDB), de la borne et de l'application ; contrôle de la branche cible | |
| Fusion dans `develop` | Signalement des PR en retard | |
| Fusion dans `master` | Tag et release GitHub | Tests, SonarQube, build, vérifications |
| Tag `vX.Y.Z` | | Les mêmes étapes, plus l'APK signé, la release, les images DockerHub et le déploiement |

```mermaid
flowchart LR
  T["test"] --> Q["quality<br/>SonarQube"] --> B["build"] --> V["verify"] --> R["release<br/>(tag)"] --> D["deploy<br/>(tag)"]
```

La CI ne déploie que depuis GitLab, sur un tag ; GitHub Actions ne déploie jamais. La plupart des jobs tournent sur le runner de l'IUT ; la construction de l'APK et des images DockerHub utilise un runner auto-hébergé de l'équipe, démarré à la demande, car elle ne passe pas sur celui de l'IUT.

**État au 1er janvier 2027.** Les tests, le build et les vérifications passent. Sur la version 0.4.1, la publication des images DockerHub a échoué et le déploiement n'a pas été lancé. Le pipeline de la version 0.5.0 n'est pas terminé, et cette version a été déployée en lançant le script du serveur à la main. La version 0.5.1 corrige la publication des images, mais son pipeline n'a pas encore été lancé sur GitLab.
