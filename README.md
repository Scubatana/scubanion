# Scubanion

> Il ne grandit que si toi tu sors.

Scubanion est un compagnon virtuel, façon Tamagotchi, qui évolue grâce à la marche et aux rencontres réelles de son propriétaire. Le projet répond à la sédentarité et à l'isolement social des 18 à 29 ans. Il est réalisé par l'équipe Scubatana (Thomas Bandieras, Evan Dalmasso, Hamza Karrouchi, Shaleena Lesueur) dans le cadre du BUT3 à l'IUT.

1. [Présentation](#présentation)
2. [Compiler](#compiler)
3. [Déployer](#déployer)
4. [Lancer](#lancer)
5. [Documentation](#documentation)

## Présentation

<p align="center">
  <img src="docs/images/app-accueil.png" alt="Écran Accueil" width="200">
  <img src="docs/images/app-carte.png" alt="Écran Carte" width="200">
  <img src="docs/images/app-quetes.png" alt="Écran Quêtes" width="200">
  <img src="docs/images/app-compagnon.png" alt="Écran Compagnon" width="200">
</p>

### Fonctionnement

- **Marcher** : le podomètre du téléphone compte les pas, qui donnent de l'XP au compagnon.
- **Explorer** : des quêtes géolocalisées envoient le joueur vers des lieux réels.
- **Se rencontrer** : deux joueurs valident leur rencontre en scannant un QR code, ou en passant à la même borne peu de temps l'un après l'autre.
- **Passer à une borne** : le téléphone lit un jeton NFC signé, l'API le vérifie et la borne affiche le résultat.

Le serveur calcule toutes les récompenses, pour qu'un téléphone modifié ne puisse pas les fausser. Le détail est dans les [règles du jeu](docs/regles-du-jeu.md).

### Architecture

```mermaid
flowchart LR
  BORNE["Borne ESP32"] -.->|"jeton NFC"| APP["App Android"]
  APP -->|"HTTPS"| NGINX["nginx"]
  NGINX --> API["API Laravel"]
  API --> DB[("MariaDB")]
  API <-->|"MQTT"| BROKER["Mosquitto"]
  BROKER <-->|"MQTT sur TLS"| BORNE
```

| Dossier | Rôle | Technologies |
| --- | --- | --- |
| `scubatana.frontend` | App Android : pas, carte, quêtes, NFC, QR code | Nuxt 4, Vue 3, TypeScript, Capacitor 8 |
| `scubatana.backend` | API et règles du jeu | PHP 8.4, Laravel 13 |
| `scubatana.borne` | Firmware de la borne : NFC, écran, LED, MQTT | ESP32, C++, Arduino, PlatformIO |
| `scubatana.mariadb` | Base de données | MariaDB 11.4 |
| `scubatana.mosquitto` | Broker MQTT des bornes | Mosquitto |
| `scubatana.nginx` | Point d'entrée HTTP en production | nginx 1.27 |
| `scubatana.prometheus`, `scubatana.grafana` | Supervision en production | Prometheus, Grafana |
| `scubatana.phpmyadmin` | Administration de la base en développement | phpMyAdmin 5.2 |
| `scubatana.demo` | Maquettes statiques des écrans | HTML, CSS |

## Compiler

### Récupérer le code

```bash
git clone https://github.com/Scubatana/scubanion.git
cd scubanion
```

### Prérequis

| Pour | Outils |
| --- | --- |
| Tout le projet | Git, Docker avec le plugin Compose v2 |
| L'API | PHP 8.4 avec `pdo_mysql` et `pdo_sqlite`, Composer 2 |
| L'app | Node 22.22.3 ou plus récent dans la branche 22, ou Node 24.15 et plus. Nuxt ne prend pas officiellement en charge Node 23 |
| L'APK | JDK 21, SDK Android 36, `adb`, variable `ANDROID_HOME` |
| La borne | PlatformIO 6.1 (`pip install "platformio~=6.1"`), et un compilateur C++ pour les tests |

Les commandes de chaque bloc partent de la racine du dépôt.

### API

PHP ne se compile pas : il suffit d'installer les dépendances.

```bash
cd scubatana.backend
composer install
```

### App Android

```bash
cp -n scubatana.frontend/.env.example scubatana.frontend/.env
cd scubatana.frontend
npm ci
```

Le projet `android/` est versionné, il n'y a pas à le générer. L'adresse de l'API est figée dans l'app au moment du build, d'où la variable placée devant la commande.

**APK de debug**, qui appelle l'API du poste :

```bash
cd scubatana.frontend
NUXT_PUBLIC_API_URL=http://localhost:8000 npm run cap:sync
cd android && ./gradlew assembleDebug
```

**APK de release**, signé, qui appelle le serveur en ligne. Renseigner d'abord `ANDROID_KEYSTORE_PASSWORD` et `ANDROID_KEY_PASSWORD` dans `scubatana.frontend/.env` (à demander à l'équipe) :

```bash
cd scubatana.frontend
set -a && source .env && set +a
NUXT_PUBLIC_API_URL=https://scuba.picsou06.fr npm run cap:sync
cd android && ./gradlew assembleRelease
```

Les fichiers produits sont `app-debug.apk` et `app-release.apk`, dans `scubatana.frontend/android/app/build/outputs/apk/`. Le choix de la clé de signature est expliqué dans [android-keystore](scubatana.frontend/android-keystore/README.md).

### Firmware de la borne

```bash
cd scubatana.borne
cp -n include/borne_config.example.h include/borne_config.h
pio run -e borne
```

Renseigner le code, le secret et le Wi-Fi dans `borne_config.h`, que git ignore. Le code et le secret viennent de la commande `bornes:creer` ([mettre une borne en service](docs/mqtt.md#mettre-une-borne-en-service)). Le montage est décrit dans [borne-materiel.md](docs/borne-materiel.md).

### Images Docker

```bash
cp -n .env.exemple .env
docker compose build
```

Cette commande construit `scubanion-backend`, `scubanion-nginx`, `scubanion-mariadb` et `scubanion-mosquitto`. Passer par Compose est nécessaire : l'image nginx récupère les fichiers publics de l'API grâce à un contexte de build supplémentaire.

## Déployer

### Configurer la production

Sur le serveur, copier `.env.exemple` en `.env` puis renseigner :

| Variable | Valeur |
| --- | --- |
| `APP_KEY` | résultat de `echo "base64:$(openssl rand -base64 32)"`, à conserver ensuite : elle chiffre aussi les secrets des bornes |
| `APP_URL` | adresse publique du site |
| `DB_PASSWORD`, `DB_ROOT_PASSWORD` | mots de passe de la base |
| `MQTT_USERNAME`, `MQTT_PASSWORD` | compte de l'API sur le broker, qui ne démarre pas sans eux |
| `MQTT_TLS_DIR` | dossier du certificat présenté aux bornes ([chiffrement TLS](docs/mqtt.md#chiffrement-tls)) |
| `GRAFANA_ADMIN_PASSWORD` | obligatoire : Compose refuse de démarrer sans elle |
| `MAIL_MAILER`, `BREVO_API_KEY`, `MAIL_FROM_ADDRESS` | `brevo`, la clé d'API et une adresse d'expéditeur validée dans Brevo |
| `DOCKERHUB_NAMESPACE`, `IMAGE_TAG` | compte DockerHub et version à déployer, par exemple `v1.2.3` |

Remplacer toutes les valeurs `changeme`. Si Brevo refuse l'adresse IP du serveur, l'autoriser dans les réglages de sécurité du compte Brevo.

### Démarrer la pile

En construisant les images sur place :

```bash
docker compose up -d --build
```

Une fois la version voulue publiée sur DockerHub, on peut la télécharger à la place. `DOCKERHUB_NAMESPACE` désigne alors le compte qui publie les images :

```bash
docker compose pull
docker compose up -d --no-build
```

Le service `migrate` applique les migrations et écrit les comptes MQTT, puis s'arrête : c'est normal. L'API, le planificateur, l'écoute des bornes et nginx démarrent ensuite. Pour contrôler :

```bash
docker compose ps -a
curl --fail http://localhost:8000/up
```

| Service | Accès par défaut |
| --- | --- |
| nginx | port 8000 (`NGINX_PORT`), en HTTP : le HTTPS est à assurer devant lui |
| Mosquitto | port 8883 (`MQTT_TLS_PORT`), en TLS |
| Grafana, Prometheus | ports 3001 et 9090, sur `127.0.0.1` seulement : passer par un tunnel SSH |

Pour absorber plus de charge, augmenter `BACKEND_REPLICAS`. Les mesures et les limites sont dans [r507-pipeline.md](docs/r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle).

### Réinstaller ou revenir en arrière

Le playbook Ansible copie la configuration, télécharge les images et vérifie `/up` :

```bash
cp -n deploy/inventory.example.yml deploy/inventory.yml
DEPLOY_HOST=<serveur> IMAGE_TAG=<version> ansible-playbook -i deploy/inventory.yml deploy/deploy.yml
```

Les prérequis sont dans [deploy/README.md](deploy/README.md).

### Déploiement automatique

1. Chaque pull request lance les tests de l'API, de l'app et de la borne sur GitHub Actions.
2. La fusion de `develop` dans `master` crée le tag `vX.Y.Z` et la release GitHub.
3. Ce tag, une fois copié sur le GitLab de l'IUT, lance le pipeline complet : tests, qualité, build, vérification, publication de l'APK et des images, puis déploiement sur le serveur.

Les jobs, les runners et les variables à définir sont dans [r507-pipeline.md](docs/r507-pipeline.md#2-chaîne-cicd-de-bout-en-bout).

## Lancer

### 1. Préparer la configuration

```bash
cp -n .env.exemple .env
cp -n scubatana.backend/.env.example scubatana.backend/.env
cp -n scubatana.frontend/.env.example scubatana.frontend/.env
```

Dans `scubatana.backend/.env`, donner à `DB_PASSWORD` **la même valeur que dans le `.env` racine** (`changeme` par défaut). `MQTT_USERNAME` et `MQTT_PASSWORD` doivent aussi être identiques dans les deux fichiers.

MariaDB ne lit ces mots de passe qu'à la création de son volume : les modifier plus tard dans `.env` ne change pas ceux de la base.

### 2. Démarrer la base et l'API

```bash
docker compose -f dev-docker-compose.yml up -d mariadb phpmyadmin
cd scubatana.backend
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

Si `migrate` ne parvient pas à joindre la base, attendre quelques secondes qu'elle finisse de s'initialiser. L'option `--seed` crée un compte de test (`test@example.com`) et des quêtes : ne l'utiliser qu'une fois.

L'API répond sur `http://localhost:8000/api` et phpMyAdmin sur `http://localhost:8080`.

### 3. Démarrer l'app

**Dans le navigateur**, sur `http://localhost:3000`, sans podomètre ni NFC :

```bash
docker compose -f dev-docker-compose.yml up frontend
```

**Sur un téléphone Android** branché en USB, débogage activé, après `npm ci` dans `scubatana.frontend` :

| Commande, depuis `scubatana.frontend` | Résultat |
| --- | --- |
| `npm run adb:install:debug` | compile et installe la version debug, reliée à l'API du poste |
| `npm run adb:install` | compile et installe la version release, reliée au serveur en ligne |

- Si l'app debug affiche « Impossible de joindre le serveur », rétablir le pont USB avec `adb reverse tcp:8000 tcp:8000`. Il saute dès que le câble est débranché.
- Désinstaller l'app avant de passer de debug à release, ou l'inverse : les signatures diffèrent.

**Se connecter** : l'app demande un email puis un code à 6 chiffres. Avec `MAIL_MAILER=log`, le réglage par défaut, aucun mail ne part : le code s'écrit dans `scubatana.backend/storage/logs/laravel.log`.

### 4. Ajouter les bornes (facultatif)

Une fois la base migrée, créer les comptes du broker avant de le démarrer :

```bash
(cd scubatana.backend && php artisan bornes:comptes-mqtt)
docker compose -f dev-docker-compose.yml up -d mosquitto
(cd scubatana.backend && php artisan bornes:creer chateau-01 "Borne du Château")
docker compose -f dev-docker-compose.yml kill -s HUP mosquitto
```

La dernière commande fait relire les comptes au broker. Ensuite, depuis `scubatana.backend` :

- `php artisan bornes:ecouter` reçoit les signaux de vie ;
- `php artisan bornes:simuler chateau-01` remplace une vraie borne.

Pour une vraie borne, suivre [tester une borne en dev](docs/mqtt.md#tester-une-borne-en-dev), puis depuis `scubatana.borne` :

```bash
pio run -e borne -t upload
pio device monitor
```

### 5. Lancer les tests

```bash
(cd scubatana.backend && php artisan test)
(cd scubatana.frontend && npm test)
(cd scubatana.borne && pio test -e native)
```

Les tests de l'API utilisent SQLite en mémoire : ils n'ont pas besoin de Docker et ne touchent pas à la base de développement.

## Documentation

- [Rapport de projet](docs/rapport.md) : description, architecture, choix de conception, répartition du travail, dépôt et stratégie Git
- [Contribuer](CONTRIBUTING.md) : branches, commits, relecture et releases
- [Sécurité](SECURITY.md) : signaler une faille
- [Cahier des charges](docs/cahier-des-charges.md)
- [Contrat de l'API](docs/api/README.md) et [modèle de données](docs/modele-de-donnees.md)
- [Protocole des bornes](docs/mqtt.md) et [matériel](docs/borne-materiel.md)
- [Règles du jeu](docs/regles-du-jeu.md), [fonctionnalités sociales](docs/fonctionnalites-sociales.md) et [apparence du compagnon](docs/skins-compagnon.md)
- [Pipeline et supervision](docs/r507-pipeline.md) et [justifications techniques](docs/r504-justifications.md)
