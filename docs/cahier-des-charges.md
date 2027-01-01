# Cahier des charges - Scubanion

- **Projet** : Scubanion · **Équipe** : Scubatana · Projet BUT3-IoT (IUT)
- **Membres** : BANDIERAS Thomas · DALMASSO Evan · KARROUCHI Hamza · LESUEUR Shaleena
- **Version** : 0.19 du 01/01/2027
- **Sources** : cours R5.07, programme de R5.04, consignes de R5.01, notes de l'équipe, README et maquettes du dépôt

Ce document résume le projet et les règles à respecter. C'est notre référence commune et notre liste de suivi : on coche au fil de l'avancement, et chaque décision met le document à jour (par PR, comme le code). Les éléments marqués *proposition* sont à valider en équipe.

**Légende** : **Must** = indispensable au rendu · **Should** = prévu · **Could** = bonus si le temps le permet · `D1` à `D10` = décisions à prendre (§ 8).

---

## 1. Le projet en bref

- **Sujet imposé** : « Le projet BUT3-IoT porte sur l'exploration des adaptations possibles de l'être humain à son environnement grâce à l'IoT. »
- **Notre problématique** : comment réadapter l'homme à son environnement ?
- **Problème ciblé** : la sédentarité et l'isolement social.
- **Cible** : étudiants et jeunes actifs connectés, de 18 à 29 ans. Marché pilote : Nice.
- **Notre réponse** : un compagnon virtuel, façon Tamagotchi, qui ne grandit que si son propriétaire sort. *« Il ne grandit que si toi tu sors. »*

Comment ça marche :

1. Le **podomètre du téléphone** compte les pas du joueur, sans matériel supplémentaire : ils font gagner de l'XP à son compagnon.
2. Des **quêtes géolocalisées** l'envoient vers des lieux réels : parcs, points d'intérêt.
3. Quand deux joueurs **se rencontrent physiquement** (l'un scanne le QR code de l'autre, ou ils passent à la même borne peu de temps l'un après l'autre), la rencontre est validée, rapporte un bonus d'XP à chacun et fait avancer leurs quêtes de rencontre.
4. Des **bornes IoT** (lecteur NFC + écran), installées dans des lieux publics ou chez des partenaires, débloquent skins, récompenses, événements, jeux et énigmes. Exemple de collab : une borne dans un musée niçois qui débloque un accessoire exclusif au lieu.

## 2. Charte de projet

> **La charte complète est dans [docs/r501/](r501/)**, au format attendu par le cours de R5.01 :
> cadrage, périmètre et contraintes, pilotage, puis l'analyse des risques.
> Cette section-ci en est la partie opérationnelle, celle qu'on tient à jour chaque semaine :
> les objectifs, les indicateurs et le plan d'action. Les deux doivent rester cohérentes.

Cette section est notre engagement commun : ce que le projet doit atteindre (§ 2.1), comment on mesure si on y va (§ 2.2) et qui fait quoi jusqu'à la soutenance (§ 2.3). Elle se relit à chaque jalon du § 9 et se met à jour comme le reste du document, par PR.

### 2.1 Objectifs SMART

**O1 - Produit.** Livrer au **12/12/2026** une application Android et une borne IoT fonctionnelles couvrant les **18 exigences *Must*** du § 5, et en faire la démonstration en direct le 13/01/2027.

| Critère | Comment il est tenu |
| --------- | ------------------- |
| Spécifique | Périmètre fermé : les 18 exigences *Must* (6 `APP-`, 2 `PAS-`, 6 `BOR-`, 4 `BCK-`). Les *Should* et *Could* sont hors objectif. |
| Mesurable | Cases *Must* cochées au § 5, sur 18. Démonstration réussie = les trois briques (téléphone → serveur → borne) enchaînées sans intervention manuelle. |
| Atteignable | 11 semaines à 4 personnes. Les *Should* et *Could* servent de variable d'ajustement ; gel des fonctionnalités le 05/12. |
| Réaliste | C'est le livrable noté de la SAE et le support de la soutenance. |
| Temporel | Rendu le 12/12/2026, démonstration le 13/01/2027. |

**O2 - Industrialisation.** Mettre en service au **08/11/2026** un pipeline GitLab CI qui, à chaque fusion sur `master`, enchaîne tests → SonarQube → build → publication DockerHub → déploiement automatique, avec une couverture de tests d'au moins **60 %** et **aucun bug bloquant** SonarQube.

| Critère | Comment il est tenu |
| --------- | ------------------- |
| Spécifique | Les cinq étapes nommées, sur le dépôt GitLab IUT, déclenchées par la fusion sur `master`. |
| Mesurable | Pipeline vert de bout en bout ; couverture ≥ 60 % ; 0 bug bloquant ; 0 adresse IP et 0 secret en dur. |
| Atteignable | Les commandes de test existent déjà (`composer test`) ; chaque membre porte une étape du pipeline (§ 7). |
| Réaliste | Exigence explicite de R5.07, et elle est notée (§ 6.2). |
| Temporel | 08/11/2026, fin du jalon J2. |

**O3 - Validation terrain.** Valider le modèle économique avant le **29/11/2026** avec **2 partenaires niçois** signataires d'une lettre d'intention et **20 testeurs** du campus ayant utilisé l'app pendant au moins 7 jours.

*Cible revue à la baisse le 13/10* : elle était de 3 partenaires et 30 testeurs. Le point d'avancement du 13/10 montre que la borne, qui est le chemin critique, n'est pas commencée ; tenir 3 signatures en six semaines tout en la construisant n'était pas réaliste.

| Critère | Comment il est tenu |
| --------- | ------------------- |
| Spécifique | 2 lettres d'intention couvrant 2 segments distincts parmi : une collectivité ou un office de tourisme, un lieu à billetterie, un commerce de proximité. Et 20 testeurs identifiés. |
| Mesurable | Nombre de lettres signées ; nombre de testeurs actifs au moins 7 jours ; grille tarifaire du Business Model Canvas confrontée en rendez-vous. |
| Atteignable | Le campus fournit le vivier de testeurs. 7 semaines pour 2 signatures, soit une dizaine de rendez-vous à provoquer. |
| Réaliste | Répond aux attentes de R5.01 et R5.13, et lève les hypothèses non validées du Business Model Canvas ([docs/bmc-reponses-relecture.md](bmc-reponses-relecture.md)). |
| Temporel | 29/11/2026, fin du jalon J3. |

### 2.2 Indicateurs de suivi

| # | Indicateur | Mesure | Cible | Fréquence |
| - | ---------- | ------ | ----- | ---------- |
| K1 | Avancement du périmètre *Must* | Cases *Must* cochées au § 5, divisées par 18 | 100 % au 05/12 ; au moins 50 % au 08/11 | Hebdomadaire |
| K2 | Santé du pipeline | Part de pipelines verts sur `master` sur 7 jours, et durée médiane d'exécution | ≥ 90 % de verts, durée < 10 min | Hebdomadaire |
| K3 | Qualité du code | Couverture de tests et nombre de bugs bloquants ou critiques dans SonarQube | ≥ 60 % de couverture, 0 bloquant | À chaque pipeline, relevé le vendredi |
| K4 | Équilibre des contributions | Commits et revues de PR par membre sur 7 jours | Chacun : ≥ 5 commits et ≥ 2 revues | Hebdomadaire |
| K5 | Fiabilité du passage en borne | Part de passages NFC réussis sur une série de 20 essais, du téléphone jusqu'à la récompense affichée | ≥ 95 % au 29/11 | Hebdomadaire, dès que le prototype existe |
| K6 | **Rétention à 30 jours** | Part des joueurs encore actifs 30 jours après leur inscription, par cohorte | ≥ 10 %, plus du double de la moyenne du marché (4 %) | Mensuelle, dès le pilote |
| K7 | **Lieux partenaires et revenu récurrent** | Nombre de lieux sous contrat facturé, et revenu mensuel | 2 lieux payants au 30/06/2027, 25 lieux fin 2027, puis 70 lieux et environ 3 400 €/mois fin 2028 | Mensuelle |

