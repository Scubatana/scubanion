# Justifications IoT (R5.04)

Ce document justifie les choix de protocoles, supports de communication et standards IoT retenus dans Scubanion, ainsi que les raisons pour lesquelles certains outils vus en cours ne sont pas utilisés dans cette version (décision D5). La partie 3 explique comment le firmware de la borne est programmé.

## 1. Synthèse de la pile retenue

| Couche | Choix retenu | Rôle dans Scubanion | Justification technique |
| ------ | ------------ | ------------------- | ----------------------- |
| **Capteurs smartphone** | Podomètre matériel Android (`TYPE_STEP_COUNTER`) + Google Play Local Recording | Comptage des pas quotidiens et rattrapage hors ligne | Consommation énergétique minimale (coprocesseur capteur), pas de service permanent en arrière-plan |
| **Interaction physique borne** | **NFC NDEF** (ST25DV16K côté borne, tag URI HTTPS) | Déclenchement d'un passage à la borne par contact (< 4 cm) | Prouve la proximité physique instantanée sans appairage préalable ni application tierce requise au moment du tap (l'OS ouvre directement `https://scuba.picsou06.fr/b/{jeton}`) |
| **Téléphone ↔ Serveur** | **HTTPS / REST JSON** + jetons Bearer Laravel Sanctum | Synchronisation des pas, quêtes, amis, passages en borne | Chiffrement TLS natif, compatibilité avec les captures hors ligne rejouées sous 24 h, débogage simple et cache HTTP sur les catalogues |
| **Borne ↔ Serveur** | **MQTT** (Mosquitto, en TLS sur le port 8883 pour les bornes, voir [mqtt.md](mqtt.md#chiffrement-tls)) | Signal de vie (`etat`) des bornes et envoi des messages d'écran (`affichage`) | Protocole léger adapté aux microcontrôleurs ESP32 sous Wi-Fi, support natif du **LWT** (Last Will and Testament) pour détecter les pannes réseau et des messages **retained** |
| **Authenticité des passages** | **HMAC-SHA256** sur `{code}.{heure_base36}` | Validation hors ligne et en ligne des jetons de passage | Chaque borne ne stocke que son secret ; aucune connectivité synchrone critique n'est requise côté téléphone au moment du scan (tolérance hors ligne 24 h) |
| **Horloge borne** | **RTC DS3231**, corrigée par **NTP** | Horodatage des jetons pour l'anti-rejeu | Au démarrage, la borne reprend l'heure du DS3231, qui la garde grâce à sa pile, et écrit un jeton sans attendre le Wi-Fi. NTP la corrige ensuite toutes les heures. Vérifié sur la carte le 29/11/2026 |

## 2. Décision D5 : pourquoi Apache Kafka et oneM2M ne sont pas retenus en v1

Dans le cadre du cours R5.04, **MQTT**, **Apache Kafka** et **oneM2M** ont été étudiés. Après évaluation par rapport aux contraintes du projet (monolithique modulaire déployé sur un seul VPS, quelques dizaines de bornes au lancement, sobriété numérique), seuls **MQTT + REST JSON** sont retenus pour la version 1 :

### Pourquoi pas Apache Kafka ?
1. **Empreinte mémoire et exploitation** : un cluster Kafka (JVM, stockage de segments, coordination KRaft) consomme à lui seul plusieurs centaines de Mo à plusieurs Go de RAM, ce qui est disproportionné face aux autres services du VPS (MariaDB, PHP-FPM, Mosquitto, Nginx, Prometheus/Grafana).
2. **Adéquation au besoin** : les messages IoT de Scubanion sont à faible débit (un signal de vie toutes les 30 secondes par borne sur `etat`, et un court message sur `affichage` lors d'un passage) et orientés temps réel léger vers un microcontrôleur ESP32. Mosquitto répond directement au besoin en quelques Mo de RAM.
3. **Seuil de bascule identifié** : si le parc dépassait plusieurs milliers de bornes avec analytique temps réel multi-consommateurs, un pont MQTT → Kafka (Kafka Connect / EMQX) pourrait être inséré sans modifier le firmware des bornes.

### Pourquoi pas oneM2M ?
1. **Complexité d'interopérabilité inutile en v1** : oneM2M (CSE, AE, arborescence de ressources `<container>` / `<contentInstance>`, bindings HTTP/MQTT/CoAP dédiés) est conçu pour fédérer des écosystèmes IoT hétérogènes multi-opérateurs à grande échelle. Dans Scubanion, la borne, l'application mobile et l'API appartiennent au même domaine fonctionnel maîtrisé par l'équipe.
2. **Surcharge de développement et de bande passante** : maintenir une couche oneM2M alourdirait la charge utile sur l'ESP32 et dupliquerait le modèle métier déjà géré en base relationnelle (bornes, passages, quêtes) sans apporter de service supplémentaire au joueur ni au partenaire B2B.
3. **Évolutivité** : les topics MQTT sont déjà normalisés (`scubanion/bornes/{code}/etat`, `affichage`), ce qui permettrait d'exposer ultérieurement une passerelle IPE (Interworking Proxy Entity) vers un CSE oneM2M si une collectivité l'exigeait.

## 3. Le firmware de la borne

La borne tourne sur un ESP32 (choix du matériel dans [borne-materiel.md](borne-materiel.md), décision D3). Cette partie explique comment on a écrit son firmware (`scubatana.borne`, version 0.7.0) et pourquoi on l'a fait comme ça.

### Arduino avec PlatformIO, plutôt qu'ESP-IDF

On a choisi le framework Arduino, compilé avec PlatformIO. ESP-IDF, le framework officiel d'Espressif, donne plus de contrôle (tâches FreeRTOS, réglages fins du Wi-Fi), mais on n'en avait pas besoin : la borne fait peu de choses à la fois. Et comme le core Arduino de l'ESP32 est construit sur ESP-IDF, on garde quand même les fonctions de l'ESP32 qui nous servent : NTP, le PWM `ledc` pour baisser l'écran, le client TLS. Surtout, les bibliothèques de nos composants existent déjà en Arduino : l'écran ST7789 (Adafruit), le texte avec accents (U8g2), l'anneau de LED (Adafruit NeoPixel) et le client MQTT (256dpi/MQTT).

PlatformIO plutôt que l'IDE Arduino, pour deux raisons. D'abord, les dépendances sont déclarées dans `platformio.ini`, donc tout le monde et la CI les installent de la même façon. La plateforme y est figée (`espressif32 @ 6.9.0`) ; les bibliothèques sont bornées à leur version majeure (`^`), si bien qu'une version mineure plus récente peut être prise à une nouvelle installation. Ensuite, on peut y déclarer un deuxième environnement, `native`, qui compile une partie du firmware pour le PC afin de la tester (voir plus bas).

### Une boucle qui ne bloque jamais

Un téléphone lit le tag en quelques millisecondes, et le joueur ne le laisse posé qu'une ou deux secondes. Si la borne restait bloquée à attendre le Wi-Fi, le broker ou la fin d'une animation, elle raterait des passages. Du coup, le firmware ne fait jamais de longue pause : `loop()` appelle à chaque tour des fonctions courtes (`watchPhone`, `keepMqttConnected`, `updateScreen`, `updateRing`, puis l'écriture du jeton), et chacune regarde avec `millis()` si c'est le moment d'agir. La seule attente, c'est quelques millisecondes après l'écriture dans la puce NFC, le temps qu'elle programme sa mémoire (250 ms au pire).

L'arrivée du téléphone est signalée par la broche GPO de la puce, branchée sur une interruption (front descendant sur IO35). La fonction d'interruption ne fait que lever un drapeau (`volatile bool`, fonction placée en RAM avec `IRAM_ATTR`), et c'est la boucle qui va ensuite lire la puce en I2C, parce qu'on ne fait pas d'I2C dans une interruption. Au repos, la borne ne lit la puce qu'une fois par seconde, au cas où une impulsion serait ratée ; après une impulsion, elle la lit toutes les 100 ms.

Le seul endroit où la boucle peut vraiment attendre, c'est la connexion au broker. On a donc limité ces attentes à 2 s pour la connexion et 5 s pour la négociation TLS (au lieu de 30 s et 120 s par défaut), on espace les tentatives (10 s, 20, 40, puis une par minute) et on n'en lance aucune pendant qu'un téléphone est posé. On l'a appris en testant : avec les valeurs par défaut, une borne qui n'arrivait pas à joindre le broker ne voyait plus du tout les téléphones.

Les durées se comparent toujours par soustraction (`millis() - debut >= duree`). Comme ça, le calcul reste juste quand `millis()` repasse à zéro au bout de 49 jours, et c'est testé pour la détection du téléphone et pour l'anneau.

### La logique séparée du matériel, et testée sur le PC

Le firmware est coupé en deux :

- `lib/` contient la logique, en C++ standard, sans rien d'Arduino : le jeton et sa signature (`token`), le contenu du tag NFC (`ndef`), les registres de la puce NFC (`st25dv`) et de l'horloge (`rtc`), la détection du téléphone (`presence`), les messages MQTT (`messages`), la coupure du texte en lignes (`text`) et les couleurs de l'anneau (`ring`) ;
- `src/` contient ce qui touche au matériel (I2C, écran, LED, Wi-Fi, MQTT) et s'appuie sur `lib/`.

Comme `lib/` ne dépend pas d'Arduino, PlatformIO la compile aussi pour le PC, et on la teste avec Unity : 66 tests aujourd'hui, lancés par `pio test -e native` à chaque PR. Pour que ce soit testable, ces fonctions ne lisent jamais l'heure elles-mêmes, on la leur donne. Par exemple, `presence` reçoit le temps en paramètre au lieu d'appeler `millis()`, donc un test peut simuler « champ présent à 0 s, coupé à 1 s, revenu à 2 s » et vérifier que le téléphone n'est pas compté comme reparti.

Le SHA-256 et le HMAC sont écrits dans `lib/token` au lieu d'utiliser ceux de l'ESP32 (mbedTLS), pour que le même code tourne sur la carte et dans les tests. Le firmware et l'API sont vérifiés avec les mêmes jetons de référence ([mqtt.md](mqtt.md#jetons-de-référence)) : si l'un des deux change sa façon de signer, les tests cassent des deux côtés.

### La sécurité dans la borne

Une borne est posée dans un lieu public, donc on part du principe que n'importe qui peut la scanner avec n'importe quelle appli, écouter son réseau ou essayer de se faire passer pour elle.

- Le jeton est signé avec un secret propre à chaque borne (HMAC-SHA256), il est daté et il ne sert qu'une fois : recopier un jeton ou en inventer un ne marche pas. Aucun identifiant de joueur ne passe par la borne.
- Le secret ne sort jamais de la borne. Le mot de passe MQTT et le mot de passe I2C de la puce en sont dérivés (HMAC des textes `mqtt` et `nfc-i2c`) : il n'y a rien de plus à stocker, et quelqu'un qui intercepterait un de ces mots de passe ne retrouverait pas le secret.
- MQTT passe en TLS sur le port 8883. La borne vérifie le certificat du broker avec les autorités racines de Let's Encrypt gravées dans le firmware, donc un faux broker est refusé. Chaque borne a son propre compte, et ne peut écrire que sur son `etat` et lire que son `affichage`.
- La puce NFC est verrouillée au premier démarrage. Sortie d'usine, n'importe quel téléphone pouvait la réécrire, par exemple pour remplacer le lien de la borne par un faux site. Le firmware interdit l'écriture en NFC et verrouille la configuration de la puce (détail dans [borne-materiel.md](borne-materiel.md#protéger-la-puce-nfc)).
- La borne n'écrit jamais dans la puce pendant qu'un téléphone la lit, pour qu'il ne tombe pas sur un mélange de l'ancien et du nouveau jeton.

### Ce que les essais sur la carte ont changé

Pas mal de choix viennent de mesures faites sur la vraie carte, pas de la théorie :

- pendant une lecture, le téléphone coupe parfois son champ NFC pendant une seconde environ (mesuré le 29/11/2026). C'est pour ça que la borne attend 2 secondes sans champ avant de considérer qu'il est reparti ;
- la puce refuse l'I2C pendant qu'un téléphone la lit, et le core de l'ESP32 écrivait une erreur à chaque refus. On a coupé son journal (`CORE_DEBUG_LEVEL=0`) et la borne écrit ses propres messages ;
- jusqu'à la version 0.5.0, la borne lisait la puce toutes les 100 ms en permanence. Depuis la 0.6.0, c'est la GPO qui la réveille, et on a vu sur la carte que la résistance de tirage de 10 kΩ est obligatoire, puisque IO35 n'en a pas en interne ;
- pour l'anneau, un plafond de 350 mA protège l'alimentation si une couleur trop forte était ajoutée plus tard.
