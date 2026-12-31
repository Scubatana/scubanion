# Scubanion

Projet scolaire (équipe de 4, IUT). Un animal virtuel connecté (type Tamagotchi) dont la santé et la progression dépendent de l'activité physique réelle de son propriétaire (marche, pas comptés par le podomètre du téléphone) et de ses interactions sociales réelles (rencontres physiques avec d'autres utilisateurs).

## Comment ça marche

- Les pas sont lus par le podomètre du téléphone (capteur de pas Android), sans matériel supplémentaire. Le seul objet connecté est la borne NFC.
- Le nombre de pas fait gagner de l'XP à l'animal.
- Des quêtes géolocalisées invitent à se rendre à des points d'intérêt réels.
- Quand deux utilisateurs se croisent physiquement (QR code scanné avec vérification de la position par le serveur, ou passage à la même borne), un bonus est déclenché.

## Architecture

| Dossier | Rôle | Stack |
|---|---|---|
| `scubatana.frontend` | App mobile Android (podomètre du téléphone, lecture NFC, rencontres par QR code) | Nuxt 4 / Vue 3 / TypeScript, empaqueté avec Capacitor |
| `scubatana.backend` | API | PHP 8.4 / Laravel |
| `scubatana.borne` | Firmware de la borne IoT (jeton NFC, MQTT, écran, LED) | ESP32 / C++, framework Arduino, PlatformIO |
| `scubatana.mariadb` | Base de données | MariaDB |
| `scubatana.nginx` | Reverse proxy (prod uniquement) | nginx |
| `scubatana.phpmyadmin` | Admin base de données | phpMyAdmin |
| `scubatana.demo` | Maquette visuelle statique des écrans (HTML/CSS, sans logique), référence de design pour la future app web | - |

L'application web de consultation (animal, historique, quêtes) n'est pas encore développée.

## Lancer le projet en développement

```bash
cp .env.exemple .env
cp scubatana.frontend/.env.example scubatana.frontend/.env   # si absent, puis renseigner les mots de passe du keystore
cp scubatana.backend/.env.example scubatana.backend/.env     # si absent

docker compose -f dev-docker-compose.yml up -d mariadb phpmyadmin
docker compose -f dev-docker-compose.yml up frontend
```

Le backend n'est pas lancé par docker compose en dev (PHP-FPM derrière nginx n'apporte rien en local, le hot reload PHP marche déjà sans conteneur) :

```bash
cd scubatana.backend
composer install
php artisan migrate
php artisan serve
```

Pour travailler sur les bornes, le broker MQTT a besoin de ses comptes avant de démarrer. `MQTT_USERNAME` et `MQTT_PASSWORD` doivent être les mêmes dans `.env` et dans `scubatana.backend/.env` :

```bash
cd scubatana.backend && php artisan bornes:comptes-mqtt && cd ..
docker compose -f dev-docker-compose.yml up -d mosquitto
```

Après chaque `php artisan bornes:creer`, `docker compose -f dev-docker-compose.yml kill -s HUP mosquitto` fait relire les comptes au broker (voir `docs/mqtt.md`). Pour brancher une vraie borne sur ce broker, voir « Tester une borne en dev » dans `docs/mqtt.md`.

L'API répond alors sur `http://localhost:8000/api`. Ses routes : `POST /auth/code`, `POST /auth/verify`, `POST /auth/logout`, `GET /me`, `DELETE /me?confirm=1` (suppression du compte), `PUT /me/profile`, `PUT /me/companion`, `GET /companion/catalog`, `GET /me/steps`, `POST /me/steps`, `PUT /me/goal`.

Les pas sont lus sur le téléphone par un module Android natif (`StepCounterPlugin`, capteur `STEP_COUNTER`) et envoyés au serveur, qui les plafonne (`STEPS_MAX_PER_HOUR`, `STEPS_MAX_PER_DAY`). L'apparence du compagnon suit la norme décrite dans `docs/skins-compagnon.md`.

### Envoi des mails (code de connexion)

La connexion se fait par email et code à 6 chiffres. L'envoi passe par l'API de Brevo. Dans `scubatana.backend/.env` :

