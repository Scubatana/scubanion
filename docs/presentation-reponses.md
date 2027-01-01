# Présentation, nos réponses - Scubanion

- **Projet** : Scubanion · **Équipe** : Scubatana · Projet BUT3-IoT (IUT)
- **Version** : 1 du 16/10/2026
- **Trame** : [presentation-trame.md](presentation-trame.md)
- **Sources** : [cahier-des-charges.md](cahier-des-charges.md) (v0.4), [business-model-canvas.pdf](business-model-canvas.pdf) (v2), [bmc-reponses-relecture.md](bmc-reponses-relecture.md), flyer de pitch `scubatana.demo/flyer.html`

La trame de la soutenance, remplie partie par partie. Les mentions **À vérifier** sont des points que nos documents ne couvrent pas encore : à sourcer ou à trancher avant la soutenance.

**Deux liens à faire vivre à l'oral** :

- La **cible** (Léa, Yanis, Camille et les quatre segments B2B) est le point de départ du **marché**.
- Ce qui nous démarque (compagnon affectif, bornes, XP jamais achetable) devient le **message marketing**.

---

## 1. Introduction

Accrocher le jury avec une scène vécue, puis poser le problème que Scubanion résout.

### Storytelling

**Léa, 20 ans**, étudiante en 2e année de BUT, vit seule dans un studio CROUS du 13e arrondissement. Elle fait 3 500 pas par jour et passe 5 heures sur son écran. Le soir, elle scrolle ; le samedi aussi. Quand on lui propose de sortir, elle répond : « Je connais personne et j'ai pas le budget. »

Petite, elle avait un Tamagotchi qu'elle n'aurait jamais laissé mourir. **Et si son téléphone, celui qui la garde chez elle, devenait la raison de sortir ?**

*Source : persona Léa, annexe du BMC (bloc 7).*

### Question au public

**« Qui, dans cette salle, a déjà eu un Tamagotchi ? »** Les mains se lèvent, puis la relance : **« Et vos pas d'aujourd'hui, combien ? »**

La première question crée la complicité (la nostalgie), la seconde ramène au problème (la sédentarité). Le pont vers la solution est immédiat.

### Contexte

- Sujet imposé du projet BUT3-IoT : « l'exploration des adaptations possibles de l'être humain à son environnement grâce à l'IoT ».
- Notre lecture : **comment réadapter l'homme à son environnement ?** Le smartphone et le télétravail ont rendu le quotidien plus immobile et plus solitaire, surtout chez les 18 à 30 ans connectés.

**À vérifier** : ajouter deux chiffres sourcés à l'oral, l'un sur l'inactivité physique des jeunes adultes (ANSES, Santé publique France), l'autre sur leur sentiment de solitude (Fondation de France). Aucun chiffre n'est encore validé dans nos documents.

### Problème

**La sédentarité et l'isolement social des étudiants et jeunes actifs connectés.**

Les applis de pas comptent sans donner d'envie, les réseaux sociaux connectent sans faire sortir. Il manque une **raison affective** de bouger et de croiser des gens pour de vrai.

## 2. Solution

> **Scubanion en une phrase** : un compagnon virtuel, façon Tamagotchi, qui ne grandit que si toi tu sors. Tes vrais pas, tes vraies rencontres.

### Technique : quoi ?

- **Les pas** lus par le podomètre du téléphone font gagner de l'XP au compagnon. Aucun matériel à acheter.
- **Des quêtes géolocalisées** envoient le joueur vers des lieux réels : parcs, points d'intérêt, commerces partenaires.
- **Les rencontres** : deux joueurs qui se croisent physiquement (BLE entre téléphones, recoupé par la position côté serveur) gagnent un bonus.
- **Des bornes IoT** (lecteur NFC et écran) installées chez des partenaires débloquent skins, récompenses, événements et énigmes. Exemple : une borne au Decathlon de Châtelet-les-Halles et son skin exclusif.

### Technique : comment ?

