# Architecture CI/CD, déploiement et supervision (R5.07)

Ce document décrit la chaîne d'intégration et de déploiement continu du projet Scubanion ainsi que les choix techniques retenus pour la ressource **R5.07**.

## 1. Dépôts et stratégie Git

- **Dépôt de travail** : GitHub (`Scubatana/scubanion`). Les règles complètes sont dans [CONTRIBUTING.md](../CONTRIBUTING.md).
  - `develop` : branche d'intégration et branche par défaut. Chaque tâche part de `develop` sur une branche courte (`feature/...`, `fix/...`, `docs/...`, `ci/...`, `build/...`) et y revient par PR : relecture d'un autre membre, CI verte, commit de merge (pas de squash ni de rebase).
  - `master` : la version livrée. Elle ne reçoit que des PR `develop` → `master`, une par version. La fusion crée le tag `vX.Y.Z` et la release GitHub (`.github/workflows/release.yml`), avec un numéro calculé depuis les Conventional Commits.
  - `garde-des-pull-requests.yml` redirige vers `develop` toute PR qui vise `master` depuis une autre branche que `develop`, et signale en commentaire une PR en retard sur sa branche cible : l'auteur fusionne lui-même, pour que le commit de merge lui soit attribué (Git est noté sur GitLab IUT).
- **Miroir évalué** : GitLab IUT, synchronisé automatiquement depuis GitHub (`.github/workflows/miroir-gitlab.yml`) : branches copiées à l'identique, tags ajoutés sans jamais être supprimés. Ses runners exécutent le pipeline officiel (voir [Runners et variables](#runners-et-variables-gitlab)).
- **Commits** : format Conventional Commits en français (`feat:`, `fix:`, `docs:`, `ci:`, `test:`, `build:`).

## 2. Chaîne CI/CD de bout en bout

```mermaid
flowchart LR
  DEV["Poste d'un membre"] -->|"PR vers develop"| GHA["GitHub Actions<br/>Tests API (SQLite, MariaDB), borne, app"]
  GHA -->|"PR develop → master"| REL["Release GitHub<br/>tag vX.Y.Z"]
  REL -->|"miroir"| GL["GitLab IUT<br/>.gitlab-ci.yml"]
  GL --> T["1. test<br/>PHPUnit + pcov, Vitest + LCOV<br/>firmware (pio test) + JUnit"]
  T --> Q["2. quality<br/>SonarQube"]
  Q --> B["3. build<br/>dépendances, site Nuxt, firmware ESP32<br/>APK signé (tag seulement)"]
  B --> V["4. verify<br/>API démarrée : /up et 401 sur /api/me<br/>site statique servi"]
  V --> R["5. release<br/>release GitLab (site + APK)<br/>images DockerHub vX.Y.Z"]
  R --> D["6. deploy<br/>SSH vers le VPS"]
  D -.-> M["Supervision<br/>Prometheus → Grafana"]
```