```bash
MAIL_MAILER=brevo
BREVO_API_KEY=            # clé d'API Brevo (xkeysib-...), jamais commitée
MAIL_FROM_ADDRESS=        # adresse d'expéditeur validée dans Brevo
MAIL_FROM_NAME="Scubanion"
```

Sans clé, laisser `MAIL_MAILER=log` : le code est alors écrit dans `storage/logs/laravel.log`. Si Brevo répond que l'adresse IP n'est pas reconnue, l'autoriser dans les réglages de sécurité du compte Brevo.

Les codes expirés depuis plus d'un jour sont supprimés chaque nuit par `php artisan model:prune`, planifié dans `routes/console.php` : on ne garde pas l'adresse d'une personne qui a demandé un code sans créer de compte. Le planificateur de Laravel doit donc tourner sur le serveur : `php artisan schedule:work` en continu, ou une tâche cron qui lance `php artisan schedule:run` chaque minute.

### Tests

```bash
cd scubatana.backend && php artisan test     # API, sur SQLite en mémoire, mails simulés
cd scubatana.frontend && npm test            # app, avec Vitest
cd scubatana.borne && pio test -e native     # firmware de la borne, sur le poste (compilateur C++ requis)
```

### Borne (firmware)

Le firmware se construit avec PlatformIO (extension « PlatformIO IDE » de VS Code, ou `pip install platformio`). Le matériel et le montage sont décrits dans `docs/borne-materiel.md`, le jeton et les messages MQTT dans `docs/mqtt.md`.

```bash
cd scubatana.borne
cp include/borne_config.example.h include/borne_config.h   # code, secret, Wi-Fi : jamais commité
pio run -e borne                  # compile pour l'ESP32
pio run -e borne -t upload        # flashe la carte branchée en USB
pio device monitor                # affiche la sortie série de la borne
```

Le code et le secret de la borne sont donnés par `php artisan bornes:creer`. Le calcul du jeton est dans `lib/token` : ses tests vérifient qu'il donne exactement les mêmes jetons que l'API (`tests/Unit/Services/TerminalTokenServiceTest.php`).

### CI/CD (GitLab)

Le pipeline est décrit dans `.gitlab-ci.yml` et ne tourne que sur la branche par défaut (`master`) du dépôt GitLab `de402549/scubanion`. Les jobs portent l'étiquette `dind` (runner de l'IUT), sauf `build:android` et `release:images` : étiquette `macmini`, runner propre au projet (machine virtuelle allumée à la demande), car sur le runner de l'IUT Gradle s'arrête en cours de build (probablement faute de mémoire) et Docker manque pour les images. Si ce runner est éteint, ces jobs attendent.

| Étape | Jobs | Rôle |
|---|---|---|
| `test` | `test:backend`, `test:frontend` | `php artisan test` et `npm test` |
| `build` | `build:backend`, `build:frontend`, `build:android` | dépendances de production de l'API, `nuxt generate` avec l'adresse de l'API en ligne, APK Android signé (`assembleRelease`) |
| `verify` | `verify:backend`, `verify:frontend` | migrations sur une vraie MariaDB puis appel de `/up` et de `/api/me`, service du site généré |
| `release` | `release` | étiquette `v0.<numéro du pipeline>` et release GitLab avec l'archive du site généré et l'APK Android |
| `release` | `release:images` | construit les images de prod et les publie sur DockerHub (`scripts/publish-images.sh`), sous l'étiquette de la release et sous `latest` |
| `deploy` | `deploy` | lance `deploy.sh` du projet `scubatana` sur le VPS |

Le job `build:android` signe l'APK avec la clé de dev du dépôt : il attend les variables CI/CD protégées et masquées `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD` et `ANDROID_KEY_PASSWORD`.

Le job `deploy` n'existe que si la variable `DEPLOY_SSH_KEY` est définie. Il attend trois variables CI/CD protégées, de type « Variable » : `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` et `DEPLOY_HOST`.

Le job `release:images` n'existe que si la variable `DOCKERHUB_TOKEN` est définie. Il attend `DOCKERHUB_USERNAME` et `DOCKERHUB_TOKEN` (jeton d'accès DockerHub, masqué), et `DOCKERHUB_NAMESPACE` si les images vont dans une organisation plutôt que sur le compte. Il construit les images avec Docker-in-Docker : le runner doit autoriser le service `docker:28-dind` en mode privilégié.