**K6 et K7 sont les indicateurs d'entreprise** : K1 à K5 disent si on livre, K6 et K7 disent si le produit trouve son marché. K6 est le plus important des sept : si la rétention ne tient pas, il n'y a plus d'audience à vendre aux lieux, et le modèle économique s'effondre. Le détail de ces deux indicateurs, et la décision que chacun déclenche, sont dans la charte de projet ([r501/charte-de-projet.pdf](r501/charte-de-projet.pdf), § 6).

K4 existe parce que **Git est noté individuellement** (§ 6.5) : un membre qui ne committe pas est pénalisé même si l'équipe livre. Les indicateurs se relèvent en début de réunion hebdomadaire. Un indicateur hors cible **deux semaines de suite** déclenche un arbitrage : réduction du périmètre *Should* et *Could*, ou réaffectation d'un lot.

**Relevé du 14/10/2026**

| Indicateur | Valeur | État |
| ---------- | ------ | ---- |
| K1 Avancement *Must* | 5 / 18, soit 28 % | En cours. 8 PR ouvertes couvriraient 9 exigences de plus. |
| K2 Santé du pipeline | - | Pipeline pas encore en service (échéance 08/11). |
| K3 Qualité du code | - | Couverture pas encore mesurée. |
| K4 Contributions | 47 / 13 / 1 / 0 commits | **Hors cible.** C'est notre premier sujet : voir le risque R1 de la charte. |
| K5 Passage en borne | - | Prototype pas encore monté (échéance 14/11). |
| K6 Rétention à 30 jours | - | Aucun joueur hors équipe à ce jour. Première mesure au pilote. |
| K7 Lieux et revenu | 0 lieu, 0 € | Aucun rendez-vous partenaire tenu. C'est l'action A2 de la charte. |

**Relevé du 17/11/2026**