| Événement | GitHub Actions | GitLab CI (runner IUT) |
| --------- | -------------- | ---------------------- |
| PR vers `develop` ou `master` | Tests API, Tests API MariaDB, Tests borne, Tests app ; garde des PR | — |
| Fusion dans `master` | Tag `vX.Y.Z` et release GitHub ; miroir | test → quality → build (sans l'APK) → verify |
| Tag `vX.Y.Z` (reçu par le miroir) | — | test → quality → build (avec l'APK) → verify → release → deploy |

Le stage `quality` ne tourne que si `SONAR_TOKEN` et `SONAR_HOST_URL` sont définis dans les variables masquées du projet GitLab ; `release:images` demande `DOCKERHUB_TOKEN` et `deploy` demande `DEPLOY_SSH_KEY`.

**Firmware de la borne** : deux jobs partent de l'image `python:3.12-slim` et installent PlatformIO.
- `test:borne` lance `pio test -e native`, c'est-à-dire les tests du firmware compilés pour le runner, avec le `g++` installé dans le job. Le rapport JUnit s'affiche dans l'onglet *Tests* du pipeline. Le job compile aussi avec gcov (`PLATFORMIO_BUILD_FLAGS`, seulement dans la CI) et gcovr écrit la couverture de `lib/` au format de SonarQube (`coverage.xml`). Le 25/12/2026, elle était de 99 % des lignes et 100 % des fonctions.
- `build:borne` compile le firmware pour l'ESP32 (`pio run -e borne`). Sans `include/borne_config.h`, ignoré par git, il prend la configuration d'exemple. Le binaire n'a donc ni secret ni Wi-Fi : il prouve que le firmware compile, mais il ne se flashe pas sur une borne et ne va pas dans la release. Chaque borne est flashée depuis un poste avec sa propre configuration ([borne-materiel.md](borne-materiel.md)).
- Les paquets de PlatformIO (compilateur de l'ESP32, core Arduino, bibliothèques) sont mis en cache par job, et ne sont téléchargés à nouveau que si `platformio.ini` change.

**APK Android** : `build:android` ne tourne que sur un tag. `master` et le tag d'une release portent le même code, et un build prend une vingtaine de minutes sur le runner `macmini` : le lancer sur `master` ne ferait que le répéter. En contrepartie, une erreur de build Android n'apparaît qu'au pipeline du tag, où elle bloque la release GitLab et le déploiement. L'`after_script` du job supprime la clé de signature décodée, même quand le build échoue.

### Runners et variables GitLab

Les jobs portent l'étiquette `dind` (runner de l'IUT), sauf `build:android` et `release:images`, qui portent `macmini`. Ce runner propre au projet est une machine virtuelle allumée à la demande : s'il est éteint, ces deux jobs attendent. Sur le runner de l'IUT, Gradle s'arrête en cours de build (probablement faute de mémoire) et Docker manque pour construire les images. Le runner `macmini` doit autoriser le service `docker:28-dind` en mode privilégié.

Les variables se définissent dans *Settings > CI/CD > Variables*. Une variable protégée n'est transmise qu'aux branches et tags protégés : protéger aussi les tags `v*`.

| Job | Variables | Sans elles |
| --- | --------- | ---------- |
| `sonarqube` | `SONAR_TOKEN`, `SONAR_HOST_URL` | le job n'existe pas |
| `build:android` | `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, protégées et masquées ; `ANDROID_RELEASE_KEYSTORE_BASE64`, facultative ([clés de signature](../scubatana.frontend/android-keystore/README.md)) | le job échoue ; sans la dernière, l'APK est signé avec la clé dev |
| `release:images` | `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` (jeton d'accès, masqué) ; `DOCKERHUB_NAMESPACE` pour publier dans une organisation | le job n'existe pas sans `DOCKERHUB_TOKEN` |
| `deploy` | `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, protégées, de type « Variable » | le job n'existe pas sans `DEPLOY_SSH_KEY` |

## 3. Qualité logicielle et conteneurisation

- **Images multi-stage et légères** :
  - `scubatana.backend/Dockerfile` : stage builder Composer sans dépendances de dev (`--no-dev`), runtime `php:8.4-fpm-alpine` avec `pdo_mysql`, `opcache`, `pcntl` (arrêt propre de `bornes:ecouter` sur `SIGTERM`/`SIGINT`), `fcgi` pour le healthcheck PHP-FPM, et `.dockerignore`.
  - `scubatana.nginx/Dockerfile` : `nginx:1.27-alpine` servant les fichiers statiques depuis le contexte backend, avec un second vhost sur le port interne `9091`, non publié, réservé au scrape de `/metrics`.
  - Seule `mariadb:11.4` conserve l'image officielle (absence de variante Alpine officielle).
- **Aucun secret ni IP en dur** : communications entre services par noms DNS Docker (`mariadb`, `backend`, `mosquitto`, `nginx`, `prometheus`, `grafana`) ; séparation des réseaux (`donnees` en `internal: true`, `iot`, `web`) ; mot de passe Grafana obligatoire dans `.env`, sans valeur par défaut.
- **Analyse statique et couverture** : `sonar-project.properties` analyse le PHP de l'API, le TypeScript/Vue de l'app et le C++ du firmware, avec `clover.xml` (PHPUnit, pilote pcov installé dans le job), `lcov.info` (Vitest, chemins écrits depuis la racine du dépôt ; `pages/` et `components/` sont mesurés comme `composables/` et `utils/`) et `coverage.xml` (gcovr, job `test:borne`). Le C++ passe par le mode AutoConfig de SonarQube Cloud, qui déduit seul les options de compilation : le mode avec `compile_commands.json` n'est pas pris en charge par l'image Docker du scanner. Seul `lib/` compte dans la couverture : `src/` pilote le matériel (écran, LED, Wi-Fi, I2C) et ne tourne que sur la carte, où il est vérifié.
- **Quality gate** : elle porte sur le nouveau code, que SonarCloud compte depuis la version précédente. Le job `sonarqube` lui transmet donc une version (`sonar.projectVersion`) : le tag sur un pipeline de tag, sinon le commit court. Comme `master` ne reçoit qu'une fusion par release, chaque release y ouvre une nouvelle période, et relancer le job sur le même commit ne la change pas. Une branche principale analysée une seule fois n'a pas encore de gate. Le job reste en `allow_failure` : une gate rouge l'affiche en avertissement sans bloquer le build ni le déploiement. Retirer cette ligne une fois la gate verte en ferait une vraie barrière.

## 4. Déploiement, supervision et passage à l'échelle

- **Déploiement automatisé** : le job `deploy` de `.gitlab-ci.yml` se connecte en SSH au VPS (`deploy@$DEPLOY_HOST`, clé et empreinte du serveur en variables masquées) et y lance le script de déploiement (commande `scubatana`).
- **Playbook Ansible** : [deploy/deploy.yml](../deploy/deploy.yml) décrit les mêmes étapes de façon reproductible (copie de la configuration, `docker compose pull` des images taguées, `up -d`, contrôle de `/up`). Il n'est pas lancé par la CI : c'est une alternative manuelle pour réinstaller le VPS ou revenir à une version précédente (`IMAGE_TAG=vX.Y.Z`). Mode d'emploi dans [deploy/README.md](../deploy/README.md).
- **Supervision (`Prometheus` + `Grafana`)** :
  - Laravel expose `/metrics` (`MetricsController`) au format Prometheus : `scubanion_users_total`, `scubanion_steps_today_total`, `scubanion_passages_total`, `scubanion_terminals_total`, `scubanion_terminals_online`, `scubanion_terminal_online{code}` (signal de vie de chaque borne, BOR-08), `scubanion_active_quests_total`, `scubanion_reports_pending`.
  - Prometheus lit `/metrics` par le vhost Nginx interne (port `9091`). Depuis l'extérieur, l'endpoint exige `METRICS_TOKEN` (Bearer) ; sans jeton, il est refusé en production. La route ne crée ni session ni cookie.
  - Prometheus et Grafana ne sont publiés que sur `127.0.0.1` de l'hôte (`MONITORING_BIND`) : on les consulte par un tunnel SSH.
  - `scubatana.prometheus/` et `scubatana.grafana/` provisionnent automatiquement la source de données et le tableau de bord *Scubanion — Supervision*.
- **Passage à l'échelle (en place pour l'API)** :
  - **Ce qui est répliqué : l'API** (`backend`, php-fpm), le seul service qui reçoit la charge des joueurs. Elle est sans état : jetons Sanctum, cache et vérification des jetons NFC sont en base, donc n'importe quelle réplique peut répondre à n'importe quelle requête. `BACKEND_REPLICAS` (1 par défaut) fixe le nombre de répliques (`deploy.replicas` du compose) ; `docker compose up -d --scale backend=N` le change à chaud. Ce changement à chaud ne dure que jusqu'au déploiement suivant : le playbook et le script de déploiement relancent `docker compose up -d`, qui revient à `BACKEND_REPLICAS`. Pour un nombre durable, il faut changer `BACKEND_REPLICAS` dans le `.env` du VPS.
  - **Migrations une seule fois** : elles sont sorties de `backend` dans un service `migrate` (même image), lancé avant tous les autres. Il migre, écrit les comptes du broker, puis se termine ; `backend`, `scheduler`, `bornes` et `mosquitto` attendent qu'il ait réussi (`service_completed_successfully`). Sans ça, chaque réplique lancerait les migrations en même temps. `migrate` ne redémarre pas (`restart: "no"`) : un seul échec laisserait tout le reste arrêté. Sa commande essaie donc les migrations jusqu'à 5 fois, à 5 s d'intervalle, ce qui absorbe une base pas encore prête ou une connexion coupée. Le `HEALTHCHECK` de l'image (php-fpm) y est désactivé, puisque php-fpm n'y tourne pas.
  - **Répartition par nginx** : un bloc `upstream` (`scubatana.nginx/conf/backend.conf`) déclare `server backend:9000 resolve`, que nginx accepte hors de sa version commerciale depuis la 1.27.3. nginx résout `backend` à nouveau toutes les 10 s auprès du DNS de Docker, qui renvoie une adresse par réplique, et sert ces adresses à tour de rôle. Une réplique qui refuse la connexion ou ne l'accepte pas en 5 s (`fastcgi_connect_timeout`) est écartée 10 s (`max_fails`, `fail_timeout`), et la requête passe à une autre. Le résolveur est lu dans `/etc/resolv.conf` au démarrage du conteneur (`NGINX_ENTRYPOINT_LOCAL_RESOLVERS` de l'image officielle, configuration en modèle dans `templates/`) : aucune adresse IP n'est écrite dans le dépôt.
  - **Limites de la répartition** : nginx ne repère une réplique en panne qu'en échouant une requête vers elle (le contrôle actif des répliques est réservé à nginx Plus), et le DNS de Docker renvoie aussi les répliques en mauvaise santé. Une réplique qui accepte la connexion mais ne répond plus fait attendre une requête jusqu'à `fastcgi_read_timeout` (60 s) avant d'être écartée. Une requête en cours au moment où une réplique disparaît peut finir en 502.
  - **Supervision des répliques** : Prometheus lit `/metrics` par nginx, donc sur une réplique différente à chaque relevé. Les métriques métier, lues en base, sont les mêmes partout, mais une réplique en panne ne se voit pas dans Grafana. Pour la voir, il faudrait que chaque réplique expose ses propres métriques (un exporteur php-fpm par réplique, découvert par le DNS de Docker).
  - **Ce qui ne l'est pas, et pourquoi** : `scheduler` doit rester unique (une tâche planifiée lancée deux fois purgerait deux fois) ; `bornes` aussi, sinon chaque message MQTT serait traité par chaque réplique. Avec un grand parc de bornes, des abonnements partagés MQTT 5 (`$share/workers/scubanion/bornes/#`) répartiraient les messages entre plusieurs écouteurs. MariaDB et Mosquitto gardent un seul conteneur.
  - **Pourquoi Docker Compose plutôt que Swarm** : le projet tourne sur un seul VPS. Les répliques de Compose suffisent à occuper ses cœurs et à survivre à l'arrêt d'une réplique ; Swarm ajouterait un orchestrateur sans gain sur une machine. Le jour où il faut plusieurs machines, la même clé `deploy.replicas` est lue par `docker stack deploy`, mais le compose ne s'y transpose pas tel quel : Swarm ignore `depends_on`, donc rien n'y attendrait la fin de `migrate`. Il faudrait lancer les migrations à part avant chaque mise à jour (service en `mode: replicated-job`, ou étape du déploiement), et que les autres services supportent de démarrer avant elles.
  - **Mesuré le 17/11/2026**, en local avec le compose de prod (`BACKEND_REPLICAS=3`) et `ab` (Apache Bench) sur `/up` à travers nginx, 20 requêtes en parallèle : 600 requêtes réparties en 196, 215 et 189 sur les trois répliques. Passage à chaud à 2 répliques : 300 requêtes, aucune erreur. Puis à 4 : 400 requêtes réparties en 114, 92, 103 et 91. Au total, 1 520 requêtes, toutes en 200. Ces mesures datent de la première version, où `fastcgi_pass` passait par une variable : nginx prenait alors une réplique au hasard, d'où des parts inégales.
  - **Mesuré le 07/12/2026**, avec le bloc `upstream` :
    - Image nginx du projet et répliques php-fpm sous le nom `backend`. À 3 répliques, 30 requêtes réparties en 10, 10 et 10. Une 4e réplique est servie moins de 12 s après son démarrage : 40 requêtes, 10 chacune. Une fausse réplique sans php-fpm (connexion refusée) ne reçoit rien, et les 40 requêtes suivantes passent toutes (200). À l'arrêt brutal de 2 répliques sur 4, une requête sur 20 finit en 502 (la réplique a disparu pendant la requête), puis tout repasse en 200.
    - Compose de prod avec `BACKEND_REPLICAS=2` : 40 requêtes sur `/up`, 20 par réplique, toutes en 200.
    - `migrate` avec une base injoignable : 5 essais, puis une sortie en erreur, et `backend` ne démarre pas. Avec une base relancée pendant les essais : échec au premier (connexion refusée), migrations réussies au second.