### Pull requests (GitHub)

Sur GitHub, `master` et `main` ne reçoivent du code que par pull request, avec ces règles :

- une PR ne peut viser que `master` ou `main` : une PR qui vise une autre branche est fermée automatiquement. Pour enchaîner deux PR, fusionner la première avant d'ouvrir la seconde ;
- une PR doit être approuvée par une autre personne que son auteur et que la dernière personne à y avoir poussé du code. Personne n'est exempté, administrateur compris ;
- les tests (`.github/workflows/tests.yml`) tournent à chaque PR : `Tests API` et `Tests app` doivent passer pour fusionner, `Tests API MariaDB` lance en plus les tests de concurrence, `Tests borne` teste et compile le firmware ;
- à chaque PR et à chaque fusion dans `master`, l'automatisation `.github/workflows/garde-des-pull-requests.yml` fusionne `master` dans la branche des PR ouvertes puis relance leurs tests. Si c'est impossible (conflit), elle l'écrit en commentaire et la fusion reste bloquée jusqu'à ce que l'auteur mette sa branche à jour. Penser à faire `git pull` sur sa branche avant de pousser.

Une mise à jour faite par l'automatisation ne peut pas toucher aux fichiers de `.github/workflows` : quand `master` en modifie un, chaque PR ouverte doit être mise à jour à la main une fois.

### Production (docker-compose)

`docker-compose.yml` (racine) lance l'application complète à partir de trois images :

| Service | Image | Rôle |
| ------- | ----- | ---- |
| `mariadb` | `scubanion-mariadb` | base de données, données dans le volume `mariadb_data` |
| `migrate` | `scubanion-backend` | même image que `backend`, lancée une fois avant les autres : migrations, puis comptes du broker MQTT. Elle se termine ensuite |
| `backend` | `scubanion-backend` | API Laravel sous php-fpm, en une ou plusieurs répliques (`BACKEND_REPLICAS`, 1 par défaut). Image multi-stage : les dépendances sont installées au build, sans celles de dev ; ni git, ni composer, ni les tests dans l'image finale |
| `scheduler` | `scubanion-backend` | même image que `backend`, qui lance le planificateur de Laravel (`php artisan schedule:work`) : tâches planifiées comme la purge nocturne des codes de connexion |
| `nginx` | `scubanion-nginx` | point d'entrée HTTP, exposé sur `${NGINX_PORT}`. Il embarque `public/` et transmet le PHP à `backend:9000` |
| `mosquitto` | `scubanion-mosquitto` | broker MQTT des bornes, exposé en TLS sur `${MQTT_TLS_PORT}` (8883) avec le certificat de `MQTT_TLS_DIR` ; le port 1883, en clair, reste interne. Il refuse les connexions sans compte : un compte pour l'API, un par borne, écrits dans le volume `mqtt_comptes` par `migrate` au démarrage, puis par `backend` à chaque `bornes:creer` (voir `docs/mqtt.md`) |
| `bornes` | `scubanion-backend` | même image que `backend`, qui écoute les signaux de vie des bornes (`php artisan bornes:ecouter`) |

```bash
cp .env.exemple .env      # puis renseigner les mots de passe et APP_KEY
docker compose up -d --build
```