| Brique | Technologie | Pourquoi ce choix |
| ------ | ----------- | ----------------- |
| App mobile | Nuxt 4, Vue 3, Capacitor (Android) | Une seule base web, accès natif au podomètre et au BLE par plugin |
| API | Laravel 13, PHP 8.4 | ORM, migrations, authentification et tests intégrés |
| Base de données | MariaDB | Données très relationnelles : amitiés, inventaires, passages |
| Borne | Microcontrôleur, lecteur NFC, écran | Vrai système cyberphysique ; choix du microcontrôleur en cours (`D3`) |
| Messagerie IoT | MQTT via wifi | Protocole léger, fait pour les objets contraints (vu en R5.04) |
| Industrialisation | Docker, CI GitHub et GitLab, SonarQube | Tests, qualité et déploiement automatiques à chaque fusion |

**Où on en est au 16/10/2026** : connexion par email et code à usage unique, profil et ambition, objectif de pas du jour avec compteur en direct, lecture des pas avec rattrapage, envoi au serveur avec file d'attente hors ligne, personnalisation du compagnon, pipeline CI. Restent notamment le compagnon animé complet, les quêtes, et toute la borne.

### Qui : cible, utilisateurs, clients

**L'utilisateur n'est pas le client.** Le joueur utilise l'app gratuitement ; ce sont surtout les lieux, les collectivités et les employeurs qui paient.

**Utilisateurs (B2C)** : les 18 à 30 ans de Paris intra-muros, sur Android.

| Persona | Profil | Ce qui la ou le fait jouer |
| ------- | ------ | -------------------------- |
| Léa, 20 ans | Étudiante, Paris 13e, 650 €/mois, 3 500 pas/jour | Ses amies jouent : elle rejoint la guilde du 13e |
| Yanis, 27 ans | Développeur en télétravail, Montreuil, 2 400 €/mois net | La série de jours et le classement du quartier |
| Camille, 34 ans | Parent de deux enfants, Vincennes, foyer à 4 200 €/mois | Les quêtes familiales et les bornes des parcs |

**Clients (B2B)** : quatre segments, chacun achète autre chose.