| Indicateur | Valeur | État |
| ---------- | ------ | ---- |
| K1 Avancement *Must* | 15 / 18, soit 83 % | Au-dessus du palier de 50 % du 08/11. BOR-04 cochée (#76). Les 3 restantes : BOR-02 (#77 fusionnée, à valider sur la carte), APP-05 (#79 rencontres et #80 photos de sortie, en relecture), BOR-09 (#81 en relecture, à valider sur la carte). |
| K2 Santé du pipeline | - | Non relevé : le miroir vers GitLab IUT attend ses secrets (#68), donc le pipeline officiel ne tourne pas encore sur `develop` et `master`. |
| K3 Qualité du code | API 95,4 % ; app 93,8 % (`composables/`, `utils/`) | Mesuré en local (pcov et v8). Les composants Vue n'étaient pas mesurés : 44,5 % avec #82. SonarQube pas encore branché (D7, variables de #68). |
| K4 Contributions | Commits : Hamza 44, Shaleena 9, Thomas 7, Evan 1. Revues : Thomas 18, Hamza 15, Evan 15, Shaleena 15 | Du 10/11 à 0 h au 17/11 à 23 h 59, sur `develop`, hors commits de fusion (`git shortlog -sn --no-merges --since="2026-11-10 00:00" --until="2026-11-17 23:59"` : sans l'heure, `--since` part de l'heure du relevé) ; revues déposées sur GitHub sur la même période. Relevé le 17/11 à 11 h. **Hors cible pour Evan** (1 commit pour 5 visés) ; écart toujours fort entre Hamza et les autres. |
| K5 Passage en borne | - | Pas encore mesurable : l'écriture du jeton dans le tag NFC (#77) n'est pas validée sur la carte. |
| K6 Rétention à 30 jours | - | Aucun joueur hors équipe à ce jour. Première mesure au pilote. |
| K7 Lieux et revenu | 0 lieu, 0 € | Aucun rendez-vous partenaire tenu. C'est l'action A2 de la charte. |

### 2.3 Plan d'action du 13/10/2026 au 13/01/2027

Dix actions, chacune avec un responsable nommé et une échéance. Elles découlent du point
d'avancement du 13/10 : le logiciel avance vite, **la borne n'est pas commencée** et porte
6 exigences *Must* sur 18. C'est elle qui ordonne le plan.

| #   | Action                                                                                                                                              | Livrable vérifiable                                                     | Responsable      | Échéance       | Obj.   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------- | --------------- | ------ |
| A1  | Trancher `D3` (microcontrôleur), dont dépend le moyen matériel de `D2` (tranchée le 13/10), et **commander le matériel le jour même**                | Décision écrite au § 8, bon de commande, délai de livraison connu       | LESUEUR Shaleena | **17/10**       | O1     |
| A2  | Fusionner les 8 demandes de fusion ouvertes après revue croisée, et cocher les exigences correspondantes                                             | `master` à 14 exigences *Must* sur 18, tag `v0.2.0`                     | KARROUCHI Hamza  | 24/10           | O1     |
| A3  | Pipeline GitLab complet : tests avec mocks, SonarQube, build, publication DockerHub, déploiement automatique                                         | Un pipeline vert de bout en bout sur une fusion dans`master`            | DALMASSO Evan    | **08/11**     | O2     |
| A4  | Prototype de borne sur table : lecture NFC, publication MQTT, passage enregistré par le serveur (`BOR-02`, `BOR-03`)                                | Un passage de bout en bout filmé, visible dans la base                   | LESUEUR Shaleena | 14/11           | O1     |
| A5  | Consentements RGPD et suppression du compte dans l'application (`APP-06`)                                                                            | Parcours de consentement et suppression effective, testés                | DALMASSO Evan    | 14/11           | O1     |
| A6  | Démarcher les partenaires et recruter les testeurs : 10 rendez-vous visés pour 2 lettres d'intention, et 20 testeurs sur le campus                   | 2 lettres signées, 20 comptes actifs depuis 7 jours au moins             | DALMASSO Evan    | **29/11**     | O3     |
| A7  | Compagnon animé et quêtes côté application (`APP-03`, `APP-05`)                                                                                     | Niveau, humeur et santé qui évoluent ; une quête menée de bout en bout | DALMASSO Evan    | 21/11           | O1     |
| A8  | Récompense affichée en borne et monitoring : écran, inventaire, signal de vie remonté (`BOR-04`, `BOR-08`)                                         | Récompense visible à l'écran et dans l'inventaire ; bornes monitorées  | BANDIERAS Thomas | 29/11           | O1     |
| A9  | Mode hors ligne de la borne et campagne de tests : mocks MQTT et NFC, couverture portée à 60 % (`BOR-09`)                                           | Couverture ≥ 60 % et zéro bug bloquant dans SonarQube                   | KARROUCHI Hamza  | **05/12**     | O1 O2  |
| A10 | Gel, rendu et répétition : tag `v1.0.0`, documentation complète, trois répétitions chronométrées de la démonstration                                | Dépôt GitLab rendu le 12/12 ; démonstration tenue en moins de 10 minutes | Toute l'équipe   | **12/12**     | O1     |

**Jalons**

| Période            | Jalon            | Contenu                                                                                                              | *Must* visées |
| ------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------- | --------------- |
| 13 → 31 octobre    | `v0.2.0`       | Matériel commandé (**A1**), demandes de fusion intégrées (**A2**), pipeline amorcé                              | 14 / 18         |
| 1 → 30 novembre    | `v0.3.0`       | Pipeline complet (**A3**), borne qui lit et publie (**A4**), RGPD (**A5**), compagnon et quêtes (**A7**), récompense et monitoring (**A8**), terrain (**A6**) | 17 / 18         |
| 1 → 12 décembre    | `v1.0.0`       | Hors ligne et tests (**A9**),**gel le 05/12**, documentation,**rendu le 12/12** (**A10**)                 | 18 / 18         |
| 13 déc. → 13 janv. | Soutenance       | Répétitions chronométrées, support de présentation, démonstration en direct le 13/01                            | -              |

**Règles de suivi.** Point d'équipe chaque vendredi : chaque responsable dit *fait / en cours / bloqué*.
Une action non terminée est reportée **avec sa cause écrite**, jamais effacée. Toute action nouvelle
entre dans ce tableau avec un responsable et une échéance, sinon elle n'existe pas.

**Les actions du 09 au 23/10 sont closes.** Elles portaient sur le cadrage et les fondations
(décisions `D1`, identité Git, modèle de données, authentification, socle de l'app). Ce qui n'a pas
abouti est repris ci-dessus : `D3` dans **A1** (`D2` a été tranchée le 13/10), le pipeline dans **A3**.

## 3. Calendrier et livrables

| Échéance      | Date                                       | Contenu                                                       |
| --------------- | ------------------------------------------ | ------------------------------------------------------------- |
| Rendu           | **mardi 05/01/2027, 17 h**           | Code et rapport, déposés sur Moodle                         |
| Support         | **lundi 18/01/2027, 23 h 55**        | Diapositives de la soutenance, déposées sur Moodle          |
| Soutenance      | **mardi 19/01/2027** (groupe des alternants, à confirmer) | Créneau d'une heure : 20 min de gestion de projet et d'économie durable, 20 min de technique dont 5 min de démo, 20 min de questions. Dossier papier des livrables de gestion à remettre |
| Contrôle R5.07 | à confirmer                               | Écrit individuel de 60 min sur le cours, avec un peu de code |

Ces dates viennent de la lettre de commande et de Moodle. Les § 2 et 9 gardent celles que l'équipe s'était fixées avant de les recevoir : gel et rendu interne le 12/12/2026, soutenance le 13/01/2027.

Jalons intermédiaires : § 9.

## 4. Architecture

```mermaid
flowchart LR
  subgraph terrain["Sur le terrain"]
    APP["App Android<br/>Nuxt + Capacitor<br/>podomètre du téléphone"]
    APP2["Téléphone d'un autre joueur"]
    BORNE["Borne IoT<br/>microcontrôleur + NFC + écran"]
  end
  subgraph serveur["Serveur (conteneurs Docker)"]
    NGINX["nginx"]
    API["API Laravel"]
    DB[("MariaDB")]
    BROKER["Broker MQTT"]
    MON["Prometheus + Grafana"]
  end
  APP <-->|rencontre, QR code| APP2
  BORNE -.->|jeton signé par NFC, D2| APP
  APP -->|HTTPS, API REST : passages| NGINX --> API --> DB
  BORNE -->|MQTT via Wi-Fi : signal de vie| BROKER --> API
  API -->|MQTT : affichage| BROKER
  MON -.->|collecte des métriques| API
```

| Brique                | Techno                                                   | Pourquoi                                                                                                | État            |
| --------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------- |
| App mobile            | Nuxt 4, Vue 3, TypeScript, Capacitor 8 (Android)         | Une seule base web, accès natif au NFC et au podomètre par plugin                                                      | Connexion et inscription guidée (#106), profil, compagnon, pas, quêtes (dont photos de sortie, #104), amis (QR, partage choisi), rencontres par QR ou passage à la même borne (#105), carte, passages en borne par NFC avec file hors ligne. Plugin Bluetooth retiré |
| Borne                 | ESP32 avec écran tactile, tag NFC dynamique ST25DV, horloge DS3231, anneau de LED | Vrai système cyber-physique, programmé par l'équipe. Détail dans [borne-materiel.md](borne-materiel.md) | Carte reçue et brochage relevé ; firmware : jeton signé, MQTT en TLS (signal de vie, testament, affichage), écran, accessoire gagné au passage (#76), écriture du jeton dans le tag NFC (#77, à valider sur la carte), mise au repos de l'écran (#70), protection de la puce contre la réécriture (#91), horloge DS3231 (#81, validée sur la carte), nouveau jeton au départ du téléphone (#92). Reste l'anneau de LED |
| API                   | PHP 8.4, Laravel 13                                      | ORM, migrations, authentification et tests intégrés                                                   | Connexion, profil, compagnon, pas, quêtes, carte, amis, passages en borne, événements |
| Base de données      | MariaDB 11.4                                             | Données très relationnelles (amitiés, inventaires, passages) : un SGBD plutôt que des fichiers JSON | Joueurs, compagnons, pas, lieux, quêtes, récompenses, amitiés, bornes, passages, événements |
| Messagerie IoT        | MQTT (broker type Mosquitto)                             | Pub/sub léger, fait pour les objets contraints (vu en R5.04)                                           | Mosquitto conteneurisé, un compte par borne, abonné Laravel `bornes:ecouter` |
| Flux d'événements   | Kafka                                                    | Découpler la réception des événements des règles de jeu, pouvoir les rejouer (vu en R5.04)         | Écarté en v1 (D5) |
| Standard IoT          | oneM2M                                                   | Décrire les bornes selon un standard (vu en R5.04)                                                     | Écarté en v1 (D5) |
| Reverse proxy         | nginx                                                    | Point d'entrée HTTP unique                                                                             | Conteneur prêt  |
| Admin BDD             | phpMyAdmin                                               | En développement uniquement                                                                            | Conteneur prêt  |
| CI/CD                 | GitLab CI (runner Docker du VPS), GitHub Actions         | Dépôt de travail sur GitHub, miroir évalué sur GitLab IUT (§ 6.5)                                  | GitLab CI et GitHub Actions en place. Miroir GitHub → GitLab supprimé le 07/12 (#102) : GitLab IUT refuse les connexions des serveurs de GitHub. Pas encore de remplacement (D8) |
| Qualité              | SonarCloud (SonarQube hébergé)                           | Exigé par R5.07                                                                                        | Job `sonarqube` prêt (couverture PHP et app, quality gate), clé de projet `Scubatana_scubanion` (#103) ; variables à renseigner dans GitLab (D7) |
| Registre d'images     | DockerHub                                                | Exigé par R5.07                                                                                        | Job prêt sur GitLab CI |
| Hébergement          | VPS déployé par SSH depuis GitLab CI (Ansible optionnel) | Exigé par R5.07                                                                                        | VPS en place (`scuba.picsou06.fr`, D6) ; playbook Ansible de repli dans `deploy/` |
| Monitoring            | Prometheus + Grafana (+ Alertmanager)                    | Pile vue en R5.07                                                                                       | `/metrics`, Prometheus et Grafana dans le compose, signal de vie de chaque borne ([r507-pipeline.md](r507-pipeline.md)) |
| Passage à l'échelle | Répliques de l'API avec Docker Compose, réparties par nginx | Bonus R5.07. Un seul VPS : Swarm n'apporterait rien ([r507-pipeline.md](r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle)) | En place : `BACKEND_REPLICAS`, migrations dans un service `migrate` à part |

## 5. Exigences fonctionnelles

### 5.1 App mobile (Android)

- [x] **APP-01** · Must : Inscription et connexion par email et code à usage unique (D1).
- [x] **APP-02** · Must : Profil : pseudo, date de naissance, genre (facultatif), ambition (retrouver la forme, sortir plus souvent, rencontrer du monde, explorer son quartier). L'ambition oriente les quêtes et les objets débloqués.
- [x] **APP-03** · Must : Compagnon animé : niveau, XP et état (humeur, santé) qui évoluent avec l'activité réelle.
- [x] **APP-04** · Must : Objectif de pas du jour (5 000 par défaut) et compteur en direct.
- [x] **APP-05** · Must : Quêtes : quiz, photos de sortie, nouveaux lieux, rencontres, défi de la semaine. Une action par type de tâche (`answer`, `photo`, `checkin`, `meet`) et des quêtes hebdomadaires (`weekly`) ; photos de sortie (#104) et rencontres (#105).
- [x] **APP-06** · Must : Consentements explicites (localisation, activité) et suppression du compte (RGPD, § 6.5). Le Bluetooth n'est plus utilisé.
- [x] **APP-07** · Should : Amis : liste, invitation par code, activité des amis.
- [x] **APP-08** · Should : Rencontres : deux joueurs qui se croisent gagnent un bonus. Rencontre validée par QR code ou par passage à la même borne (#105), sans BLE ; elle rapporte 50 XP à chacun, une fois par jour et par paire (5 rencontres récompensées par joueur et par jour), et fait avancer les quêtes de rencontre.
- [x] **APP-09** · Should : Carte : lieux, bornes et quêtes à proximité, recherche.
- [ ] **APP-10** · Could : Équipes : marcher ensemble fait grandir les deux compagnons plus vite.
- [ ] **APP-11** · Could : Chat entre amis et en équipe. Entre amis : fait (messages en texte libre, [api/messages.md](api/messages.md)). En équipe : attend APP-10.
- [ ] **APP-12** · Could : Notifications (« passe au parc avant 20 h pour une quête bonus »).

### 5.2 Pas (podomètre du téléphone)

- [x] **PAS-01** · Must : Lecture des pas par le capteur de pas Android (`STEP_COUNTER`), avec permission explicite et rattrapage après un redémarrage ou une app fermée.
- [x] **PAS-02** · Must : Envoi des pas au serveur, avec une file d'attente locale quand le réseau coupe.
- [ ] **PAS-03** · Could : Lecture via Health Connect, pour les joueurs qui ont déjà une montre ou un bracelet branché à leur téléphone.

### 5.3 Borne IoT

- [x] **BOR-01** · Must : Matériel choisi et justifié : microcontrôleur, puce NFC, écran (D3). Choix, commande et montage dans [borne-materiel.md](borne-materiel.md).
- [ ] **BOR-02** · Must : Passage prouvé par NFC (D2) : la borne transmet au téléphone un jeton signé avec son propre secret, horodaté et à usage unique. Le joueur est identifié par sa session dans l'app : aucun identifiant de joueur ne passe par la borne. Code fusionné (#77, #91, #92) ; à cocher après un passage réussi sur la vraie borne.
- [x] **BOR-03** · Must : Communication avec le serveur en MQTT, via Wi-Fi : signal de vie de la borne, et réponse du serveur à afficher après chaque passage. Firmware : signal de vie et testament sur `etat`, affichage reçu sur `affichage` et dessiné à l'écran ([mqtt.md](mqtt.md#côté-borne)).
- [x] **BOR-04** · Must : Récompense au passage (skin, objet ou XP), affichée à l'écran et ajoutée à l'inventaire du joueur. 100 XP par jour et par borne, et l'accessoire de la borne au premier passage (`bornes:creer --accessoire`).
- [x] **BOR-05** · Should : Événements limités dans le temps (bonus d'un week-end, skin de saison). Une période, des bornes concernées (ou toutes) et un bonus d'XP et/ou un accessoire, donnés au premier passage récompensé du jour et cumulables (`evenements:creer`, `GET /events`, [regles-du-jeu.md](regles-du-jeu.md#événements)).
- [ ] **BOR-06** · Should : Jeux et énigmes à résoudre sur la borne.
- [ ] **BOR-07** · Should : Collabs : une borne chez un partenaire débloque un contenu exclusif (ex. un musée niçois).
- [x] **BOR-08** · Must : Signal de vie envoyé au serveur, visible dans le monitoring. Série `scubanion_terminal_online{code}` sur `/metrics` et panneau « Signal de vie par borne » dans Grafana.
- [x] **BOR-09** · Must : Mode hors ligne : la borne fonctionne sans réseau (le jeton ne demande que son horloge, tenue à l'heure par NTP), et le téléphone garde le jeton puis l'envoie au serveur dans les 24 h. Horloge DS3231 qui garde l'heure sans réseau (#81), file hors ligne du téléphone (#53), jeton accepté pendant 24 h (`BORNE_MAX_REPLAY_HOURS`).

Passage à une borne : la borne donne un jeton signé au téléphone par NFC, le téléphone l'envoie à l'API (`POST /api/me/passages`), l'API le vérifie et répond à la borne par MQTT. Le protocole complet (format du jeton, messages) est dans [mqtt.md](mqtt.md).

Topics MQTT :

| Topic                               | Sens             | Contenu                                                           |
| ----------------------------------- | ---------------- | ----------------------------------------------------------------- |
| `scubanion/bornes/{id}/affichage` | serveur → borne | Ce que l'écran doit montrer après un passage (récompense, déjà passé) |
| `scubanion/bornes/{id}/etat`      | borne → serveur | Signal de vie ; un *Last Will* MQTT signale une borne hors ligne |

### 5.4 Back-end, données et web

- [x] **BCK-01** · Must : API REST pour l'app : authentification par jeton, joueur, compagnon, pas, quêtes, amis.
- [x] **BCK-02** · Must : Base MariaDB : infos joueur, amitiés, compagnon, et le reste du modèle ci-dessous.
- [x] **BCK-03** · Must : Règles de jeu calculées côté serveur (XP, niveaux, validation des quêtes et des passages), avec des garde-fous simples contre la triche (plafond de pas par heure, cohérence des positions).
- [x] **BCK-04** · Must : Abonné MQTT qui suit le signal de vie des bornes ; le serveur vérifie chaque passage (jeton signé, à usage unique) et répond à la borne par MQTT.
- [ ] **BCK-05** · Should : Kafka pour le flux d'événements (pas, passages, rencontres), si l'intérêt est démontré (D5). Écarté en v1, avec le seuil de bascule : [r504-justifications.md](r504-justifications.md#2-décision-d5--pourquoi-apache-kafka-et-onem2m-ne-sont-pas-retenus-en-v1).
- [ ] **BCK-06** · Could : Ressources oneM2M pour décrire les bornes (D5). Écarté en v1 : [r504-justifications.md](r504-justifications.md#2-décision-d5--pourquoi-apache-kafka-et-onem2m-ne-sont-pas-retenus-en-v1).
- [ ] **BCK-07** · Could : Application web de consultation (compagnon, historique, quêtes), construite à partir des maquettes de `scubatana.demo`.
- [ ] **BCK-08** · Could : Back-office pour créer quêtes, événements, skins et partenaires.

Modèle de données (v0, à affiner). Les tables déjà créées sont décrites dans [modele-de-donnees.md](modele-de-donnees.md) :

| Entité                 | Contenu principal                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Joueur                  | Pseudo, code d'ami, contact (email, D1), date de naissance, genre (facultatif), ambition, consentements                |
| Compagnon               | Joueur, nom, espèce, niveau, XP, humeur et santé, apparence et accessoires portés (D4)                                 |
| Amitié                 | Deux joueurs, statut (en attente, acceptée), date                                                                     |
| Activité               | Joueur, jour, nombre de pas, source (téléphone, Health Connect)                                                            |
| Quête, progression     | Type, objectif, récompense ; avancement de chaque joueur                                                              |
| Lieu                    | Nom, coordonnées, type (parc, point d'intérêt, partenaire)                                                          |
| Borne, passage          | Lieu, partenaire éventuel, état, dernier signal ; passages (joueur, borne, date, récompense)                        |
| Récompense, inventaire | Type (skin, objet, XP), origine (quête, borne, événement, collab) ; objets possédés par chaque joueur             |
| Événement             | Période, bornes concernées, récompense                                                                              |
| Partenaire              | Nom, bornes, contenus exclusifs                                                                                        |
| Rencontre               | Deux joueurs, date, zone approximative, validée ou non                                                                |
| Équipe, message        | Seulement si APP-10 et APP-11 sont faits                                                                               |

## 6. Règles à respecter

### 6.1 Consignes communes

- [ ] Le projet est commun à **R5.01** (management d'une équipe de projet), **R5.13** (économie durable et numérique), **R5.04** (programmation avancée) et **R5.07** (automatisation de la chaîne de production).
- [ ] Les technologies sont libres, mais **chaque choix est motivé** et l'architecture est adaptée (exemple du cours : base de données ou fichier JSON). L'équipe se débrouille seule sur les technos qu'elle a choisies.
- [ ] Rendu et soutenance : dates au § 3.

La lettre de commande, reçue depuis, ajoute ces points :

- [ ] User story de la solution.
- [ ] Plan de communication interne.
- [ ] Pitch elevator de trois minutes (le flyer `scubatana.demo/flyer.html` en est la base).
- [ ] Couche de service **oneM2M**, citée dans les contraintes de programmation avancée. L'équipe l'a écartée en v1 (D5, [r504-justifications.md](r504-justifications.md)) : à faire valider par l'enseignante.
- [x] Objectifs de développement durable visés : § 6.4.

### 6.2 R5.07 - Automatisation de la chaîne de production

Évaluation : dépôt (coeff. 1) + soutenance (coeff. 1) + contrôle écrit individuel de 60 min (coeff. 1). La documentation fait partie du rendu. **Tous les membres doivent contribuer au pipeline.**

Pipeline de déploiement continu exigé :

- [x] 1. Lancer automatiquement les tests unitaires.
- [x] 2. Construire l'application.
- [ ] 3. Publier les résultats sur un SonarQube.
- [ ] 4. Publier les images Docker sur DockerHub.
- [x] 5. Pouvoir lancer l'application avec un fichier docker-compose.
- [ ] 6. Déployer automatiquement sur Azure ou ailleurs (Ansible possible pour configurer l'hôte).
- [x] 7. *Bonus* : faire passer à l'échelle les services qui en ont besoin. L'API se réplique (`BACKEND_REPLICAS`) et nginx lui répartit les requêtes ([r507-pipeline.md](r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle)).
- [x] 8. Mettre en place une pile de monitoring : `/metrics`, Prometheus et Grafana ([r507-pipeline.md](r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle)).
- [x] Stratégie Git définie et documentée.
- [x] Déclencheurs du pipeline définis et documentés.
- [x] Documentation qui accompagne le pipeline ([r507-pipeline.md](r507-pipeline.md), [CONTRIBUTING.md](../CONTRIBUTING.md)).

Grille d'évaluation, à relire avant le rendu :

- **Fonctionnement et documentation**
  - [ ] Le pipeline fonctionne de bout en bout.
  - [x] La documentation d'architecture pipeline et de déploiement explique les choix de conception ([r507-pipeline.md](r507-pipeline.md), [deploy/deploy.yml](../deploy/deploy.yml)).
- **Git** (sur GitLab IUT, noté pour chaque étudiant)
  - [ ] La stratégie d'utilisation du dépôt est respectée.
  - [ ] Chacun des 4 membres fait des commits réguliers et bien documentés.
- **Tests**
  - [ ] Les tests sont de qualité.
  - [ ] Mocks et autres types de tests (fonctionnels, intégration).
- **Construction**
  - [ ] Dépendances bien gérées, conception modulaire.
  - [ ] Images Docker de qualité : taille réduite, pas d'IP en dur.
  - [ ] Rapports SonarQube au vert.
- **Déploiement**
  - [x] docker-compose de qualité (pas d'IP en dur, réseaux) et fichiers Ansible ([docker-compose.yml](../docker-compose.yml), [deploy/](../deploy/)).
  - [x] Mécanisme de passage à l'échelle expliqué, s'il est mis en place ([r507-pipeline.md](r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle)).
  - [x] Mécanisme de monitoring expliqué ([r507-pipeline.md](r507-pipeline.md#4-déploiement-supervision-et-passage-à-léchelle)).

### 6.3 R5.04 - Programmation avancée (IoT)

Consigne : « Vous utiliserez ce que nous avons vu en cours. Votre code sera évalué. »

Programme : systèmes IoT et cyber-physiques (CPS) · supports de communication et échange de données · standards pour l'IoT · frameworks de développement et de déploiement IoT. Vus à ce jour : MQTT, Kafka, oneM2M (liste à compléter au fil du cours).

| Thème du cours                                 | Dans Scubanion                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Systèmes cyber-physiques                       | La borne : un geste physique (approcher son téléphone de la borne, en NFC) déclenche un effet dans le jeu. Le podomètre du téléphone mesure l'activité réelle.              |
| Supports de communication                       | NFC (joueur ↔ borne), Wi-Fi (borne ↔ serveur), HTTPS (app ↔ API) |
| Standards et protocoles                         | MQTT (borne ↔ serveur), tag NFC Forum Type 5 avec un enregistrement NDEF URI (borne → téléphone) ; Kafka et oneM2M écartés en v1 (D5) |
| Frameworks de développement et de déploiement | Framework Arduino sur l'ESP32, compilé avec PlatformIO, logique testée sur le PC (`pio test -e native`). Choix expliqués dans [r504-justifications.md § 3](r504-justifications.md#3-le-firmware-de-la-borne) |

- [x] Chaque protocole ou standard utilisé est justifié dans la documentation ([r504-justifications.md](r504-justifications.md)).
- [x] Si un outil vu en cours n'est pas retenu, la raison est écrite ([r504-justifications.md § 2 — Décision D5](r504-justifications.md#2-d%C3%A9cision-d5--pourquoi-apache-kafka-et-onem2m-ne-sont-pas-retenus-en-v1)).

### 6.4 R5.01 et R5.13

Connu à ce jour : constituer les groupes, organiser le travail au sein du groupe, prendre en compte le côté « business ». Un flyer de pitch (3 minutes) existe déjà : `scubatana.demo/flyer.html`.

Livrables produits à ce jour :

| Livrable                       | Fichier                                                                          | État                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Flyer de pitch (3 min)         | `scubatana.demo/flyer.html`                                                      | Fait                                                                   |
| Business Model Canvas          | [business-model-canvas.html](business-model-canvas.html) (source) et [business-model-canvas.pdf](business-model-canvas.pdf) (à rendre) | Version 3 du 14/12/2026 : Nice comme marché pilote et grille de la soutenance. Page 1 le canvas, page 2 et 3 les annexes |
| Réponses à la relecture du BMC | [bmc-reponses-relecture.md](bmc-reponses-relecture.md)                           | Un commentaire = une correction ; sert d'appui pour la présentation |
| BMC v1 annoté par la relecture | [business-model-canvas-v1-annote.pdf](business-model-canvas-v1-annote.pdf)       | Archive du 30/09/2026 : la trace des neuf commentaires                |
| Charte de projet (complète)    | [r501/charte-de-projet.pdf](r501/charte-de-projet.pdf)                           | Structure du cours : cadrage, périmètre, pilotage, analyse des risques, plan d'action, tableau de bord |
| Charte de projet (opérationnelle) | § 2                                                                           | Objectifs SMART, indicateurs relevés chaque vendredi, plan d'action daté |
| Marketing mix                  | [r501/marketing-mix.pdf](r501/marketing-mix.pdf)                                 | Les 4 P, les 7 P et les 4 C, illustrés par les maquettes et les films  |
| Expérience utilisateur         | [r501/experience-utilisateur.pdf](r501/experience-utilisateur.pdf)               | Récit en pictogrammes, storyboard des films, Toolbox Persona pour le prix |
| Personas B2B                   | [r501/personas-b2b.md](r501/personas-b2b.md)                                     | Quatre personas entreprises/collectivités + suivi prospection O3         |
| Films de démonstration         | [r501/videos/](r501/videos/)                                                     | Deux animations de 15 s : passage en borne au musée et à la Trattoria  |

Le Business Model Canvas laisse cinq hypothèses ouvertes (grille tarifaire B2B, taille du marché, coût unitaire de la borne, pertinence de l'indice de besoin de contact sans mesure cardiaque, validité des personas). Elles sont listées en fin de `bmc-reponses-relecture.md` et l'objectif **O3** du § 2.1 est ce qui doit les lever.

Objectifs de développement durable (ODD) visés :

| ODD | Ce que fait Scubanion |
| --- | --- |
| 3, bonne santé et bien-être | Remettre en mouvement une population sédentaire, et mesurer l'effet plutôt que de l'affirmer |
| 11, villes et communautés durables | Déplacements à pied, patrimoine de proximité fréquenté, lien social à l'échelle du quartier |
| 12, consommation et production responsables | Aucun objet vendu à l'utilisateur ; une borne partagée par lieu, réparable et avec des pièces de rechange |

Pistes, à confirmer avec les enseignants :

- Modèle économique : abonnement par borne chez les partenaires, quêtes sponsorisées facturées au passage, parcours vendus aux collectivités, programme bien-être pour les employeurs et mutuelles. Le chiffrage est celui de la soutenance de management et d'économie, repris dans la charte de projet : 25 €/mois pour un commerce, 49 €/mois et 150 € d'installation pour un musée ou une salle de sport, 45 000 € d'amorçage, rentabilité en 2029.
- Numérique responsable : échanges et consommation d'énergie sobres (téléphone, bornes), matériel réutilisable. Aucune publicité dans l'app, par cohérence avec cet axe.
- Organisation : rôles (§ 7), décisions (§ 8), planning (§ 9), suivi par ce document.

### 6.5 Nos règles d'équipe (*proposition*)

**Dépôts**

- **GitHub** (`Scubatana/scubanion`) est le dépôt de travail : branches, PR, revues.
- Il doit être **copié sur GitLab IUT** (branches et tags). C'est cette copie que les enseignants évaluent, et son runner exécute le pipeline officiel. La GitHub Action qui faisait la copie a été supprimée le 07/12 (#102) : GitLab IUT refuse les connexions des serveurs de GitHub. Le remplacement reste à décider (D8).
- Les PR ne sont pas copiées sur GitLab. On fusionne donc avec un commit de merge (pas de squash) : les commits de chacun et les numéros de PR restent visibles dans l'historique.

**Branches** (`develop` → `master`, détaillé dans [CONTRIBUTING.md](../CONTRIBUTING.md))

- `develop` : branche d'intégration et branche par défaut, protégée. Elle ne reçoit que des PR.
- `feature/<sujet>`, `fix/<sujet>`, `docs/<sujet>`, `ci/<sujet>`, `build/<sujet>` : une branche par tâche, créée depuis `develop` et fusionnée dans `develop` par PR quand la CI est verte et qu'un autre membre a relu.
- `master` : la version livrée, protégée. Elle ne reçoit que la PR de release `develop` → `master` ; une branche de travail n'y est jamais fusionnée (la garde des PR la redirige vers `develop`).
- Tags `vX.Y.Z` : créés automatiquement à chaque fusion dans `master` (`release.yml`), numéro calculé depuis les Conventional Commits ; une release par jalon (§ 9).

**Commits**

- Format Conventional Commits, message en français : `feat: jauge de pas sur l'accueil`, `fix: …`, `test: …`, `docs: …`, `ci: …`.
- Des commits petits et réguliers : Git est noté pour chaque membre.
- Chacun configure son vrai nom (`git config --global user.name "Prénom Nom"`) et l'email de son compte GitLab IUT. Sinon, ses commits ne sont pas rattachés au bon étudiant.

**Déclencheurs du pipeline**

```mermaid
flowchart LR
  DEV["Poste d'un membre"] -->|push, PR| GH["GitHub<br/>dépôt de travail"]
  GH --> GHA["GitHub Actions<br/>tests rapides + miroir"]
  GHA -->|miroir| GL["GitLab IUT<br/>dépôt évalué"]
  GL --> T["Tests + mocks"] --> S["SonarQube"] --> B["Build APK + images"] --> H["DockerHub"] --> D["Déploiement auto"]
  D -.-> M["Monitoring<br/>Prometheus + Grafana"]
```

| Événement              | GitHub Actions        | GitLab CI (runner IUT)                                                  |
| ------------------------ | --------------------- | ----------------------------------------------------------------------- |
| PR vers `develop` ou `master` | Tests rapides, garde des PR | —                                                                       |
| Fusion dans `develop`      | Miroir                | —                                                                       |
| Fusion dans `master` (release) | Tag `vX.Y.Z` et release GitHub, miroir | Tests → SonarQube → build (site) → vérifications |
| Tag `vX.Y.Z`           | Miroir                | Idem + build de l'APK signé, release, images DockerHub `vX.Y.Z`, puis déploiement |

- **Seul GitLab CI déploie.** GitHub Actions se limite aux tests rapides, au tag de version et au miroir.
- Les commandes de test et de build sont des scripts du projet (`composer test`, scripts npm, Dockerfiles), appelés par les deux CI : aucune logique n'est écrite deux fois.

**Qualité et sécurité**

- [ ] Aucune IP ni aucun secret en dur : noms de services Docker et variables d'environnement. Les secrets (tokens DockerHub et SonarQube, clé SSH, mots de passe du keystore) vont dans les variables masquées des CI.
- [x] Images Docker : multi-stage, base alpine, application construite avant et seul le résultat copié, sans dépendances de dev, avec `.dockerignore` et `HEALTHCHECK` (MariaDB garde l'image officielle, qui n'existe pas en alpine).
- [x] docker-compose : réseaux explicites, healthchecks, `depends_on` conditionnels, volumes réservés aux données.
- [ ] Tests unitaires et fonctionnels, mocks pour le NFC, le MQTT et les services externes, couverture suivie dans SonarQube.

**Données personnelles (RGPD)**

L'app traite des données personnelles : position, activité physique, rencontres entre joueurs, date de naissance.

- [ ] Consentement explicite et retirable pour la localisation et l'activité : interrupteurs de la page Paramètres, gardés par joueur (`utils/consents.ts`). Ils sont activés par défaut depuis le 08/12 : l'accord explicite est la fenêtre d'autorisation d'Android, et un refus les coupe. Reste un cas non couvert : Android accorde l'autorisation à l'app, pas au joueur, donc un second compte sur le même téléphone est suivi sans qu'aucune question lui soit posée. Le Bluetooth n'est plus demandé : le plugin `bluetooth-le` et ses permissions ont été retirés de l'APK, et les rencontres se prouvent sans lui (`fonctionnalites-sociales.md` § 11).
- [x] Minimisation : pas d'historique GPS brut conservé, rencontres enregistrées avec une zone approximative.
- [x] Durée de conservation définie ; suppression du compte et des données sur demande.
- [x] Âge minimum fixé : en France, un mineur consent seul à partir de 15 ans.

## 7. Organisation de l'équipe

Rôles proposés par l'équipe, confirmés (D9) : un référent par lot, et chaque membre porte une étape du pipeline, ce qui garantit que tout le monde y contribue (exigence R5.07). Thomas est développeur de l'application ; Evan porte l'application et la CI/CD.

| Membre           | Référent du lot | Étape du pipeline |
| ---------------- | ----------------- | ------------------ |
| BANDIERAS Thomas | App mobile (développeur application) | Tests de l'application |
| DALMASSO Evan    | CI/CD et infra, app mobile | SonarQube et déploiement (compose, Ansible) |
| KARROUCHI Hamza  | Back-end et données | Build et images DockerHub |
| LESUEUR Shaleena | Borne IoT | Monitoring et passage à l'échelle |

- **Lots** : app mobile · borne IoT · back-end et données · CI/CD et infra.
- **Étapes du pipeline** : tests et SonarQube · build et images DockerHub · déploiement (compose, Ansible) · monitoring et passage à l'échelle.

## 8. Décisions à prendre

|     | Décision                                 | Options                                                                                                                                         | À savoir                                                                                                                                                    | Avant le                                |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| D1  | Mode de connexion                         | **Tranchée : email + code à usage unique.** Écartés : SMS + code (maquettes), email + mot de passe | Code à 6 chiffres envoyé par Brevo, session ouverte par un jeton Sanctum. Les SMS sont payants (Twilio…), un code par email est gratuit | 11/10                                   |
| D2  | Identification à la borne                | **Tranchée (13/10) : le téléphone lit la borne.** La borne génère à chaque scan un jeton signé avec son secret, que le téléphone lit en NFC et envoie à l'API. Écartés : émulation de carte par le téléphone (HCE), tag NFC personnel | Moyen matériel côté borne tranché avec D3 : un tag NFC dynamique (ST25DV), réécrit par la borne à chaque scan | 11/10                                   |
| D3  | Microcontrôleur de la borne              | **Tranchée (16/10) : ESP32**, sur une carte Freenove avec écran tactile de 2,8 pouces, avec un tag NFC dynamique ST25DV, une horloge DS3231 et un anneau de LED. Écartés : Arduino Uno, Raspberry Pi, lecteur PN532 en émulation de tag, lecteur RC522 | ESP32 : Wi-Fi intégré, peu cher, sobre. Arduino Uno : pas de réseau sans module. Raspberry Pi : plus cher et plus gourmand. Le RC522 ne sait que lire, il ne peut pas servir de tag. Justification et commande dans [borne-materiel.md](borne-materiel.md) | 11/10, pour avoir le temps de commander |
| D4  | Compagnon : « relation » et « login » | **Tranchée : humeur et santé calculées sur l'activité.** Compagnon rattaché au compte du joueur (D1), niveau et XP gagnés par les pas, les quêtes et les bornes ; humeur et santé de 0 à 100 mises à jour selon le volume et la régularité des pas | Implémenté dans `CompanionProgressService` et détaillé dans [regles-du-jeu.md](regles-du-jeu.md)                                                             | 11/10                                   |
| D5  | Kafka et oneM2M                           | **Tranchée (13/11) : Kafka et oneM2M écartés en v1.** MQTT et REST JSON suffisent au parc visé ; le seuil de bascule et la passerelle possible sont écrits | Justification dans [r504-justifications.md § 2](r504-justifications.md#2-décision-d5--pourquoi-apache-kafka-et-onem2m-ne-sont-pas-retenus-en-v1) | 31/10, tranchée le 13/11 |
| D6  | Hébergement                              | **Tranchée : VPS de l'équipe** (`scuba.picsou06.fr`), déployé en SSH depuis GitLab CI. Repli possible sur Azure for Students ou une VM de l'IUT | Déploiement continu configuré dans `.gitlab-ci.yml`                                                                                                          | 18/10                                   |
| D7  | SonarQube                                 | **SonarCloud** (SonarQube hébergé), projet `Scubatana_scubanion` (#103). Écartés : instance de l'IUT, auto-hébergé                         | Variables `SONAR_HOST_URL` et `SONAR_TOKEN` à renseigner dans GitLab ; le job reste en `allow_failure` tant que la quality gate est rouge | 18/10                                   |
| D8  | Miroir GitHub → GitLab                   | **À rouvrir.** La GitHub Action `miroir-gitlab.yml` (tranchée le 13/11) a été supprimée le 07/12 (#102) : GitLab IUT refuse les connexions des serveurs de GitHub. Pistes : runner GitHub auto-hébergé sur le VPS, copie planifiée depuis le VPS, push depuis les postes | Sans copie sur GitLab IUT, le pipeline officiel ne tourne pas (§ 6.2) | 04/10, tranchée le 13/11, rouverte le 07/12 |
| D9  | Rôles                                    | **Tranchée : rôles du § 7 confirmés.** Un référent par lot et une étape du pipeline par membre                                                  | Appliqué dans le plan d'action (§ 2.3)                                                                                                                       | 04/10                                   |
| D10 | Stratégie Git                            | **Révisée (13/11) : branche d'intégration `develop`.** Les PR de travail visent `develop` ; seule une PR `develop` → `master` fusionne dans `master`, et chaque fusion crée le tag `vX.Y.Z` et la release. Fusion sans squash après relecture et CI verte. Remplace le GitHub Flow tranché le 04/10. Le 17/11, `master` redevient la branche par défaut du dépôt ; les PR visent toujours `develop` | Une version livrée n'embarque que ce qui a été intégré et relu ensemble sur `develop` ; tags et notes de version automatiques. Le dépôt montre par défaut la version livrée. Rulesets sur `develop` et `master`, `garde-des-pull-requests.yml`, `release.yml`, [CONTRIBUTING.md](../CONTRIBUTING.md) | 04/10, révisée le 13/11 et le 17/11     |

## 9. Planning (*proposition*)

| Période       | Jalon                                      | Contenu                                                                                                                                                                                 |
| -------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 24/09 → 04/10 | **J0 Cadrage**                       | Cahier des charges validé, rôles, stratégie Git, miroir GitLab (D8 à D10)                                                                                                           |
| 05/10 → 18/10 | **J1 Fondations** · `v0.1.0`      | Pipeline minimal (tests + SonarQube), modèle de données, API d'authentification, lecture des pas du téléphone (preuve de concept), matériel de la borne commandé (D1 à D4, D6, D7) |
| 19/10 → 08/11 | **J2 Cœur du jeu** · `v0.2.0`    | Compagnon, XP, quêtes, synchro des pas, broker MQTT, prototype de borne (NFC → MQTT → serveur)                                                                                       |
| 09/11 → 29/11 | **J3 Social et borne** · `v0.3.0` | Amis, rencontres, récompenses et événements en borne ; images DockerHub, déploiement auto, monitoring                                                                               |
| 30/11 → 12/12 | **J4 Stabilisation** · `v1.0.0`   | Gel des fonctionnalités le 05/12, tests, qualité SonarQube, documentation,**rendu le 12/12**                                                                                    |
| 13/12 → 13/01 | **J5 Soutenance**                    | Démo (app + serveur + borne), support, répétitions                                                                                                                                  |

## 10. Risques

Risques d'exécution du projet, classés avec la méthode du cours : **criticité = fréquence + gravité**,
puis report dans la matrice pour obtenir une classe de I à IV. Les échelles, la matrice et les
**risques d'entreprise** (financement, modèle économique, rétention, départ d'un associé, conformité)
sont dans la charte de projet ([r501/charte-de-projet.pdf](r501/charte-de-projet.pdf), § 4).

Gravité, transposée au projet : **Catastrophique** = non livrable · **Critique** = une exigence *Must*
abandonnée · **Important** = retard de plus d'une semaine · **Marginal** = retard absorbé ·
**Négligeable** = sans effet sur le planning.

| Risque | Fréquence | Gravité | Classe | Plan préventif | Plan correctif |
| ------ | ----------- | --------- | ------ | --------------- | --------------- |
| Les pas du téléphone sont faciles à tricher (secousses), ou coupés en arrière-plan par Android | Probable | Important | **IV** | Garde-fous serveur : plafond de pas par heure, cohérence avec la position, lissage | Invalidation des gains aberrants, et repli sur les quêtes et passages en borne comme source d'XP |
| Rencontres BLE : le plugin ne gère que le rôle central, pas l'émission d'annonces | Probable | Important | **IV** | Validation technique avant le 07/11 ; recherche d'un plugin ou de code natif | **Survenu, plan correctif appliqué** : BLE abandonné, rencontres validées par QR code ou passage à la même borne (#105) |
| Trop de fonctionnalités pour le délai : 13 exigences *Must* restent à livrer | Probable | Marginal | **III** | Priorités *Must / Should / Could* ; gel au 05/12 ; indicateur K1 hebdomadaire | Abandon documenté des *Should* et *Could*, justifié à la soutenance |
| Android limite le Bluetooth et la localisation en arrière-plan | Probable | Marginal | **III** | Service au premier plan ; tests sur plusieurs versions d'Android | Détection limitée aux moments où l'app est ouverte, annoncée à l'utilisateur |
| Délais de livraison du matériel de la borne, ou composant défectueux | Occasionnel | Critique | **III** | Trancher `D3` et commander avant le **17/10** ; lecteur NFC de rechange | Emprunt de matériel à l'IUT ; repli sur un tag NFC passif |
| Données personnelles : position, activité physique, rencontres | Rare | Catastrophique | **III** | Minimisation, aucun historique GPS brut, zone approximative ; secrets en variables masquées ; règles du § 6.5 | Purge, rotation des secrets, information des testeurs, notification si nécessaire |
| GitLab IUT injoignable depuis GitHub Actions : le dépôt évalué n'est plus à jour | Occasionnel | Important | **III** | Test du miroir dès sa mise en place ; alerte en cas d'échec | **Survenu** : miroir supprimé le 07/12 (#102). Plan correctif à appliquer : double push depuis les postes ou runner auto-hébergé (D8) |
| Connaissances non partagées : un seul membre sait faire tourner une brique | Occasionnel | Important | **III** | Tout documenter dans `docs/` ; relectures croisées obligatoires ; un binôme par lot | Séance de transfert en binôme, et documentation rattrapée avant le jalon suivant |
| Crédits d'hébergement épuisés avant la soutenance | Rare | Important | **II** | Surveillance de la consommation ; dimensionnement au minimum | Bascule sur une VM de l'IUT ; démonstration en local par `docker compose` |

## 11. État du dépôt au 24/09/2026

En place : Nuxt 4 + Capacitor (Android, plugin BLE), Laravel 13, MariaDB 11.4, nginx, phpMyAdmin, maquettes HTML des écrans. Pas encore de code métier : écran d'accueil provisoire, squelette Laravel, tests d'exemple.

Écarts à corriger :

- [ ] Mettre en place le miroir GitHub → GitLab IUT (D8). Le workflow `miroir-gitlab.yml` a été supprimé le 07/12 (#102) car GitLab IUT refuse les serveurs de GitHub ; une autre solution reste à trouver.
- [ ] Chaque membre configure son identité Git : vrai nom et email du compte GitLab IUT.
- [X] Retirer `docs/` du `.gitignore` pour versionner la documentation.
- [x] Renommer Scoubanion en Scubanion : README, `capacitor.config.json`, `nuxt.config.ts`, `app.vue`, `strings.xml`, `APP_NAME` du back, maquettes. Le fichier et l'alias du keystore peuvent garder l'ancien nom.
- [x] Image du back : build multi-stage avec `composer install --no-dev` pendant le build. Aujourd'hui, les dépendances (dev comprises) sont installées au démarrage du conteneur, et git et unzip restent dans l'image.
- [x] Compose de prod : supprimer le volume partagé `laravel_code`. Il garde l'ancien code après chaque redéploiement ; le code doit être dans les images.
- [x] Compose : réseaux explicites, healthchecks, `depends_on` avec `condition: service_healthy`.
- [ ] Image du front : elle lance le serveur de développement (`npm run dev`) ; prévoir une image de prod si une app web est servie (BCK-07).
- [x] Remplacer les tests d'exemple par de vrais tests.
- [x] Créer `.gitlab-ci.yml` et `.github/workflows/`.

## 12. Historique du document

| Version | Date       | Changements                                                                                                               |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 24/09/2026 | Première version : résumé du projet, règles des matières, exigences, décisions, planning, risques, état du dépôt |
| 0.19    | 01/01/2027 | § 3 : dates de la lettre de commande et de Moodle. § 6.1 : ce que demande la lettre de commande. § 6.4 : objectifs de développement durable. § 6.5 : consentements activés par défaut, comme dans l'app depuis le 08/12 ; case décochée, car un second compte sur le même téléphone n'est pas interrogé |
| 0.18    | 01/01/2027 | § 7 : rôles mis à jour, Thomas développeur application, Evan référent CI/CD et infra ; responsable de l'action A3 et diapos alignés |
| 0.17    | 31/12/2026 | APP-08 coché : une rencontre validée rapporte 50 XP à chacun des deux joueurs, une fois par jour et par paire, pour les 5 premières rencontres du jour de chaque joueur |
| 0.16    | 25/12/2026 | § 6.3 : frameworks de la borne renseignés (Arduino et PlatformIO, partie 3 de [r504-justifications.md](r504-justifications.md)), standards complétés avec le tag NFC Type 5 et NDEF, D5 notée comme tranchée |
| 0.15    | 15/12/2026 | Suivi synchronisé avec `develop` : APP-05 et BOR-09 cochés (17 *Must* sur 18 ; reste BOR-02, à valider sur la borne). Bluetooth retiré : case RGPD du consentement cochée, mentions du BLE harmonisées (§ 1, § 4, § 6.3, APP-06, APP-08). D7 actée (SonarCloud, #103). D8 rouverte : miroir GitHub → GitLab supprimé le 07/12 (#102), risque correspondant marqué survenu au § 10 |
| 0.14    | 14/12/2026 | Modèle économique aligné sur la soutenance de management et d'économie : Nice comme marché pilote (cible, O3, exemple de collab, BOR-07), rétention visée à 10 % (K6), trajectoire de 25 à 70 lieux (K7), chiffrage au § 6.4. Version de l'en-tête remise à jour. Charte (v4.0), Business Model Canvas (v3), marketing mix (v1.2), expérience utilisateur (v2.2) et personas B2B alignés de même |
| 0.13    | 17/11/2026 | Relevé des indicateurs du 17/11 (K1 à 83 %, une PR pour chacune des 3 *Must* restantes ; miroir GitLab pas encore synchronisé ; K4 hors cible pour Evan). Case RGPD du consentement retirable précisée : localisation et activité en place, Bluetooth à retirer de l'APK avant de la cocher. État de l'app et de la borne mis à jour au § 4 avec les PR en relecture |
| 0.12    | 14/11/2026 | BOR-03 et BOR-08 cochés (14 *Must* sur 18) : la borne parle MQTT (signal de vie, affichage à l'écran) et chaque borne est suivie dans Grafana. Décisions D5 (Kafka et oneM2M écartés en v1) et D8 (miroir par GitHub Action) tranchées. Cases R5.07 de la supervision, de la documentation du pipeline et du compose cochées. État des briques du § 4 mis à jour |
| 0.11    | 13/11/2026 | APP-03 et APP-06 cochés (12 *Must* sur 18), ainsi que APP-07 et APP-09 (*Should*) : compagnon animé, consentements RGPD, amis et carte sont sur `master` |
| 0.10    | 02/11/2026 | Suivi synchronisé avec `master` : BCK-01, BCK-02 et BCK-03 cochés (10 *Must* sur 18), état des briques au § 4 mis à jour (quêtes, carte, amis, bornes, GitHub Actions, VPS), cases R5.07 et RGPD cochées aux § 6.2 et § 6.5, décisions D4, D6, D9 et D10 actées au § 8, renommage Scubanion et workflows cochés au § 11 |
| 0.9     | 16/10/2026 | Décision D3 tranchée : ESP32 avec écran tactile, tag NFC dynamique ST25DV, horloge DS3231 et anneau de LED, détaillés dans `borne-materiel.md` (choix, commande, montage). BOR-01 coché, ligne « Borne » du § 4 et D2 mises à jour |
| 0.8     | 14/10/2026 | Retours de l'enseignante appliqués : ajout des indicateurs d'entreprise K6 (rétention à 30 jours) et K7 (lieux partenaires et revenu récurrent), qui manquaient au tableau de bord ; § 10 Risques reclassé par fréquence et gravité selon la matrice du cours, avec plan préventif et plan correctif pour chaque ligne. La charte de projet passe en v3.0 avec une posture entrepreneuriale |
| 0.7     | 14/10/2026 | Livrables R5.01 dans `docs/r501/` : charte complète au format du cours (avec analyse des risques), marketing mix, expérience utilisateur, et les deux films en MP4. Le § 2 est aligné dessus : objectif O3 revu à la baisse (2 partenaires, 20 testeurs), K5 recentré sur la fiabilité du passage en borne, relevé des indicateurs au 13/10, et nouveau plan d'action du 13/10 au 13/01, dont l'action A1 porte sur `D3` seule, `D2` étant tranchée |
| 0.6     | 13/10/2026 | Bornes : décision D2 tranchée (le téléphone lit un jeton signé, horodaté et à usage unique généré par la borne) ; BOR-02, BOR-03, BOR-09 et BCK-04 réécrits en conséquence, topic `passages` retiré, architecture mise à jour |
| 0.5     | 13/10/2026 | État des briques mis à jour au § 4 (app, API, base, CI/CD) ; au § 11, tests d'exemple remplacés et `.gitlab-ci.yml` créé |
| 0.4     | 13/10/2026 | Décision D1 tranchée : connexion par email et code à usage unique, envoyé par Brevo, session par jeton Sanctum. APP-01, APP-02, APP-04, PAS-01 et PAS-02 cochés |
| 0.3     | 09/10/2026 | Abandon du bracelet Mi Band 3 : les pas viennent du podomètre du téléphone (section 5.2 remplacée par `PAS-`), la borne IoT devient le seul objet connecté (BOR-08 et BOR-09 passent en *Must*, toujours 18 *Must*). Responsables du plan d'action et rôles de la section 7 renseignés |
| 0.2     | 08/10/2026 | Ajout de la charte de projet (§ 2) : 3 objectifs SMART, 5 indicateurs de suivi, plan d'action du 09 au 23/10. Sections 2 à 11 renumérotées en 3 à 12. Business Model Canvas v2 référencé au § 6.4 |