- `APP_KEY` se génère avec `php artisan key:generate --show` (depuis `scubatana.backend`). Sans elle, `migrate` s'arrête en erreur dès son démarrage, et rien de ce qui en dépend (`backend`, `scheduler`, `bornes`, `mosquitto`, puis `nginx`) ne démarre.
- Au démarrage, chaque conteneur de l'image backend met en cache la configuration, les routes et les vues. Seul `migrate` lance ensuite les migrations (jusqu'à 5 essais, à 5 s d'intervalle) et écrit les comptes du broker.
- Chaque image a un `HEALTHCHECK` : MariaDB répond au ping, php-fpm répond sur `/ping`, nginx répond sur `/healthz`. Le compose attend qu'un service soit en bonne santé avant de lancer celui qui en dépend : `mariadb`, puis `migrate`, qui doit se terminer sans erreur, puis `backend`, `scheduler` et `bornes`, puis `nginx`. `scheduler` remplace le healthcheck de l'image par la présence du processus `schedule:work` ; `migrate`, qui ne lance pas php-fpm, le désactive.
- Trois réseaux : `donnees` (interne, sans accès à Internet) relie `mariadb`, `migrate`, `backend`, `scheduler` et `bornes` ; `web` relie `backend`, `nginx`, `prometheus` et `grafana` ; `iot` relie `mosquitto`, `backend` et `bornes`. nginx ne voit pas la base.
- `migrate`, `backend`, `scheduler` et `bornes` partagent la même configuration (bloc `x-laravel-environment` du compose) ; seul `migrate` lance les migrations, une seule fois : les répliques de `backend` ne se gênent pas au démarrage.
- Le code est dans les images, pas dans un volume : un redéploiement sert toujours la nouvelle version.
- Passage à l'échelle : `BACKEND_REPLICAS=3` dans `.env`, ou `docker compose up -d --scale backend=3`, lance trois répliques de l'API. nginx les retrouve par le DNS de Docker (relu toutes les 10 s), leur envoie les requêtes à tour de rôle et écarte 10 s une réplique qui ne répond pas. Détails et mesures dans [docs/r507-pipeline.md](docs/r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle).
- `MQTT_USERNAME` et `MQTT_PASSWORD` sont obligatoires : sans eux, `migrate` ne peut pas écrire les comptes du broker, et `mosquitto` ne démarre pas. Après avoir déclaré une borne (`docker compose exec backend php artisan bornes:creer …`), `docker compose kill -s HUP mosquitto` fait relire les comptes au broker, sans coupure.
- L'image nginx se construit par `docker compose build` : elle récupère `public/` dans `scubatana.backend` grâce au contexte de build supplémentaire `backend` (`additional_contexts`). Un `docker build` seul demande `--build-context backend=scubatana.backend`.
- Les images portent le nom `${DOCKERHUB_NAMESPACE}/scubanion-<service>:${IMAGE_TAG}`. Pour déployer une version publiée sans rebuild : `docker compose pull && docker compose up -d`.

### App mobile Android (build + installation)

Depuis `scubatana.frontend` (Node >= 22 requis pour Capacitor) :

```bash
npm install
npx cap add android   # une seule fois, génère le dossier android/
```

Puis, téléphone Android branché en USB avec le débogage activé.

Pour développer, avec l'API lancée sur ce poste (`php artisan serve`) :

```bash
npm run adb:install:debug
```

Cette commande active le pont USB (`adb reverse`, le `localhost:8000` du téléphone pointe vers ce poste), build une version debug et l'installe. L'app ne joint l'API que téléphone branché. Le pont saute dès que le câble est débranché ou qu'adb redémarre : l'app affiche alors « Impossible de joindre le serveur ». Il se rétablit sans rebuild avec `adb reverse tcp:8000 tcp:8000`. Le trafic HTTP non chiffré n'est autorisé que vers `localhost` et que dans ce build debug.

Pour une version release signée, qui appelle le serveur en ligne :

```bash
npm run adb:install
```

Cette commande build une version release signée et l'installe sur l'unique téléphone connecté, en mise à jour (`adb install -r`, sans perte des données locales de l'app). La clé de signature dev (`android-keystore/scubanion-dev.keystore`) est versionnée dans le dépôt pour simplifier le partage entre membres de l'équipe. Le dépôt étant public, l'APK des releases peut être signé par une clé distincte, gardée hors du dépôt : voir [scubatana.frontend/android-keystore/README.md](scubatana.frontend/android-keystore/README.md). L'adresse de l'API est choisie au build par le script : `NUXT_PUBLIC_API_URL_DEV` pour `adb:install:debug` (par défaut `http://localhost:8000`) et `NUXT_PUBLIC_API_URL_PROD` pour `adb:install` (par défaut `https://scuba.picsou06.fr`). Les deux se règlent dans `scubatana.frontend/.env`.

Une version debug et une version release ne peuvent pas se remplacer l'une l'autre : désinstaller l'app avant de changer de type de build.

## Contribuer

Les branches de travail partent de `develop` et y reviennent par pull request ; seule la PR de release `develop` → `master` fusionne dans `master`, ce qui crée le tag `vX.Y.Z` et la release. Branches, commits, relecture et release : [CONTRIBUTING.md](CONTRIBUTING.md).