- **Lieux à flux et billetterie** (sport, loisirs, musées) : du passage mesurable.
- **Commerces de proximité** (cafés, librairies) : être sur le trajet du jeu.
- **Collectivités et offices de tourisme** (Ville de Paris, mairies du 11e et du 19e, Paris je t'aime) : santé publique et patrimoine fréquenté.
- **Employeurs et mutuelles** : un programme bien-être dont ils peuvent rendre compte.

→ Cette cible est le point de départ de l'analyse du marché (partie 3).

### Expérience utilisateur

| Moment | Ce que vit le joueur |
| ------ | -------------------- |
| Premières minutes | Autorisations expliquées (podomètre, position), choix du compagnon et de l'ambition : retrouver la forme, sortir plus, rencontrer du monde, explorer son quartier. **Première quête à moins de 500 m.** |
| Chaque jour | Objectif de 5 000 pas, compteur en direct. Le compagnon gagne de l'XP, change d'humeur et de santé selon l'activité réelle. |
| Moment fort | Badger à une borne NFC chez un partenaire : la récompense s'affiche sur l'écran de la borne et rejoint l'inventaire. |
| Lien social | Croiser un autre joueur donne un bonus aux deux compagnons. Chat réservé aux joueurs croisés ou du même quartier. |
| Ton | **Des notifications jamais culpabilisantes** : l'animal demande, il ne gronde pas. |

## 3. Marché

Un marché au croisement du **fitness gamifié** et du **lien social réel**.

### Besoins et valeurs

**Pour le joueur, quatre promesses** (bloc 4 du BMC) :

| Promesse | Le besoin couvert |
| -------- | ----------------- |
| Bouger | Une raison affective de marcher : chaque pas nourrit un compagnon qui dépérit si on reste chez soi. |
| Explorer | Redécouvrir son quartier, avec des récompenses qu'on ne trouve qu'en y allant. |
| Rencontrer | Un bonus quand deux joueurs se croisent vraiment : le social se vit dehors. |
| Se sentir entouré | Un **indice de besoin de contact** (jours sans rencontre, lieux visités, régularité). Quand il baisse, le compagnon propose une sortie. |

**Pour les clients B2B** :

- **Lieux et marques** : du flux qualifié et mesurable, une animation clé en main, un tableau de bord des passages.
- **Collectivités et employeurs** : un levier mesurable contre la sédentarité et l'isolement, des données agrégées et anonymisées.

**Taille du marché** : cœur de cible au lancement d'environ **200 000 personnes** (18 à 30 ans, Paris intra-muros, Android).

**À vérifier** : estimation à sourcer avec les données INSEE et les taux d'équipement smartphone.

### Concurrents

| Acteur | Ce qu'il propose | Sa limite face à notre cible |
| ------ | ---------------- | ---------------------------- |
| Pokémon GO | Jeu géolocalisé qui fait sortir | Centré sur la collection et le combat ; avantages achetables en jeu |
| Pikmin Bloom | Marche récompensée par des plantes et des petites créatures | Peu de lien social réel, aucun lieu physique partenaire |
| WeWard, Sweatcoin | Pas convertis en bons d'achat ou en points | Motivation financière, pas affective ; pas de rencontre |
| Strava | Communauté sportive, suivi de performance | Vise les sportifs déjà motivés, pas les sédentaires |
| Finch | Compagnon virtuel de bien-être | Se joue chez soi, sans activité physique ni sortie |
| Tamagotchi | Animal virtuel à soigner | Nostalgie forte, mais aucun lien avec le monde réel |

**À vérifier** : positionnement qualitatif établi par l'équipe. Contrôler les fonctionnalités et les modèles économiques actuels de chaque acteur avant la soutenance.

### Ce qui nous démarque

- **Le compagnon affectif** : on ne marche pas pour un score, on marche pour quelqu'un.
- **Des bornes physiques** chez des partenaires : un objet connecté dans le monde réel, avec des récompenses qu'on ne trouve que sur place.
- **Des rencontres vérifiées** entre téléphones : le lien social se mesure en vrai.
- **L'XP ne s'achète jamais** : on vend l'apparence et l'accès, pas la performance. Gage de crédibilité auprès des collectivités et des mutuelles.
- **Zéro publicité**, par cohérence avec le bien-être et le numérique responsable.
- **Aucun matériel côté joueur** : le podomètre du téléphone suffit.

→ Cette différenciation dicte le message marketing (partie 4).

## 4. Marketing et communication

> **Le message clé** : un réseau social dont le fil d'actualité est le monde réel. C'est le déplacement qui publie, pas le pouce.

### Comment ?

Canaux selon les cinq étapes du parcours client (bloc 6 du BMC) :

| Étape | Joueurs (B2C) | Partenaires (B2B) |
| ----- | ------------- | ----------------- |
| Notoriété | TikTok et Instagram tenus par le compagnon, groupes Facebook de quartier, BDE, QR codes chez les partenaires | Prospection terrain et LinkedIn, salons smart city, appels à projets |
| Évaluation | Fiche Play Store soignée, avis, borne à essayer sans compte | Kit média, démonstration sur site, **pilote gratuit d'un mois** |
| Achat | Téléchargement gratuit, boutique payée via Google Play | Devis, contrat annuel, abonnement mensuel par borne |
| Livraison | Mise en route guidée, première quête à moins de 500 m | Installation sous 10 jours, formation de 30 min |
| Fidélisation | Support sous 48 h, forum, suppression des données en deux gestes | Point mensuel, SAV de borne sous 72 h, bilan annuel |

### Marketing mix

| | Notre choix |
| - | ----------- |
| Produit | App Android gratuite avec compagnon, quêtes et rencontres ; bornes IoT installées, maintenues et animées chez les partenaires ; programme bien-être pour les organisations. |
| Prix | Gratuit pour le joueur, cosmétiques de 0,99 à 4,99 €. Borne : 49 €/mois. Quête sponsorisée : 300 € puis 0,50 € par passage vérifié. Parcours : 3 000 à 8 000 €. Bien-être : 3 €/mois par bénéficiaire. |
| Distribution | Google Play pour les joueurs ; vente directe aux lieux, collectivités et employeurs ; Paris intra-muros en territoire pilote. |
| Communication | Le compagnon comme mascotte sur les réseaux, micro-influence de quartier, presse locale, partenaires relais (BDE, clubs de running, OnVaSortir, Meetup). |

### Business Model Canvas

Le BMC complet est dans [business-model-canvas.pdf](business-model-canvas.pdf) (canvas et annexes). À l'oral, présenter trois blocs : **proposition de valeur**, **segments** et **sources de revenus**. Les autres restent en annexe pour les questions.

Ce qu'a changé la relecture (détail dans [bmc-reponses-relecture.md](bmc-reponses-relecture.md)) :

- Lieux typés : accès libre (financé par la collectivité) ou billetterie (facturé au passage).
- Trois personas chiffrés à la place de « étudiants et jeunes adultes équipés ».
- Canaux rangés selon les cinq étapes du parcours client, B2C et B2B séparés.
- Activités et ressources de communication, marketing et vente ajoutées ; coûts revus en conséquence.
- Grille tarifaire chiffrée et virage communautaire assumé.

## 5. Organisationnel et opérationnel

### Entreprise

- **Aujourd'hui** : projet de SAE, équipe Scubatana, encadré par l'IUT (salles, atelier, terrain d'expérimentation).
- **Demain** : marque Scubanion déposée à l'INPI (classes 9, 41, 42), bureau partagé en incubateur avec stockage des bornes, équipe de cinq personnes : 2 développeurs, 1 designer, 1 commercial B2B, 1 community manager.

**À vérifier** : forme juridique à choisir par l'équipe, rien n'est encore tranché.

### Équipe

| Membre | Référent du lot | Étape du pipeline |
| ------ | --------------- | ----------------- |
| BANDIERAS Thomas | Développeur application | Tests de l'application |
| DALMASSO Evan | CI/CD et infrastructure, app mobile | SonarQube et déploiement |
| KARROUCHI Hamza | Serveur et données | Build et images DockerHub |
| LESUEUR Shaleena | Borne IoT | Monitoring et passage à l'échelle |

### Valeurs et vision

*Proposition de l'équipe, tirée de nos choix existants : à valider.*

**Valeurs** :

- **Le bien-être réel** avant le temps d'écran : l'app réussit quand on la ferme pour sortir.
- **L'équité** : la progression se gagne, elle ne s'achète pas.
- **Le respect de la vie privée** : consentements explicites, pas d'historique GPS brut, données agrégées pour les clients.
- **La sobriété numérique** : aucune publicité, échanges légers, matériel réutilisable.
- **La proximité** : le quartier comme terrain de jeu et de rencontre.

**Vision** : faire de chaque quartier un terrain de jeu, pour que sortir redevienne un réflexe. D'abord Paris, puis les grandes villes étudiantes.

### Objectifs

Objectifs SMART du cahier des charges (§ 2.1) :

| | Objectif | Échéance |
| - | -------- | -------- |
| O1 Produit | App Android et borne IoT couvrant les 18 exigences *Must*, démontrées en direct | 12/12/2026, démo le 13/01/2027 |
| O2 Industrialisation | Pipeline complet (tests, SonarQube, build, DockerHub, déploiement), couverture ≥ 60 %, 0 bug bloquant | 08/11/2026 |
| O3 Terrain | 3 partenaires parisiens signataires d'une lettre d'intention et 30 testeurs actifs pendant 7 jours | 29/11/2026 |

### Timeline

| Période | Jalon | Contenu |
| ------- | ----- | ------- |
| 24/09 au 04/10 | J0 Cadrage | Cahier des charges, rôles, stratégie Git |
| 05/10 au 18/10 | J1 Fondations | Pipeline minimal, modèle de données, authentification, lecture des pas |
| 19/10 au 08/11 | J2 Cœur du jeu | Compagnon, XP, quêtes, MQTT, prototype de borne |
| 09/11 au 29/11 | J3 Social et borne | Amis, rencontres, récompenses en borne, déploiement, monitoring |
| 30/11 au 12/12 | J4 Stabilisation | Gel des fonctionnalités le 05/12, qualité, **rendu le 12/12** |
| 13/12 au 13/01 | J5 Soutenance | Démo app, serveur et borne, répétitions |

### KPI

| Indicateur | Cible |
| ---------- | ----- |
| Avancement des exigences *Must* | 100 % au 05/12 |
| Pipelines verts sur `master` | ≥ 90 %, en moins de 10 min |
| Qualité du code | Couverture ≥ 60 %, 0 bug bloquant |
| Contributions par membre et par semaine | ≥ 5 commits et ≥ 2 revues |
| Validation terrain | 3 lettres d'intention, 30 testeurs |
| Coût d'acquisition d'un joueur | Moins de 1,50 € |
| Disponibilité d'une borne | 99 % |

### Risques

| Risque | Parade |
| ------ | ------ |
| Triche sur les pas (secousses) | Plafond de pas par heure, cohérence avec la position, calcul côté serveur |
| Android coupe le Bluetooth quand l'app est fermée | Détection quand l'app est ouverte, ou service au premier plan |
| Retard de livraison du matériel de la borne | Choix du microcontrôleur et commande au plus tôt |
| Trop de fonctionnalités pour 11 semaines | Priorités *Must*, *Should*, *Could* ; gel le 05/12 |
| Grille tarifaire jamais testée | Entretiens partenaires de l'objectif O3 |
| Données personnelles (position, rencontres) | Consentements, minimisation, suppression du compte |

## 6. Financier

> **Le principe** : l'XP et le niveau ne s'achètent jamais. On vend l'apparence et l'accès, jamais la performance. Le B2C construit l'audience, le B2B paie.

### Revenus

| Offre | Prix | Qui paie, et pourquoi |
| ----- | ---- | --------------------- |
| Cosmétiques | 0,99 à 4,99 € | Le joueur attaché à son compagnon. Aucun effet sur l'XP. |
| Abonnement par borne | 49 €/mois | Le lieu : du flux mesurable et une animation qu'il n'a pas à produire. |
| Quête sponsorisée | 300 € + 0,50 €/passage | Le commerce, qui paie une partie seulement au visiteur réellement venu. |
| Parcours de découverte | 3 000 à 8 000 € | La collectivité ou l'office de tourisme, sur budget sport, santé ou tourisme. |
| Programme bien-être | 3 €/mois par bénéficiaire, dès 50 | L'employeur ou la mutuelle, sur un budget prévention déjà existant. |

**Répartition visée à 18 mois** : 85 % lieux et collectivités, 10 % programme bien-être, 5 % cosmétiques.

### Coûts

- **Fixes, de loin les plus lourds** : développement et maintenance, salaires (commercial B2B, community manager), hébergement, juridique, RGPD, marque, locaux.
- **Variable, le seul vrai** : la borne, estimée entre 70 et 90 € de composants, plus son installation, sa connexion et son SAV.
- **Acquisition** : contenu, micro-influence et presse, avec un objectif sous 1,50 € par joueur.
- Commission de 15 % de Google Play sur la boutique ; électricité laissée à la charge du lieu.

### Rentabilité et financement

- **Logique de rentabilité** : l'abonnement à 49 €/mois sert précisément à amortir la borne et son support, seul coût variable. Chaque borne installée doit donc devenir rentable en quelques mois.
- **Les deux marchés se nourrissent** : sans joueurs, aucun lieu ne paie ; sans lieux, les joueurs n'ont nulle part où aller. Le B2C se construit d'abord, à perte assumée.
- **Le pilote gratuit d'un mois** sert de preuve : on revient vers le lieu avec ses chiffres de passage, pas avec une promesse.

Hypothèses à lever avant de chiffrer un prévisionnel :

- [ ] Grille tarifaire B2B testée auprès d'aucun partenaire : à confronter lors des entretiens de l'objectif O3.
- [ ] Taille du marché (200 000 personnes) à sourcer.
- [ ] Coût unitaire de la borne dépendant du microcontrôleur choisi (`D3`).
- [ ] Pistes de financement de départ (aides à la création, prêts d'honneur, appels à projets de la Ville de Paris) à étudier par l'équipe.

---

> **Conclusion à dire au jury** : Scubanion transforme le téléphone, qui nous enferme, en raison de sortir. **Il ne grandit que si toi tu sors.**
